/**
 * game-check — the checks a game or app screen passes before it counts as done. Each one reads a record (JSON) that the
 * session writes from a real run, and says what is missing. Nothing is run and nothing is fetched.
 *
 *   game-check template <screens|text|feedback|assets|playtest>   → a record to fill in
 *   game-check probe [--min-text <px>] [--min-tap <px>]
 *       → a script to evaluate in the open page. It returns { small, cut, thin, sideways } for `text`:
 *       text under the floor (11 px; fields and text in drawings too), text cut off by a box around it, controls under the tap size (44 px), sideways scrolling.
 *   game-check screens  --file <f>   every screen in its five states on three sizes, with a picture of each
 *   game-check text     --file <f>   the probe's answers for every screen at normal and at 200% text
 *   game-check feedback --file <f>   each effect, fired twice in quick succession, comes back to rest
 *   game-check assets   --file <f>   each new drawing or sound, checked in the running game at the size players get
 *   game-check playtest --file <f>   what real players ran into, ranked by how many players it would keep. Advisory
 *
 * `--file -` reads the record from stdin. A path in a record is read from the folder the command runs in, and must be a
 * file with something in it: a picture nobody took is a gap, not a pass, and one picture never stands for two states.
 *
 * Exit codes: 0 passed (playtest: always, once the record is readable), 1 invalid input, 2 something is missing or wrong.
 * Built from ideas audited by /w-bbs (runs 2026-12-21-raw-githubusercontent-com-ashexplained-r, -r-2, gamedev-skills,
 * gamedev-skills-2 and xyloforge-clau-2); no foreign code.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { KitExit } from './kit-exit.js';

export const verb = 'game-check';
export const usage = 'cli.js game-check template <screens|text|feedback|assets|playtest> | probe [--min-text <px>] [--min-tap <px>] | <screens|text|feedback|assets|playtest> --file <record.json|->  '
  + '(checks a record of a real run: every state and size seen, readable text also at 200%, effects back at rest, assets seen in the game, playtest findings ranked; exit 2 when something is missing, playtest is advisory, 1 for invalid input)';

const bad = (m) => new KitExit(m, 1);
const q = (v) => JSON.stringify(String(v)).slice(0, 80);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim().length > 0 && !/^<.*>$/.test(v.trim());
const fin = (v) => typeof v === 'number' && Number.isFinite(v);

export const STATES = Object.freeze(['default', 'empty', 'loading', 'error', 'locked']);
export const DEVICES = Object.freeze(['phone', 'tablet', 'desktop']);
export const MIN_TEXT = 11;
export const MIN_TAP = 44;
/** Two shots this close are "in quick succession". */
export const MAX_GAP_MS = 60;
export const ASSET_CHECKS = Object.freeze({
  art: ['no_halo', 'readable_at_size'],
  backdrop: ['no_seams', 'readable_at_size'],
  sound: ['tail_not_cut', 'level_fits'],
  music: ['loop_is_smooth', 'tail_not_cut', 'level_fits'],
});

export const TEMPLATES = Object.freeze({
  screens: { screens: [{ name: '<screen>', states: { default: { phone: '<picture path>', tablet: '<picture path>', desktop: '<picture path>' }, empty: { skip: '<why this screen cannot be empty>' }, loading: {}, error: {}, locked: {} }, console_errors: 0, first_action_free: true, value_actions: '<server checks them, or why there are none>' }] },
  text: { runs: [{ screen: '<screen>', scale: 100, probe: { small: [], cut: [], thin: [], sideways: false } }, { screen: '<screen>', scale: 200, probe: { small: [], cut: [], thin: [], sideways: false } }] },
  feedback: { effects: [{ name: '<effect>', rest: { scale: 1, shake: 0 }, settle_ms: 400, fired_ms: [0, 30], samples: [{ t: 0, scale: 1.2, shake: 4 }, { t: 500, scale: 1, shake: 0 }], after_new_round: { scale: 1, shake: 0 } }] },
  assets: { assets: [{ name: '<asset>', kind: 'art', device: '<phone 390 by 844>', evidence: '<path of a picture or a sound measurement from the running game>', checks: { no_halo: 'ok', readable_at_size: 'ok' } }] },
  playtest: { players: [{ first_action_s: 0, stuck: [{ where: '<where>', seconds: 0 }], missed_taps: [{ control: '<control>', times: 0 }], missing_signals: ['<what they could not tell>'], interruptions: ['<ad or prompt that broke play>'] }] },
});

