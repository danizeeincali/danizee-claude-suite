/**
 * repeats — the project's list of findings that came back after a fix. A finding that comes back is a rule problem:
 * its next fix must change the rule or stored state underneath, never only the wording (`fix-rule check` enforces it).
 *
 *   repeats add --from triage|seen-twice|persona|rows --in <file> --session <id> [--include-pending] [--state <path>] [--md <path>]
 *   repeats check --key <key> [--state <path>]
 *   repeats fixed --key <key> --in <file> [--state <path>] [--md <path>]
 *   repeats tick --session <id> [--seen <file>] [--state <path>] [--md <path>]
 *   repeats list [--open] [--state <path>]
 *   repeats render [--state <path>] [--md <path>]
 *
 * SOURCES for `add` (the --in file is the named verb's own JSON output, or rows):
 *   triage      `triage visit` output: every `recurred` entry, and every `raise` entry with status `reopened` (fixed, then
 *               seen again). With --include-pending, a `raise` entry with status `pending` and occurrences of 2 or more
 *               counts too: in /w-marathon and /w-bug-hunt rows are agent-sourced and never decided, so a pending
 *               record seen in a second round is the repeat. Key `triage:<fingerprint>`.
 *   seen-twice  `marathon cli.js seen-twice` output: `[{category, reviews, count}]`. Key `category:<category>`.
 *   persona     `persona cli.js repeats` output: `{items:[{id, title, rounds_fixed}]}`. Key `persona:<id>`.
 *   rows        `{items:[{key, title, scope?, earlier_fix?:{commit?, rule?}}]}` written by hand or by a workflow.
 * A key already on the list gets one more `came_back` line, at most once per session; a cleared entry is opened again.
 *
 * LIFECYCLE  open → (fixed: a rule fix is recorded) open with rule_fix → (tick: absent in 2 later sessions) cleared.
 *   `tick --seen <file>` takes `{keys:[...]}`, the keys seen this session; an open entry with a rule fix that is not
 *   seen gets clean_runs+1 (once per session), and at 2 it is cleared. An entry that is seen gets clean_runs 0.
 *   `fixed --in` takes `{rule, test, commit?}`: the rule the fix changed and the test that holds it.
 *
 * FILES  state `.claude/kit/repeats.json` (default; a symbolic link on the way is refused, exit 2) and the readable
 *   list `REPEATS.md` at the working folder (the project root). Only the block between `<!-- repeats:start -->` and
 *   `<!-- repeats:end -->` is rewritten; anything the project wrote around it stays. A REPEATS.md without the markers
 *   gets the block appended. Titles are model- or tester-written text: they are written as data, never run.
 * Exit codes: 0 done, 1 invalid input or corrupt state, 2 refused (a symbolic link on the default path).
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';
import { withStateLock, readJsonState, writeJsonAtomic } from './state-lock.js';

export const verb = 'repeats';
export const usage = 'cli.js repeats add --from triage|seen-twice|persona|rows --in <file> --session <id> [--include-pending]  |  repeats check --key <k>  |  repeats fixed --key <k> --in <file>  |  repeats tick --session <id> [--seen <file>]  |  repeats list [--open]  |  repeats render   '
  + '(findings that came back after a fix; their next fix must change a rule, not wording; state default .claude/kit/repeats.json, list REPEATS.md at the project root; exit 0 done, 1 invalid input or corrupt state, 2 refused: a symbolic link on the default path)';

export const START = '<!-- repeats:start -->';
export const END = '<!-- repeats:end -->';
export const CLEAR_AFTER = 2;
const MAX_TITLE = 200;
const MAX_CAME_BACK = 20;
const SOURCES = ['triage', 'seen-twice', 'persona', 'rows'];
const invalid = (m) => new KitExit(m, 1);

function parseArgs(args) {
  const [sub, ...rest] = args;
  const flags = {};
  const BOOL = new Set(['include-pending', 'open']);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) throw invalid(`unexpected argument "${a}"`);
    const k = a.slice(2);
    if (BOOL.has(k)) { flags[k] = true; continue; }
    const v = rest[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`--${k} needs a value`);
    flags[k] = v; i++;
  }
  return { sub, flags };
}

const clip = (s, n = MAX_TITLE) => {
  const t = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const today = () => new Date().toISOString().slice(0, 10);

export function emptyState() { return { version: 1, entries: [] }; }

export function validateState(s, file) {
  if (!s || typeof s !== 'object' || Array.isArray(s) || s.version !== 1 || !Array.isArray(s.entries)) throw invalid(`${file} is not a repeats state (version 1 with entries)`);
  for (const e of s.entries) if (!e || typeof e.key !== 'string' || !e.key) throw invalid(`${file} has an entry with no key`);
  return s;
}

async function guardDefault(cwd, parts) {
  let cur = path.resolve(cwd);
  for (const part of parts) {
    cur = path.join(cur, part);
    let st;
    try { st = await fs.lstat(cur); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return; throw invalid(`cannot look at ${cur}: ${e.message}`); }
    if (st.isSymbolicLink()) throw new KitExit(`refusing the default repeats path: ${cur} is a symbolic link (pass --state or --md to choose a file on purpose)`, 2);
  }
}

export async function paths(cwd, flags) {
  if (!flags.state) await guardDefault(cwd, ['.claude', 'kit', 'repeats.json']);
  if (!flags.md) await guardDefault(cwd, ['REPEATS.md']);
  return {
    state: path.resolve(cwd, flags.state || path.join('.claude', 'kit', 'repeats.json')),
    md: path.resolve(cwd, flags.md || 'REPEATS.md'),
  };
}

export async function loadState(file) {
  return validateState(await readJsonState(file, { fallback: emptyState() }), file);
}

async function readInput(cwd, file) {
  if (!file) throw invalid('--in <file> is required');
  return readJsonState(path.resolve(cwd, file));
}

/** A source verb's output → `[{key, title, scope, earlier_fix}]`. Pure. */
export function itemsFrom(source, input, { includePending = false } = {}) {
  if (!SOURCES.includes(source)) throw invalid(`--from must be one of ${SOURCES.join(', ')}`);
  const out = [];
  if (source === 'triage') {
    if (!input || typeof input !== 'object' || !Array.isArray(input.raise) || !Array.isArray(input.recurred)) throw invalid('--from triage needs the output of triage visit (raise and recurred lists)');
    const take = (r, why) => out.push({ key: `triage:${r.fingerprint}`, title: clip(`${r.rule} on ${r.scope}`), scope: clip(r.scope), why, earlier_fix: r.issue ? { ref: clip(r.issue, 80) } : null });
    for (const r of input.recurred) if (r && r.fingerprint) take(r, 'recurred');
    for (const r of input.raise) {
      if (!r || !r.fingerprint) continue;
      if (r.status === 'reopened') take(r, 'reopened');
      else if (includePending && r.status === 'pending' && Number(r.occurrences) >= 2) take(r, 'seen again');
    }
  } else if (source === 'seen-twice') {
    if (!Array.isArray(input)) throw invalid('--from seen-twice needs the output of marathon seen-twice (a list)');
    for (const r of input) if (r && typeof r.category === 'string' && r.category) out.push({ key: `category:${r.category}`, title: clip(`review category ${r.category} seen in ${Array.isArray(r.reviews) ? r.reviews.length : 2} reviews`), scope: null, why: 'seen twice', earlier_fix: null });
  } else {
    const items = input && Array.isArray(input.items) ? input.items : null;
    if (!items) throw invalid(`--from ${source} needs {"items":[...]}`);
    for (const r of items) {
      if (!r || typeof r !== 'object') throw invalid('every item must be an object');
      const key = source === 'persona' ? (typeof r.id === 'string' && r.id ? `persona:${r.id}` : null) : (typeof r.key === 'string' && r.key.trim() ? r.key.trim() : null);
      if (!key) throw invalid(source === 'persona' ? 'every persona item needs an id' : 'every row needs a key');
      if (typeof r.title !== 'string' || !r.title.trim()) throw invalid(`item ${key} needs a title`);
      const ef = r.earlier_fix && typeof r.earlier_fix === 'object' ? { ...(r.earlier_fix.commit ? { commit: clip(r.earlier_fix.commit, 64) } : {}), ...(r.earlier_fix.rule ? { rule: clip(r.earlier_fix.rule) } : {}) } : null;
      const rounds = Array.isArray(r.rounds_fixed) ? r.rounds_fixed.filter(Number.isInteger) : null;
      out.push({ key, title: clip(r.title), scope: r.scope ? clip(r.scope) : null, why: source === 'persona' ? `marked fix in round ${rounds && rounds.length ? rounds.join(', ') : '?'}, seen again` : 'came back', earlier_fix: ef && Object.keys(ef).length ? ef : null });
    }
  }
  return out;
}

