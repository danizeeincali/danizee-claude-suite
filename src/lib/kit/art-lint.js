/**
 * art-lint — keep drawings made in code (SVG files) on one style: one data file holds the colours and the drawing
 * rules, and every drawing is checked against it. Nothing is run and nothing is fetched: the files are only read.
 *
 *   art-lint template                               → a style file to start from
 *   art-lint style --style <style.json>             → { ok, findings }, exit 2 when the style file is not usable
 *   art-lint check --style <style.json> --in <file.svg|dir> [--in ...]
 *       → { ok, checked, findings:[{file,rule,detail}] }, exit 2 on any finding
 *   art-lint sheet --style <style.json> --in <file.svg|dir> [--in ...] --out <sheet.html> [--zoom <file>:<x>,<y>,<w>,<h>]
 *       → { out, drawings }. One page with every drawing at its smallest size, at twice that and large, on the
 *       style's background, plus zoomed regions (in the drawing's own units). Open it or screenshot it and look.
 *
 * STYLE FILE. { "name", "background": "#hex", "colors": { "<role>": "#hex", ... }, "sets": [ { "match": "avatar-*",
 * "viewbox": "0 0 96 128", "widths": { "min": 1.4, "max": 14 }, "smallest_px": 96, "min_line_px": 0.9 }, ... ] }.
 * A drawing uses the first set whose `match` fits its file name without .svg (`*` stands for anything).
 *
 * RULES. unknown-color (a fill, stroke or stop colour that is not one of `colors`; `none` is fine; a CSS variable,
 * currentColor or a named colour is not, since the drawing then changes with the page it is on), missing-fill (a shape
 * nothing gives a fill to, which draws black), line-width (outside the set's range; a stroke with no width counts as 1), viewbox, no-set, empty,
 * duplicate (two files with the same drawing), broken (cut off, badly nested or without its xmlns, so no browser shows
 * it), forbidden (script, style, foreignObject, image, text, an animation, an event handler, or a link to anything but
 * a #part of the same file), thin-line (the set's thinnest line is under min_line_px at
 * smallest_px).
 *
 * Exit codes: 0 clean, 1 invalid input, 2 findings.
 * Built from ideas audited by /w-bbs (run 2026-12-21-raw-githubusercontent-com-mengto-skills); no foreign code.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { KitExit } from './kit-exit.js';

export const verb = 'art-lint';
export const usage = 'cli.js art-lint template | style --style <style.json> | check --style <style.json> --in <file.svg|dir> [--in ...] | sheet --style <style.json> --in <file.svg|dir> [--in ...] --out <sheet.html> [--zoom <file>:<x>,<y>,<w>,<h>]  '
  + '(checks SVG drawings against one palette and drawing-rule file and lays them out for a look; reads files only; exit 2 on findings, 1 for invalid input)';

export const MAX_FILE_BYTES = 1048576;
export const MAX_FILES = 2000;
const bad = (m) => new KitExit(m, 1);
const q = (v) => JSON.stringify(String(v)).slice(0, 80);
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const long = (hex) => (hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex).toLowerCase();
const num = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

export const TEMPLATE = Object.freeze({
  name: 'game items',
  background: '#1a1e25',
  colors: { ink: '#0b0d12', skin: '#f0c39a', main: '#f2a25c' },
  sets: [{ match: '*', viewbox: '0 0 24 24', widths: { min: 0.9, max: 6 }, smallest_px: 28, min_line_px: 0.9 }],
});

// ================================================================ the style file

/** The problems of a style, as a list of { rule, detail }. Empty when it can be used. */
export function styleFindings(style) {
  const out = [];
  const add = (detail) => out.push({ rule: 'style', detail });
  if (!isObj(style)) return [{ rule: 'style', detail: 'the style is not a JSON object' }];
  if (!isObj(style.colors) || !Object.keys(style.colors).length) add('"colors" needs at least one role with a hex colour');
  else for (const [role, hex] of Object.entries(style.colors)) if (typeof hex !== 'string' || !HEX.test(hex)) add(`colour ${q(role)} is not a hex like #f2a25c`);
  if (typeof style.background !== 'string' || !HEX.test(style.background)) add('"background" needs the hex the art is seen on');
  if (!Array.isArray(style.sets) || !style.sets.length) add('"sets" needs at least one set of drawing rules');
  else style.sets.forEach((s, i) => {
    const at = `set ${i + 1}`;
    if (!isObj(s)) { add(`${at} is not an object`); return; }
    if (typeof s.match !== 'string' || !s.match) add(`${at} needs "match", such as "*"`);
    const box = viewBox(s.viewbox);
    if (!box) add(`${at} needs "viewbox", such as "0 0 24 24"`);
    if (!isObj(s.widths) || !num(s.widths.min) || !num(s.widths.max) || s.widths.min > s.widths.max) add(`${at} needs "widths" with min and max`);
    if (!num(s.smallest_px)) add(`${at} needs "smallest_px", the smallest width it is shown at`);
    if (!num(s.min_line_px)) add(`${at} needs "min_line_px"`);
    if (box && isObj(s.widths) && num(s.widths.min) && num(s.smallest_px) && num(s.min_line_px)) {
      const px = (s.widths.min * s.smallest_px) / box[2];
      if (px < s.min_line_px) out.push({ rule: 'thin-line', detail: `${at}: its thinnest line is ${px.toFixed(2)} px at ${s.smallest_px} px, under ${s.min_line_px}` });
    }
  });
  return out;
}

