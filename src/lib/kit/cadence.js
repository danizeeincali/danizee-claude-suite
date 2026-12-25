/**
 * cadence — "start often, slow down only when the signal stops changing", as one shared state machine for any loop.
 *
 *   cadence init   --name <loop> [--steps 1h,1d,2d,7d] [--quiet 3] [--state <path>]
 *   cadence due    --name <loop> [--now <iso>] [--state <path>]
 *   cadence record --name <loop> (--signal <text> | --signal-file <file> | --changed | --same) [--note <text>] [--now <iso>] [--state <path>]
 *   cadence failed --name <loop> [--note <text>] [--now <iso>] [--state <path>]
 *   cadence reset  --name <loop> [--hold <duration>] [--reason <text>] [--now <iso>] [--state <path>]
 *   cadence status [--name <loop>] [--now <iso>] [--state <path>]
 *
 * HOW A LOOP USES IT  Schedule the task once at the fastest step (hourly for 1h, daily for 1d) and never reschedule it.
 *   Each run starts with `cadence due`: exit 3 means "not due yet", so the run ends quietly. When it is due, the run does
 *   its work, then calls `cadence record` with the signal it saw (a summary line, the counts it read, a file it wrote).
 *   The signal is fingerprinted (sha256); the text itself is not stored.
 *     changed  (fingerprint differs from the last one, or --changed)  back to the fastest step, quiet count 0
 *     same     (fingerprint equal, or --same)                         quiet count +1; at --quiet it steps one slower, count 0
 *   The first record has nothing to compare with, so it counts as changed. `failed` records a run that read nothing
 *   (a tool down, a partial read): it does not count as quiet or changed, and the loop stays due at the same step.
 *   `reset --hold 7d` is for an event that makes the signal likely to move (a release, a deploy): back to the fastest step
 *   and no stepping slower before the hold ends ("hourly for seven days after a release").
 *
 * DEFAULTS  steps 1h,1d,2d,7d; quiet 3 (three runs in a row with the same signal before slowing down). Durations are
 *   <n>m, <n>h, <n>d or <n>w, at least 1m, in ascending order.
 *
 * FILES  state `.claude/kit/cadence.json` (default; a symbolic link on the way is refused, exit 2), one entry per loop.
 *   Writes hold the shared state lock. Notes are data written by a run, never run.
 *
 * Exit codes: 0 done (for `due`: due now), 1 invalid input or corrupt state, 2 refused (a symbolic link on the default
 *   path), 3 not due yet (`due` only; `next_at` says when).
 */
import fs from 'fs/promises';
import path from 'path';
import { createHash } from 'crypto';
import { KitExit } from './kit-exit.js';
import { withStateLock, readJsonState, writeJsonAtomic } from './state-lock.js';

export const verb = 'cadence';
export const usage = 'cli.js cadence init --name <loop> [--steps 1h,1d,2d,7d] [--quiet 3]  |  cadence due --name <loop>  |  cadence record --name <loop> (--signal <text> | --signal-file <f> | --changed | --same) [--note <t>]  |  cadence failed --name <loop>  |  cadence reset --name <loop> [--hold <dur>] [--reason <t>]  |  cadence status [--name <loop>]   '
  + '(start often, slow down only when the signal stops changing; all take [--now <iso>] [--state <path>]; state default .claude/kit/cadence.json; exit 0 done or due, 1 invalid input or corrupt state, 2 refused: a symbolic link on the default path, 3 not due yet)';

export const DEFAULT_STEPS = Object.freeze(['1h', '1d', '2d', '7d']);
export const DEFAULT_QUIET = 3;
export const DEFAULT_STATE = path.join('.claude', 'kit', 'cadence.json');
const MAX_NOTE = 300;
const MAX_HISTORY = 20;
const NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const UNIT_MS = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };
const invalid = (m) => new KitExit(m, 1);

/** "90m" → 5400000. Throws on anything else. */
export function parseDuration(s) {
  const m = /^([1-9][0-9]{0,4})([mhdw])$/.exec(String(s).trim());
  if (!m) throw invalid(`"${s}" is not a duration (use <n>m, <n>h, <n>d or <n>w, such as 90m or 2d)`);
  return Number(m[1]) * UNIT_MS[m[2]];
}

export function parseSteps(s) {
  const steps = String(s).split(',').map(x => x.trim()).filter(Boolean);
  if (!steps.length) throw invalid('--steps needs at least one duration');
  if (steps.length > 12) throw invalid('--steps takes at most 12 durations');
  const ms = steps.map(parseDuration);
  for (let i = 1; i < ms.length; i++) if (!(ms[i] > ms[i - 1])) throw invalid(`--steps must go from fastest to slowest: ${steps[i]} is not slower than ${steps[i - 1]}`);
  return steps;
}

