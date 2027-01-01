/**
 * Tests for the kit file-import verb (the contract of /w-file-import) and the /w-file-import and /import command content.
 * The end-to-end test plays a made-up contacts app: every hard file from `fixtures`, in order, against one store,
 * checked against the fixtures' own expected.json, then undo.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { decode, parseDelimited, sniffDelimiter, coerce, classify, toRecords, FIXTURE_SCHEMA } from '../src/lib/kit/file-import.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');
async function tmp() { return fs.mkdtemp(path.join(os.tmpdir(), 'file-import-')); }
function kit(dir, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'file-import', ...args], { cwd: dir, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}

describe('file-import — decoding and parsing', () => {
  it('reads UTF-8, UTF-8 with a BOM, UTF-16 LE and BE, and flags Windows-1252 as a guess', () => {
    assert.equal(decode(Buffer.from('né')).encoding, 'utf-8');
    assert.deepEqual(decode(Buffer.from([0xef, 0xbb, 0xbf, 0x61])), { text: 'a', encoding: 'utf-8-bom', guessed: false });
    assert.equal(decode(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('né', 'utf16le')])).text, 'né');
    const be = Buffer.from('né', 'utf16le'); be.swap16();
    assert.equal(decode(Buffer.concat([Buffer.from([0xfe, 0xff]), be])).text, 'né');
    const w = decode(Buffer.from('René', 'latin1'));
    assert.equal(w.text, 'René'); assert.equal(w.guessed, true);
  });
  it('refuses NUL bytes without a BOM', () => {
    assert.throws(() => decode(Buffer.from('ab', 'utf16le')), (e) => e.code === 2);
  });
  it('parses quotes, doubled quotes, embedded newlines and all three line endings', () => {
    const rows = parseDelimited('a,b\r\n"x, y","say ""hi"""\n"two\nlines",z\rlast,1', ',');
    assert.deepEqual(rows.map((r) => r.cells), [['a', 'b'], ['x, y', 'say "hi"'], ['two\nlines', 'z'], ['last', '1']]);
    assert.deepEqual(rows.map((r) => r.line), [1, 2, 3, 5]);
    assert.throws(() => parseDelimited('a\n"open', ','), (e) => e.code === 2);
  });
  it('sniffs comma, semicolon and tab from the header', () => {
    assert.equal(sniffDelimiter('a;b;c'), ';'); assert.equal(sniffDelimiter('a\tb'), '\t'); assert.equal(sniffDelimiter('single'), ',');
  });
  it('coerces by type and refuses ambiguous or impossible dates', () => {
    assert.deepEqual(coerce('1,200.5', 'number'), { value: 1200.5 });
    assert.ok(coerce('1,2', 'number').error);
    assert.ok(coerce('2.5', 'integer').error);
    assert.deepEqual(coerce('2026-02-28', 'date'), { value: '2026-02-28' });
    assert.ok(coerce('2026-02-30', 'date').error);
    assert.match(coerce('03/04/2026', 'date').error, /ambiguous/);
    assert.deepEqual(coerce('Yes', 'boolean'), { value: true });
    assert.ok(coerce('bob', 'email').error);
  });
});

describe('file-import — classify', () => {
  const recs = (text) => toRecords(text, 'csv');
  it('fails the whole file on a missing required column and ignores unknown columns', () => {
    assert.match(classify(recs('name,amount\nx,1\n'), FIXTURE_SCHEMA).fatal, /email/);
    assert.deepEqual(classify(recs(' Name ,E-Mail,Extra\nx,x@e.co,1\n'), FIXTURE_SCHEMA).unknown_columns, ['Extra']);
  });
  it('flags duplicates in the file (first wins, case and spaces ignored) and rows already saved', () => {
    const c = classify(recs('name,email\na,A@e.co\nb, a@e.co \nc,c@e.co\n'), FIXTURE_SCHEMA, [{ email: 'c@e.co' }]);
    assert.deepEqual(c.rows.map((r) => r.status), ['ok', 'duplicate', 'exists']);
    assert.equal(c.rows[1].of_line, 2);
  });
  it('flags formula-like text but not negative numbers', () => {
    const c = classify(recs('name,email,amount\n=1+1,f@e.co,-5\n'), FIXTURE_SCHEMA);
    assert.equal(c.rows[0].status, 'ok'); assert.equal(c.rows[0].warnings.length, 1); assert.equal(c.rows[0].row.amount, -5);
  });
});

describe('file-import — a made-up contacts app, every hard file in order', () => {
  it('matches expected.json for each fixture, refuses repeats and unconfirmed imports, and undoes one batch', async () => {
    const dir = await tmp();
    const fx = kit(dir, 'fixtures', '--out', 'fx');
    assert.equal(fx.code, 0, fx.err);
    const expected = JSON.parse(await fs.readFile(path.join(dir, 'fx', 'expected.json'), 'utf-8'));
    let lastBatch = null;
    for (const f of expected.files) {
      const p = kit(dir, 'preview', '--file', `fx/${f.name}`, '--schema', 'fx/schema.json');
      if (f.expect.refused) { assert.equal(p.code, 2, f.name); continue; }
      assert.equal(p.code, 0, `${f.name}: ${p.err}`);
      const j = p.json;
      for (const k of ['ok', 'bad', 'duplicate', 'exists', 'warnings']) if (k in f.expect) assert.equal(j.counts[k], f.expect[k], `${f.name} ${k}`);
      if (f.expect.encoding) assert.equal(j.encoding, f.expect.encoding, f.name);
      if (f.expect.encoding_guessed) assert.equal(j.encoding_guessed, true, f.name);
      if (f.expect.repeat) assert.ok(j.repeat, f.name);
      if (f.expect.fatal) assert.ok(j.fatal, f.name);
      if (f.expect.unknown_columns) assert.deepEqual(j.unknown_columns, f.expect.unknown_columns, f.name);
      if (f.then === 'apply') {
        assert.equal(kit(dir, 'apply', '--preview', j.preview).code, 2, `${f.name}: no --confirm must refuse`);
        const a = kit(dir, 'apply', '--preview', j.preview, '--confirm');
        assert.equal(a.code, 0, `${f.name}: ${a.err}`);
        assert.equal(a.json.imported, f.expect.ok, f.name);
        lastBatch = a.json.batch;
      } else if (f.then === 'apply-refused') {
        assert.equal(kit(dir, 'apply', '--preview', j.preview, '--confirm').code, 2, f.name);
      }
    }
    const store = path.join(dir, '.claude', 'kit', 'file-import', 'store.json');
    const s = JSON.parse(await fs.readFile(store, 'utf-8'));
    assert.equal(s.rows.length, expected.final.rows_after_all);
    assert.ok(s.rows.some((r) => r.name === 'René Müller'), 'Windows-1252 accents survive');
    assert.ok(s.rows.some((r) => r.name === 'José Núñez'), 'UTF-8 accents survive');
    const u = kit(dir, 'undo', '--batch', lastBatch, '--store', store);
    assert.equal(u.code, 0, u.err);
    assert.equal(u.json.removed, expected.final.undo_last_removes);
    assert.equal(kit(dir, 'undo', '--batch', lastBatch, '--store', store).code, 2, 'undo twice refuses');
  });

  it('refuses a stale preview and allows a re-import after undo', async () => {
    const dir = await tmp();
    await fs.writeFile(path.join(dir, 's.json'), JSON.stringify(FIXTURE_SCHEMA));
    await fs.writeFile(path.join(dir, 'a.csv'), 'name,email\nA,a@e.co\n');
    await fs.writeFile(path.join(dir, 'b.csv'), 'name,email\nB,b@e.co\n');
    const pa = kit(dir, 'preview', '--file', 'a.csv', '--schema', 's.json').json;
    const pb = kit(dir, 'preview', '--file', 'b.csv', '--schema', 's.json').json;
    const a = kit(dir, 'apply', '--preview', pa.preview, '--confirm').json;
    assert.equal(kit(dir, 'apply', '--preview', pb.preview, '--confirm').code, 2, 'store moved since preview b');
    const store = path.join(dir, '.claude', 'kit', 'file-import', 'store.json');
    assert.equal(kit(dir, 'undo', '--batch', a.batch, '--store', store).json.rows, 0);
    const again = kit(dir, 'preview', '--file', 'a.csv', '--schema', 's.json').json;
    assert.equal(again.repeat, null); assert.equal(again.counts.ok, 1);
    assert.equal(kit(dir, 'apply', '--preview', again.preview, '--confirm').code, 0);
  });

  it('prints a readable markdown preview', async () => {
    const dir = await tmp();
    kit(dir, 'fixtures', '--out', 'fx');
    const md = kit(dir, 'preview', '--file', 'fx/03-bad-rows.csv', '--schema', 'fx/schema.json', '--md').out;
    assert.match(md, /\| Will import \|/); assert.match(md, /ambiguous/); assert.match(md, /Nothing is saved until you confirm/);
  });
});

describe('/w-file-import and /import', () => {
  const cmds = getCommands();
  it('the command names the verb, the confirm, the undo and the hard files', () => {
    const c = cmds['w-file-import'].content;
    for (const s of ['cli.js file-import', 'fixtures', 'expected.json', '--confirm', 'undo', 'Windows-1252', 'repeat']) assert.ok(c.includes(s), s);
  });
  it('the alias hands over to the command', () => {
    assert.match(cmds.import.content, /\.shortcuts:w-file-import/);
  });
  it('the repo copies match the plugin', async () => {
    for (const n of ['w-file-import', 'import']) {
      assert.equal(await fs.readFile(path.join(ROOT, '.claude', 'commands', '.shortcuts', `${n}.md`), 'utf-8'), cmds[n].content, n);
    }
  });
});
