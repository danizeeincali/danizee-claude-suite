/**
 * hill-climb — the ledger and the judge of a hill climb: one change at a time, kept only when it beats the best so far
 * by more than the noise on the dev set AND does not lose on a held-out set. The model makes the changes and runs the
 * benchmark; this verb does the arithmetic, so a lucky run or a tuned-to-the-test change cannot be kept by mistake.
 *
 *   hill-climb init     [--commit <sha>] --metric <name> --direction max|min [--min-samples 3] [--max-samples 8] [--z 2] [--min-gain 0]
 *                       [--patience 6] [--max-tries 40] [--max-overfit 3] [--target <n>] [--goal <text>] [--state <file>]
 *   hill-climb start    --change <text> [--simplify] [--state <file>]
 *   hill-climb sample   --set dev|held (--values 1.2,1.3 | --metric-file <file>) [--state <file>]
 *   hill-climb decide   [--commit <sha>] [--state <file>]
 *   hill-climb abandon  --reason <text> [--state <file>]
 *   hill-climb status | stop | report   [--state <file>]
 *
 * FLOW. `init` opens try 0, the baseline. Every try collects samples on the dev set and the held-out set (`sample`, each
 * number one run of the benchmark; `--metric-file` reads every `METRIC <metric>=<number>` line of a benchmark's output,
 * the /autoresearch convention), then `decide` judges it. Only one try is open at a time: `start` refuses while one is.
 * `abandon` closes a try that crashed or could not be measured (it counts as a miss).
 *
 * THE RULE (`decide`). gain = mean(try) − mean(best), signed so that up is better for --direction. noise = z × √(s²ₜ/nₜ +
 * s²ᵦ/nᵦ) (sample variances; Welch's standard error), margin = max(min-gain, noise).
 *   dev:  fewer than min-samples → need-samples. gain > margin → passes dev. With --simplify (the change removes code or
 *         a dependency) gain ≥ −margin passes: simpler and not worse. max(0, min-gain) < gain ≤ margin with fewer than
 *         max-samples → need-samples (only the noise blocks it: measure more). Otherwise → discard.
 *   held: only a try that passed dev is measured on the held-out set; fewer than min-samples there → need-samples.
 *         held gain ≥ −held margin → keep (the held-out set is a veto, never a selector). Otherwise → overfit (a discard).
 * The baseline needs min-samples on both sets and becomes the first best. A kept try becomes the best.
 *
 * STOP (`stop`, exit 2 when the climb should end, 0 to go on): `target` (best dev mean reached --target), `plateau`
 * (patience tries in a row not kept), `max-tries`, `overfit` (max-overfit held-out vetoes: the held-out set is being
 * worn down). The clock is not here: /w-hill-climb runs on the timed marathon's `deadline`.
 *
 * STATE `.claude/kit/hill-climb.json` by default (version 1); /w-hill-climb passes `--state .claude/marathon/<run-id>/hill-climb.json`.
 * `report` prints markdown (raw) with every try's sample sizes, means and ranges; the rest print JSON.
 * Exit codes: 0 done, 1 invalid input or broken state, 2 refused (a try is already open, nothing to decide) or `stop` says stop.
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';
import { withStateLock, readJsonState, writeJsonAtomic } from './state-lock.js';

export const verb = 'hill-climb';
export const usage = 'cli.js hill-climb init --metric <name> --direction max|min [--min-samples 3] [--max-samples 8] [--z 2] [--min-gain 0] [--patience 6] [--max-tries 40] [--max-overfit 3] [--target <n>] [--goal <text>] '
  + '| start --change <text> [--simplify] | sample --set dev|held (--values a,b,c | --metric-file <file>) | decide [--commit <sha>] | abandon --reason <text> | status | stop | report   [--state <file>] '
  + '(one change at a time, kept only when it beats the best by more than the noise on dev and does not lose on held-out; stop exits 2 on target, plateau, max-tries or overfit; '
  + 'state default .claude/kit/hill-climb.json; exit 0 done, 1 invalid input or broken state, 2 refused or stop)';

export const DEFAULT_STATE = path.join('.claude', 'kit', 'hill-climb.json');
export const DEFAULTS = { min_samples: 3, max_samples: 8, z: 2, min_gain: 0, patience: 6, max_tries: 40, max_overfit: 3, target: null };
const MAX_TEXT = 200;
const MAX_VALUES = 200;
const SUBS = ['init', 'start', 'sample', 'decide', 'abandon', 'status', 'stop', 'report'];
const BOOL = new Set(['simplify']);
const invalid = (m) => new KitExit(m, 1);
const refuse = (m) => new KitExit(m, 2);
const clip = (s, n = MAX_TEXT) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** The subcommand is the one bare word; flags may come before or after it (`hill-climb --state <f> decide` works). */
function parseArgs(args) {
  let sub;
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) {
      if (sub !== undefined) throw invalid(`unexpected argument "${clip(a, 40)}"`);
      sub = a; continue;
    }
    const k = a.slice(2);
    if (BOOL.has(k)) { flags[k] = true; continue; }
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`--${k} needs a value`);
    flags[k] = v; i++;
  }
  return { sub, flags };
}

