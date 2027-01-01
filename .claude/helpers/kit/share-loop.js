/**
 * share-loop — the ledger of a project's sharing loop: who shares, what they send, what the recipient sees, and how the
 * recipient becomes a user, as ordered steps with a count at each, so the weakest step is visible. /w-share-loop designs
 * the loop; this verb keeps the steps, refuses what must never be in them, and does the arithmetic.
 *
 *   share-loop init    --project <name> [--period <text>] [--state <file>]
 *   share-loop step    --key <slug> --part share|send|see|join --label <text> --count <n|unknown>
 *                      [--source <text>] [--choice user|automatic] [--after <key>] [--state <file>]
 *   share-loop remove  --key <slug> [--state <file>]
 *   share-loop status | check | report   [--state <file>]
 *
 * PARTS. Every loop has four parts, in this order, each with one or more steps:
 *   share  who shares (e.g. weekly active users → users who pressed Share)
 *   send   what they send (e.g. links sent, invites sent)
 *   see    what the recipient sees (e.g. links opened, landing page seen)
 *   join   how the recipient becomes a user (e.g. signed up, first real use)
 * `step` adds a step at the end (or right after --after) or updates the step with that key in place.
 *
 * RULES (`step` refuses them with exit 1, so they never land in the file; `check` re-reads a hand-edited file):
 *   - Counts only. No personal details in any text: e-mail addresses, phone numbers, @handles, IP addresses and
 *     addresses carrying a person (?email=, ?user=, ?ref=<id> and the like) are refused. A count is a whole number ≥ 0.
 *   - Unknown is not zero. `--count unknown` stores null and shows "unknown"; a rate next to an unknown is unknown.
 *     A 0 needs a --source (where it was measured); `check` flags a 0 with no source.
 *   - Sharing is the user's own choice. A share or send step with --choice automatic is refused (no auto-posting, no
 *     contact-book blasts, no invites sent on the user's behalf). The default is user.
 *
 * REPORT. Each step's rate is its count over the previous step's count (unknown if either is unknown or the previous is
 * 0; a 0 with no source counts as unknown). The weakest step is the lowest known rate after the first step; when any rate is unknown it is "the weakest known
 * step" and the unknown steps are listed as "measure first". New users per sharer = the last join count over the last
 * share count; above 1 the loop grows on its own.
 *
 * STATE `share-loop/loop.json` by default (version 1), project-owned: commit it. `report` prints markdown (raw);
 * `check` prints JSON with `issues` and exits 2 when there are any. Exit codes: 0 done, 1 invalid input or broken
 * state, 2 refused (already exists, unknown key) or check found issues.
 */
import path from 'path';
import { KitExit } from './kit-exit.js';
import { withStateLock, readJsonState, writeJsonAtomic } from './state-lock.js';

export const verb = 'share-loop';
export const usage = 'cli.js share-loop init --project <name> [--period <text>] '
  + '| step --key <slug> --part share|send|see|join --label <text> --count <n|unknown> [--source <text>] [--choice user|automatic] [--after <key>] '
  + '| remove --key <slug> | status | check | report   [--state <file>] '
  + '(a sharing loop as ordered steps with a count at each: counts only, no personal details, unknown is not zero, sharing is always the user\'s choice; '
  + 'report shows each step\'s rate and the weakest step; state default share-loop/loop.json; exit 0 done, 1 invalid input or broken state, 2 refused or check found issues)';

export const DEFAULT_STATE = path.join('share-loop', 'loop.json');
export const PARTS = ['share', 'send', 'see', 'join'];
const PART_TITLE = { share: 'Who shares', send: 'What they send', see: 'What the recipient sees', join: 'How the recipient becomes a user' };
const MAX_TEXT = 200;
const MAX_STEPS = 40;
const SUBS = ['init', 'step', 'remove', 'status', 'check', 'report'];
const invalid = (m) => new KitExit(m, 1);
const refuse = (m) => new KitExit(m, 2);
const clip = (s, n = MAX_TEXT) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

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
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`--${k} needs a value`);
    flags[k] = v; i++;
  }
  return { sub, flags };
}