/** A script for the open page. It only reads the page. */
export function probe({ minText = MIN_TEXT, minTap = MIN_TAP } = {}) {
  return `(() => {
  const name = (e) => e.id ? '#' + e.id : e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/)[0] : '');
  const seen = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  // text kept for screen readers only is meant to be out of sight
  const offstage = (e) => { for (let b = e; b; b = b.parentElement) { const r = b.getBoundingClientRect(), c = getComputedStyle(b); if (b === e ? r.width <= 1 || r.height <= 1 : c.overflowX !== 'visible' && c.display !== 'inline' && (r.width <= 1 || r.height <= 1)) return true; } return false; };
  const words = (e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const small = [], cut = [], thin = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!seen(e) || ['SCRIPT', 'STYLE'].includes(e.tagName)) continue;
    const css = getComputedStyle(e);
    // words that are not text nodes on the page: fields, and text in a drawing, which is scaled with it
    const typed = e.matches('select, textarea, input:not([type=hidden], [type=checkbox], [type=radio], [type=range], [type=color], [type=image])');
    const drawn = e.matches('svg text, svg tspan') && words(e) ? e.getScreenCTM() : null;
    if (typed || drawn) {
      const px = Math.round(parseFloat(css.fontSize) * (drawn ? Math.sqrt(Math.abs(drawn.a * drawn.d - drawn.b * drawn.c)) : 1) * 10) / 10;
      if (px < ${Number(minText)}) small.push(name(e) + ' ' + px + 'px');
    }
    if (!typed && words(e) && !offstage(e) && !e.parentElement.closest('svg')) {
      const px = parseFloat(css.fontSize);
      if (px < ${Number(minText)}) small.push(name(e) + ' ' + px + 'px');
      // where the words are, against every box around them that clips, up to one that scrolls there
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        // a font's box is taller than its letters: a quarter of the size past the edge cuts nothing
        const slack = Math.max(1, px / 4);
        let x = true, y = true, out = false;
        for (let box = e; box && box !== document.body && (x || y); box = box.parentElement) {
          const c = getComputedStyle(box);
          if (c.display === 'inline') continue;
          // an absolutely placed box is only clipped by the box it is placed in, and those around that one
          if (out && c.position === 'static' && c.transform === 'none') continue;
          out = c.position === 'absolute';
          const b = box.getBoundingClientRect();
          if (/auto|scroll/.test(c.overflowX)) x = false;
          if (/auto|scroll/.test(c.overflowY)) y = false;
          if ((x && c.overflowX !== 'visible' && (r.left < b.left - 1 || r.right > b.right + 1)) || (y && c.overflowY !== 'visible' && (r.top < b.top - slack || r.bottom > b.bottom + slack))) { cut.push(name(box)); break; }
          if (c.position === 'fixed') break;
        }
      }
    }
    if (e.matches('button, a[href], input:not([type=hidden]), select, textarea, [role=button]') && css.display !== 'inline') {
      const r = e.getBoundingClientRect();
      // half a pixel of layout rounding is not a small button
      if (r.width < ${Number(minTap)} - 0.5 || r.height < ${Number(minTap)} - 0.5) thin.push(name(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    }
  }
  return { small: [...new Set(small)], cut: [...new Set(cut)], thin: [...new Set(thin)], sideways: document.documentElement.scrollWidth > innerWidth + 1 };
})()
`;
}

// ================================================================ the checks: each returns a list of sentences

const list = (record, key) => {
  if (!isObj(record) || !Array.isArray(record[key]) || !record[key].length) throw bad(`the record needs "${key}" with at least one entry (see: game-check template)`);
  record[key].forEach((x, i) => { if (!isObj(x)) throw bad(`${key} ${i + 1} is not an object`); });
  return record[key];
};
const label = (x, i, what) => (text(x.name) ? x.name : `${what} ${i + 1}`);

export async function screens(record, isFile, hashOf = async () => null) {
  const out = [];
  const shown = new Map(); // a picture's content -> where it was first used
  for (const [i, s] of list(record, 'screens').entries()) {
    const at = label(s, i, 'screen');
    const states = isObj(s.states) ? s.states : {};
    for (const state of STATES) {
      const seen = isObj(states[state]) ? states[state] : {};
      if (state !== 'default' && text(seen.skip)) continue;
      for (const device of DEVICES) {
        const pic = seen[device];
        if (!text(pic)) out.push(`${at}: ${state} on ${device} was not looked at`);
        else if (!await isFile(pic)) out.push(`${at}: the picture of ${state} on ${device} is missing (${q(pic)})`);
        else {
          const same = await hashOf(pic);
          const here = `${at}, ${state} on ${device}`;
          if (same && shown.has(same)) out.push(`${here}: the same picture as ${shown.get(same)}`);
          else if (same) shown.set(same, here);
        }
      }
    }
    if (s.console_errors !== 0) out.push(`${at}: ${fin(s.console_errors) ? `${s.console_errors} new console errors` : 'console_errors was not counted'}`);
    if (s.first_action_free !== true) out.push(`${at}: the first action is blocked, or nobody looked`);
    if (!text(s.value_actions)) out.push(`${at}: value_actions does not say what checks actions that give or cost something`);
  }
  return out;
}