// ================================================================ numbers

export function parseValues(text) {
  const parts = String(text ?? '').split(/[\s,]+/).filter(Boolean);
  if (!parts.length) throw invalid('--values needs at least one number');
  if (parts.length > MAX_VALUES) throw invalid(`at most ${MAX_VALUES} values at once`);
  return parts.map((p) => {
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/.test(p)) throw invalid(`"${clip(p, 40)}" is not a number`);
    return Number(p);
  });
}

/** Every `METRIC <metric>=<number>` line of a benchmark's output, in order. */
export function valuesFromOutput(text, metric) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*METRIC\s+([A-Za-z0-9_.:-]+)\s*=\s*(\S+)\s*$/.exec(line);
    if (m && m[1] === metric) out.push(...parseValues(m[2]));
  }
  if (!out.length) throw invalid(`no "METRIC ${metric}=<number>" line in the file`);
  return out;
}

export function summary(xs) {
  const n = xs.length;
  if (!n) return { n: 0, mean: null, min: null, max: null, sd: null };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, mean, min: Math.min(...xs), max: Math.max(...xs), sd };
}

/** gain (signed so positive is better), noise and margin of `a` over `b`. Pure. */
export function compare(a, b, { direction, z, min_gain }) {
  const sa = summary(a); const sb = summary(b);
  const sign = direction === 'min' ? -1 : 1;
  const gain = sign * (sa.mean - sb.mean);
  const noise = z * Math.sqrt((sa.sd ** 2) / sa.n + (sb.sd ** 2) / sb.n);
  return { gain: round(gain), noise: round(noise), margin: round(Math.max(min_gain, noise)) };
}

const round = (x) => (x === null || !Number.isFinite(x) ? x : Number(x.toPrecision(12)));

/**
 * The verdict for an open try against the best. Pure. Returns { verdict, set?, need?, dev?, held? }:
 * verdict is baseline | keep | discard | overfit | need-samples.
 */
export function judge(attempt, best, cfg) {
  const { min_samples: minN, max_samples: maxN } = cfg;
  const nd = attempt.dev.length; const nh = attempt.held.length;
  if (!best) {
    if (nd < minN) return { verdict: 'need-samples', set: 'dev', need: minN - nd };
    if (nh < minN) return { verdict: 'need-samples', set: 'held', need: minN - nh };
    return { verdict: 'baseline' };
  }
  if (nd < minN) return { verdict: 'need-samples', set: 'dev', need: minN - nd };
  const dev = compare(attempt.dev, best.dev, cfg);
  const passes = attempt.simplify ? dev.gain >= -dev.margin : dev.gain > dev.margin;
  if (!passes) {
    // more runs help only when the noise, not the min gain, is what blocks
    if (!attempt.simplify && dev.gain > Math.max(0, cfg.min_gain) && nd < maxN) return { verdict: 'need-samples', set: 'dev', need: 1, dev, why: 'better, but inside the noise: measure more' };
    return { verdict: 'discard', dev, why: dev.gain > 0 ? 'better, but not by more than the noise' : 'not better' };
  }
  if (nh < minN) return { verdict: 'need-samples', set: 'held', need: minN - nh, dev };
  const held = compare(attempt.held, best.held, cfg);
  if (held.gain < -held.margin) return { verdict: 'overfit', dev, held, why: 'better on dev, worse on the held-out set' };
  return { verdict: 'keep', dev, held };
}