/** Add items to the state (mutates). Returns `{added, came_back, reopened, unchanged}` key lists. */
export function addItems(state, items, session, date = today()) {
  const res = { added: [], came_back: [], reopened: [], unchanged: [] };
  for (const it of items) {
    let e = state.entries.find((x) => x.key === it.key);
    if (!e) {
      e = { key: it.key, title: it.title, scope: it.scope ?? null, status: 'open', first_listed: date, earlier_fix: it.earlier_fix ?? null, rule_fix: null, clean_runs: 0, clean_sessions: [], came_back: [] };
      state.entries.push(e);
      res.added.push(it.key);
    } else if (e.came_back.some((c) => c.session === session)) { res.unchanged.push(it.key); continue; }
    else if (e.status === 'cleared') { e.status = 'open'; e.rule_fix = null; res.reopened.push(it.key); }
    else res.came_back.push(it.key);
    if (it.earlier_fix && !e.earlier_fix) e.earlier_fix = it.earlier_fix;
    e.clean_runs = 0;
    e.came_back.push({ date, session, why: it.why || 'came back' });
    if (e.came_back.length > MAX_CAME_BACK) e.came_back.splice(0, e.came_back.length - MAX_CAME_BACK);
  }
  return res;
}

/** One session's absence/presence (mutates). Returns `{cleared, counted, reset}`. */
export function tick(state, session, seenKeys = []) {
  const seen = new Set(seenKeys);
  const res = { cleared: [], counted: [], reset: [] };
  for (const e of state.entries) {
    if (e.status !== 'open' || !e.rule_fix) continue;
    if (seen.has(e.key)) { if (e.clean_runs) res.reset.push(e.key); e.clean_runs = 0; e.clean_sessions = []; continue; }
    if (e.clean_sessions.includes(session)) continue;
    e.clean_sessions.push(session);
    e.clean_runs++;
    res.counted.push(e.key);
    if (e.clean_runs >= CLEAR_AFTER) { e.status = 'cleared'; e.cleared_on = today(); res.cleared.push(e.key); }
  }
  return res;
}

