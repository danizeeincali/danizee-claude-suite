/**
 * prove — the ledger of a prove-it build: one shared core, then a list of items that each prove one limit of it.
 * Every item names ONE limit and ONE pass number a script can measure; it is worked one at a time, measured, walked by
 * simulated players, and closed with a verdict and a lesson. A change to the shared core reopens every earlier item for
 * a retest. The model builds and measures; this verb keeps the counts, so no item is kept on a guess.
 *
 *   prove init         --items <items.json> [--state <file>]
 *   prove expectations --out <expectations.json> [--window <text>] [--state <file>]
 *   prove next | status | check | report                                   [--state <file>]
 *   prove start        --item <id> [--state <file>]
 *   prove measure      --item <id> (--value <number|true|false> | --metric-file <file>) --source <text> [--state <file>]
 *   prove walks        --item <id> --tried <n> --reached <n> [--state <file>]
 *   prove verdict      --item <id> --verdict keep|fix|drop|main-app [--lesson-file <file>] [--tokens <n>] [--state <file>]
 *   prove core-changed --reason <text> [--state <file>]
 *
 * ITEMS FILE (written with the Write tool at kickoff, never in a shell argument):
 *   { "core": "one shared engine in the App Clip",
 *     "items": [ { "id": "snooze", "title": "Snooze (jump to the music)", "what": "hop over alarm clocks on the beat",
 *       "limit": "timing to the music",                                  // the ONE limit of the core this item proves
 *       "pass": { "metric": "drift_ms", "op": "at_most", "value": 20, "text": "music and picture 20 ms apart or less over 60 s" },
 *       "steps": ["opens the link", "first jump", "first checkpoint"],  // real use, as /w-marathon's expectations
 *       "success": "reaches the first checkpoint within five tries", "misses": ["sound off"], "never": "music and picture part" } ] }
 *   `op` is at_most | at_least (a number) or is (true/false). A pass number that is a feeling ("fun", "feels smooth") is
 *   refused: only what a script prints. An email, phone number or @handle anywhere is refused.
 *
 * FLOW. `start` opens one item (refused while another is open or a retest is pending). `measure` records the number a
 * script printed and whether it meets the pass number; `walks` records simulated-player walks as counts. `verdict`:
 *   keep      the latest measurement meets the pass number, walks are recorded, and a lesson is given.
 *   fix       not final: the item stays open for another attempt (attempt + 1). A kept item after fixes reports "fixed".
 *   drop      the item is given up; a lesson says why (a limit that cannot be met is a finding, not a failure).
 *   main-app  the limit cannot be met in this core; it is marked for the main app. Needs a measurement and a lesson.
 * `core-changed` (a fix to the shared core) marks every measured, closed item for a retest; `measure` on it clears the
 * retest when it still meets, or reopens the item when it does not.
 * `check` is the build gate: exit 2 with every failure until each item has a final verdict and a lesson, each kept item
 * meets its pass number with walks recorded, and no retest is pending.
 * `expectations` writes one real-use expectation per item (id `item.<id>`, counted per anonymous ID, reported as counts,
 * never a rate) into the run's expectations.json, keeping the entries that are not items, and runs the plan check on it.
 *
 * STATE `.claude/kit/prove.json` by default (version 1); /w-prove-it passes `--state .claude/marathon/<run-id>/prove.json`.
 * `report` prints markdown (raw); the rest print JSON.
 * Exit codes: 0 done, 1 invalid input or broken state, 2 refused (a rule says no) or `check` fails.
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';
import { withStateLock, readJsonState, writeJsonAtomic } from './state-lock.js';
import { checkExpectations } from './expectations.js';

export const verb = 'prove';
export const usage = 'cli.js prove init --items <items.json> | expectations --out <expectations.json> [--window <text>] | next | status | check | report '
  + '| start --item <id> | measure --item <id> (--value <n|true|false> | --metric-file <file>) --source <text> | walks --item <id> --tried <n> --reached <n> '
  + '| verdict --item <id> --verdict keep|fix|drop|main-app [--lesson-file <file>] [--tokens <n>] | core-changed --reason <text>   [--state <file>] '
  + '(one shared core, items that each prove one limit with one measured pass number, one at a time; keep needs the pass number met, walks and a lesson; '
  + 'a core change reopens earlier items for a retest; check exits 2 until every item is closed; state default .claude/kit/prove.json; exit 0 done, 1 invalid input or broken state, 2 refused or check fails)';

export const DEFAULT_STATE = path.join('.claude', 'kit', 'prove.json');
const SUBS = ['init', 'expectations', 'next', 'status', 'check', 'report', 'start', 'measure', 'walks', 'verdict', 'core-changed'];
const VERDICTS = ['keep', 'fix', 'drop', 'main-app'];
const FINAL = { keep: 'kept', drop: 'dropped', 'main-app': 'main-app' };
const OPS = ['at_most', 'at_least', 'is'];
const ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const METRIC = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/;
const PERSONAL = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{8,}\d|(^|\s)@[a-z0-9_]{2,}/i;
const FEELING = /\b(fun|funny|feels?|feeling|enjoy\w*|delight\w*|satisfying|satisfaction|nice|good|great|smooth(ly|ness)?|polished|love[sd]?|easy|intuitive|engaging|snappy|pleasant|beautiful|cool)\b/i;
const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'and', 'in', 'on', 'at', 'with', 'for']);
const DECIMAL = /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/;
const MAX_ITEMS = 100;
const MIN_LESSON = 20;
const MAX_LESSON = 2000;
const COUNT_TARGET = 'told as a count, such as 3 of 4 people; never a rate';
const DEFAULT_WINDOW = 'the first showing to a handful of people';

const invalid = (m) => new KitExit(m, 1);
const refuse = (m) => new KitExit(m, 2);
const clip = (s, n = 200) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const now = () => new Date().toISOString();

function parseArgs(args) {
  let sub;
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) {
      if (sub !== undefined) throw invalid(`unexpected argument "${clip(a, 40)}"`);
      sub = a; continue;
    }
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`${a} needs a value`);
    flags[a.slice(2)] = v; i++;
  }
  return { sub, flags };
}

async function readText(file, what) {
  try { return (await fs.readFile(file, 'utf-8')).replace(/^\uFEFF/, ''); } catch (e) { throw invalid(`cannot read ${what}: ${e.code || e.message}`); }
}

// ================================================================ items

/** Check an items file. Pure. Returns { items, failures }. */
export function checkItems(doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw invalid('the items file must be a JSON object');
  const failures = [];
  if (!clip(doc.core)) failures.push('core: say in a few words what the shared core is');
  if (!Array.isArray(doc.items)) throw invalid('"items" must be an array');
  if (!doc.items.length) failures.push('items is empty: name at least one item');
  if (doc.items.length > MAX_ITEMS) failures.push(`items: at most ${MAX_ITEMS}`);
  if (PERSONAL.test(JSON.stringify(doc))) failures.push('names a person (an email, phone number or @handle): use anonymous IDs only');
  const seen = new Set();
  const limits = new Map();
  doc.items.forEach((it, i) => {
    const at = it && typeof it.id === 'string' && it.id ? it.id : `#${i + 1}`;
    if (!it || typeof it !== 'object' || Array.isArray(it)) { failures.push(`${at}: must be an object`); return; }
    if (typeof it.id !== 'string' || !ID.test(it.id)) failures.push(`${at}: id must be 1-40 characters of a-z, 0-9, "-" or "_"`);
    else if (seen.has(it.id)) failures.push(`${at}: id is used twice`);
    seen.add(it.id);
    for (const k of ['title', 'limit', 'success']) if (!clip(it[k])) failures.push(`${at}: ${k} is missing`);
    const lim = limitKey(it.limit);
    if (lim) { if (limits.has(lim)) failures.push(`${at}: limit "${clip(it.limit, 60)}" is already proved by ${limits.get(lim)}: each item proves its own limit`); else limits.set(lim, at); }
    const p = it.pass;
    if (!p || typeof p !== 'object' || Array.isArray(p)) { failures.push(`${at}: pass is missing: { metric, op, value, text }`); }
    else {
      if (!METRIC.test(String(p.metric ?? ''))) failures.push(`${at}: pass.metric must be a name a script prints (letters, digits, "_", ".", "-")`);
      if (!OPS.includes(p.op)) failures.push(`${at}: pass.op must be ${OPS.join(', ')}`);
      else if (p.op === 'is' ? typeof p.value !== 'boolean' : !Number.isFinite(p.value)) failures.push(`${at}: pass.value must be ${p.op === 'is' ? 'true or false' : 'a number'}`);
      if (!clip(p.text)) failures.push(`${at}: pass.text is missing: the pass number in words`);
      if (isFeeling(p.metric, p.text)) failures.push(`${at}: the pass number is a feeling; give one a script measures (ms, MB, frames, of 1,000 rounds)`);
    }
    const steps = Array.isArray(it.steps) ? it.steps.filter((s) => clip(s)) : [];
    if (steps.length < 2) failures.push(`${at}: steps needs two or more, in order, as real use would go`);
    const misses = Array.isArray(it.misses) ? it.misses.filter((s) => clip(s)) : [];
    if (!misses.length) failures.push(`${at}: misses needs one or more reasons someone might not get there`);
    if (it.target !== undefined && !/\d/.test(String(it.target))) failures.push(`${at}: target (real use) needs a number, such as "3 of 4 people"`);
  });
  return { failures };
}

