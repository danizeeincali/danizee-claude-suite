/**
 * art-brief — settle what the art must be before any is made, then have one sample approved before the rest.
 *
 *   art-brief template               → a brief to fill in
 *   art-brief effects [words of the wish]          → what "make it sparkle" can mean: effects to try, and what to watch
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
 * Built from ideas audited by /w-bbs (runs 2026-12-21-raw-githubusercontent-com-gamedev-skills-3 and
 * 2026-12-22-raw-githubusercontent-com-gamedev-skills); no foreign code.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { KitExit } from './kit-exit.js';
import { styleFindings } from './art-lint.js';

export const verb = 'art-brief';
export const usage = 'cli.js art-brief template | effects [<words of the wish>] | check --file <brief.json> [--target]  (the art brief and its one approved sample; effects turns a wish into effects to try; without --target it only lists gaps, exit 0; with --target exit 2 until the sample is approved; 1 for invalid input)';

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

/** From how somebody wants it to feel to what can be built. The wish leads: pick one or two, not the whole row. */
export const EFFECTS = Object.freeze([
  { wish: 'make it sparkle', words: ['sparkle', 'shiny', 'shine', 'glitter', 'twinkle', 'rare', 'precious'], effects: ['a few glints that wink once, one after another', 'a band of light that crosses the item once', 'small motes that drift up and fade'], watch: 'sparkle on everything marks nothing: keep it for rare things, and off a board at rest' },
  { wish: 'make it rewarding', words: ['rewarding', 'juicy', 'satisfying', 'good', 'pop', 'merge'], effects: ['a quick squash and stretch that settles', 'a burst that grows with the value', 'a number that counts up where the player looks'], watch: 'it is seen hundreds of times: under half a second, and it never holds up the next tap' },
  { wish: 'make it punchy', words: ['punchy', 'impact', 'heavy', 'strong', 'hit', 'weight', 'powerful'], effects: ['a freeze of a few frames', 'a small shake that dies out', 'a flash of the item itself'], watch: 'only on big moments; no shake with reduced motion, and three flashes a second at most' },
  { wish: 'make it magical', words: ['magic', 'magical', 'mystic', 'mythic', 'enchanted', 'dreamy', 'glow'], effects: ['an aura that rises once and thins out', 'a soft glow behind one item', 'colours that shift slowly inside a frame'], watch: 'glow eats contrast: check the letters on top, and light one thing at a time' },
  { wish: 'make it cinematic', words: ['cinematic', 'epic', 'dramatic', 'movie', 'film'], effects: ['a short fixed sequence with a beat of quiet in it', 'everything else steps back behind the subject', 'a slow push in on the subject'], watch: 'let the player skip it by carrying on, and check it still works the tenth time' },
  { wish: 'make it alive', words: ['alive', 'lively', 'living', 'idle', 'charming', 'character'], effects: ['faint breathing on the character only', 'eyes or a head that follow what happens', 'poses that change with the mood'], watch: 'one thing moves at rest, never the whole screen; it stops with reduced motion' },
  { wish: 'make it cozy', words: ['cozy', 'cosy', 'warm', 'soft', 'friendly', 'calm', 'gentle'], effects: ['lights that lean warm and shadows that lean cool', 'rounder corners and slower, softer endings', 'a low vignette or lamp light on the backdrop'], watch: 'warm on warm loses edges: check items against the board at real size' },
  { wish: 'make it premium', words: ['premium', 'expensive', 'polished', 'luxury', 'classy', 'fancy', 'clean'], effects: ['fewer colours and one accent', 'one light direction on every drawing', 'the same timing for the same kind of move'], watch: 'this is mostly taking away: list what goes before adding anything' },
  { wish: 'make it exciting', words: ['exciting', 'energetic', 'fun', 'party', 'celebrate', 'celebration', 'win', 'festive'], effects: ['one burst of confetti at the end of a round', 'the character celebrates', 'parts of the result that land one after another'], watch: 'keep it for the end of a round or a first time; the result is readable and tappable at once' },
  { wish: 'make it tense', words: ['tense', 'urgent', 'hurry', 'danger', 'pressure', 'scary'], effects: ['a clock that changes colour near the end', 'one soft pulse at the edge of the screen', 'a sound that repeats slowly'], watch: 'colour alone is not a warning; stop it the moment the danger is over' },
  { wish: 'make it fast', words: ['fast', 'speed', 'snappy', 'quick', 'responsive'], effects: ['an answer in the first frame after a tap', 'moves that start fast and end soft', 'a short trail behind what moves'], watch: 'measure it: a slow frame feels slower than a long animation (game-check cost)' },
]);

/** The rows that fit a wish, best first; every row when nothing fits. */
export function effectsFor(wish = '') {
  // "not too shiny" is not a wish for shine
  const said = String(wish).toLowerCase().replace(/['’]/g, '').replace(/\b(not|no|less|without|never|dont)\b( (too|so|very|that|as|make|it|be|the|any|much))* [a-z]+/g, ' ').match(/[a-z]+/g) ?? [];
  // sparkle, sparkles, sparkly, sparkling; juicy, juicier
  const like = (word, w) => word === w || (w.length > 3 && word.startsWith(w)) || (w.endsWith('y') && word.startsWith(`${w.slice(0, -1)}i`)) || (w.endsWith('e') && ['y', 'ing'].includes(word.slice(w.length - 1)) && word.startsWith(w.slice(0, -1)));
  const hits = EFFECTS.map((row) => ({ row, n: row.words.filter((w) => said.some((word) => like(word, w))).length })).filter((x) => x.n);
  const best = Math.max(0, ...hits.map((x) => x.n));
  const show = ({ wish: w, effects, watch }) => ({ wish: w, effects, watch });
  return { matched: hits.length > 0, rows: hits.length ? hits.sort((a, b) => b.n - a.n).map((x) => ({ ...show(x.row), fits: x.n === best ? 'best' : 'also' })) : EFFECTS.map(show) };
}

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
  if (mode === 'effects') return effectsFor(rest.join(' '));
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