const mdEscape = (s) => String(s).replace(/[\\`*_[\]<>|]/g, (c) => `\\${c}`);

/** The generated block of REPEATS.md. Pure. */
export function renderBlock(state) {
  const open = state.entries.filter((e) => e.status === 'open');
  const cleared = state.entries.filter((e) => e.status === 'cleared');
  const L = [START, '', '_Generated by `kit repeats`; edit outside these markers._', ''];
  L.push(`## Open (${open.length})`, '');
  if (!open.length) L.push('Nothing has come back after a fix.', '');
  else {
    L.push('| Finding | Key | Came back | Earlier fix | Rule fix |', '| --- | --- | --- | --- | --- |');
    for (const e of open) {
      const last = e.came_back[e.came_back.length - 1];
      const earlier = e.earlier_fix ? [e.earlier_fix.rule, e.earlier_fix.commit, e.earlier_fix.ref].filter(Boolean).map(mdEscape).join(' · ') : 'not recorded';
      const rf = e.rule_fix ? `${mdEscape(e.rule_fix.rule)} (test: ${mdEscape(e.rule_fix.test)}; clean runs ${e.clean_runs}/${CLEAR_AFTER})` : 'needed';
      L.push(`| ${mdEscape(e.title)} | \`${e.key.replace(/`/g, "'")}\` | ${e.came_back.length}× (last ${last ? last.date : '?'}) | ${earlier} | ${rf} |`);
    }
    L.push('');
  }
  if (cleared.length) {
    L.push(`## Cleared (${cleared.length})`, '');
    for (const e of cleared) L.push(`- ${mdEscape(e.title)}: rule held for ${CLEAR_AFTER} runs${e.rule_fix ? ` (${mdEscape(e.rule_fix.rule)})` : ''}, cleared ${e.cleared_on || '?'}`);
    L.push('');
  }
  L.push(END);
  return L.join('\n');
}