export const fingerprint = (text) => createHash('sha256').update(String(text), 'utf8').digest('hex').slice(0, 16);
const iso = (ms) => new Date(ms).toISOString();
const clip = (t) => (t == null ? undefined : String(t).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_NOTE));

export function emptyState() { return { version: 1, loops: {} }; }

export function newLoop(steps = DEFAULT_STEPS, quiet = DEFAULT_QUIET) {
  return { steps: [...steps], quiet, step: 0, unchanged: 0, last_signal: null, last_run: null, next_at: null, hold_until: null, failures: 0, history: [] };
}

function validateState(s, file) {
  if (!s || typeof s !== 'object' || s.version !== 1 || !s.loops || typeof s.loops !== 'object' || Array.isArray(s.loops)) {
    throw invalid(`${file} is not a cadence state file (expected {version:1, loops:{}})`);
  }
  for (const [name, l] of Object.entries(s.loops)) {
    if (!l || !Array.isArray(l.steps) || !l.steps.length || !Number.isInteger(l.step) || l.step < 0 || l.step >= l.steps.length || !Number.isInteger(l.quiet) || l.quiet < 1) {
      throw invalid(`${file}: loop "${name}" is corrupt (fix or remove it)`);
    }
    l.steps.forEach(parseDuration);
  }
  return s;
}

function pushHistory(loop, entry) {
  loop.history.push(entry);
  if (loop.history.length > MAX_HISTORY) loop.history.splice(0, loop.history.length - MAX_HISTORY);
}

/** Is the loop due at `now` (ms)? A loop that never ran, or whose next_at has passed, is due. */
export function isDue(loop, now) {
  if (!loop.next_at) return true;
  return Date.parse(loop.next_at) <= now;
}

/** Apply one run's outcome. `changed` is true, false, or decided from `sig` against the last fingerprint. Pure. */
export function applyRecord(loop, { sig, changed, now, note }) {
  const l = structuredClone(loop);
  const was = l.steps[l.step];
  let didChange = changed;
  if (didChange === undefined) didChange = l.last_signal === null || sig !== l.last_signal;
  if (sig !== undefined) l.last_signal = sig;
  let event;
  if (didChange) {
    l.step = 0; l.unchanged = 0; event = was === l.steps[0] ? 'changed' : 'changed-back-to-fastest';
  } else {
    l.unchanged += 1;
    event = 'same';
    const held = l.hold_until && Date.parse(l.hold_until) > now;
    if (l.unchanged >= l.quiet) {
      if (held) { l.unchanged = l.quiet; event = 'same-held'; }
      else if (l.step < l.steps.length - 1) { l.step += 1; l.unchanged = 0; event = 'slowed'; }
      else { l.unchanged = l.quiet; event = 'same-at-slowest'; }
    }
  }
  l.failures = 0;
  l.last_run = iso(now);
  l.next_at = iso(now + parseDuration(l.steps[l.step]));
  pushHistory(l, { at: l.last_run, event, every: l.steps[l.step], ...(note ? { note } : {}) });
  return { loop: l, event, from: was, to: l.steps[l.step] };
}

export function applyFailed(loop, { now, note }) {
  const l = structuredClone(loop);
  l.failures += 1;
  // stay due: retry at the next fastest-step tick, without touching the quiet count or the step
  l.next_at = iso(now + parseDuration(l.steps[0]));
  pushHistory(l, { at: iso(now), event: 'failed', every: l.steps[l.step], ...(note ? { note } : {}) });
  return { loop: l, event: 'failed' };
}

export function applyReset(loop, { now, hold, reason }) {
  const l = structuredClone(loop);
  l.step = 0; l.unchanged = 0;
  l.hold_until = hold ? iso(now + parseDuration(hold)) : null;
  l.next_at = iso(now); // due right away
  pushHistory(l, { at: iso(now), event: 'reset', every: l.steps[0], ...(reason ? { note: reason } : {}), ...(l.hold_until ? { hold_until: l.hold_until } : {}) });
  return { loop: l, event: 'reset' };
}

function view(name, l, now) {
  return {
    name, every: l.steps[l.step], step: l.step, steps: l.steps, quiet: l.quiet, unchanged: l.unchanged,
    due: isDue(l, now), next_at: l.next_at, last_run: l.last_run, hold_until: l.hold_until, failures: l.failures,
    schedule_at: l.steps[0], recent: l.history.slice(-5)
  };
}

function parseArgs(args) {
  const [sub, ...rest] = args;
  const flags = {};
  const BOOL = new Set(['changed', 'same']);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) throw invalid(`unexpected argument "${a}"`);
    const k = a.slice(2);
    if (BOOL.has(k)) { flags[k] = true; continue; }
    const v = rest[i + 1];
    if (v === undefined || (v.startsWith('--') && k !== 'signal' && k !== 'note' && k !== 'reason')) throw invalid(`--${k} needs a value`);
    flags[k] = v; i++;
  }
  return { sub, flags };
}

