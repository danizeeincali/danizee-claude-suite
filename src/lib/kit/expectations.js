/**
 * expectations — a new feature says how real use will show it works, before its code is written.
 *
 *   expectations check --in <expectations.json> [--plan] [--diff <file>]
 *
 * FILE (written with the Write tool into the run directory at kickoff, never in a shell argument):
 *   { "none": "why no real-use number can see this run" }            — a chore, like a Prediction's "None:"
 *   or
 *   { "expectations": [ {
 *       "id": "team.add",                         // stable id: lower case, dots, dashes, underscores
 *       "feature": "adding a teammate",           // the feature or chapter it belongs to
 *       "steps": ["add asked", "invite sent", "first sign-in", "first action"],   // ordered, two or more
 *       "success": "the teammate does one thing within 48 hours of being added",  // the checked end
 *       "target": "70%", "window": "7 days", "unit": "anonymous_id",
 *       "misses": ["invite in spam", "email already used"],    // why someone might miss it, one or more
 *       "emitter": "src/…", "test": "test/…"      // where each step is told, and the test that proves it is
 *   } ] }
 * A check that must always hold (zero over-cap payments) is an expectation with target "100%" or "0 …".
 *
 * CHECKS (each failure listed; any failure refuses with exit 2):
 *   - ids unique and well formed; feature, success and window present; two or more steps; one or more misses;
 *     a target with a number; `unit` "anonymous_id" (counted per anonymous ID, never per named person). An email,
 *     phone number or @handle anywhere is refused.
 *   - Without --plan (the build gate): `emitter` and `test` named on every expectation, and, with --diff, both are
 *     files the diff adds or changes. --plan (the kickoff) lets them follow; everything else is already required.
 *   - `none` needs a reason of 10 characters or more and no `expectations` beside it.
 * Output `{ ok, mode, count, failures, warnings }`. Exit 0 pass, 1 invalid input, 2 refused.
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';
import { parseDiff } from './lenses.js';

export const verb = 'expectations';
export const usage = 'cli.js expectations check --in <expectations.json> [--plan] [--diff <file>]   '
  + '(each new feature names its real-use expectation before code: steps, success, a target with a number, a window, '
  + 'misses, per anonymous ID; without --plan each also names its emitter and test; exit 0 pass, 1 invalid input, 2 refused)';

const invalid = (m) => new KitExit(m, 1);
const ID = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const PERSONAL = /[\w.+-]+@[\w-]+\.[\w.]+|\+?\d[\d\s().-]{8,}\d|(^|\s)@[a-z0-9_]{2,}/i;
const text = (v) => (typeof v === 'string' ? v.trim() : '');
const norm = (p) => text(p).replace(/^\.\//, '');

/** Check one expectations file. Pure: `diffFiles` is parseDiff output or null. */
export function checkExpectations(doc, { plan = false, diffFiles = null } = {}) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw invalid('the file must be a JSON object');
  const failures = [];
  const warnings = [];
  const mode = plan ? 'plan' : 'gate';
  if (doc.none !== undefined) {
    if (doc.expectations !== undefined) failures.push('give either "none" or "expectations", not both');
    if (text(doc.none).length < 10) failures.push('none: say in a sentence why no real-use number can see this run');
    return { ok: failures.length === 0, mode, count: 0, failures, warnings };
  }
  if (!Array.isArray(doc.expectations)) throw invalid('"expectations" must be an array (or give "none" with a reason)');
  if (!doc.expectations.length) failures.push('expectations is empty: name at least one, or give "none" with a reason');
  const seen = new Set();
  doc.expectations.forEach((e, i) => {
    const at = e && typeof e.id === 'string' && e.id ? e.id : `#${i + 1}`;
    if (!e || typeof e !== 'object' || Array.isArray(e)) { failures.push(`${at}: must be an object`); return; }
    if (!ID.test(String(e.id ?? ''))) failures.push(`${at}: id must be 2-64 characters of a-z, 0-9, ".", "-" or "_"`);
    else if (seen.has(e.id)) failures.push(`${at}: id is used twice`);
    seen.add(e.id);
    for (const k of ['feature', 'success', 'window']) if (!text(e[k])) failures.push(`${at}: ${k} is missing`);
    const steps = Array.isArray(e.steps) ? e.steps.filter((s) => text(s)) : [];
    if (steps.length < 2) failures.push(`${at}: steps needs two or more, in order (the first is where it starts, the last is the checked end)`);
    const misses = Array.isArray(e.misses) ? e.misses.filter((s) => text(s)) : [];
    if (!misses.length) failures.push(`${at}: misses needs one or more reasons someone might not get there`);
    if (!/\d/.test(String(e.target ?? ''))) failures.push(`${at}: target needs a number (for example "70%" or "0 over the cap")`);
    if (e.unit !== 'anonymous_id') failures.push(`${at}: unit must be "anonymous_id": counted per anonymous ID, never per named person`);
    if (PERSONAL.test(JSON.stringify(e))) failures.push(`${at}: names a person (an email, phone number or @handle): use anonymous IDs only`);
    for (const k of ['emitter', 'test']) {
      const f = norm(e[k]);
      if (!f) { if (plan) continue; failures.push(`${at}: ${k} is missing: name the file that ${k === 'emitter' ? 'tells each step' : 'proves the steps are told'}`); continue; }
      if (diffFiles && !plan && !diffFiles.some((d) => d.path === f && !d.deleted)) failures.push(`${at}: ${k} ${f} is not added or changed in the diff`);
    }
  });
  if (plan && doc.expectations.some((e) => e && (!norm(e.emitter) || !norm(e.test)))) warnings.push('plan: emitter and test may follow, but the build gate refuses to finish without them');
  return { ok: failures.length === 0, mode, count: doc.expectations.length, failures, warnings };
}

function parseArgs(args) {
  const [sub, ...rest] = args;
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--plan') { flags.plan = true; continue; }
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
  if (!flags.in) throw invalid('--in <expectations.json> is required');
  let doc;
  try { doc = JSON.parse(await readText(path.resolve(io.cwd, flags.in))); } catch (e) { if (e instanceof KitExit) throw e; throw invalid(`${flags.in} is not valid JSON`); }
  let diffFiles = null;
  if (flags.diff) {
    const t = await readText(path.resolve(io.cwd, flags.diff));
    diffFiles = parseDiff(t, { deleted: true });
    if (!diffFiles.length && t.trim()) throw invalid(`${flags.diff} is not a unified diff`);
  }
  const res = checkExpectations(doc, { plan: !!flags.plan, diffFiles });
  if (!res.ok) return { ...res, exit: 2 };
  return res;
}
