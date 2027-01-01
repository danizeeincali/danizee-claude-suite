/**
 * file-import — the reference engine and acceptance test for "bring your data in from a file" (/w-file-import).
 * Read a CSV, TSV or JSON file, show what would happen with every problem flagged, import only after a confirm, and
 * undo a whole import. The project's app gets its own importer in its own stack; this verb is the contract it must
 * meet: `fixtures` writes the hard files and what a correct importer reports for each, and the reference store shows
 * the intended behaviour on a made-up project.
 *
 *   file-import preview  --file <f> --schema <schema.json> [--store <store.json>] [--md] [--state <dir>]
 *   file-import apply    --preview <id> --confirm [--state <dir>]
 *   file-import undo     --batch <id> --store <store.json>
 *   file-import status   --store <store.json>
 *   file-import fixtures --out <dir>
 *
 * SCHEMA { "key": ["email"], "columns": { "name": {"type":"text","required":true}, "email": {"type":"email","required":true},
 *          "amount": {"type":"number"}, "joined": {"type":"date"} } }   types: text, number, integer, date (YYYY-MM-DD), email, boolean.
 *
 * PREVIEW reads bytes, never trusts the extension for the encoding: UTF-8 with or without a BOM, UTF-16 LE/BE with a
 * BOM; bytes that are not valid UTF-8 are read as Windows-1252 and flagged (`encoding_guessed`); NUL bytes without a
 * BOM refuse the file (likely UTF-16 with no BOM). Line endings CRLF, LF and CR all work; the delimiter (comma,
 * semicolon, tab) is read from the header. Headers match columns case- and space-insensitively. A missing required
 * column fails the whole file. Each row is ok, bad (reason and 1-based line), duplicate in the file (first one wins),
 * or already in the store (same key). Cells starting with = + - @ that are not numbers are flagged as formula-like
 * (kept as text). A file already imported and not undone is a `repeat`: apply refuses it.
 * APPLY needs --confirm (exit 2 without), refuses a repeat and refuses when the store changed since the preview.
 * It inserts only ok rows, tagged with the batch id. UNDO removes exactly that batch's rows.
 * STATE previews in .claude/kit/file-import/ (--state to move it). Exit codes: 0 done, 1 invalid input or broken
 * state, 2 refused (no --confirm, repeat, stale preview, undo of an unknown or undone batch, a file that cannot import).
 */
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { KitExit } from './kit-exit.js';
import { withStateLock, readJsonState, writeJsonAtomic } from './state-lock.js';

export const verb = 'file-import';
export const usage = 'cli.js file-import preview --file <f> --schema <schema.json> [--store <store.json>] [--md] | apply --preview <id> --confirm | undo --batch <id> --store <store.json> '
  + '| status --store <store.json> | fixtures --out <dir>   [--state <dir>] (reads CSV/TSV/JSON in UTF-8, UTF-16 or Windows-1252, flags bad rows, duplicates, repeats and formula-like cells; '
  + 'imports only after --confirm; undo removes one whole batch; exit 0 done, 1 invalid input, 2 refused)';

export const DEFAULT_STATE = path.join('.claude', 'kit', 'file-import');
export const LIMITS = { bytes: 20 * 1024 * 1024, rows: 100000, shown: 50 };
const TYPES = new Set(['text', 'number', 'integer', 'date', 'email', 'boolean']);
const SUBS = ['preview', 'apply', 'undo', 'status', 'fixtures'];
const BOOL = new Set(['confirm', 'md']);
const invalid = (m) => new KitExit(m, 1);
const refuse = (m) => new KitExit(m, 2);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const clip = (s, n = 120) => { const t = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

function parseArgs(args) {
  let sub; const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) { if (sub !== undefined) throw invalid(`unexpected argument "${clip(a, 40)}"`); sub = a; continue; }
    const k = a.slice(2);
    if (BOOL.has(k)) { flags[k] = true; continue; }
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`--${k} needs a value`);
    flags[k] = v; i++;
  }
  return { sub, flags };
}

// ================================================================ decoding

