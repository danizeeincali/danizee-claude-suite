/**
 * Tests for the kit hill-climb verb (the judge of /w-hill-climb) and the /w-hill-climb and /hc command content.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { judge, compare, summary, parseValues, valuesFromOutput, stopCheck, DEFAULTS } from '../src/lib/kit/hill-climb.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');
const cfg = (o = {}) => ({ metric: 'score', direction: 'max', ...DEFAULTS, ...o });

async function tmp() { return fs.mkdtemp(path.join(os.tmpdir(), 'hill-climb-')); }
function kit(dir, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'hill-climb', ...args, '--state', path.join(dir, 's.json')], { cwd: dir, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}

describe('hill-climb — the rule', () => {
  it('summarises samples with n, mean, range and sample sd', () => {
    assert.deepEqual(summary([1, 2, 3]), { n: 3, mean: 2, min: 1, max: 3, sd: 1 });
    assert.equal(summary([5]).sd, 0);
  });

  it('signs the gain by direction and takes the larger of min-gain and z standard errors as the margin', () => {
    const c = compare([10, 10, 10], [12, 12, 12], { direction: 'min', z: 2, min_gain: 0.5 });
    assert.equal(c.gain, 2); assert.equal(c.noise, 0); assert.equal(c.margin, 0.5);
    const d = compare([3, 4, 5], [1, 2, 3], { direction: 'max', z: 2, min_gain: 0 });
    assert.equal(d.gain, 2); assert.ok(Math.abs(d.margin - 2 * Math.sqrt(2 / 3)) < 1e-9);
  });

  it('the baseline needs min-samples on both sets', () => {
    assert.equal(judge({ dev: [1, 2], held: [] }, null, cfg()).verdict, 'need-samples');
    assert.deepEqual(judge({ dev: [1, 2, 3], held: [1] }, null, cfg()), { verdict: 'need-samples', set: 'held', need: 2 });
    assert.equal(judge({ dev: [1, 2, 3], held: [1, 2, 3] }, null, cfg()).verdict, 'baseline');
  });

  const best = { dev: [70, 71, 69], held: [60, 61, 59] };
  it('keeps a change that beats the noise on dev and holds on held-out', () => {
    assert.equal(judge({ dev: [75, 76, 74], held: [60, 61, 60] }, best, cfg()).verdict, 'keep');
  });
  it('asks for held-out runs only after dev passes', () => {
    const j = judge({ dev: [75, 76, 74], held: [] }, best, cfg());
    assert.equal(j.verdict, 'need-samples'); assert.equal(j.set, 'held');
  });
  it('vetoes a dev win that loses on held-out as overfit', () => {
    assert.equal(judge({ dev: [75, 76, 74], held: [52, 53, 51] }, best, cfg()).verdict, 'overfit');
  });
  it('a win inside the noise asks for more dev runs, then discards at max-samples', () => {
    const near = { dev: [71, 73, 69], held: [] };
    const j = judge(near, best, cfg());
    assert.equal(j.verdict, 'need-samples'); assert.equal(j.set, 'dev');
    assert.equal(judge({ dev: [71, 73, 69, 71, 73, 69, 71, 69], held: [] }, best, cfg()).verdict, 'discard');
  });
  it('discards a change that is not better, and a tie', () => {
    assert.equal(judge({ dev: [68, 69, 67], held: [] }, best, cfg()).verdict, 'discard');
    assert.equal(judge({ dev: [70, 70, 70], held: [] }, { dev: [70, 70, 70], held: [1, 1, 1] }, cfg()).verdict, 'discard');
  });
  it('--simplify keeps a change that is not worse', () => {
    assert.equal(judge({ simplify: true, dev: [70, 70, 70], held: [1, 1, 1] }, { dev: [70, 70, 70], held: [1, 1, 1] }, cfg()).verdict, 'keep');
    assert.equal(judge({ simplify: true, dev: [60, 60, 60], held: [] }, { dev: [70, 70, 70], held: [1, 1, 1] }, cfg()).verdict, 'discard');
  });
  it('min-gain makes a deterministic win too small to keep', () => {
    assert.equal(judge({ dev: [100.4, 100.4, 100.4], held: [] }, { dev: [100, 100, 100], held: [1, 1, 1] }, cfg({ min_gain: 1 })).verdict, 'discard');
  });

  it('reads numbers strictly and METRIC lines for the run metric only', () => {
    assert.deepEqual(parseValues('1.5, -2 3e2'), [1.5, -2, 300]);
    assert.throws(() => parseValues('1,abc'), /not a number/);
    assert.throws(() => parseValues('NaN'), /not a number/);
    assert.deepEqual(valuesFromOutput('noise\nMETRIC score=3\nMETRIC other=9\n METRIC score = 4\n', 'score'), [3, 4]);
    assert.throws(() => valuesFromOutput('METRIC other=1', 'score'), /no "METRIC score/);
  });
});

describe('hill-climb — the CLI', () => {
  it('runs a climb: baseline, one try at a time, keep, overfit, stop on plateau, report', async () => {
    const d = await tmp();
    assert.equal(kit(d, 'start', '--change', 'x').code, 1, 'no state yet');
    assert.equal(kit(d, 'init', '--metric', 'score', '--direction', 'max', '--commit', 'aaaa111', '--patience', '2').code, 0);
    assert.equal(kit(d, 'init', '--metric', 'score', '--direction', 'max').code, 2, 'refuses to overwrite a climb');
    assert.equal(kit(d, 'start', '--change', 'x').code, 2, 'refused while the baseline is open');
    kit(d, 'sample', '--set', 'dev', '--values', '70,71,69');
    assert.equal(kit(d, 'decide').json.verdict, 'need-samples');
    await fs.writeFile(path.join(d, 'bench.out'), 'METRIC score=60\nMETRIC score=61\nMETRIC score=59\n');
    assert.equal(kit(d, 'sample', '--set', 'held', '--metric-file', 'bench.out').json.added, 3);
    assert.equal(kit(d, 'decide').json.verdict, 'baseline');

    assert.equal(kit(d, 'start', '--change', 'cache').json.try, 1);
    assert.equal(kit(d, 'start', '--change', 'second').code, 2, 'one change at a time');
    kit(d, 'sample', '--set', 'dev', '--values', '75 76 74');
    kit(d, 'sample', '--set', 'held', '--values', '61,62,60');
    const keep = kit(d, 'decide', '--commit', 'bbbb222').json;
    assert.equal(keep.verdict, 'keep'); assert.equal(keep.best, 1); assert.equal(keep.revert_to, null);

    kit(d, 'start', '--change', 'tune to dev');
    kit(d, 'sample', '--set', 'dev', '--values', '80,81,79');
    kit(d, 'sample', '--set', 'held', '--values', '50,51,49');
    const over = kit(d, 'decide', '--commit', 'cccc333').json;
    assert.equal(over.verdict, 'overfit'); assert.equal(over.revert_to, 'bbbb222');
    assert.equal(kit(d, 'stop').code, 0);

    kit(d, 'start', '--change', 'crashes');
    assert.equal(kit(d, 'abandon', '--reason', 'tests red').json.revert_to, 'bbbb222');
    const stop = kit(d, 'stop');
    assert.equal(stop.code, 2); assert.equal(stop.json.reason, 'plateau');

    const st = kit(d, 'status').json;
    assert.equal(st.kept, 1); assert.equal(st.overfit, 1); assert.equal(st.abandoned, 1); assert.equal(st.gain_dev, 5); assert.equal(st.gain_held, 1);
    const rep = kit(d, 'report');
    assert.equal(rep.code, 0); assert.equal(rep.json, null, 'markdown, not JSON');
    assert.match(rep.out, /^# Hill climb: score \(higher is better\)/);
    assert.match(rep.out, /\| 1 \| cache \| n=3 75 \[74–76\] \| n=3 61 \[60–62\] \|/);
    assert.match(rep.out, /overfit: better on dev, worse on the held-out set/);
  });

  it('stops on the target and on max held-out vetoes', async () => {
    const d = await tmp();
    kit(d, 'init', '--metric', 'secs', '--direction', 'min', '--target', '10', '--min-samples', '1');
    kit(d, 'sample', '--set', 'dev', '--values', '20'); kit(d, 'sample', '--set', 'held', '--values', '20'); kit(d, 'decide');
    kit(d, 'start', '--change', 'fast'); kit(d, 'sample', '--set', 'dev', '--values', '9'); kit(d, 'sample', '--set', 'held', '--values', '19');
    assert.equal(kit(d, 'decide').json.verdict, 'keep');
    assert.equal(kit(d, 'stop').json.reason, 'target');
    const s = JSON.parse(await fs.readFile(path.join(d, 's.json'), 'utf-8'));
    assert.equal(stopCheck({ ...s, config: { ...s.config, target: null, max_overfit: 1 }, tries: [...s.tries, { id: 9, status: 'overfit', dev: [], held: [] }] }).reason, 'overfit');
  });

  it('takes --state before the subcommand, as the command shorthand does', async () => {
    const d = await tmp();
    const r = spawnSync(process.execPath, [CLI, 'hill-climb', '--state', path.join(d, 'x.json'), 'init', '--metric', 'm', '--direction', 'min'], { cwd: d, encoding: 'utf-8' });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(await fs.readFile(path.join(d, 'x.json'), 'utf-8')).config.direction, 'min');
  });

  it('refuses bad input with exit 1', async () => {
    const d = await tmp();
    assert.equal(kit(d, 'init', '--metric', 'a b', '--direction', 'max').code, 1);
    assert.equal(kit(d, 'init', '--metric', 'm', '--direction', 'up').code, 1);
    assert.equal(kit(d, 'init', '--metric', 'm', '--direction', 'max', '--min-samples', '5', '--max-samples', '3').code, 1);
    kit(d, 'init', '--metric', 'm', '--direction', 'max');
    assert.equal(kit(d, 'sample', '--set', 'test', '--values', '1').code, 1);
    assert.equal(kit(d, 'sample', '--set', 'dev', '--values', '1', '--metric-file', 'x').code, 1);
    assert.equal(kit(d, 'decide', '--commit', 'not a sha').code, 1);
    assert.equal(kit(d, 'abandon', '--reason', 'x').code, 2, 'the baseline cannot be abandoned');
    await fs.writeFile(path.join(d, 's.json'), '{"version":2}');
    assert.equal(kit(d, 'status').code, 1);
  });

  it('ships in the installed kit copy unchanged', async () => {
    const [a, b] = await Promise.all(['src/lib/kit/hill-climb.js', '.claude/helpers/kit/hill-climb.js'].map((f) => fs.readFile(path.join(ROOT, f), 'utf-8')));
    assert.equal(a, b);
  });
});

describe('/w-hill-climb and /hc', () => {
  const commands = getCommands();
  const c = () => commands['w-hill-climb'].content;

  it('is registered, and the alias hands over to it', () => {
    assert.ok(c().startsWith('# /w-hill-climb\n'));
    assert.ok(commands.hc.content.startsWith('# /hc — alias for /w-hill-climb\n'));
    assert.match(commands.hc.content, /\.shortcuts:w-hill-climb/);
    assert.ok(!c().includes('\\`') && !c().includes('TodoWrite'));
    for (const ritual of [/MANDATORY/, /VIOLATION/, /AUTO-PROCEED/]) assert.doesNotMatch(c(), ritual);
  });

  it('runs on the timed marathon and stops on the clock or the stop rule', () => {
    assert.match(c(), /cli\.js init hc-<slug> --mode timed --command w-hill-climb/);
    assert.match(c(), /cli\.js deadline split/);
    assert.match(c(), /cli\.js deadline --run <run-id>/);
    assert.match(c(), /hill-climb stop/);
    assert.match(c(), /CHECKPOINT 5/);
  });

  it('names every hill-climb subcommand it uses, and the guards against gaming the metric', () => {
    for (const sub of ['init', 'start', 'sample', 'decide', 'abandon', 'stop', 'status', 'report']) assert.match(c(), new RegExp(`hill-climb ${sub}|\\$K ${sub}`), sub);
    assert.match(c(), /held-out/);
    assert.match(c(), /protected paths/);
    assert.match(c(), /One change per try/);
    assert.match(c(), /git reset --hard <revert_to>/);
  });

  it('is listed in the docs and the installed copies match', async () => {
    for (const f of ['README.md', 'WORKFLOW-SHORTCUTS.md', 'CHANGELOG.md']) assert.ok((await fs.readFile(path.join(ROOT, f), 'utf-8')).includes('/w-hill-climb'), f);
    for (const n of ['w-hill-climb', 'hc']) assert.equal(await fs.readFile(path.join(ROOT, '.claude/commands/.shortcuts', `${n}.md`), 'utf-8'), commands[n].content, n);
  });
});