export function textRuns(record) {
  const out = [];
  const scales = new Map();
  for (const [i, r] of list(record, 'runs').entries()) {
    if (!text(r.screen)) throw bad(`runs ${i + 1} needs "screen"`);
    if (!isObj(r.probe) || !['small', 'cut', 'thin'].every((k) => Array.isArray(r.probe[k])) || typeof r.probe.sideways !== 'boolean') throw bad(`runs ${i + 1} needs the probe's whole answer`);
    if (!scales.has(r.screen)) scales.set(r.screen, new Set());
    scales.get(r.screen).add(r.scale);
    const at = `${r.screen} at ${r.scale}%`;
    if (r.probe.small.length) out.push(`${at}: text under the floor: ${r.probe.small.slice(0, 5).join(', ')}`);
    if (r.probe.cut.length) out.push(`${at}: text cut off: ${r.probe.cut.slice(0, 5).join(', ')}`);
    if (r.probe.thin.length) out.push(`${at}: controls too small to tap: ${r.probe.thin.slice(0, 5).join(', ')}`);
    if (r.probe.sideways) out.push(`${at}: the page scrolls sideways`);
  }
  for (const [screen, seen] of scales) for (const s of [100, 200]) if (!seen.has(s)) out.push(`${screen}: not checked at ${s}% text`);
  return out;
}

const EPS = 0.005;
const atRest = (sample, rest) => Object.entries(rest).filter(([k, v]) => !fin(sample[k]) || Math.abs(sample[k] - v) > EPS).map(([k]) => k);

export function feedback(record) {
  const out = [];
  for (const [i, e] of list(record, 'effects').entries()) {
    const at = label(e, i, 'effect');
    if (!isObj(e.rest) || !Object.keys(e.rest).length || !Object.values(e.rest).every(fin)) throw bad(`${at}: "rest" needs the value of each property at rest, as numbers`);
    if (!fin(e.settle_ms) || e.settle_ms <= 0) throw bad(`${at}: "settle_ms" needs the time it has to come to rest`);
    if (!Array.isArray(e.fired_ms) || !e.fired_ms.every(fin) || !Array.isArray(e.samples) || !e.samples.every((s) => isObj(s) && fin(s.t))) throw bad(`${at}: "fired_ms" needs times, and "samples" needs entries with a time t`);
    const fired = [...e.fired_ms].sort((a, b) => a - b);
    if (!fired.some((t, k) => k > 0 && t - fired[k - 1] <= MAX_GAP_MS)) out.push(`${at}: never fired twice within ${MAX_GAP_MS} ms`);
    if (!e.samples.some((s) => atRest(s, e.rest).length)) out.push(`${at}: no sample shows it moving, so nothing was tested`);
    const due = (fired.length ? fired[fired.length - 1] : 0) + e.settle_ms;
    const late = e.samples.filter((s) => s.t >= due);
    if (!late.length) out.push(`${at}: no sample after ${due} ms, when it should be at rest`);
    const stuck = new Set(late.flatMap((s) => atRest(s, e.rest)));
    if (stuck.size) out.push(`${at}: ${[...stuck].join(', ')} not back at rest after ${due} ms`);
    if (!isObj(e.after_new_round)) out.push(`${at}: not checked after a new round started in the middle of it`);
    else {
      const left = atRest(e.after_new_round, e.rest);
      if (left.length) out.push(`${at}: ${left.join(', ')} carried over into a new round`);
    }
  }
  return out;
}

export async function assets(record, isFile) {
  const out = [];
  for (const [i, a] of list(record, 'assets').entries()) {
    const at = label(a, i, 'asset');
    const need = Object.hasOwn(ASSET_CHECKS, a.kind) ? ASSET_CHECKS[a.kind] : null;
    if (!need) throw bad(`${at}: "kind" is one of ${Object.keys(ASSET_CHECKS).join(', ')}`);
    if (!text(a.device)) out.push(`${at}: "device" does not say the screen it was checked on`);
    if (!text(a.evidence) || !await isFile(a.evidence)) out.push(`${at}: no evidence file from the running game`);
    for (const c of need) {
      const v = isObj(a.checks) ? a.checks[c] : undefined;
      if (v !== 'ok') out.push(`${at}: ${c} ${text(v) ? `is not ok (${v.slice(0, 80)})` : 'was not checked'}`);
    }
  }
  return out;
}