// ================================================================ state

function config(flags) {
  const num = (k, d, { int = false, min = -Infinity } = {}) => {
    if (flags[k] === undefined) return d;
    const v = Number(flags[k]);
    if (!Number.isFinite(v) || (int && !Number.isInteger(v)) || v < min) throw invalid(`--${k} must be ${int ? 'a whole number' : 'a number'}${min > -Infinity ? ` ≥ ${min}` : ''}`);
    return v;
  };
  const metric = flags.metric;
  if (!metric || !/^[A-Za-z0-9_.:-]{1,64}$/.test(metric)) throw invalid('--metric <name> is required (letters, digits, _ . : -)');
  if (!['max', 'min'].includes(flags.direction)) throw invalid('--direction must be max or min');
  const c = {
    metric, direction: flags.direction,
    min_samples: num('min-samples', DEFAULTS.min_samples, { int: true, min: 1 }),
    max_samples: num('max-samples', DEFAULTS.max_samples, { int: true, min: 1 }),
    z: num('z', DEFAULTS.z, { min: 0 }),
    min_gain: num('min-gain', DEFAULTS.min_gain, { min: 0 }),
    patience: num('patience', DEFAULTS.patience, { int: true, min: 1 }),
    max_tries: num('max-tries', DEFAULTS.max_tries, { int: true, min: 1 }),
    max_overfit: num('max-overfit', DEFAULTS.max_overfit, { int: true, min: 1 }),
    target: flags.target === undefined ? null : num('target', null),
  };
  if (c.max_samples < c.min_samples) throw invalid('--max-samples must be at least --min-samples');
  return c;
}

function validate(s, file) {
  const ok = s && typeof s === 'object' && s.version === 1 && s.config && typeof s.config.metric === 'string'
    && Array.isArray(s.tries) && s.tries.every((t) => t && Number.isInteger(t.id) && Array.isArray(t.dev) && Array.isArray(t.held));
  if (!ok) throw invalid(`${file} is not a hill-climb state (version 1 with config and tries)`);
  return s;
}

async function load(file) {
  const s = await readJsonState(file, { fallback: null });
  if (s === null) throw invalid(`no hill climb at ${file}: run hill-climb init first`);
  return validate(s, file);
}

const openTry = (s) => s.tries.find((t) => t.status === 'open') || null;
const bestTry = (s) => (s.best === null || s.best === undefined ? null : s.tries.find((t) => t.id === s.best) || null);

function stats(s) {
  const tried = s.tries.filter((t) => t.id > 0 && t.status !== 'open');
  let misses = 0;
  for (let i = tried.length - 1; i >= 0 && tried[i].status !== 'kept'; i--) misses++;
  const best = bestTry(s); const base = s.tries.find((t) => t.id === 0);
  const sign = s.config.direction === 'min' ? -1 : 1;
  const delta = (k) => (best && base && best !== base && base.status !== 'open' ? round(sign * (summary(best[k]).mean - summary(base[k]).mean)) : null);
  return {
    tries: tried.length,
    kept: tried.filter((t) => t.status === 'kept').length,
    discarded: tried.filter((t) => t.status === 'discarded').length,
    overfit: tried.filter((t) => t.status === 'overfit').length,
    abandoned: tried.filter((t) => t.status === 'abandoned').length,
    misses_in_a_row: misses,
    gain_dev: delta('dev'), gain_held: delta('held'),
  };
}