/** A pass number is a feeling when its metric name is a feeling word, or its words name one and carry no number. */
export function isFeeling(metric, text) {
  const words = String(metric ?? '').split(/[_.\-\s]+/).join(' ');
  if (FEELING.test(words)) return true;
  const t = String(text ?? '');
  return !/\d/.test(t) && FEELING.test(t);
}

const limitKey = (l) => clip(l).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w)).join(' ');

const meets = (pass, v) => (pass.op === 'is' ? v === pass.value : pass.op === 'at_most' ? v <= pass.value : v >= pass.value);

function parseValue(raw, pass) {
  if (pass.op === 'is') {
    if (raw === 'true' || raw === true) return true;
    if (raw === 'false' || raw === false) return false;
    throw invalid('--value must be true or false for this pass number');
  }
  const t = String(raw ?? '').trim();
  if (!DECIMAL.test(t) || !Number.isFinite(Number(t))) throw invalid('the value must be a plain decimal number');
  return Number(t);
}

/** The last `METRIC <metric>=<value>` line of a script's output. */
export function valueFromOutput(text, metric) {
  let last;
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*METRIC\s+([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(\S+)\s*$/);
    if (m && m[1] === metric) last = m[2];
  }
  if (last === undefined) throw invalid(`no "METRIC ${metric}=<value>" line in the file`);
  return last;
}

