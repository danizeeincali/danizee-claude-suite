/**
 * automation — ready prompts for the scheduled tasks that kept being written by hand, filled in for one project.
 *
 *   automation list
 *   automation show --name <template>
 *   automation fill --name <template> --params <file.json>
 *
 * The templates live next to this file in automations/<name>.md: front matter (name, title, schedule, params,
 * optional) and a body with {{placeholders}}. `fill` reads the values from a JSON file (model- or owner-written text
 * never goes in a shell argument), checks every required param is there, and prints the prompt. It schedules nothing:
 * the prompt is shown to the owner, and a scheduled task is made only on their yes (see /w-automate).
 *
 * Defaults for optional params: steps 1h,1d,2d,7d · quiet 3 · round_size 12 · suite_ref "the latest release tag" ·
 * device "a real device" · state "/mnt/project-files/loops/cadence.json" (cadence state where a fresh cloud
 * checkout finds it; use .claude/kit/cadence.json for a run on the owner's own machine) · limits, extra "" · schedule_line "Scheduled run, backs off when quiet" · first_step (the
 * first of steps) · minute (a minute from 1 to 58 picked from the loop name, so tasks do not all start on the hour).
 *
 * Exit codes: 0 done, 1 invalid input (unknown template, missing param, bad params file).
 */
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { KitExit } from './kit-exit.js';
import { parseSteps } from './cadence.js';

export const verb = 'automation';
export const usage = 'cli.js automation list  |  automation show --name <template>  |  automation fill --name <template> --params <file.json>   '
  + '(ready prompts for scheduled tasks: backoff-loop, overnight-summary, test-round-loop, suite-rollout; fill prints the prompt and schedules nothing; exit 0 done, 1 invalid input)';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'automations');
const NAME_RE = /^[a-z0-9-]{1,40}$/;
const MAX_VALUE = 2000;
const invalid = (m) => new KitExit(m, 1);

export const DEFAULTS = Object.freeze({
  steps: '1h,1d,2d,7d', quiet: '3', round_size: '12', suite_ref: 'the latest release tag', device: 'a real device',
  limits: '', extra: '', schedule_line: 'Scheduled run, backs off when quiet',
  // A cloud run starts from a fresh checkout, so loop state lives in the project's shared files.
  state: '/mnt/project-files/loops/cadence.json'
});

export function parseTemplate(text, file = 'template') {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) throw invalid(`${file} has no front matter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  const list = (s) => (s ? s.split(',').map(x => x.trim()).filter(Boolean) : []);
  return { name: meta.name, title: meta.title, schedule: meta.schedule, params: list(meta.params), optional: list(meta.optional), body: m[2] };
}

export async function loadTemplates(dir = DIR) {
  const out = [];
  for (const f of (await fs.readdir(dir)).filter(f => f.endsWith('.md')).sort()) {
    const t = parseTemplate(await fs.readFile(path.join(dir, f), 'utf8'), f);
    if (t.name !== f.slice(0, -3)) throw invalid(`${f}: front matter name "${t.name}" does not match the file name`);
    out.push(t);
  }
  return out;
}

const clean = (v) => String(v).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').slice(0, MAX_VALUE);

/** Fill a template. Throws on a missing required param or an unknown placeholder left over. Pure. */
export function fill(t, values) {
  const v = { ...DEFAULTS };
  for (const [k, val] of Object.entries(values || {})) {
    if (val === null || val === undefined) continue;
    if (typeof val === 'object') throw invalid(`param "${k}" must be text or a number`);
    v[k] = clean(val);
  }
  const missing = t.params.filter(p => !v[p] || !String(v[p]).trim());
  if (missing.length) throw invalid(`${t.name} needs: ${missing.join(', ')}`);
  const known = new Set([...t.params, ...t.optional, ...Object.keys(DEFAULTS), 'first_step', 'minute']);
  const extra = Object.keys(values || {}).filter(k => !known.has(k));
  if (extra.length) throw invalid(`${t.name} does not take: ${extra.join(', ')}`);
  const steps = parseSteps(v.steps);
  v.steps = steps.join(',');
  if (!/^[1-9][0-9]?$/.test(String(v.quiet))) throw invalid('quiet must be a whole number from 1 to 99');
  v.first_step = steps[0];
  if (!v.minute) v.minute = String(1 + (parseInt(createHash('sha256').update(String(v.loop || t.name)).digest('hex').slice(0, 6), 16) % 58));
  const prompt = t.body.replace(/\{\{([a-z_]+)\}\}/g, (all, k) => (k in v ? v[k] : all));
  const left = [...prompt.matchAll(/\{\{([a-z_]+)\}\}/g)].map(x => x[1]);
  if (left.length) throw invalid(`${t.name}: no value for ${[...new Set(left)].join(', ')}`);
  return { name: t.name, title: t.title, schedule: t.schedule.replace(/\{\{minute\}\}/g, v.minute), first_step: v.first_step, prompt: prompt.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n' };
}

function parseArgs(args) {
  const [sub, ...rest] = args;
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) throw invalid(`unexpected argument "${a}"`);
    const v = rest[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`${a} needs a value`);
    flags[a.slice(2)] = v; i++;
  }
  return { sub, flags };
}

export async function run(args, io = {}) {
  const cwd = io.cwd || process.cwd();
  const { sub, flags } = parseArgs(args);
  const templates = await loadTemplates();
  if (sub === 'list') return { templates: templates.map(t => ({ name: t.name, title: t.title, schedule: t.schedule, params: t.params, optional: t.optional })) };
  if (sub !== 'show' && sub !== 'fill') throw invalid('automation needs one of: list, show, fill');
  if (!flags.name || !NAME_RE.test(flags.name)) throw invalid('--name <template> is required');
  const t = templates.find(x => x.name === flags.name);
  if (!t) throw invalid(`no template "${flags.name}" (known: ${templates.map(x => x.name).join(', ')})`);
  if (sub === 'show') return { name: t.name, title: t.title, schedule: t.schedule, params: t.params, optional: t.optional, body: t.body };
  if (!flags.params) throw invalid('fill needs --params <file.json>');
  let values;
  try { values = JSON.parse(await fs.readFile(path.resolve(cwd, flags.params), 'utf8')); } catch (e) {
    throw invalid(`cannot read --params as JSON: ${e.code || 'invalid JSON'}`);
  }
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw invalid('--params must hold one JSON object');
  return fill(t, values);
}