// ================================================================ rules (pure)

const PERSONAL = [
  ['an e-mail address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/],
  ['a phone number', /(?:\+\d[\d\s().-]{6,}\d|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})/],
  ['an IP address', /\b(?:\d{1,3}\.){3}\d{1,3}\b/],
  ['an @handle', /(?:^|[\s(])@[A-Za-z0-9_]{2,}/],
  ['an address that names a person', /[?&](?:e-?mail|user(?:name|_?id)?|uid|name|phone|ref|invite(?:r|d_by)?|from)=[^&\s]+/i],
];

/** The first kind of personal detail found in `text`, or null. Pure. */
export function personalDetail(text) {
  const t = String(text ?? '');
  for (const [kind, re] of PERSONAL) if (re.test(t)) return kind;
  return null;
}

/** A count: a whole number ≥ 0, or null for "unknown". Throws on anything else (an empty count is not zero). */
export function parseCount(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'unknown' || s === '?') return null;
  if (!/^\d+$/.test(s.replace(/[,_]/g, ''))) throw invalid(`--count must be a whole number or "unknown" (got "${clip(v, 40)}"); if it has not been measured, it is unknown, not 0`);
  const n = Number(s.replace(/[,_]/g, ''));
  if (!Number.isSafeInteger(n)) throw invalid('--count is too large');
  return n;
}

/** Every problem with a loop, as { step, rule, text }. Pure. An empty list means the loop passes. */
export function checkLoop(s) {
  const issues = [];
  const steps = Array.isArray(s?.steps) ? s.steps : [];
  for (const [k, v] of [['project', s?.project], ['period', s?.period]]) {
    const p = personalDetail(v);
    if (p) issues.push({ step: null, rule: 'no-personal-details', text: `the ${k} holds ${p}` });
  }
  for (const part of PARTS) {
    if (!steps.some((x) => x.part === part)) issues.push({ step: null, rule: 'all-parts', text: `no "${part}" step: ${PART_TITLE[part].toLowerCase()} is missing` });
  }
  let lastPart = 0;
  for (const x of steps) {
    const at = PARTS.indexOf(x.part);
    if (at < 0) issues.push({ step: x.key, rule: 'all-parts', text: `part "${clip(x.part, 20)}" is not one of ${PARTS.join(', ')}` });
    else if (at < lastPart) issues.push({ step: x.key, rule: 'order', text: `a "${x.part}" step after a "${PARTS[lastPart]}" step: keep the parts in order share, send, see, join` });
    else lastPart = at;
    for (const f of ['key', 'label', 'source']) {
      const p = personalDetail(x[f]);
      if (p) issues.push({ step: x.key, rule: 'no-personal-details', text: `the ${f} holds ${p}` });
    }
    if (x.count !== null && !(Number.isSafeInteger(x.count) && x.count >= 0)) issues.push({ step: x.key, rule: 'counts-only', text: 'the count is not a whole number ≥ 0 or null (unknown)' });
    if (x.count === 0 && !x.source) issues.push({ step: x.key, rule: 'unknown-is-not-zero', text: 'count 0 with no source: if it was not measured, set it to unknown' });
    if ((x.part === 'share' || x.part === 'send') && x.choice !== 'user') issues.push({ step: x.key, rule: 'user-choice', text: 'sharing must be the user\'s own choice: no automatic sends, auto-posts or contact-book invites' });
  }
  return issues;
}

