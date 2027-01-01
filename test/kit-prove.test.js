/**
 * Tests for the kit prove verb (the ledger of a prove-it build: a shared core, items that each prove one limit with one
 * measured pass number) and the /w-prove-it (/prove) command that drives it. The "made-up work" run at the bottom walks
 * a whole invented build (a tiny chart library and three charts) through every step the command takes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { checkItems, gate, isFeeling, valueFromOutput } from '../src/lib/kit/prove.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');
const commands = getCommands();

const item = (o = {}) => ({
  id: 'bars', title: 'Bar chart', what: 'bars that grow in', limit: 'many shapes at once',
  pass: { metric: 'frame_ms', op: 'at_most', value: 8, text: '5,000 bars at 8 ms of work a frame or less' },
  steps: ['opens the page', 'sees the bars', 'hovers one'], success: 'reads one value in the first visit',
  misses: ['bars too thin to hover'], never: 'a bar drawn at the wrong height', ...o,
});

const made = { core: 'a tiny chart library: scales, axes, a canvas and replay from a seed', items: [
  item(),
  item({ id: 'line', title: 'Line chart', limit: 'long series', pass: { metric: 'memory_mb', op: 'at_most', value: 5, text: '1,000,000 points: memory grows 5 MB or less' } }),
  item({ id: 'share', title: 'Shared chart link', limit: 'state in a link', pass: { metric: 'same_after_reload', op: 'is', value: true, text: 'a chart sent as a link looks the same when opened, 200 of 200' } }),
] };

async function tmp() { return fs.mkdtemp(path.join(os.tmpdir(), 'prove-')); }
function kit(dir, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'prove', ...args, '--state', 'prove.json'], { cwd: dir, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, json, out: r.stdout, err: r.stderr };
}
async function write(dir, name, v) { await fs.writeFile(path.join(dir, name), typeof v === 'string' ? v : JSON.stringify(v)); return name; }

describe('prove — the items file', () => {
  it('passes a complete file', () => assert.deepEqual(checkItems(made).failures, []));

  it('refuses a pass number that is a feeling, a missing number and two items proving the same limit', () => {
    const f = checkItems({ core: 'c', items: [
      item({ pass: { metric: 'fun', op: 'at_least', value: 4, text: 'players find it fun' } }),
      item({ id: 'b2', pass: { metric: 'x', op: 'at_most', value: 'low', text: 'low' } }),
    ] }).failures;
    assert.ok(f.some((x) => /is a feeling/.test(x)), f.join('\n'));
    assert.ok(f.some((x) => /pass.value must be a number/.test(x)));
    assert.ok(f.some((x) => /already proved by bars/.test(x)));
  });

  it('refuses fewer than two steps, no misses, a duplicate id and a person in the file', () => {
    const f = checkItems({ core: 'c', items: [item({ steps: ['one'], misses: [] }), item({ limit: 'other', success: 'mail a@b.co' })] }).failures;
    assert.ok(f.some((x) => /steps needs two/.test(x)));
    assert.ok(f.some((x) => /misses needs/.test(x)));
    assert.ok(f.some((x) => /id is used twice/.test(x)));
    assert.ok(f.some((x) => /names a person/.test(x)));
  });

  it('reads the last METRIC line of a script for the item metric', () => {
    assert.equal(valueFromOutput('METRIC frame_ms=9\nnoise\nMETRIC other=1\nMETRIC frame_ms=7.5\n', 'frame_ms'), '7.5');
    assert.throws(() => valueFromOutput('METRIC other=1', 'frame_ms'), /no "METRIC frame_ms/);
  });
});

describe('prove — the rules', () => {
  it('one item at a time, keep only when the pass number is met with walks and a lesson', async () => {
    const d = await tmp();
    assert.equal(kit(d, 'init', '--items', await write(d, 'items.json', made)).code, 0);
    assert.equal(kit(d, 'start', '--item', 'bars').code, 0);
    const second = kit(d, 'start', '--item', 'line');
    assert.equal(second.code, 2); assert.match(second.err, /bars is still open/);
    assert.equal(kit(d, 'measure', '--item', 'bars', '--value', '9.1', '--source', 'node bench/bars.js').json.met, false);
    const lesson = await write(d, 'l.txt', 'Batch the bars into one draw call; one call per bar cost 9 ms.');
    const early = kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', lesson);
    assert.equal(early.code, 2); assert.match(early.err, /does not meet/);
    assert.equal(kit(d, 'verdict', '--item', 'bars', '--verdict', 'fix').json.attempt, 2);
    assert.equal(kit(d, 'measure', '--item', 'bars', '--metric-file', await write(d, 'b.txt', 'METRIC frame_ms=6.2\n'), '--source', 'node bench/bars.js').json.met, true);
    const noWalks = kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', lesson);
    assert.equal(noWalks.code, 2); assert.match(noWalks.err, /no walks/);
    assert.equal(kit(d, 'walks', '--item', 'bars', '--tried', '5', '--reached', '4').code, 0);
    const kept = kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', lesson, '--tokens', '120000');
    assert.equal(kept.code, 0, kept.err); assert.match(kept.json.verdict, /fixed \(kept after 1 fix\)/);
  });

  it('measure needs a source; a verdict other than fix needs a lesson; reached cannot pass tried', async () => {
    const d = await tmp();
    kit(d, 'init', '--items', await write(d, 'items.json', made)); kit(d, 'start', '--item', 'bars');
    assert.equal(kit(d, 'measure', '--item', 'bars', '--value', '3').code, 1);
    assert.equal(kit(d, 'walks', '--item', 'bars', '--tried', '2', '--reached', '3').code, 1);
    assert.match(kit(d, 'verdict', '--item', 'bars', '--verdict', 'drop').err, /needs --lesson-file/);
    assert.equal(kit(d, 'verdict', '--item', 'bars', '--verdict', 'fix').code, 2, 'a fix needs a number to beat');
  });

  it('a core change reopens earlier items: retests come first, a broken one is reopened', async () => {
    const d = await tmp();
    kit(d, 'init', '--items', await write(d, 'items.json', made));
    const lesson = await write(d, 'l.txt', 'A lesson long enough to count as one.');
    for (const [id, v] of [['bars', '5'], ['line', '3']]) {
      kit(d, 'start', '--item', id); kit(d, 'measure', '--item', id, '--value', v, '--source', 'bench');
      kit(d, 'walks', '--item', id, '--tried', '3', '--reached', '3'); assert.equal(kit(d, 'verdict', '--item', id, '--verdict', 'keep', '--lesson-file', lesson).code, 0);
    }
    assert.deepEqual(kit(d, 'core-changed', '--reason', 'canvas now pools buffers').json.retest, ['bars', 'line']);
    assert.equal(kit(d, 'next').json.action, 'retest');
    assert.equal(kit(d, 'start', '--item', 'share').code, 2);
    assert.equal(kit(d, 'measure', '--item', 'bars', '--value', '4', '--source', 'bench').json.outcome, 'meets');
    assert.match(kit(d, 'measure', '--item', 'line', '--value', '7', '--source', 'bench').json.outcome, /reopened/);
    const st = kit(d, 'status').json;
    assert.deepEqual(st.retests, []);
    assert.equal(st.list.find((x) => x.id === 'line').status, 'open');
  });

  it('check fails until every item is closed with a lesson, and names each failure', async () => {
    const d = await tmp();
    kit(d, 'init', '--items', await write(d, 'items.json', made));
    const c = kit(d, 'check');
    assert.equal(c.code, 2); assert.equal(c.json.failures.length, 3);
    assert.equal(gate({ items: [] }).ok, true);
  });

  it('init refuses a second ledger in the same file and a bad items file with exit 2', async () => {
    const d = await tmp();
    assert.equal(kit(d, 'init', '--items', await write(d, 'bad.json', { core: 'c', items: [item({ pass: null })] })).code, 2);
    assert.equal(kit(d, 'init', '--items', await write(d, 'items.json', made)).code, 0);
    assert.equal(kit(d, 'init', '--items', 'items.json').code, 2);
  });
});

describe('prove — holes a fresh review found', () => {
  const lesson = 'A lesson long enough to count as one.';
  async function open(d) {
    kit(d, 'init', '--items', await write(d, 'items.json', made)); kit(d, 'start', '--item', 'bars');
    kit(d, 'measure', '--item', 'bars', '--value', '5', '--source', 'bench'); kit(d, 'walks', '--item', 'bars', '--tried', '3', '--reached', '3');
    return write(d, 'l.txt', lesson);
  }

  it('a core change during an item makes its number and walks stale: keep needs both again', async () => {
    const d = await tmp(); const l = await open(d);
    assert.equal(kit(d, 'core-changed', '--reason', 'pooled buffers').json.open_needs_measure, 'bars');
    assert.match(kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', l).err, /measure it again/);
    kit(d, 'measure', '--item', 'bars', '--value', '5', '--source', 'bench');
    assert.match(kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', l).err, /no walks on this attempt/);
    kit(d, 'walks', '--item', 'bars', '--tried', '3', '--reached', '2');
    assert.equal(kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', l).code, 0);
  });

  it('walks from before a fix do not count for the next attempt', async () => {
    const d = await tmp(); const l = await open(d);
    kit(d, 'verdict', '--item', 'bars', '--verdict', 'fix');
    kit(d, 'measure', '--item', 'bars', '--value', '4', '--source', 'bench');
    assert.match(kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', l).err, /no walks on this attempt/);
  });

  it('a retest that fails while another item is open queues a reopen instead of sticking', async () => {
    const d = await tmp(); const l = await open(d);
    kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', l);
    kit(d, 'start', '--item', 'line');
    kit(d, 'core-changed', '--reason', 'new canvas');
    assert.match(kit(d, 'measure', '--item', 'bars', '--value', '9', '--source', 'bench').json.outcome, /reopened after the open item/);
    assert.equal(kit(d, 'next').json.action, 'continue');
    kit(d, 'measure', '--item', 'line', '--value', '9', '--source', 'bench');
    kit(d, 'verdict', '--item', 'line', '--verdict', 'drop', '--lesson-file', l);
    assert.deepEqual([kit(d, 'next').json.action, kit(d, 'next').json.item], ['start', 'bars']);
    const st = kit(d, 'start', '--item', 'bars').json;
    assert.equal(st.attempt, 2);
    kit(d, 'measure', '--item', 'bars', '--value', '4', '--source', 'bench'); kit(d, 'walks', '--item', 'bars', '--tried', '3', '--reached', '3');
    assert.match(kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', l).json.verdict, /^kept, reopened 1× by core changes$/);
  });

  it('refuses a numeric id, a blank or hex value, and a feeling hidden in a metric name; lets measurable words through', async () => {
    assert.ok(checkItems({ core: 'c', items: [item({ id: 5 })] }).failures.some((x) => /id must be/.test(x)));
    assert.ok(checkItems({ core: 'c', items: [item({ pass: { metric: 'fun_score', op: 'at_least', value: 4, text: 'rating 4 of 5' } })] }).failures.some((x) => /feeling/.test(x)));
    assert.equal(isFeeling('dropped_frames', '0 dropped frames during a smooth scroll of 60 s'), false);
    assert.equal(isFeeling('strings_ok', 'Polish locale strings all render'), false);
    assert.ok(checkItems({ core: 'c', items: [item(), item({ id: 'b2', limit: 'Many shapes, at once!' })] }).failures.some((x) => /already proved/.test(x)));
    const d = await tmp(); await open(d);
    for (const v of [' ', '0x0', '0b1']) assert.equal(kit(d, 'measure', '--item', 'bars', '--value', v, '--source', 'bench').code, 1, v);
  });

  it('running expectations again keeps the emitter and test added to an item entry', async () => {
    const d = await tmp();
    kit(d, 'init', '--items', await write(d, 'items.json', made));
    kit(d, 'expectations', '--out', 'expectations.json');
    const p = path.join(d, 'expectations.json');
    const doc = JSON.parse(await fs.readFile(p, 'utf-8'));
    Object.assign(doc.expectations[0], { emitter: 'src/bars.js', test: 'test/bars.test.js' });
    await fs.writeFile(p, JSON.stringify(doc));
    kit(d, 'expectations', '--out', 'expectations.json');
    const again = JSON.parse(await fs.readFile(p, 'utf-8')).expectations;
    assert.equal(again.length, 3);
    assert.equal(again.find((e) => e.id === 'item.bars').test, 'test/bars.test.js');
  });
});

describe('prove — made-up work, start to finish', () => {
  it('runs a whole invented build: expectations, three items, a core fix, a drop, a main-app mark, the gate and the report', async () => {
    const d = await tmp();
    // the lead's own core expectation stays when the items are added
    await write(d, 'expectations.json', { expectations: [{ id: 'core.open', feature: 'the library draws a chart', steps: ['page opens', 'first picture'], success: 'a chart within 1 second', target: '100% of charts', window: 'every test run', unit: 'anonymous_id', misses: ['slow phone'] }] });
    assert.equal(kit(d, 'init', '--items', await write(d, 'items.json', made)).code, 0);
    const ex = kit(d, 'expectations', '--out', 'expectations.json');
    assert.equal(ex.code, 0, ex.err); assert.equal(ex.json.others_kept, 1); assert.equal(ex.json.check.ok, true);
    const doc = JSON.parse(await fs.readFile(path.join(d, 'expectations.json'), 'utf-8'));
    assert.deepEqual(doc.expectations.map((e) => e.id), ['core.open', 'item.bars', 'item.line', 'item.share']);
    assert.match(doc.expectations[1].target, /count.*never a rate/);
    // running it twice replaces the items rather than adding them again
    assert.equal(kit(d, 'expectations', '--out', 'expectations.json').json.check.count, 4);

    const lesson = (t) => write(d, `lesson-${t.length}.txt`, t);
    // bars: kept first time
    kit(d, 'start', '--item', 'bars'); kit(d, 'measure', '--item', 'bars', '--value', '6', '--source', 'bench/bars');
    kit(d, 'walks', '--item', 'bars', '--tried', '5', '--reached', '4');
    kit(d, 'verdict', '--item', 'bars', '--verdict', 'keep', '--lesson-file', await lesson('One draw call for all bars keeps 5,000 under 8 ms.'), '--tokens', '90000');
    // line: misses, the core is fixed, bars is retested
    assert.equal(kit(d, 'next').json.item, 'line');
    kit(d, 'start', '--item', 'line'); kit(d, 'measure', '--item', 'line', '--value', '11', '--source', 'bench/line');
    assert.equal(kit(d, 'verdict', '--item', 'line', '--verdict', 'main-app', '--lesson-file', await lesson('A million points needs a worker and typed arrays; the core has neither.')).code, 0);
    assert.deepEqual(kit(d, 'core-changed', '--reason', 'scales moved to typed arrays').json.retest, ['bars', 'line']);
    kit(d, 'measure', '--item', 'bars', '--value', '5.5', '--source', 'bench/bars');
    // a main-app item misses on purpose: its retest records where it stands and never reopens it
    assert.match(kit(d, 'measure', '--item', 'line', '--value', '12', '--source', 'bench/line').json.outcome, /still misses/);
    // share: kept
    kit(d, 'start', '--item', 'share'); kit(d, 'measure', '--item', 'share', '--value', 'true', '--source', 'test/share.test.js');
    kit(d, 'walks', '--item', 'share', '--tried', '4', '--reached', '4');
    kit(d, 'verdict', '--item', 'share', '--verdict', 'keep', '--lesson-file', await lesson('Send the seed and the settings, never the drawn points: 200 of 200 alike.'));

    assert.equal(kit(d, 'next').json.action, 'done');
    const c = kit(d, 'check'); assert.equal(c.code, 0, JSON.stringify(c.json));
    const r = kit(d, 'report');
    assert.equal(r.code, 0);
    assert.match(r.out, /^# Prove-it: a tiny chart library/);
    assert.match(r.out, /\| 1 \| Bar chart \| many shapes at once \| 5,000 bars at 8 ms of work a frame or less \| 5\.5 meets \| 4 of 5 reached \| kept \|/);
    assert.match(r.out, /\| 2 \| Line chart .* main-app \|/);
    assert.match(r.out, /## Lessons/);
    assert.doesNotMatch(r.out, /\d+%/, 'walks are counts, never a rate');
  });
});

describe('/w-prove-it and /prove', () => {
  const c = () => commands['w-prove-it'].content;

  it('is registered, the alias hands over, and the .claude copies match', async () => {
    assert.ok(c().startsWith('# /w-prove-it\n'));
    assert.ok(commands.prove.content.startsWith('# /prove — alias for /w-prove-it\n'));
    assert.match(commands.prove.content, /\.shortcuts:w-prove-it/);
    for (const n of ['w-prove-it', 'prove']) assert.equal(await fs.readFile(path.join(ROOT, '.claude/commands/.shortcuts', `${n}.md`), 'utf-8'), commands[n].content, n);
  });

  it('keeps the order of the run it came from: kickoff, expectations, core, chaos, the item loop, hill climb, chaos again, the human', () => {
    const order = ['Outcome, benefit, feature, implementation', 'expectations check --plan', 'Stage 1', '/w-chaos-loop', 'Stage 2', 'prove start', 'prove verdict', 'Stage 3', '/w-hill-climb', 'prove check', 'checklist.md'];
    let at = -1;
    for (const w of order) { const i = c().indexOf(w, at + 1); assert.ok(i > at, `"${w}" after the step before it`); at = i; }
  });

  it('reuses the suite: marathon run, fresh reviews by the gate, /bc after each stage, nothing pushed', () => {
    assert.match(c(), /cli\.js init <slug>/);
    assert.match(c(), /cli\.js review-brief --stream/);
    assert.match(c(), /cli\.js gate/);
    assert.match(c(), /\/bc/);
    assert.match(c(), /prove core-changed/);
    assert.match(c(), /never on fun|never a feeling/i);
    assert.match(c(), /Never push or merge/);
  });

  it('carries no booster ritual, never TodoWrite, and has no escaped backticks', () => {
    for (const r of [/MANDATORY/, /VIOLATION/, /AUTO-PROCEED/, /REQUIRED OUTPUT/]) assert.doesNotMatch(c(), r);
    assert.ok(!c().includes('TodoWrite'));
    assert.ok(!c().includes('\\`'));
  });
});