// ================================================================ state

function validate(s, file) {
  const ok = s && typeof s === 'object' && s.version === 1 && Array.isArray(s.items)
    && s.items.every((it) => it && typeof it.id === 'string' && it.pass && Array.isArray(it.measurements));
  if (!ok) throw invalid(`${file} is not a prove state (version 1 with items)`);
  return s;
}

async function load(file) {
  const s = await readJsonState(file, { fallback: null });
  if (s === null) throw invalid(`no prove ledger at ${file}: run prove init first`);
  return validate(s, file);
}

const find = (s, id) => {
  const it = s.items.find((x) => x.id === id);
  if (!it) throw invalid(`no item "${clip(id, 40)}": known ${s.items.map((x) => x.id).join(', ')}`);
  return it;
};
const last = (it) => (it.measurements.length ? it.measurements[it.measurements.length - 1] : null);
const openItem = (s) => s.items.find((x) => x.status === 'open') || null;
const epoch = (s) => s.core_changes.length;
const fixes = (it) => Math.max(0, it.attempts - 1 - (it.reopens || 0));
/** The latest measurement counts for a verdict only when it was taken on this attempt and on the core as it is now. */
const fresh = (s, it) => { const m = last(it); return m && m.attempt === it.attempts && (m.epoch ?? 0) === epoch(s) ? m : null; };
const freshWalks = (s, it) => (it.walks && it.walks.attempt === it.attempts && (it.walks.epoch ?? 0) === epoch(s) ? it.walks : null);
const retests = (s) => s.items.filter((x) => x.retest);
const closed = (it) => Object.values(FINAL).includes(it.status);