/** What to fix first. A problem that stops a new player before they have played costs more than one met later. */
const WEIGHT = Object.freeze({ 'slow-start': 5, stuck: 4, interruption: 3, 'missing-signal': 2, 'hard-to-tap': 2 });
export const SLOW_START_S = 5;

export function playtest(record) {
  const players = list(record, 'players');
  const found = new Map();
  const arr = (p, k) => (p[k] === undefined ? [] : Array.isArray(p[k]) ? p[k] : (() => { throw bad(`"${k}" is a list`); })());
  const word = (v, k) => { if (!text(v)) throw bad(`an entry of "${k}" does not say what it was`); return v.trim(); };
  const note = (who, kind, what) => {
    const key = `${kind}|${what.toLowerCase()}`;
    if (!found.has(key)) found.set(key, { kind, what, who: new Set() });
    found.get(key).who.add(who);
  };
  players.forEach((p, who) => {
    if (!fin(p.first_action_s) || p.first_action_s < 0) throw bad(`player ${who + 1} needs "first_action_s"`);
    if (p.first_action_s > SLOW_START_S) note(who, 'slow-start', `the first action took over ${SLOW_START_S} seconds`);
    for (const s of arr(p, 'stuck')) note(who, 'stuck', word(isObj(s) ? s.where : s, 'stuck'));
    for (const s of arr(p, 'missed_taps')) note(who, 'hard-to-tap', word(isObj(s) ? s.control : s, 'missed_taps'));
    for (const s of arr(p, 'missing_signals')) note(who, 'missing-signal', word(s, 'missing_signals'));
    for (const s of arr(p, 'interruptions')) note(who, 'interruption', word(s, 'interruptions'));
  });
  const fixes = [...found.values()].map(({ kind, what, who }) => ({ kind, what, players: who.size, score: who.size * WEIGHT[kind] }))
    .sort((a, b) => b.score - a.score || b.players - a.players || (a.what < b.what ? -1 : 1));
  const times = players.map((p) => p.first_action_s).sort((a, b) => a - b);
  const mid = times.length >> 1;
  return { players: players.length, median_first_action_s: times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2, fixes };
}

// ================================================================ the verb

const RUN = { screens, text: textRuns, feedback, assets };

export async function run(args, io = {}) {
  const [mode, ...rest] = args;
  if (mode === 'template') {
    if (rest.length !== 1 || !Object.hasOwn(TEMPLATES, rest[0])) throw bad(`template needs one of ${Object.keys(TEMPLATES).join(', ')}`);
    return TEMPLATES[rest[0]];
  }
  const known = mode === 'probe' ? ['--min-text', '--min-tap'] : ['--file'];
  if (mode !== 'probe' && mode !== 'playtest' && !Object.hasOwn(RUN, mode ?? '')) throw bad(usage);
  const o = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!known.includes(rest[i]) || rest[i + 1] === undefined) throw bad(`unknown option or no value: ${q(rest[i])}: ${usage}`);
    o[rest[i]] = rest[i + 1];
  }
  if (mode === 'probe') {
    const px = (k, d) => { const v = o[k] === undefined ? d : Number(o[k]); if (!(fin(v) && v > 0)) throw bad(`${k} needs a number of px`); return v; };
    return { raw: probe({ minText: px('--min-text', MIN_TEXT), minTap: px('--min-tap', MIN_TAP) }) };
  }
  const cwd = io.cwd ?? process.cwd();
  if (!o['--file']) throw bad('--file <record.json|-> is needed');
  let source;
  try { source = o['--file'] === '-' ? await io.stdin() : await fs.readFile(path.resolve(cwd, o['--file']), 'utf-8'); } catch (e) { throw bad(`cannot read the record ${q(o['--file'])}: ${e.code ?? e.message}`); }
  let record;
  try { record = JSON.parse(source); } catch (e) { throw bad(`the record is not JSON: ${String(e.message).split('\n')[0]}`); }
  if (mode === 'playtest') return { ...playtest(record), exit: 0 };
  const isFile = async (p) => { try { const st = await fs.stat(path.resolve(cwd, p)); return st.isFile() && st.size > 0; } catch { return false; } };
  const hashOf = async (p) => crypto.createHash('sha256').update(await fs.readFile(path.resolve(cwd, p))).digest('hex');
  const failures = await RUN[mode](record, isFile, hashOf);
  return { ok: !failures.length, check: mode, failures, exit: failures.length ? 2 : 0 };
}
