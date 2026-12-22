/**
 * art-brief — settle what the art must be before any is made, then have one sample approved before the rest.
 *
 *   art-brief template               → a brief to fill in
 *   art-brief check --file <brief.json>            → { ok, missing, target }, advisory: exit 0 also with gaps
 *   art-brief check --file <brief.json> --target   → the same, exit 2 until its sample is approved
 *
 * THE BRIEF. display { where, smallest_px } · view (the angle) · sizes · transparency · palette (the path of the
 * art-lint style file) · edges · motion (how it should feel) · references (paths of screenshots or art that already set
 * the direction, or one sentence saying why there are none).
 *
 * THE TARGET. One strong sample, judged at the size it will be seen, on a real background: { sample (path), at_px,
 * background (path of a screenshot, or a hex), approved { quote, sample_sha256 } }. `quote` is what the owner said. The
 * hash ties the yes to that picture: when the sample changes, the approval lapses. `check` prints the sample's hash as
 * `target.sample_sha256`, so it can be copied in once the owner has said yes.
 *
 * Exit codes: 0 done, 1 invalid input, 2 (with --target) not approved yet.
 * Built from ideas audited by /w-bbs (run 2026-12-21-raw-githubusercontent-com-gamedev-skills-3); no foreign code.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { KitExit } from './kit-exit.js';
import { styleFindings } from './art-lint.js';

export const verb = 'art-brief';
export const usage = 'cli.js art-brief template | check --file <brief.json> [--target]  (the art brief and its one approved sample; without --target it only lists gaps, exit 0; with --target exit 2 until the sample is approved; 1 for invalid input)';

const bad = (m) => new KitExit(m, 1);
const q = (v) => JSON.stringify(String(v)).slice(0, 80);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim().length > 0 && !/^<.*>$/.test(v.trim());
const px = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export const TEMPLATE = Object.freeze({
  display: { where: '<where it is seen, such as a board tile on a phone>', smallest_px: 0 },
  view: '<the angle, such as flat, from the side>',
  sizes: '<the drawing size of each kind, such as items 24 by 24, the avatar 96 by 128>',
  transparency: '<what is see-through, such as everything outside the outline>',
  palette: '<path of the art-lint style file>',
  edges: '<outline and corners, such as a dark outline of 1.7 with round joins>',
  motion: '<how it moves, such as quick and soft, never longer than 300 ms>',
  references: ['<path of a screenshot or a drawing that already sets the direction>'],
  target: { sample: '<path of the one sample>', at_px: 0, background: '<path of a real screenshot, or a hex>', approved: { quote: '', sample_sha256: '' } },
});

async function hashOf(file) {
  try { return crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex'); } catch { return null; }
}

/** What a brief still lacks, as sentences. Paths are read relative to `dir`. */
export async function gaps(brief, dir) {
  const missing = [];
  if (!isObj(brief.display) || !text(brief.display.where)) missing.push('display.where: where the art is seen');
  if (!isObj(brief.display) || !px(brief.display.smallest_px)) missing.push('display.smallest_px: the smallest width it is shown at');
  for (const k of ['view', 'sizes', 'transparency', 'edges', 'motion']) if (!text(brief[k])) missing.push(k);
  if (!text(brief.palette)) missing.push('palette: the path of the style file');
  else {
    try {
      const f = styleFindings(JSON.parse(await fs.readFile(path.resolve(dir, brief.palette), 'utf-8')));
      if (f.length) missing.push(`palette: ${f[0].detail}`);
    } catch { missing.push(`palette: ${q(brief.palette)} is not a readable style file`); }
  }
  if (Array.isArray(brief.references) && brief.references.some(text)) {
    for (const r of brief.references) if (!text(r) || !await hashOf(path.resolve(dir, r))) missing.push(`references: ${q(r)} is not a readable file`);
  } else if (!text(brief.references)) missing.push('references: paths, or one sentence saying why there are none');
  return missing;
}

/** Whether the sample is approved: { approved, sample_sha256, why }. */
export async function targetState(brief, dir) {
  const t = brief.target;
  const no = (why, sample_sha256 = null) => ({ approved: false, sample_sha256, why });
  if (!isObj(t) || !text(t.sample)) return no('no sample yet');
  const sha = await hashOf(path.resolve(dir, t.sample));
  if (!sha) return no(`the sample ${q(t.sample)} is not a readable file`);
  if (!px(t.at_px)) return no('at_px: the size the sample was judged at', sha);
  const smallest = isObj(brief.display) ? brief.display.smallest_px : null;
  if (px(smallest) && t.at_px > smallest) return no(`judged at ${t.at_px} px, but players see it at ${smallest} px: judge it at that size`, sha);
  if (!text(t.background)) return no('background: a real screenshot or its hex', sha);
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t.background) && !await hashOf(path.resolve(dir, t.background))) return no(`the background ${q(t.background)} is neither a hex nor a readable file`, sha);
  if (!isObj(t.approved) || !text(t.approved.quote)) return no('not approved: show it to the owner and write down what they say', sha);
  if (t.approved.sample_sha256 !== sha) return no(t.approved.sample_sha256 ? 'the sample changed after it was approved: ask again' : 'approved.sample_sha256 is empty: copy it from this output', sha);
  return { approved: true, sample_sha256: sha, why: null };
}

export async function run(args, io = {}) {
  const [mode, ...rest] = args;
  if (mode === 'template' && !rest.length) return TEMPLATE;
  if (mode !== 'check') throw bad(usage);
  let file = null;
  let strict = false;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--target') strict = true;
    else if (rest[i] === '--file' && rest[i + 1] !== undefined) file = rest[++i];
    else throw bad(`unknown option ${q(rest[i])}: ${usage}`);
  }
  if (!file) throw bad('--file <brief.json> is needed');
  const full = path.resolve(io.cwd ?? process.cwd(), file);
  let brief;
  try { brief = JSON.parse(await fs.readFile(full, 'utf-8')); } catch (e) { throw bad(`cannot read the brief ${q(file)}: ${e.code ?? 'not JSON'}`); }
  if (!isObj(brief)) throw bad('the brief is not a JSON object');
  // paths in a brief are written from the project root, where the command runs
  const dir = io.cwd ?? process.cwd();
  const missing = await gaps(brief, dir);
  const target = await targetState(brief, dir);
  // gaps in the brief are advice; only the sample holds the work back
  return { ok: !missing.length && target.approved, missing, target, exit: strict && !target.approved ? 2 : 0 };
}