async function refuseLinkedDefault(cwd, rel) {
  let cur = path.resolve(cwd);
  for (const part of rel.split(path.sep)) {
    cur = path.join(cur, part);
    let st;
    try { st = await fs.lstat(cur); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return; throw invalid(`cannot look at ${cur}: ${e.message}`); }
    if (st.isSymbolicLink()) throw new KitExit(`refusing the default cadence path: ${cur} is a symbolic link (pass --state to choose a file on purpose)`, 2);
  }
}

function nowOf(flags) {
  if (flags.now === undefined) return Date.now();
  const t = Date.parse(flags.now);
  if (!Number.isFinite(t)) throw invalid(`--now "${flags.now}" is not a date`);
  return t;
}

function needName(flags) {
  if (!flags.name) throw invalid('--name <loop> is required');
  if (!NAME_RE.test(flags.name)) throw invalid(`--name "${flags.name}": use lower-case letters, digits, dot, dash or underscore, at most 64`);
  return flags.name;
}

export async function run(args, io = {}) {
  const cwd = io.cwd || process.cwd();
  const { sub, flags } = parseArgs(args);
  const SUBS = ['init', 'due', 'record', 'failed', 'reset', 'status'];
  if (!SUBS.includes(sub)) throw invalid(`cadence needs one of: ${SUBS.join(', ')}`);
  let file;
  if (flags.state) file = path.resolve(cwd, flags.state);
  else { await refuseLinkedDefault(cwd, DEFAULT_STATE); file = path.resolve(cwd, DEFAULT_STATE); }
  const now = nowOf(flags);
  const load = async () => validateState(await readJsonState(file, { fallback: emptyState() }), file);
  const getLoop = (s, name) => {
    const l = s.loops[name];
    if (!l) throw invalid(`no loop "${name}" in ${file} (run cadence init --name ${name} first)`);
    return l;
  };

  if (sub === 'status') {
    const s = await load();
    if (flags.name) return view(needName(flags), getLoop(s, flags.name), now);
    return { state: file, loops: Object.entries(s.loops).map(([n, l]) => view(n, l, now)) };
  }
  if (sub === 'due') {
    const name = needName(flags);
    const s = await load();
    const v = view(name, getLoop(s, name), now);
    return { ...v, exit: v.due ? 0 : 3 };
  }

  const name = needName(flags);
  return withStateLock(file, async () => {
    const s = await load();
    if (sub === 'init') {
      const steps = flags.steps ? parseSteps(flags.steps) : [...DEFAULT_STEPS];
      const quiet = flags.quiet === undefined ? DEFAULT_QUIET : Number(flags.quiet);
      if (!Number.isInteger(quiet) || quiet < 1 || quiet > 50) throw invalid('--quiet must be a whole number from 1 to 50');
      if (s.loops[name]) {
        const l = s.loops[name];
        const same = JSON.stringify(l.steps) === JSON.stringify(steps) && l.quiet === quiet;
        return { ...view(name, l, now), created: false, note: same ? 'already set up' : 'already set up with other settings; left as it is (remove the entry to change them)' };
      }
      s.loops[name] = newLoop(steps, quiet);
      await writeJsonAtomic(file, s);
      return { ...view(name, s.loops[name], now), created: true };
    }
    const loop = getLoop(s, name);
    let out;
    if (sub === 'record') {
      const picks = ['signal', 'signal-file', 'changed', 'same'].filter(k => flags[k] !== undefined);
      if (picks.length !== 1) throw invalid('record takes exactly one of --signal, --signal-file, --changed, --same');
      let sig; let changed;
      if (flags.changed) changed = true;
      else if (flags.same) changed = false;
      else if (flags.signal !== undefined) sig = fingerprint(flags.signal);
      else {
        let buf;
        try { buf = await fs.readFile(path.resolve(cwd, flags['signal-file'])); } catch (e) { throw invalid(`cannot read --signal-file: ${e.code || e.message}`); }
        sig = fingerprint(buf.toString('utf8'));
      }
      out = applyRecord(loop, { sig, changed, now, note: clip(flags.note) });
    } else if (sub === 'failed') {
      out = applyFailed(loop, { now, note: clip(flags.note) });
    } else {
      if (flags.hold !== undefined) parseDuration(flags.hold);
      out = applyReset(loop, { now, hold: flags.hold, reason: clip(flags.reason) });
    }
    s.loops[name] = out.loop;
    await writeJsonAtomic(file, s);
    return { ...view(name, out.loop, now), event: out.event, ...(out.from ? { from: out.from } : {}) };
  });
}