export function nextStep(s) {
  const r = retests(s);
  if (r.length) return { action: 'retest', item: r[0].id, line: `the core changed: measure ${r[0].id} again (${r.length} retest${r.length === 1 ? '' : 's'} pending)` };
  const o = openItem(s);
  if (o) return { action: 'continue', item: o.id, line: `${o.id} is open (attempt ${o.attempts}): build, measure, walk, then a verdict${fresh(s, o) ? '' : ' (measure it on the core as it is now)'}` };
  const ro = s.items.find((x) => x.status === 'reopen');
  if (ro) return { action: 'start', item: ro.id, line: `start ${ro.id} again: a core change broke it` };
  const q = s.items.find((x) => x.status === 'queued');
  if (q) return { action: 'start', item: q.id, line: `start ${q.id}: ${q.limit}` };
  return { action: 'done', item: null, line: 'every item has a final verdict: run check' };
}

export function gate(s) {
  const failures = [];
  for (const it of s.items) {
    if (it.retest) failures.push(`${it.id}: retest pending after a core change`);
    if (!closed(it)) { failures.push(`${it.id}: no final verdict (${it.status})`); continue; }
    if (!it.lesson) failures.push(`${it.id}: no lesson`);
    if (it.status === 'kept') {
      const m = last(it);
      if (!m || !m.met) failures.push(`${it.id}: kept but the latest measurement does not meet "${it.pass.text}"`);
      if (!it.walks) failures.push(`${it.id}: kept without walks`);
    }
  }
  return { ok: failures.length === 0, failures };
}

const itemView = (it) => {
  const m = last(it);
  return { id: it.id, title: it.title, limit: it.limit, pass: it.pass.text, status: it.status, attempts: it.attempts,
    measured: m ? m.value : null, met: m ? m.met : null, walks: it.walks, retest: !!it.retest, tokens: it.tokens ?? null, lesson: it.lesson ? clip(it.lesson, 120) : null };
};

function status(s, file) {
  const count = (st) => s.items.filter((x) => x.status === st).length;
  return { state: file, core: s.core, items: s.items.length, queued: count('queued'), open: count('open'), kept: count('kept'),
    fixed: s.items.filter((x) => x.status === 'kept' && fixes(x) > 0).length, reopen: count('reopen'), dropped: count('dropped'), main_app: count('main-app'),
    retests: retests(s).map((x) => x.id), core_changes: s.core_changes.length, tokens: s.items.reduce((a, x) => a + (x.tokens || 0), 0),
    next: nextStep(s), list: s.items.map(itemView) };
}

const shown = (v) => (v === null || v === undefined ? '–' : String(v));
const walksText = (w) => (w ? `${w.reached} of ${w.tried} reached` : '–');
const verdictText = (it) => {
  const n = fixes(it); const r = it.reopens || 0;
  const base = it.status === 'kept' && n ? `fixed (kept after ${n} fix${n > 1 ? 'es' : ''})` : it.status;
  return r ? `${base}, reopened ${r}× by core changes` : base;
};