/** Bytes → { text, encoding, guessed }. Throws a refusal for NUL bytes with no BOM. */
export function decode(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return { text: new TextDecoder('utf-8').decode(buf.subarray(3)), encoding: 'utf-8-bom', guessed: false };
  if (buf[0] === 0xff && buf[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(buf.subarray(2)), encoding: 'utf-16le', guessed: false };
  if (buf[0] === 0xfe && buf[1] === 0xff) {
    const sw = Buffer.from(buf.subarray(2)); sw.swap16();
    return { text: new TextDecoder('utf-16le').decode(sw), encoding: 'utf-16be', guessed: false };
  }
  if (buf.includes(0)) throw refuse('the file has NUL bytes and no byte-order mark (UTF-16 without a BOM, or not a text file): save it as UTF-8 and try again');
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(buf), encoding: 'utf-8', guessed: false }; } catch {}
  let text;
  try { text = new TextDecoder('windows-1252').decode(buf); } catch { text = buf.toString('latin1'); }
  return { text, encoding: 'windows-1252', guessed: true };
}

// ================================================================ parsing

/** RFC 4180 CSV with quotes, embedded newlines and CRLF/LF/CR endings. Returns rows of { cells, line }. */
export function parseDelimited(text, delim) {
  const rows = []; let cells = []; let cell = ''; let q = false; let line = 1; let start = 1; let quotedCell = false;
  const endCell = () => { cells.push(quotedCell ? cell : cell.trim()); cell = ''; quotedCell = false; };
  const endRow = () => { endCell(); rows.push({ cells, line: start }); cells = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else { if (c === '\n' || (c === '\r' && text[i + 1] !== '\n')) line++; cell += c; }
      continue;
    }
    if (c === '"' && cell.trim() === '') { q = true; quotedCell = true; cell = ''; continue; }
    if (c === delim) { endCell(); continue; }
    if (c === '\r' || c === '\n') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow(); line++; start = line; continue;
    }
    cell += c;
  }
  if (q) throw refuse(`a quote opened on line ${start} never closes`);
  if (cell !== '' || cells.length) endRow();
  return rows;
}

export function sniffDelimiter(firstLine) {
  const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length - 1]);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 0 ? counts[0][0] : ',';
}

const norm = (h) => String(h).replace(/^\ufeff/, '').trim().toLowerCase().replace(/[\s_-]+/g, '');

/** Text + format → { header, records: [{ line, values: {col: raw}, width_ok, extra }] } */
export function toRecords(text, format) {
  if (format === 'json') {
    let data; try { data = JSON.parse(text); } catch (e) { throw refuse(`the JSON does not parse: ${clip(e.message, 80)}`); }
    if (!Array.isArray(data)) throw refuse('the JSON must be an array of objects');
    const header = [...new Set(data.flatMap((o) => (o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o) : [])))];
    return { header, records: data.map((o, i) => ({ line: i + 1, values: o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v))])) : null, width_ok: true })) };
  }
  const delim = format === 'tsv' ? '\t' : sniffDelimiter(text.split(/\r\n|\n|\r/, 1)[0]);
  const rows = parseDelimited(text, delim);
  while (rows.length && rows[0].cells.every((c) => c === '')) rows.shift();
  if (!rows.length) throw refuse('the file is empty');
  const header = rows[0].cells;
  const records = rows.slice(1).filter((r) => !r.cells.every((c) => c === '')).map((r) => ({
    line: r.line, width_ok: r.cells.length === header.length, count: r.cells.length,
    values: Object.fromEntries(header.map((h, i) => [h, r.cells[i] ?? ''])),
  }));
  return { header, records, delimiter: delim };
}

// ================================================================ validation