function viewBox(v) {
  if (typeof v !== 'string') return null;
  const n = v.trim().split(/[\s,]+/).map(Number);
  return n.length === 4 && n.every(Number.isFinite) && n[2] > 0 && n[3] > 0 ? n : null;
}

/** `*` stands for anything; every other character is itself. */
export function matches(pattern, name) {
  const parts = pattern.split('*');
  if (parts.length === 1) return pattern === name;
  if (!name.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (const part of parts.slice(1, -1)) {
    const k = name.indexOf(part, at);
    if (k < 0) return false;
    at = k + part.length;
  }
  const last = parts[parts.length - 1];
  return name.length - last.length >= at && name.endsWith(last);
}

// ================================================================ one drawing

const SHAPES = new Set(['path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon']);
const FORBIDDEN = new Set(['script', 'style', 'foreignobject', 'image', 'text', 'iframe', 'audio', 'video', 'animate', 'set', 'animatetransform', 'animatemotion']);
const TAG = /<(\/?)([a-zA-Z][\w:.-]*)((?:[^<>"']|"[^"<]*"|'[^'<]*')*)>/g;
const ATTR = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
/** The source without comments, CDATA and the lines before the drawing that say what kind of file it is. */
const content = (source) => source.replace(/^\uFEFF/, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ' ').replace(/<!--[\s\S]*?-->/g, '').replace(/^<\?xml[^>]*\?>/, '').replace(/^\s*<!DOCTYPE[^>[]*>/i, '');
const attributes = (text) => [...text.matchAll(ATTR)].map((a) => [a[1], a[2] ?? a[3]]);
/** `s:script` is a script too. */
const local = (name) => name.slice(name.lastIndexOf(':') + 1);

/** Why no browser would show this file, or null. A file cut off half way is not a clean drawing. Covers the usual
 *  slips of an export script, not every rule of XML. */
export function broken(source) {
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(source)) return 'a control character';
  if (/^\s+<\?xml/.test(source)) return 'something stands before <?xml';
  for (const c of source.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ' ').matchAll(/<!--([\s\S]*?)-->/g)) if (/--|-$/.test(c[1])) return 'a comment with -- in it';
  const text = content(source);
  if (text.replace(TAG, '').includes('<')) return 'a tag is cut off or has unmatched quotes';
  if (/&(?!(?:#\d+|#x[\da-f]+|amp|lt|gt|quot|apos);)/i.test(text)) return 'an & that is not written as &amp;';
  const open = []; // { name, prefixes }
  let roots = 0;
  let at = 0;
  for (const m of text.matchAll(TAG)) {
    if (!open.length && text.slice(at, m.index).trim()) return 'text outside the drawing';
    at = m.index + m[0].length;
    const [, end, name, rest] = m;
    if (end) { if (open.pop()?.name !== name) return `</${name}> closes something else`; continue; }
    if (!/^(?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?$/.test(rest)) return `<${name}> has an attribute without quotes, or no space before one`;
    const attrs = attributes(rest);
    const names = attrs.map(([k]) => k);
    const twice = names.find((k, i) => names.indexOf(k) !== i);
    if (twice) return `<${name}> has ${twice} twice`;
    const prefixes = new Set([...(open[open.length - 1]?.prefixes ?? ['xml', 'xmlns']), ...names.filter((k) => k.startsWith('xmlns:')).map(local)]);
    for (const k of [name, ...names]) if (k.includes(':') && !prefixes.has(k.slice(0, k.indexOf(':')))) return `the prefix of ${k} is not declared`;
    if (!open.length) {
      if (++roots > 1) return 'more than one drawing in the file';
      if (!attrs.some(([k, v]) => k === (name.includes(':') ? `xmlns:${name.slice(0, name.indexOf(':'))}` : 'xmlns') && v === 'http://www.w3.org/2000/svg')) return `the <${name}> has no xmlns="http://www.w3.org/2000/svg", so it does not show as a file`;
    }
    if (!rest.endsWith('/')) open.push({ name, prefixes });
  }
  if (open.length) return `<${open[open.length - 1].name}> is never closed`;
  return text.slice(at).trim() ? 'text outside the drawing' : null;
}

const PAINTS = ['fill', 'stroke', 'stop-color', 'color'];
/** The tags of an SVG source, in order: { name (without a prefix), close, self, attrs }. */
export function tags(source) {
  const out = [];
  for (const m of content(source).matchAll(TAG)) {
    const attrs = {};
    for (const [k, v] of attributes(m[3])) attrs[k.toLowerCase()] = v;
    // a style attribute sets the same things and wins over the attribute
    for (const d of (attrs.style ?? '').split(';')) {
      const k = d.indexOf(':');
      if (k > 0) attrs[d.slice(0, k).trim().toLowerCase()] = d.slice(k + 1).trim();
    }
    out.push({ name: local(m[2]).toLowerCase(), close: m[1] === '/', self: /\/\s*$/.test(m[3]), attrs });
  }
  return out;
}

/** The findings of one drawing against a usable style, as { rule, detail }. */
export function lintDrawing(name, source, style) {
  const found = new Map(); // one row per rule and detail, however often it happens
  const add = (rule, detail) => found.set(`${rule}|${detail}`, { rule, detail });
  const set = style.sets.find((s) => matches(s.match, name));
  if (!set) return [{ rule: 'no-set', detail: `no set in the style matches ${q(name)}` }];
  const known = new Set(Object.values(style.colors).map(long));
  const list = tags(source);
  const root = list.find((t) => t.name === 'svg' && !t.close);
  if (!root) return [{ rule: 'empty', detail: 'no <svg> in the file' }];
  const why = broken(source);
  if (why) add('broken', why);
  const want = viewBox(set.viewbox).join(' ');
  const has = viewBox(root.attrs.viewbox);
  if (!has || has.join(' ') !== want) add('viewbox', `the viewBox is ${has ? q(has.join(' ')) : 'missing'}, the style says "${want}"`);
  let shapes = 0;
  const bare = new Set(); // parts in <defs> with no fill of their own: the <use> that shows them gives it
  const uses = [];
  // shown only through a <use>, which can give it its fill; a marker or a pattern takes none from what it is on
  const shared = (within) => (within.includes('defs') || within.includes('symbol')) && !within.includes('marker') && !within.includes('pattern');
  const open = []; // what is in force, one entry per open element: a child takes what it does not set itself
  const force = (t, k) => { const v = t.attrs[k]; return v === undefined || v === 'inherit' ? open[open.length - 1]?.[k] : v; };
  for (const t of list) {
    if (t.close) {
      const k = open.map((o) => o.name).lastIndexOf(t.name);
      if (k >= 0) open.length = k;
      continue;
    }
    if (FORBIDDEN.has(t.name)) add('forbidden', `<${t.name}>`);
    for (const [k, v] of Object.entries(t.attrs)) {
      if (/^on/.test(k)) add('forbidden', `the event handler ${k}`);
      if (local(k) === 'href' && !v.startsWith('#')) add('forbidden', `a link to ${q(v)}`);
      if ([...v.matchAll(/url\(\s*['"]?\s*([^'")]*)/gi)].some((u) => !u[1].startsWith('#'))) add('forbidden', `a link in ${k}`);
    }
    for (const p of PAINTS) {
      const v = t.attrs[p];
      if (v === undefined || v === 'none' || v === 'inherit' || /^url\(\s*['"]?#/.test(v)) continue;
      if (!HEX.test(v)) add('unknown-color', `${p} ${q(v)} is not a hex from the style`);
      else if (!known.has(long(v))) add('unknown-color', `${p} ${v} is not in the style`);
    }
    const now = { name: t.name, id: t.attrs.id, fill: force(t, 'fill'), stroke: force(t, 'stroke'), 'stroke-width': force(t, 'stroke-width') };
    // a stroke nobody gives a width is 1 wide
    const w = t.attrs['stroke-width'] ?? (SHAPES.has(t.name) && now.stroke !== undefined && now.stroke !== 'none' ? now['stroke-width'] ?? '1' : undefined);
    const width = Number(String(w).replace(/px$/, ''));
    if (w !== undefined && w !== 'inherit' && !(width >= set.widths.min && width <= set.widths.max)) add('line-width', `stroke-width ${q(w)} is outside ${set.widths.min} to ${set.widths.max}`);
    if (SHAPES.has(t.name)) {
      shapes++;
      const within = open.map((o) => o.name);
      if (now.fill !== undefined || t.name === 'line' || within.includes('clippath')) { /* it has one, or never shows one */ }
      else if (shared(within)) for (const o of [...open, now]) { if (o.id) bare.add(o.id); }
      else add('missing-fill', `a <${t.name}> with no fill draws black: give it a colour or none`);
    }
    const around = open.map((o) => o.name);
    if (t.name === 'use' && now.fill === undefined && !around.includes('clippath')) uses.push({ of: (t.attrs.href ?? t.attrs['xlink:href'] ?? '').slice(1), shared: shared(around), ids: [...open, now].map((o) => o.id).filter(Boolean) });
    if (!t.self) open.push(now);
  }
  // a part made of other parts passes their need on; one pass per <use> is enough for any chain
  for (let i = 0; i < uses.length; i++) for (const u of uses) if (u.shared && bare.has(u.of)) for (const id of u.ids) bare.add(id);
  for (const u of uses) if (!u.shared && bare.has(u.of)) add('missing-fill', `<use> of ${q(u.of)}: neither has a fill, so it draws black`);
  if (!shapes) add('empty', 'the drawing has no shapes');
  return [...found.values()];
}

// ================================================================ files

async function readStyle(file, cwd) {
  if (!file) throw bad('--style <style.json> is needed');
  let text;
  try { text = await fs.readFile(path.resolve(cwd, file), 'utf-8'); } catch (e) { throw bad(`cannot read the style file ${q(file)}: ${e.code ?? e.message}`); }
  try { return JSON.parse(text); } catch (e) { throw bad(`the style file ${q(file)} is not JSON: ${String(e.message).split('\n')[0]}`); }
}

async function readDrawings(inputs, cwd) {
  if (!inputs.length) throw bad('--in <file.svg|dir> is needed');
  const files = new Set();
  const walk = async (p) => {
    for (const ent of (await fs.readdir(p, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = path.join(p, ent.name);
      if (ent.isDirectory()) await walk(full);
      else if (ent.isFile() && ent.name.toLowerCase().endsWith('.svg')) files.add(full);
      if (files.size > MAX_FILES) throw bad(`over ${MAX_FILES} drawings: point --in at a smaller folder`);
    }
  };
  for (const input of inputs) {
    const p = path.resolve(cwd, input);
    let st;
    try { st = await fs.stat(p); } catch { throw bad(`no such file or folder: ${q(input)}`); }
    if (st.isDirectory()) await walk(p); else files.add(p);
  }
  // an empty folder is a broken export, never a clean one
  if (!files.size) throw bad('no .svg file in what --in names: nothing was checked');
  const out = [];
  for (const f of files) {
    const st = await fs.stat(f);
    if (st.size > MAX_FILE_BYTES) throw bad(`${q(path.relative(cwd, f))} is over ${MAX_FILE_BYTES} bytes`);
    out.push({ file: path.relative(cwd, f) || f, name: path.basename(f).replace(/\.svg$/i, ''), source: await fs.readFile(f, 'utf-8') });
  }
  return out;
}

export function lintAll(drawings, style) {
  const findings = [];
  const seen = new Map();
  for (const d of drawings) {
    for (const f of lintDrawing(d.name, d.source, style)) findings.push({ file: d.file, ...f });
    const same = d.source.replace(/\s+/g, ' ').trim();
    if (seen.has(same)) findings.push({ file: d.file, rule: 'duplicate', detail: `the same drawing as ${seen.get(same)}` });
    else seen.set(same, d.file);
  }
  return findings;
}

// ================================================================ the sheet

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LARGE = 240;

/** The page: every drawing sits in an <img>, where a browser runs no script and loads nothing from it. */
export function sheetHtml(drawings, style, zooms = []) {
  const src = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  const img = (d, w, svg = d.source) => {
    const box = viewBox(tags(svg).find((t) => t.name === 'svg')?.attrs.viewbox) ?? [0, 0, 1, 1];
    return `<img alt="" width="${w}" height="${Math.round((w * box[3]) / box[2])}" src="${src(svg)}">`;
  };
  const row = (d) => {
    const set = style.sets.find((s) => matches(s.match, d.name));
    const px = set ? set.smallest_px : 24;
    return `<figure><div>${img(d, px)}${img(d, px * 2)}${img(d, LARGE)}</div><figcaption>${esc(d.name)} at ${px}, ${px * 2} and ${LARGE} px</figcaption></figure>`;
  };
  const zoom = ({ drawing, box }) => {
    // only the first viewBox, the one on the <svg> itself, is swapped for the region
    const svg = drawing.source.replace(/(<svg\b[^>]*?\bviewBox\s*=\s*)(["'])[^"']*\2/i, `$1"${box.join(' ')}"`);
    return `<figure><div>${img(drawing, LARGE * 2, svg)}</div><figcaption>${esc(drawing.name)}, region ${box.join(' ')}</figcaption></figure>`;
  };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(style.name ?? 'Art sheet')}</title>
<style>body{margin:16px;background:${style.background};color:#fff;font:14px system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:16px}figure{margin:0}figure div{display:flex;align-items:end;gap:12px}figcaption{margin-top:4px;text-shadow:0 0 3px #000,0 0 3px #000}</style>
${zooms.map(zoom).join('\n')}
${drawings.map(row).join('\n')}
</html>
`;
}

function parseZoom(text, drawings) {
  const m = /^(.+):(-?[\d.]+),(-?[\d.]+),([\d.]+),([\d.]+)$/.exec(text);
  const box = m ? m.slice(2).map(Number) : [];
  if (!m || !box.every(Number.isFinite) || !(box[2] > 0) || !(box[3] > 0)) throw bad(`--zoom ${q(text)} is not <file>:<x>,<y>,<w>,<h>`);
  const drawing = drawings.find((d) => d.file === m[1] || d.name === m[1]);
  if (!drawing) throw bad(`--zoom names ${q(m[1])}, which is not one of the drawings`);
  return { drawing, box };
}

// ================================================================ the verb

function parse(args) {
  const [mode, ...rest] = args;
  const o = { mode, in: [], zoom: [] };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (!['--style', '--in', '--out', '--zoom'].includes(flag)) throw bad(`unknown option ${q(flag)}: ${usage}`);
    const v = rest[++i];
    if (v === undefined || v.startsWith('--')) throw bad(`${flag} needs a value`);
    const k = flag.slice(2);
    if (Array.isArray(o[k])) o[k].push(v); else o[k] = v;
  }
  return o;
}

export async function run(args, io = {}) {
  const cwd = io.cwd ?? process.cwd();
  const o = parse(args);
  if (o.mode === 'template') return TEMPLATE;
  if (!['style', 'check', 'sheet'].includes(o.mode)) throw bad(usage);
  const style = await readStyle(o.style, cwd);
  const problems = styleFindings(style);
  if (o.mode === 'style') return { ok: !problems.length, findings: problems, exit: problems.length ? 2 : 0 };
  if (problems.some((p) => p.rule === 'style')) return { ok: false, checked: 0, findings: problems.map((p) => ({ file: o.style, ...p })), exit: 2 };
  const drawings = await readDrawings(o.in, cwd);
  if (o.mode === 'check') {
    const findings = [...problems.map((p) => ({ file: o.style, ...p })), ...lintAll(drawings, style)];
    return { ok: !findings.length, checked: drawings.length, findings, exit: findings.length ? 2 : 0 };
  }
  if (!o.out) throw bad('--out <sheet.html> is needed');
  const out = path.resolve(cwd, o.out);
  if (!/\.html?$/i.test(out)) throw bad('--out must end in .html');
  const html = sheetHtml(drawings, style, o.zoom.map((z) => parseZoom(z, drawings)));
  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, html);
  return { out: o.out, drawings: drawings.length, exit: 0 };
}