/** Rates, the weakest step and new users per sharer. Pure. */
export function analyse(s) {
  // a 0 with no source was never measured: it counts as unknown here, so it cannot pass for the weakest step
  const steps = (s.steps || []).map((x) => (x.count === 0 && !x.source ? { ...x, count: null, unsourced_zero: true } : x));
  const rows = steps.map((x, i) => {
    const prev = i > 0 ? steps[i - 1] : null;
    const rate = !prev || prev.count === null || x.count === null || prev.count === 0 ? null : x.count / prev.count;
    return { ...x, rate, first: i === 0 };
  });
  const rest = rows.filter((r) => !r.first);
  const known = rest.filter((r) => r.rate !== null);
  const unknown = rest.filter((r) => r.rate === null).map((r) => r.key);
  const weakest = known.length ? known.reduce((a, b) => (b.rate < a.rate ? b : a)) : null;
  const lastOf = (part) => [...steps].reverse().find((x) => x.part === part) || null;
  const sharers = lastOf('share');
  const joined = lastOf('join');
  const perSharer = sharers && joined && sharers.count && joined.count !== null ? joined.count / sharers.count : null;
  return { rows, weakest: weakest ? { key: weakest.key, label: weakest.label, rate: weakest.rate } : null, weakest_is_partial: unknown.length > 0, measure_first: unknown, new_users_per_sharer: perSharer };
}

const fmtCount = (n) => (n === null ? 'unknown' : n.toLocaleString('en-US'));
const fmtRate = (r) => (r === null ? 'unknown' : `${(r * 100).toFixed(r < 0.1 ? 1 : 0)}%`);