export function checkSchema(schema) {
  if (!schema || typeof schema !== 'object' || !schema.columns || typeof schema.columns !== 'object') throw invalid('schema needs "columns": { name: { type, required } }');
  for (const [k, c] of Object.entries(schema.columns)) if (!TYPES.has(c?.type || 'text')) throw invalid(`column ${k}: type must be one of ${[...TYPES].join(', ')}`);
  const key = Array.isArray(schema.key) ? schema.key : (schema.key ? [schema.key] : []);
  for (const k of key) if (!schema.columns[k]) throw invalid(`key column ${k} is not in columns`);
  return { columns: schema.columns, key };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** raw text → { value } or { error } by type. */
export function coerce(raw, type) {
  const s = String(raw).trim();
  if (type === 'number' || type === 'integer') {
    const t = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s;
    if (!/^-?(\d+(\.\d+)?|\.\d+)$/.test(t)) return { error: `"${clip(s, 30)}" is not a number` };
    const n = Number(t);
    if (type === 'integer' && !Number.isInteger(n)) return { error: `"${clip(s, 30)}" is not a whole number` };
    return { value: n };
  }
  if (type === 'date') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return { error: `"${clip(s, 30)}" is not a date in YYYY-MM-DD (a date like 03/04/2026 is ambiguous)` };
    const d = new Date(`${s}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.getUTCMonth() + 1 !== Number(m[2])) return { error: `"${s}" is not a real date` };
    return { value: s };
  }
  if (type === 'email') return EMAIL.test(s) ? { value: s } : { error: `"${clip(s, 40)}" is not an email address` };
  if (type === 'boolean') {
    const b = { true: true, yes: true, y: true, 1: true, false: false, no: false, n: false, 0: false }[s.toLowerCase()];
    return b === undefined ? { error: `"${clip(s, 20)}" is not yes/no` } : { value: b };
  }
  return { value: s.normalize('NFC') };
}

export const keyOf = (row, key) => (key.length ? key.map((k) => String(row[k] ?? '').trim().toLowerCase().normalize('NFC')).join('\u0001') : null);

/** The whole preview, pure: records + schema + existing store rows → classified rows and file-level problems. */
export function classify({ header, records }, schema, existing = []) {
  const { columns, key } = checkSchema(schema);
  const map = {}; const unknown = [];
  for (const h of header) {
    const col = Object.keys(columns).find((c) => norm(c) === norm(h));
    if (col && !Object.values(map).includes(col)) map[h] = col; else unknown.push(clip(h, 40));
  }
  const missing = Object.entries(columns).filter(([c, d]) => d.required && !Object.values(map).includes(c)).map(([c]) => c);
  if (missing.length) return { fatal: `missing required column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`, unknown_columns: unknown, rows: [] };
  const inStore = new Set(existing.map((r) => keyOf(r, key)).filter(Boolean));
  const seen = new Map();
  const rows = records.map((r) => {
    if (!r.values) return { line: r.line, status: 'bad', reasons: ['not an object'] };
    if (!r.width_ok) return { line: r.line, status: 'bad', reasons: [`has ${r.count} cells, the header has ${header.length}`] };
    const row = {}; const reasons = []; const warnings = [];
    for (const [h, col] of Object.entries(map)) {
      const raw = r.values[h] ?? '';
      const def = columns[col];
      if (String(raw).trim() === '') { if (def.required) reasons.push(`${col} is empty`); continue; }
      const c = coerce(raw, def.type || 'text');
      if (c.error) reasons.push(`${col}: ${c.error}`); else row[col] = c.value;
      if (typeof c.value === 'string' && /^[=+\-@]/.test(c.value)) warnings.push(`${col} starts with ${c.value[0]} (formula-like, kept as text)`);
    }
    if (reasons.length) return { line: r.line, status: 'bad', reasons };
    const k = keyOf(row, key);
    if (k !== null && seen.has(k)) return { line: r.line, status: 'duplicate', of_line: seen.get(k), row };
    if (k !== null) seen.set(k, r.line);
    if (k !== null && inStore.has(k)) return { line: r.line, status: 'exists', row };
    return { line: r.line, status: 'ok', row, ...(warnings.length ? { warnings } : {}) };
  });
  return { fatal: null, unknown_columns: unknown, rows };
}

export function counts(rows) {
  const c = { total: rows.length, ok: 0, bad: 0, duplicate: 0, exists: 0, warnings: 0 };
  for (const r of rows) { c[r.status]++; if (r.warnings) c.warnings++; }
  return c;
}

// ================================================================ store

async function loadStore(file) {
  const s = await readJsonState(file, { fallback: null });
  if (s === null) return { version: 1, rows: [], batches: [] };
  if (!s || s.version !== 1 || !Array.isArray(s.rows) || !Array.isArray(s.batches)) throw invalid(`${file} is not a file-import store (version 1)`);
  return s;
}
const storeRev = (s) => sha(JSON.stringify(s)).slice(0, 16);

function previewMd(p) {
  const c = p.counts;
  const out = [`# Import preview ${p.id}`, '', `File: ${p.file} (${p.format}, ${p.encoding}${p.encoding_guessed ? ', guessed: check accents and symbols below' : ''})`, ''];
  if (p.fatal) return [...out, `**Cannot import:** ${p.fatal}`, ''].join('\n');
  if (p.repeat) out.push(`**Already imported** as batch ${p.repeat}. Undo that batch first if you mean to import it again.`, '');
  out.push(`| Will import | Problems | Duplicates in file | Already there | Warnings |`, `|---|---|---|---|---|`, `| ${c.ok} | ${c.bad} | ${c.duplicate} | ${c.exists} | ${c.warnings} |`, '');
  if (p.unknown_columns.length) out.push(`Ignored columns: ${p.unknown_columns.join(', ')}`, '');
  const probs = p.rows.filter((r) => r.status !== 'ok' || r.warnings).slice(0, LIMITS.shown);
  if (probs.length) {
    out.push('| Line | What | Detail |', '|---|---|---|');
    for (const r of probs) {
      const what = { bad: 'skipped', duplicate: 'duplicate', exists: 'already there', ok: 'warning' }[r.status];
      const detail = r.status === 'bad' ? r.reasons.join('; ') : r.status === 'duplicate' ? `same key as line ${r.of_line}` : r.status === 'exists' ? 'same key as a saved record' : r.warnings.join('; ');
      out.push(`| ${r.line} | ${what} | ${detail.replace(/\|/g, '/')} |`);
    }
    out.push('');
  }
  out.push(`Nothing is saved until you confirm. Undo removes the whole import.`, '');
  return out.join('\n');
}

// ================================================================ fixtures

export const FIXTURE_SCHEMA = { key: ['email'], columns: { name: { type: 'text', required: true }, email: { type: 'email', required: true }, amount: { type: 'number' }, joined: { type: 'date' } } };

/** The hard files and what a correct importer reports for each, run in order against one empty store. */
export function fixtureSet() {
  const clean = 'name,email,amount,joined\r\nAda Lovelace,ada@example.com,12.50,2026-01-05\r\nGrace Hopper,grace@example.com,"1,200",2026-02-10\r\n';
  const files = [
    { name: '01-clean.csv', bytes: Buffer.from(clean), expect: { ok: 2, bad: 0, duplicate: 0, exists: 0, encoding: 'utf-8' }, then: 'apply' },
    { name: '02-repeat.csv', bytes: Buffer.from(clean), expect: { repeat: true, ok: 0, exists: 2 }, then: 'apply-refused' },
    { name: '03-bad-rows.csv', bytes: Buffer.from('Name, E-mail ,Amount,Joined,Notes\nAlan Turing,alan@example.com,abc,2026-03-01,x\n,blank@example.com,1,2026-03-02,x\nKatherine Johnson,katherine,2,2026-03-03,x\nMary Jackson,mary@example.com,3,03/04/2026,x\nDorothy Vaughan,dorothy@example.com,4\n\n"Hedy, Lamarr",hedy@example.com,5,2026-02-30,x\nRadia Perlman,radia@example.com,6,2026-03-06,x\n'), expect: { ok: 1, bad: 6, unknown_columns: ['Notes'] }, then: 'apply' },
    { name: '04-duplicates.csv', bytes: Buffer.from('name,email\nLinus,linus@example.com\nLinus T,LINUS@example.com \nAda again,ada@example.com\nMargaret,margaret@example.com\n'), expect: { ok: 2, duplicate: 1, exists: 1 }, then: 'apply' },
    { name: '05-utf8-bom-semicolon.csv', bytes: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('name;email;amount\nJosé Núñez;jose@example.com;7\nZoë Ångström;zoe@example.com;8\n')]), expect: { ok: 2, encoding: 'utf-8-bom' }, then: 'apply' },
    { name: '06-utf16le.csv', bytes: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('name,email\r\nFrançoise,francoise@example.com\r\n', 'utf16le')]), expect: { ok: 1, encoding: 'utf-16le' }, then: 'apply' },
    { name: '07-windows-1252.csv', bytes: Buffer.from('name,email\nRené Müller,rene@example.com\n', 'latin1'), expect: { ok: 1, encoding: 'windows-1252', encoding_guessed: true, names: ['René Müller'] }, then: 'apply' },
    { name: '08-formula-and-quotes.csv', bytes: Buffer.from('name,email\n"=HYPERLINK(""http://x"")",formula@example.com\n"Line\nbreak",multi@example.com\n'), expect: { ok: 2, warnings: 1 }, then: 'apply' },
    { name: '09-missing-column.csv', bytes: Buffer.from('name,amount\nNo Email,1\n'), expect: { fatal: true }, then: 'apply-refused' },
    { name: '10-records.json', bytes: Buffer.from(JSON.stringify([{ name: 'Barbara Liskov', email: 'barbara@example.com', amount: 9 }, { name: 'No mail' }, 'oops'])), expect: { ok: 1, bad: 2 }, then: 'apply' },
    { name: '11-utf16-no-bom.csv', bytes: Buffer.from('name,email\n', 'utf16le'), expect: { refused: true }, then: 'none' },
  ];
  return { schema: FIXTURE_SCHEMA, files, final: { rows_after_all: 12, undo_last_removes: 1 } };
}

