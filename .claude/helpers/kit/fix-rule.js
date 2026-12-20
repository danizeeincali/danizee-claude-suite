/**
 * fix-rule — check that a fix changes a rule, not only what the product says.
 *
 *   fix-rule check --in <record.json> [--diff <file>] [--later-expectation] [--record] [--state <repeats.json>] [--md <REPEATS.md>]
 *
 * RECORD (written with the Write tool, never in a shell argument):
 *   { "finding": { "key"?: "<repeats key>", "title": "..." },
 *     "kind": "rule" | "wording",
 *     "rule": "the rule or stored state the fix changes, as a sentence about the system",
 *     "rule_test": { "file": "test/....test.js", "name"?: "..." },
 *     "expectation": { "measure": "...", "target": "95%", "window": "7 days", "unit": "anonymous_id" } }
 * `kind: "wording"` is for a finding that is only about copy (a typo, a clearer label); it needs no rule, test or
 * expectation, and it is refused for a finding on the repeats list.
 *
 * CHECKS for `kind: "rule"` (each failure is listed; any failure refuses with exit 2):
 *   - `rule` is a sentence (10 characters or more) and is not about wording alone ("change the text/label/copy/message").
 *   - `rule_test.file` is named and, when --diff is given, is a file the diff adds or changes.
 *   - `expectation` has a measure, a target with a number, a window, and `unit` "anonymous_id": it is measured per
 *     anonymous ID, never per named person. An email address, a phone number or an @handle anywhere in it is refused.
 *     --later-expectation (for /w-hotfix) lets the expectation follow later; the rule and its test still may not.
 * WORDING ONLY: with --diff, a diff whose code changes are only inside string literals, JSX text or copy files
 *   (locales, i18n, translations, strings, copy, messages, .po, .md), apart from test files, is `wording_only`.
 *   A wording-only diff for a listed repeat is refused (exit 2) whatever `kind` says; otherwise it is a warning.
 * REPEATS: when `finding.key` is open on the repeats list (`kit repeats`), the fix must be a rule fix. With --record
 *   and a passing check, the rule and its test are written to that entry (`repeats fixed`).
 * Output `{ ok, kind, repeat, wording_only, failures, warnings }`. Exit 0 pass, 1 invalid input, 2 refused.
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';
import { parseDiff } from './lenses.js';
import { paths as repeatsPaths, loadState as loadRepeats, run as runRepeats } from './repeats.js';

export const verb = 'fix-rule';
export const usage = 'cli.js fix-rule check --in <record.json> [--diff <file>] [--later-expectation] [--record]   '
  + '(a fix names the rule it changes, a test on that rule and an expectation per anonymous ID; a wording-only fix of a finding on the repeats list is refused; exit 0 pass, 1 invalid input, 2 refused)';

const invalid = (m) => new KitExit(m, 1);
const COPY_PATH = /(^|\/)(locales?|i18n|l10n|translations?|strings|copy|messages|lang)(\/|\.[a-z]+$)|\.(po|pot|md|mdx|txt|ftl|xliff|strings|arb)$/i;
const TEST_PATH = /(^|\/)(test|tests|__tests__|spec|e2e)\/|\.(test|spec)\.[a-z]+$|_test\.(py|go)$|(^|\/)test_[^/]+\.py$/i;
const WORDING_RULE = /^\s*(change|changed|update|updated|reword|reworded|rename|renamed|fix|fixed|edit|edited)\s+(the\s+)?(text|label|copy|wording|message|toast|string|title|button text|tooltip)s?\b/i;
const PERSONAL = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{8,}\d|(^|\s)@[a-z0-9_]{2,}/i;

/** Strip string literals and JSX text so that only the code shape is left. */
export function codeShape(line) {
  return String(line)
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/>[^<>{}]*</g, '><')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Is a parsed diff wording only? Test files are left out; copy files count as wording. Pure. */
export function wordingOnly(files) {
  const code = files.filter((f) => !TEST_PATH.test(f.path));
  if (!code.length) return false;
  let sawChange = false;
  for (const f of code) {
    if (COPY_PATH.test(f.path)) { if (f.added.length || f.removed.length) sawChange = true; continue; }
    const a = f.added.map(codeShape).filter(Boolean).sort();
    const r = f.removed.map(codeShape).filter(Boolean).sort();
    if (a.length !== r.length || a.some((x, i) => x !== r[i])) return false;
    if (f.added.length || f.removed.length) sawChange = true;
  }
  return sawChange;
}