export function stopCheck(s) {
  const c = s.config; const st = stats(s); const best = bestTry(s);
  if (!best) return { stop: false, reason: null, line: 'no baseline yet' };
  const bm = summary(best.dev).mean;
  if (c.target !== null && (c.direction === 'max' ? bm >= c.target : bm <= c.target)) return { stop: true, reason: 'target', line: `best dev mean ${round(bm)} reached the target ${c.target}` };
  if (st.overfit >= c.max_overfit) return { stop: true, reason: 'overfit', line: `${st.overfit} held-out vetoes: the held-out set is being worn down; stop and get fresh held-out cases` };
  if (st.misses_in_a_row >= c.patience) return { stop: true, reason: 'plateau', line: `${st.misses_in_a_row} tries in a row not kept (patience ${c.patience})` };
  if (st.tries >= c.max_tries) return { stop: true, reason: 'max-tries', line: `${st.tries} tries (max ${c.max_tries})` };
  return { stop: false, reason: null, line: `go on: ${st.misses_in_a_row}/${c.patience} misses in a row, ${st.tries}/${c.max_tries} tries` };
}

const view = (t) => t && ({ id: t.id, change: t.change, status: t.status, commit: t.commit || null, simplify: !!t.simplify, dev: summary(t.dev), held: summary(t.held) });

function status(s, file) {
  const open = openTry(s); const best = bestTry(s);
  return { state: file, metric: s.config.metric, direction: s.config.direction, goal: s.goal || null, config: s.config,
    baseline: view(s.tries.find((t) => t.id === 0)), best: view(best), open: view(open), ...stats(s), stop: stopCheck(s) };
}

const fmt = (x) => (x === null || x === undefined ? '–' : String(Math.abs(x) >= 1000 ? Math.round(x) : Number(x.toPrecision(4))));
const cell = (xs) => { const m = summary(xs); return m.n ? `n=${m.n} ${fmt(m.mean)} [${fmt(m.min)}–${fmt(m.max)}]` : '–'; };

export function report(s) {
  const c = s.config; const st = stats(s); const best = bestTry(s); const base = s.tries.find((t) => t.id === 0);
  const lines = [`# Hill climb: ${c.metric} (${c.direction === 'max' ? 'higher' : 'lower'} is better)`, ''];
  if (s.goal) lines.push(`Goal: ${s.goal}`, '');
  lines.push(`Rule: keep a change only when its dev mean beats the best by more than max(${c.min_gain}, ${c.z} × standard error), with at least ${c.min_samples} runs (up to ${c.max_samples} when close), and the held-out mean is not worse beyond its noise.`, '');
  if (base && best) {
    lines.push(`Baseline: dev ${cell(base.dev)}, held-out ${cell(base.held)}.`);
    lines.push(`Best (try ${best.id}${best.commit ? `, ${best.commit}` : ''}): dev ${cell(best.dev)}, held-out ${cell(best.held)}.`);
    lines.push(`Change vs baseline (better is positive): dev ${fmt(st.gain_dev)}, held-out ${fmt(st.gain_held)}.`, '');
  }
  lines.push(`Tries: ${st.tries} (kept ${st.kept}, discarded ${st.discarded}, overfit ${st.overfit}, abandoned ${st.abandoned}). Stop rule: ${stopCheck(s).line}.`, '');
  lines.push('| Try | Change | Dev | Held-out | Gain | Margin | Verdict |', '|---|---|---|---|---|---|---|');
  for (const t of s.tries) {
    const d = t.decision || {};
    lines.push(`| ${t.id} | ${t.id === 0 ? 'baseline' : t.change}${t.simplify ? ' (simplify)' : ''} | ${cell(t.dev)} | ${cell(t.held)} | ${fmt(d.dev?.gain)} | ${fmt(d.dev?.margin)} | ${t.status}${t.reason ? `: ${t.reason}` : ''} |`);
  }
  return lines.join('\n') + '\n';
}