export function report(s) {
  const a = analyse(s);
  const issues = checkLoop(s);
  const L = [`# Sharing loop: ${clip(s.project)}`, ''];
  if (s.period) L.push(`Counts for: ${clip(s.period)}`, '');
  L.push('Counts only, no personal details. "unknown" means not measured yet, never zero. Every share is the user\'s own choice.', '');
  for (const part of PARTS) {
    const rows = a.rows.filter((r) => r.part === part);
    L.push(`## ${PART_TITLE[part]}`, '');
    if (!rows.length) { L.push('_No step yet._', ''); continue; }
    L.push('| Step | Count | From the step before | Source |', '|---|---:|---:|---|');
    for (const r of rows) L.push(`| ${clip(r.label)}${r.key === a.weakest?.key ? ' **(weakest)**' : ''} | ${r.unsourced_zero ? '0 with no source, read as unknown' : fmtCount(r.count)} | ${r.first ? 'start' : fmtRate(r.rate)} | ${r.source ? clip(r.source) : '—'} |`);
    L.push('');
  }
  L.push('## Verdict', '');
  if (!a.rows.length) L.push('No steps yet.');
  else if (!a.weakest) L.push('Weakest step: unknown (no step has a known rate yet).');
  else L.push(`${a.weakest_is_partial ? 'Weakest known step' : 'Weakest step'}: **${clip(a.weakest.label)}** at ${fmtRate(a.weakest.rate)} of the step before.`);
  if (a.measure_first.length) L.push('', `Measure first (rate unknown): ${a.measure_first.map((k) => a.rows.find((r) => r.key === k).label).map((t) => clip(t)).join('; ')}. Until these are counted, the weakest step may be one of them.`);
  L.push('', `New users per sharer: ${a.new_users_per_sharer === null ? 'unknown' : a.new_users_per_sharer.toFixed(2)}${a.new_users_per_sharer === null ? '' : (a.new_users_per_sharer >= 1 ? ' (at or above 1: each sharer brings at least one new user)' : ' (below 1: the loop adds users but does not grow on its own)')}.`);
  if (issues.length) L.push('', '## Check', '', ...issues.map((i) => `- ${i.step ? `\`${i.step}\`: ` : ''}${i.text} (${i.rule})`));
  return `${L.join('\n')}\n`;
}

// ================================================================ state

async function load(file) {
  const s = await readJsonState(file);
  if (!s || s.version !== 1 || !Array.isArray(s.steps)) throw invalid(`${file} is not a share-loop file (version 1)`);
  return s;
}

function status(s, file) {
  const a = analyse(s);
  return { state: file, project: s.project, period: s.period || null, steps: a.rows.map(({ key, part, label, count, rate, choice }) => ({ key, part, label, count, rate, choice })),
    weakest: a.weakest, weakest_is_partial: a.weakest_is_partial, measure_first: a.measure_first, new_users_per_sharer: a.new_users_per_sharer, issues: checkLoop(s).length };
}

function cleanText(name, v, { required = false, max = MAX_TEXT } = {}) {
  const t = clip(v, max);
  if (required && !t) throw invalid(`--${name} <text> is required`);
  const p = personalDetail(t);
  if (p) throw invalid(`--${name} holds ${p}: a sharing loop keeps counts only, never who`);
  return t || null;
}

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (!SUBS.includes(sub)) throw invalid(`unknown subcommand "${clip(sub ?? '', 40)}": ${SUBS.join(', ')}`);
  const file = path.resolve(io.cwd, flags.state || DEFAULT_STATE);
  const now = () => new Date().toISOString();

  if (sub === 'status') return status(await load(file), file);
  if (sub === 'report') return { raw: report(await load(file)) };
  if (sub === 'check') { const s = await load(file); const issues = checkLoop(s); return { ok: !issues.length, issues, exit: issues.length ? 2 : 0 }; }

  let step = null;
  if (sub === 'init') {
    var project = cleanText('project', flags.project, { required: true });
    var period = cleanText('period', flags.period);
  }
  if (sub === 'step') {
    const key = String(flags.key ?? '');
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(key)) throw invalid('--key must be a short slug (a-z, 0-9, -)');
    if (!PARTS.includes(flags.part)) throw invalid(`--part must be one of ${PARTS.join(', ')}`);
    const choice = flags.choice ?? 'user';
    if (!['user', 'automatic'].includes(choice)) throw invalid('--choice must be user or automatic');
    if (choice === 'automatic' && (flags.part === 'share' || flags.part === 'send')) throw invalid('a share or send step must be the user\'s own choice: no automatic sends, auto-posts or contact-book invites');
    if (flags.count === undefined) throw invalid('--count <n|unknown> is required; if it has not been measured, pass unknown');
    step = { key, part: flags.part, label: cleanText('label', flags.label, { required: true }), count: parseCount(flags.count), source: cleanText('source', flags.source), choice };
  }
  if (sub === 'remove' && !flags.key) throw invalid('--key <slug> is required');

  return withStateLock(file, async () => {
    if (sub === 'init') {
      const existing = await readJsonState(file, { fallback: null });
      if (existing !== null) throw refuse(`${file} already holds a sharing loop; pass another --state or remove it`);
      const s = { version: 1, created: now(), project, period, steps: [] };
      await writeJsonAtomic(file, s);
      return { ...status(s, file), next: 'add steps in order: share (who shares), send (what they send), see (what the recipient sees), join (how they become a user)' };
    }
    const s = await load(file);
    if (sub === 'remove') {
      const i = s.steps.findIndex((x) => x.key === flags.key);
      if (i < 0) throw refuse(`no step "${clip(flags.key, 40)}"`);
      s.steps.splice(i, 1);
      await writeJsonAtomic(file, s);
      return status(s, file);
    }
    // step: update in place, or insert
    const at = s.steps.findIndex((x) => x.key === step.key);
    if (at >= 0) { s.steps[at] = { ...s.steps[at], ...step, updated: now() }; }
    else {
      if (s.steps.length >= MAX_STEPS) throw refuse(`at most ${MAX_STEPS} steps`);
      let pos = s.steps.length;
      if (flags.after !== undefined) {
        const j = s.steps.findIndex((x) => x.key === flags.after);
        if (j < 0) throw refuse(`no step "${clip(flags.after, 40)}" to put it after`);
        pos = j + 1;
      }
      s.steps.splice(pos, 0, { ...step, added: now() });
    }
    await writeJsonAtomic(file, s);
    return status(s, file);
  });
}