// ================================================================ run

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (!SUBS.includes(sub)) throw invalid(`unknown subcommand "${clip(sub ?? '', 40)}": ${SUBS.join(', ')}`);
  const stateDir = path.resolve(io.cwd, flags.state || DEFAULT_STATE);

  if (sub === 'fixtures') {
    if (!flags.out) throw invalid('--out <dir> is required');
    const out = path.resolve(io.cwd, flags.out);
    await fs.mkdir(out, { recursive: true });
    const set = fixtureSet();
    for (const f of set.files) await fs.writeFile(path.join(out, f.name), f.bytes);
    await fs.writeFile(path.join(out, 'schema.json'), JSON.stringify(set.schema, null, 2) + '\n');
    const expected = { note: 'Run in order against one empty store. "then" is what to do after the preview. A correct importer reports these counts.', files: set.files.map(({ name, expect, then }) => ({ name, expect, then })), final: set.final };
    await fs.writeFile(path.join(out, 'expected.json'), JSON.stringify(expected, null, 2) + '\n');
    return { out, files: set.files.map((f) => f.name), schema: 'schema.json', expected: 'expected.json' };
  }

  if (sub === 'preview') {
    if (!flags.file || !flags.schema) throw invalid('--file and --schema are required');
    const filePath = path.resolve(io.cwd, flags.file);
    let st; try { st = await fs.stat(filePath); } catch (e) { throw invalid(`cannot read --file: ${e.code || e.message}`); }
    if (!st.isFile()) throw invalid('--file is not a file');
    if (st.size > LIMITS.bytes) throw refuse(`the file is ${st.size} bytes; the limit is ${LIMITS.bytes}`);
    const buf = await fs.readFile(filePath);
    let schema; try { schema = JSON.parse(await fs.readFile(path.resolve(io.cwd, flags.schema), 'utf-8')); } catch (e) { throw invalid(`cannot read --schema: ${e.code || clip(e.message, 80)}`); }
    checkSchema(schema);
    const ext = path.extname(filePath).toLowerCase();
    const format = ext === '.json' ? 'json' : ext === '.tsv' || ext === '.tab' ? 'tsv' : 'csv';
    const { text, encoding, guessed } = decode(buf);
    const parsed = toRecords(text, format);
    if (parsed.records.length > LIMITS.rows) throw refuse(`the file has ${parsed.records.length} rows; the limit is ${LIMITS.rows}`);
    const storeFile = path.resolve(io.cwd, flags.store || path.join(stateDir, 'store.json'));
    const store = await loadStore(storeFile);
    const c = classify(parsed, schema, store.rows);
    const fileSha = sha(buf);
    const repeat = store.batches.find((b) => b.file_sha === fileSha && !b.undone)?.id || null;
    const id = sha(`${fileSha}|${JSON.stringify(schema)}|${storeRev(store)}`).slice(0, 12);
    const p = { version: 1, id, created: new Date().toISOString(), file: path.basename(filePath), file_sha: fileSha, format, encoding, encoding_guessed: guessed,
      store: storeFile, store_rev: storeRev(store), repeat, fatal: c.fatal, unknown_columns: c.unknown_columns, counts: counts(c.rows), rows: c.rows };
    await fs.mkdir(path.join(stateDir, 'previews'), { recursive: true });
    await writeJsonAtomic(path.join(stateDir, 'previews', `${id}.json`), p);
    if (flags.md) return { raw: previewMd(p) };
    return { preview: id, file: p.file, format, encoding, encoding_guessed: guessed, repeat, fatal: c.fatal, unknown_columns: c.unknown_columns, counts: p.counts,
      problems: c.rows.filter((r) => r.status !== 'ok' || r.warnings).slice(0, LIMITS.shown).map(({ row, ...r }) => r),
      next: c.fatal ? 'fix the file and preview again' : repeat ? `already imported as ${repeat}: undo it first to import again` : `show the person this preview; on their yes: apply --preview ${id} --confirm` };
  }

  if (sub === 'apply') {
    if (!flags.preview || !/^[0-9a-f]{12}$/.test(flags.preview)) throw invalid('--preview <id> (12 hex) is required');
    const pfile = path.join(stateDir, 'previews', `${flags.preview}.json`);
    const p = await readJsonState(pfile, { fallback: null });
    if (!p) throw invalid(`no preview ${flags.preview}`);
    if (!flags.confirm) throw refuse('nothing is imported without --confirm: show the preview and ask first');
    if (p.fatal) throw refuse(`this file cannot import: ${p.fatal}`);
    return withStateLock(p.store, async () => {
      const store = await loadStore(p.store);
      if (storeRev(store) !== p.store_rev) throw refuse('the data changed since this preview: preview again');
      const again = store.batches.find((b) => b.file_sha === p.file_sha && !b.undone);
      if (again) throw refuse(`this file is already imported as batch ${again.id}; undo it first to import it again`);
      const rows = p.rows.filter((r) => r.status === 'ok').map((r) => r.row);
      const id = `b${String(store.batches.length + 1).padStart(3, '0')}-${p.id.slice(0, 6)}`;
      store.rows.push(...rows.map((r) => ({ ...r, _batch: id })));
      store.batches.push({ id, file: p.file, file_sha: p.file_sha, at: new Date().toISOString(), count: rows.length, skipped: p.counts.total - rows.length, undone: false });
      await fs.mkdir(path.dirname(p.store), { recursive: true });
      await writeJsonAtomic(p.store, store);
      return { batch: id, imported: rows.length, skipped: p.counts.total - rows.length, undo: `undo --batch ${id} --store ${p.store}` };
    });
  }

  const storeFile = path.resolve(io.cwd, flags.store || path.join(stateDir, 'store.json'));
  if (sub === 'status') {
    const store = await loadStore(storeFile);
    return { store: storeFile, rows: store.rows.length, batches: store.batches };
  }
  // undo
  if (!flags.batch) throw invalid('--batch <id> is required');
  return withStateLock(storeFile, async () => {
    const store = await loadStore(storeFile);
    const b = store.batches.find((x) => x.id === flags.batch);
    if (!b) throw refuse(`no batch ${clip(flags.batch, 40)}`);
    if (b.undone) throw refuse(`batch ${b.id} is already undone`);
    const before = store.rows.length;
    store.rows = store.rows.filter((r) => r._batch !== b.id);
    Object.assign(b, { undone: true, undone_at: new Date().toISOString() });
    await writeJsonAtomic(storeFile, store);
    return { batch: b.id, removed: before - store.rows.length, rows: store.rows.length };
  });
}