/** Check one record. Pure: `diffFiles` is parseDiff output or null, `listed` whether the key is an open repeat. */
export function checkRecord(rec, { diffFiles = null, listed = false, laterExpectation = false } = {}) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) throw invalid('the record must be a JSON object');
  const kind = rec.kind === undefined ? 'rule' : rec.kind;
  if (kind !== 'rule' && kind !== 'wording') throw invalid('kind must be "rule" or "wording"');
  const failures = [];
  const warnings = [];
  const wording_only = diffFiles ? wordingOnly(diffFiles) : null;

  if (listed && kind === 'wording') failures.push('this finding is on the repeats list: it came back after an earlier fix, so its fix must change a rule, not the wording');
  if (listed && wording_only) failures.push('the diff changes only wording or copy, but this finding is on the repeats list: change the rule or stored state underneath');
  if (!listed && kind === 'rule' && wording_only) warnings.push('the diff changes only wording or copy: if the finding is about behaviour, change the rule underneath');

  if (kind === 'rule') {
    const rule = typeof rec.rule === 'string' ? rec.rule.trim() : '';
    if (rule.length < 10) failures.push('rule: name the rule or stored state the fix changes, as a sentence about the system');
    else if (WORDING_RULE.test(rule)) failures.push('rule: this names a wording change; name the rule or stored state underneath (for example "a draft row exists before Saved shows")');
    const tf = rec.rule_test && typeof rec.rule_test.file === 'string' ? rec.rule_test.file.trim().replace(/^\.\//, '') : '';
    if (!tf) failures.push('rule_test.file: name the test that fails before the fix and passes after, on the rule itself');
    else if (diffFiles && !diffFiles.some((f) => f.path === tf && !f.deleted)) failures.push(`rule_test.file: ${tf} is not added or changed in the diff`);
    const ex = rec.expectation;
    if (ex == null) { if (!laterExpectation) failures.push('expectation: give a measure, a target with a number, a window and unit "anonymous_id"'); else warnings.push('expectation: to follow (--later-expectation)'); }
    else if (typeof ex !== 'object' || Array.isArray(ex)) failures.push('expectation must be an object');
    else {
      for (const k of ['measure', 'window']) if (typeof ex[k] !== 'string' || !ex[k].trim()) failures.push(`expectation.${k} is missing`);
      if (!/\d/.test(String(ex.target ?? ''))) failures.push('expectation.target needs a number (for example "95%" or "under 2 s")');
      if (ex.unit !== 'anonymous_id') failures.push('expectation.unit must be "anonymous_id": measure per anonymous ID, never per named person');
      if (PERSONAL.test(JSON.stringify(ex))) failures.push('expectation names a person (an email, phone number or @handle): use anonymous IDs only');
    }
  } else if (!listed) warnings.push('wording fix: fine for a copy-only finding; if it comes back it joins the repeats list and then needs a rule fix');
  return { ok: failures.length === 0, kind, repeat: listed, wording_only, failures, warnings };
}

function parseArgs(args) {
  const [sub, ...rest] = args;
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--later-expectation' || a === '--record') { flags[a.slice(2)] = true; continue; }
    if (!a.startsWith('--')) throw invalid(`unexpected argument "${a}"`);
    const v = rest[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`${a} needs a value`);
    flags[a.slice(2)] = v; i++;
  }
  return { sub, flags };
}

async function readText(file) {
  try { return (await fs.readFile(file, 'utf-8')).replace(/^\uFEFF/, ''); } catch (e) { throw invalid(`cannot read ${file}: ${e.code || e.message}`); }
}

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (sub !== 'check') throw invalid(`unknown subcommand "${sub ?? ''}": check`);
  if (!flags.in) throw invalid('--in <record.json> is required');
  let rec;
  try { rec = JSON.parse(await readText(path.resolve(io.cwd, flags.in))); } catch (e) { if (e instanceof KitExit) throw e; throw invalid(`${flags.in} is not valid JSON`); }
  let diffFiles = null;
  if (flags.diff) {
    const text = await readText(path.resolve(io.cwd, flags.diff));
    diffFiles = parseDiff(text, { deleted: true });
    if (!diffFiles.length && text.trim()) throw invalid(`${flags.diff} is not a unified diff`);
  }
  const key = rec && rec.finding && typeof rec.finding.key === 'string' ? rec.finding.key : null;
  let listed = false;
  const rp = await repeatsPaths(io.cwd, { state: flags.state, md: flags.md });
  if (key) {
    const st = await loadRepeats(rp.state);
    listed = st.entries.some((e) => e.key === key && e.status === 'open');
  }
  const res = checkRecord(rec, { diffFiles, listed, laterExpectation: !!flags['later-expectation'] });
  if (res.ok && flags.record && listed) {
    const tmp = path.join(path.dirname(rp.state), `fix-rule-${process.pid}.json`);
    await fs.mkdir(path.dirname(tmp), { recursive: true });
    await fs.writeFile(tmp, JSON.stringify({ rule: rec.rule, test: rec.rule_test.file }));
    try {
      const extra = [...(flags.state ? ['--state', flags.state] : []), ...(flags.md ? ['--md', flags.md] : [])];
      res.recorded = await runRepeats(['fixed', '--key', key, '--in', tmp, ...extra], io);
    } finally { await fs.rm(tmp, { force: true }); }
  }
  if (!res.ok) return { ...res, exit: 2 };
  return res;
}