export function report(s) {
  const st = status(s, null);
  const lines = [`# Prove-it: ${s.core}`, ''];
  lines.push(`Items: ${st.items} (kept ${st.kept - st.fixed}, fixed ${st.fixed}, dropped ${st.dropped}, main app ${st.main_app}, open ${st.open}, queued ${st.queued}). Core changes: ${st.core_changes}. Tokens recorded: ${st.tokens}.`, '');
  if (st.retests.length) lines.push(`Retests pending: ${st.retests.join(', ')}.`, '');
  lines.push('| # | Item | The one limit | Pass number | Measured | Walks | Verdict |', '|---|---|---|---|---|---|---|');
  s.items.forEach((it, i) => {
    const m = last(it);
    lines.push(`| ${i + 1} | ${clip(it.title, 80)} | ${clip(it.limit, 80)} | ${clip(it.pass.text, 100)} | ${m ? `${shown(m.value)} ${m.met ? 'meets' : 'misses'}` : '–'} | ${walksText(it.walks)} | ${verdictText(it)}${it.retest ? ' (retest)' : ''} |`);
  });
  const lessons = s.items.filter((it) => it.lesson);
  if (lessons.length) {
    lines.push('', '## Lessons', '');
    for (const it of lessons) lines.push(`- **${clip(it.title, 80)}** (${verdictText(it)}): ${clip(it.lesson, MAX_LESSON)}`);
  }
  return lines.join('\n') + '\n';
}

export function toExpectations(s, window) {
  return s.items.map((it) => ({ id: `item.${it.id}`, feature: it.title, steps: it.steps, success: it.success, target: it.target || COUNT_TARGET,
    window: window || DEFAULT_WINDOW, unit: 'anonymous_id', misses: it.misses, ...(it.never ? { never: it.never } : {}) }));
}