export const HEADER = '# Repeats\n\nFindings that came back after a fix. Each one is a rule problem: its next fix changes the rule or stored state underneath, with a test on that rule, never only the wording (`kit fix-rule check` refuses a wording-only fix of a listed finding).\n';

/** Put the block into an existing REPEATS.md text (or a new one). Pure. */
export function mergeMarkdown(existing, block) {
  if (existing == null || !existing.trim()) return `${HEADER}\n${block}\n`;
  const s = existing.indexOf(START);
  const e = existing.indexOf(END);
  if (s !== -1 && e > s) return existing.slice(0, s) + block + existing.slice(e + END.length);
  return `${existing.replace(/\s*$/, '')}\n\n${block}\n`;
}

async function writeMd(file, state) {
  let cur = null;
  try { cur = await fs.readFile(file, 'utf-8'); } catch (e) { if (e.code !== 'ENOENT') throw invalid(`cannot read ${file}: ${e.code || e.message}`); }
  const next = mergeMarkdown(cur, renderBlock(state));
  if (next === cur) return false;
  const tmp = `${file}.${process.pid}.tmp`;
  try { await fs.writeFile(tmp, next); await fs.rename(tmp, file); } catch (e) {
    await fs.rm(tmp, { force: true });
    throw invalid(`cannot write ${file}: ${e.code || e.message}`);
  }
  return true;
}

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  const cwd = io.cwd;
  if (!['add', 'check', 'fixed', 'tick', 'list', 'render'].includes(sub)) throw invalid(`unknown subcommand "${sub ?? ''}": add, check, fixed, tick, list or render`);
  const p = await paths(cwd, flags);

  if (sub === 'check' || sub === 'list') {
    const state = await loadState(p.state);
    if (sub === 'list') return { entries: flags.open ? state.entries.filter((e) => e.status === 'open') : state.entries };
    if (!flags.key) throw invalid('--key <key> is required');
    const e = state.entries.find((x) => x.key === flags.key) || null;
    return { key: flags.key, listed: !!(e && e.status === 'open'), entry: e };
  }

  let input = null;
  if (sub === 'add' || sub === 'fixed') input = await readInput(cwd, flags.in);
  if ((sub === 'add' || sub === 'tick') && !flags.session) throw invalid('--session <id> is required');
  let seen = [];
  if (sub === 'tick' && flags.seen) {
    const s = await readJsonState(path.resolve(cwd, flags.seen));
    if (!s || !Array.isArray(s.keys) || s.keys.some((k) => typeof k !== 'string')) throw invalid('--seen needs {"keys":["..."]}');
    seen = s.keys;
  }
  const items = sub === 'add' ? itemsFrom(flags.from, input, { includePending: !!flags['include-pending'] }) : null;
  if (sub === 'fixed') {
    if (!flags.key) throw invalid('--key <key> is required');
    if (!input || typeof input.rule !== 'string' || !input.rule.trim() || typeof input.test !== 'string' || !input.test.trim()) throw invalid('--in needs {"rule":"...","test":"<test file>"}');
  }

  return withStateLock(p.state, async () => {
    const state = await loadState(p.state);
    let result;
    if (sub === 'add') result = addItems(state, items, String(flags.session));
    else if (sub === 'tick') result = tick(state, String(flags.session), seen);
    else if (sub === 'fixed') {
      const e = state.entries.find((x) => x.key === flags.key);
      if (!e) throw invalid(`${flags.key} is not on the repeats list`);
      e.rule_fix = { rule: clip(input.rule), test: clip(input.test, 300), ...(input.commit ? { commit: clip(input.commit, 64) } : {}), date: today() };
      e.clean_runs = 0; e.clean_sessions = [];
      result = { key: e.key, rule_fix: e.rule_fix };
    } else result = {};
    if (sub !== 'render') await writeJsonAtomic(p.state, state);
    const wrote = await writeMd(p.md, state);
    return { ...result, open: state.entries.filter((e) => e.status === 'open').length, md: path.relative(cwd, p.md) || p.md, md_changed: wrote };
  });
}