// ================================================================ verb

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (!SUBS.includes(sub)) throw invalid(`unknown subcommand "${clip(sub ?? '', 40)}": ${SUBS.join(', ')}`);
  const file = path.resolve(io.cwd, flags.state || DEFAULT_STATE);
  const now = () => new Date().toISOString();

  if (sub === 'status') return status(await load(file), file);
  if (sub === 'report') return { raw: report(await load(file)) };
  if (sub === 'stop') { const r = stopCheck(await load(file)); return { ...r, exit: r.stop ? 2 : 0 }; }

  let values = null;
  if (sub === 'sample') {
    if (!['dev', 'held'].includes(flags.set)) throw invalid('--set must be dev or held');
    if ((flags.values === undefined) === (flags['metric-file'] === undefined)) throw invalid('give one of --values or --metric-file');
  }
  if (sub === 'start' && !clip(flags.change)) throw invalid('--change <text> is required');
  if (sub === 'abandon' && !clip(flags.reason)) throw invalid('--reason <text> is required');
  const commit = flags.commit === undefined ? undefined : (/^[0-9a-f]{4,64}$/i.test(flags.commit) ? flags.commit : (() => { throw invalid('--commit must be a git sha'); })());

  return withStateLock(file, async () => {
    if (sub === 'init') {
      const existing = await readJsonState(file, { fallback: null });
      if (existing !== null) throw refuse(`${file} already holds a hill climb; pass another --state or remove it`);
      const s = { version: 1, created: now(), goal: flags.goal ? clip(flags.goal, 500) : null, config: config(flags), best: null,
        tries: [{ id: 0, change: 'baseline', status: 'open', started: now(), ...(commit ? { commit } : {}), dev: [], held: [] }] };
      await writeJsonAtomic(file, s);
      return { ...status(s, file), next: `measure the baseline: sample --set dev and --set held, ${s.config.min_samples}+ runs each, then decide` };
    }
    const s = await load(file);
    const open = openTry(s);
    if (sub === 'start') {
      if (open) throw refuse(`try ${open.id} is still open: decide or abandon it first (one change at a time)`);
      const best = bestTry(s);
      if (!best) throw refuse('no baseline yet: measure and decide try 0 first');
      const t = { id: Math.max(...s.tries.map((x) => x.id)) + 1, change: clip(flags.change), status: 'open', started: now(), simplify: !!flags.simplify, dev: [], held: [] };
      s.tries.push(t);
      await writeJsonAtomic(file, s);
      return { try: t.id, from_best: best.id, from_commit: best.commit || null, next: `make the one change, then sample --set dev (${s.config.min_samples}+ runs)` };
    }
    if (!open) throw refuse('no try is open: start one first');
    if (sub === 'sample') {
      if (flags.values !== undefined) values = parseValues(flags.values);
      else {
        let text;
        try { text = await fs.readFile(path.resolve(io.cwd, flags['metric-file']), 'utf-8'); } catch (e) { throw invalid(`cannot read --metric-file: ${e.code || e.message}`); }
        values = valuesFromOutput(text, s.config.metric);
      }
      if (open[flags.set].length + values.length > 10 * s.config.max_samples) throw invalid(`too many samples on one try (more than ${10 * s.config.max_samples})`);
      open[flags.set].push(...values);
      await writeJsonAtomic(file, s);
      return { try: open.id, set: flags.set, added: values.length, [flags.set]: summary(open[flags.set]) };
    }
    if (sub === 'abandon') {
      if (open.id === 0) throw refuse('the baseline cannot be abandoned; fix the benchmark and sample again');
      Object.assign(open, { status: 'abandoned', reason: clip(flags.reason), closed: now() });
      await writeJsonAtomic(file, s);
      const best = bestTry(s);
      return { try: open.id, verdict: 'abandoned', revert_to: best.commit || null, stop: stopCheck(s) };
    }
    // decide
    const best = bestTry(s);
    const j = judge(open, best, s.config);
    if (j.verdict === 'need-samples') return { try: open.id, ...j, next: `sample --set ${j.set} (${j.need} more run${j.need === 1 ? '' : 's'}), then decide again` };
    if (commit) open.commit = commit;
    const status_ = { baseline: 'kept', keep: 'kept', discard: 'discarded', overfit: 'overfit' }[j.verdict];
    Object.assign(open, { status: status_, closed: now(), decision: { dev: j.dev || null, held: j.held || null }, ...(j.why ? { reason: j.why } : {}) });
    if (status_ === 'kept') s.best = open.id;
    await writeJsonAtomic(file, s);
    const nowBest = bestTry(s);
    return { try: open.id, verdict: j.verdict, ...(j.why ? { why: j.why } : {}), dev: { ...summary(open.dev), ...(j.dev || {}) }, held: { ...summary(open.held), ...(j.held || {}) },
      best: nowBest.id, revert_to: status_ === 'kept' ? null : (nowBest.commit || null), stop: stopCheck(s) };
  });
}