// ================================================================ verb

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (!SUBS.includes(sub)) throw invalid(`unknown subcommand "${clip(sub ?? '', 40)}": ${SUBS.join(', ')}`);
  const file = path.resolve(io.cwd, flags.state || DEFAULT_STATE);
  const needItem = ['start', 'measure', 'walks', 'verdict'];
  if (needItem.includes(sub) && !flags.item) throw invalid('--item <id> is required');
  if (sub === 'measure') {
    if ((flags.value === undefined) === (flags['metric-file'] === undefined)) throw invalid('give one of --value or --metric-file');
    if (!clip(flags.source)) throw invalid('--source <text> is required: the script or command that printed the number');
  }
  if (sub === 'verdict' && !VERDICTS.includes(flags.verdict)) throw invalid(`--verdict must be ${VERDICTS.join(', ')}`);
  if (sub === 'core-changed' && !clip(flags.reason)) throw invalid('--reason <text> is required');
  if (sub === 'expectations' && !flags.out) throw invalid('--out <expectations.json> is required');
  if (sub === 'init' && !flags.items) throw invalid('--items <items.json> is required');
  let lesson;
  if (sub === 'verdict' && flags['lesson-file']) {
    lesson = (await readText(path.resolve(io.cwd, flags['lesson-file']), '--lesson-file')).trim();
    if (lesson.length < MIN_LESSON) throw invalid(`the lesson needs ${MIN_LESSON} characters or more: what this item taught the core`);
    if (lesson.length > MAX_LESSON) throw invalid(`the lesson is longer than ${MAX_LESSON} characters: keep one entry an item`);
    if (PERSONAL.test(lesson)) throw refuse('the lesson names a person (an email, phone number or @handle)');
  }
  let tokens;
  if (flags.tokens !== undefined) {
    tokens = Number(flags.tokens);
    if (!Number.isInteger(tokens) || tokens < 0) throw invalid('--tokens must be a whole number, 0 or more');
  }
  let metricText;
  if (sub === 'measure' && flags['metric-file'] !== undefined) metricText = await readText(path.resolve(io.cwd, flags['metric-file']), '--metric-file');
  let itemsDoc;
  if (sub === 'init') {
    try { itemsDoc = JSON.parse(await readText(path.resolve(io.cwd, flags.items), '--items')); } catch (e) { if (e instanceof KitExit) throw e; throw invalid(`${flags.items} is not valid JSON`); }
  }

  return withStateLock(file, async () => {
    if (sub === 'init') {
      const existing = await readJsonState(file, { fallback: null });
      if (existing !== null) throw refuse(`${file} already holds a prove ledger; pass another --state or remove it`);
      const { failures } = checkItems(itemsDoc);
      if (failures.length) return { ok: false, failures, exit: 2 };
      const s = { version: 1, created: now(), core: clip(itemsDoc.core, 300), core_changes: [],
        items: itemsDoc.items.map((it) => ({ id: it.id, title: clip(it.title), what: clip(it.what), limit: clip(it.limit), pass: { metric: it.pass.metric, op: it.pass.op, value: it.pass.value, text: clip(it.pass.text) },
          steps: it.steps.map((x) => clip(x)).filter(Boolean), success: clip(it.success), ...(it.target !== undefined ? { target: clip(it.target) } : {}), misses: it.misses.map((x) => clip(x)).filter(Boolean), never: it.never ? clip(it.never) : null,
          status: 'queued', attempts: 0, reopens: 0, measurements: [], walks: null, lesson: null, tokens: null, retest: false })) };
      await writeJsonAtomic(file, s);
      return { ok: true, ...status(s, file) };
    }
    const s = await load(file);
    if (sub === 'status') return status(s, file);
    if (sub === 'next') return { ...nextStep(s), state: file };
    if (sub === 'report') return { raw: report(s) };
    if (sub === 'check') { const g = gate(s); return g.ok ? g : { ...g, exit: 2 }; }
    if (sub === 'expectations') {
      const out = path.resolve(io.cwd, flags.out);
      let doc = { expectations: [] };
      let existing = null;
      try { existing = await fs.readFile(out, 'utf-8'); } catch (e) { if (e.code !== 'ENOENT') throw invalid(`cannot read ${flags.out}: ${e.code || e.message}`); }
      if (existing !== null) {
        try { doc = JSON.parse(existing.replace(/^\uFEFF/, '')); } catch { throw invalid(`${flags.out} is not valid JSON`); }
        if (!doc || typeof doc !== 'object' || doc.none !== undefined) throw refuse(`${flags.out} says "none" or is not an expectations file: a prove-it run has items, so it has expectations`);
        if (!Array.isArray(doc.expectations)) throw invalid(`${flags.out}: "expectations" must be an array`);
      }
      const fromLedger = toExpectations(s, flags.window ? clip(flags.window) : null);
      const ours = new Set(fromLedger.map((e) => e.id));
      const byId = new Map(doc.expectations.filter((e) => e && ours.has(e.id)).map((e) => [e.id, e]));
      // every entry the ledger does not own stays; an item's own entry keeps what was added to it later (emitter, test, notes)
      const others = doc.expectations.filter((e) => !(e && (ours.has(e.id) || e.from === 'prove')));
      const kept = others.length;
      const next = { ...doc, expectations: [...others, ...fromLedger.map((e) => ({ ...(byId.get(e.id) || {}), ...e, from: 'prove' }))] };
      await writeJsonAtomic(out, next);
      const check = checkExpectations(next, { plan: true });
      return { out, items: s.items.length, others_kept: kept, check, ...(check.ok ? {} : { exit: 2 }) };
    }
    if (sub === 'core-changed') {
      const marked = s.items.filter((it) => closed(it) && it.status !== 'dropped' && it.measurements.length);
      for (const it of marked) it.retest = true;
      const ids = marked.map((it) => it.id);
      s.core_changes.push({ reason: clip(flags.reason), at: now(), retest: ids });
      await writeJsonAtomic(file, s);
      const o = openItem(s);
      return { retest: ids, ...(o ? { open_needs_measure: o.id } : {}), next: nextStep(s) };
    }
    const it = find(s, flags.item);
    if (sub === 'start') {
      const o = openItem(s);
      if (o && o.id !== it.id) throw refuse(`${o.id} is still open: give it a verdict first (one item at a time)`);
      if (retests(s).length) throw refuse(`the core changed: retest ${retests(s).map((x) => x.id).join(', ')} first`);
      if (it.status !== 'queued' && it.status !== 'reopen') throw refuse(`${it.id} is ${it.status}, not queued`);
      if (it.status === 'reopen') Object.assign(it, { status: 'open', attempts: it.attempts + 1, reopens: (it.reopens || 0) + 1, started: now() });
      else Object.assign(it, { status: 'open', attempts: 1, started: now() });
      await writeJsonAtomic(file, s);
      return { item: it.id, attempt: it.attempts, limit: it.limit, pass: it.pass.text, next: 'build it on the core, then measure, walk and give a verdict' };
    }
    if (sub === 'measure') {
      if (it.status !== 'open' && !it.retest) throw refuse(`${it.id} is ${it.status}: only the open item or an item waiting for a retest is measured`);
      const value = parseValue(metricText !== undefined ? valueFromOutput(metricText, it.pass.metric) : flags.value, it.pass);
      const met = meets(it.pass, value);
      const wasRetest = !!it.retest;
      it.measurements.push({ value, met, source: clip(flags.source), at: now(), attempt: it.attempts, epoch: epoch(s), ...(wasRetest ? { retest: true } : {}) });
      let outcome = met ? 'meets' : 'misses';
      if (wasRetest) {
        it.retest = false;
        // a main-app item missed its pass number on purpose: the retest only records where it stands now
        if (it.status === 'main-app') outcome = met ? 'meets now: the core change may bring it back from the main app (ask the owner)' : 'still misses (main app)';
        else if (!met) {
          if (openItem(s)) { it.status = 'reopen'; outcome = 'broken by the core change: reopened after the open item gets its verdict'; }
          else { Object.assign(it, { status: 'open', attempts: it.attempts + 1, reopens: (it.reopens || 0) + 1 }); outcome = 'reopened: the core change broke it'; }
        }
      }
      await writeJsonAtomic(file, s);
      return { item: it.id, value, met, pass: it.pass.text, outcome, next: nextStep(s) };
    }
    if (sub === 'walks') {
      if (it.status !== 'open') throw refuse(`${it.id} is ${it.status}: walks are recorded on the open item`);
      const tried = Number(flags.tried); const reached = Number(flags.reached);
      if (!Number.isInteger(tried) || tried < 1) throw invalid('--tried must be a whole number, 1 or more');
      if (!Number.isInteger(reached) || reached < 0 || reached > tried) throw invalid('--reached must be a whole number from 0 to --tried');
      it.walks = { tried, reached, attempt: it.attempts, epoch: epoch(s) };
      await writeJsonAtomic(file, s);
      return { item: it.id, walks: walksText(it.walks) };
    }
    // verdict
    if (it.status !== 'open') throw refuse(`${it.id} is ${it.status}: a verdict is given on the open item`);
    const v = flags.verdict;
    if (tokens !== undefined) it.tokens = (it.tokens || 0) + tokens;
    if (v === 'fix') {
      if (!it.measurements.length) throw refuse(`${it.id}: measure it before calling for a fix, so the fix has a number to beat`);
      it.attempts += 1;
      if (lesson) it.lesson = lesson;
      await writeJsonAtomic(file, s);
      return { item: it.id, verdict: 'fix', attempt: it.attempts, next: 'fix the rule behind the miss, then measure again' };
    }
    if (!lesson) throw refuse(`${it.id}: a ${v} verdict needs --lesson-file: what this item taught the core`);
    const m = fresh(s, it);
    if (v === 'keep') {
      if (!m) throw refuse(`${it.id}: nothing measured on this attempt and on the core as it is now: measure it again`);
      if (!m.met) throw refuse(`${it.id}: the latest measurement (${shown(m.value)}) does not meet "${it.pass.text}": fix, drop or mark for the main app`);
      if (!freshWalks(s, it)) throw refuse(`${it.id}: no walks on this attempt and on the core as it is now: run the simulated players again`);
    }
    if (v === 'main-app' && !last(it)) throw refuse(`${it.id}: measure it first, so the main app knows how far off it is`);
    Object.assign(it, { status: FINAL[v], lesson, closed: now() });
    await writeJsonAtomic(file, s);
    return { item: it.id, verdict: verdictText(it), tokens_total: s.items.reduce((a, x) => a + (x.tokens || 0), 0), next: nextStep(s) };
  });
}
