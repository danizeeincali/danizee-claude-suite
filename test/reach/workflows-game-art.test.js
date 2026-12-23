// The game art checks, reached the way a session reaches them: the installed command files name the step, and the blocks
// they print run against the installed kit, with no network.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { stepSection } from '../../src/lib/bbs/wiring.js';
import { installPackaged } from '../helpers/packaged.js';

let pkg;
before(async () => { pkg = await installPackaged(); });
after(async () => { await pkg.cleanup(); });
const command = (name) => fs.readFileSync(path.join(pkg.dir, '.claude/commands/.shortcuts', `${name}.md`), 'utf-8');
const section = (text, heading) => {
  const s = stepSection(text, heading);
  assert.ok(s, `no heading "${heading}"`);
  return s;
};
const block = (text, has) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.includes(has));
const sh = (script, cwd = pkg.dir) => spawnSync('bash', ['-c', script], { cwd, encoding: 'utf-8', env: pkg.env({ KIT_EGRESS_ALLOW_EXEC: '1' }) });
const put = (name, body) => { const p = path.join(pkg.dir, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof body === 'string' ? body : JSON.stringify(body)); return p; };
const template = (...args) => pkg.kit(args).json;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"><path d="M2 2h9v9z" fill="#f2a25c"/></svg>';

const STEPS = [
  ['w-plan-tdd-swarm', '⛔ CHECKPOINT 2: Plan', 'art-brief check'],
  ['w-plan-tdd-swarm', '⛔ CHECKPOINT 3: Spec', 'art-lint style'],
  ['w-plan-tdd-swarm', '⛔ CHECKPOINT 4: Tests', 'game-check feedback'],
  ['w-plan-tdd-swarm', '⛔ CHECKPOINT 6: Review', 'art-lint check'],
  ['w-plan-tdd-swarm', '✅ VERIFICATION CHECKPOINT — Script checks', 'game-check assets'],
  ['w-marathon', '⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met', 'art-lint check'],
];

test('each step sits under its heading, says when it applies and what each exit code means', () => {
  for (const [cmd, heading, call] of STEPS) {
    const s = section(command(cmd), heading);
    assert.ok(s.includes(`node .claude/helpers/kit/cli.js ${call}`), `${cmd} ${heading}: ${call}`);
    // the step's own words, not those of another step in the section
    const at = s.slice(Math.max(0, s.indexOf('playbooks/game-art.md') - 400), s.indexOf(`cli.js ${call}`) + 1300);
    for (const word of ['Exit 0', 'Exit 1', 'Exit 2', 'is missing, say so']) assert.ok(at.includes(word), `${heading}: ${word}`);
  }
  const playbook = fs.readFileSync(path.join(pkg.dir, '.claude/helpers/kit/playbooks/game-art.md'), 'utf-8');
  for (const h of ['## Plan', '## Spec', '## Tests', '## Review', '## Verification', '## CHECKPOINT 4']) assert.ok(playbook.includes(h), h);
});

test('the blocks run as printed: a fault stops the step, a fixed one passes', () => {
  const pt = command('w-plan-tdd-swarm');
  const run = (heading, call, name, value) => sh(block(section(pt, heading), call).replace(/='<[^>]+>'/, `='${name}'`), value);
  put('brief.json', template('art-brief', 'template'));
  assert.equal(run('⛔ CHECKPOINT 2: Plan', 'art-brief', 'brief.json').status, 2);
  put('style.json', template('art-lint', 'template'));
  assert.equal(run('⛔ CHECKPOINT 3: Spec', 'art-lint style', 'style.json').status, 0);
  assert.equal(run('⛔ CHECKPOINT 3: Spec', 'art-lint style', 'gone.json').status, 1);
  const record = template('game-check', 'template', 'feedback');
  put('feedback.json', record);
  assert.equal(run('⛔ CHECKPOINT 4: Tests', 'game-check feedback', 'feedback.json').status, 0);
  record.effects[0].after_new_round.shake = 3;
  put('feedback.json', record);
  assert.equal(run('⛔ CHECKPOINT 4: Tests', 'game-check feedback', 'feedback.json').status, 2);
  put('assets.json', template('game-check', 'template', 'assets'));
  assert.equal(run('✅ VERIFICATION CHECKPOINT — Script checks', 'game-check assets', 'assets.json').status, 2);
});

test('review: one block runs what has a record, and one failing check fails the block', () => {
  const b = block(section(command('w-plan-tdd-swarm'), '⛔ CHECKPOINT 6: Review'), 'art-lint check');
  assert.equal(sh(b).status, 1, 'the placeholder is refused');
  const P = path.join(pkg.dir, 'rev');
  const run = () => sh(b.replace('<printed dir>', P));
  put('rev/style.json', template('art-lint', 'template'));
  put('rev/art/sock.svg', SVG);
  put('rev/playtest.json', { players: [{ first_action_s: 8 }] });
  const ok = run();
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(fs.existsSync(path.join(P, 'sheet.html')) && ok.stdout.includes('slow-start'));
  put('rev/screens.json', template('game-check', 'template', 'screens'));
  assert.equal(run().status, 2);
  fs.rmSync(path.join(P, 'screens.json'));
  const effects = template('game-check', 'template', 'feedback');
  put('rev/feedback.json', effects);
  assert.equal(run().status, 0);
  effects.effects[0].samples.push({ t: 900, scale: 1.4, shake: 0 });
  put('rev/feedback.json', effects);
  assert.equal(run().status, 2, 'an effect left moving stops Review');
});

test('marathon: the art stream check fails on a drawing off the style and still writes the sheet', () => {
  const b = block(section(command('w-marathon'), '⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met'), 'art-lint check')
    .replace('<style.json>', 'm/style.json').replace('<folder of .svg files>', 'm/art').replace('<sheet.html>', 'm/sheet.html');
  put('m/style.json', template('art-lint', 'template'));
  put('m/art/a.svg', SVG.replace('#f2a25c', '#ff0000'));
  assert.equal(sh(b).status, 2);
  assert.ok(fs.existsSync(path.join(pkg.dir, 'm/sheet.html')));
  put('m/art/a.svg', SVG);
  assert.equal(sh(b).status, 0);
});

test('without the kit every block says so and does not fail; nothing used the network', () => {
  const empty = path.join(pkg.dir, 'empty');
  fs.mkdirSync(empty);
  const P = path.join(pkg.dir, 'rev');
  for (const [cmd, heading, call] of STEPS) {
    const r = sh(block(section(command(cmd), heading), call).replace('<printed dir>', P), empty);
    assert.equal(r.status, 0, `${heading}: ${r.stderr}`);
    assert.match(r.stdout, /kit not installed/);
  }
  assert.deepEqual(pkg.egress(), []);
});

const chromium = (() => { try { return createRequire(import.meta.url)('playwright').chromium; } catch { return null; } })();
test('the probe, in a real page: finds text its own box or one further out cuts off, and leaves scrolling boxes alone', { skip: !chromium && 'playwright is not installed' }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
    await page.setContent(`<style>body{font:16px sans-serif} div,button{width:100px} .c{overflow:hidden;height:20px} button{height:50px;overflow:hidden;padding:0} .n{white-space:nowrap}</style>
      <div class="c" id="own">long text that needs far more room</div>
      <div class="c" id="outer"><p style="margin:0">long text that needs far more room</p></div>
      <button id="label"><div class="n">a label that is much too long</div></button>
      <div class="n" id="dots" style="overflow:hidden;text-overflow:ellipsis">a label that is much too long</div>
      <div id="scrolls" style="overflow:auto;height:20px"><p>long text that needs far more room</p></div>
      <div id="fits">fits</div><span style="font-size:9px" id="tiny">x</span><button id="thin" style="height:20px">b</button>
      <div id="tight" style="overflow:hidden;font:40px/1 sans-serif;width:300px">SCORE 120</div>
      <div style="overflow:hidden;height:20px"><div id="loose" style="position:absolute;top:500px">placed elsewhere</div></div>
      <div style="overflow:hidden;height:20px;position:relative" id="holder"><div style="position:absolute;top:40px">placed and cut</div></div>
      <input id="field" value="hello" style="font-size:8px;width:100px;height:50px"><select id="pick" style="font-size:8px;width:100px;height:50px"><option>a</option></select>
      <svg id="art" viewBox="0 0 10 10" width="20" height="20"><text id="score" font-size="4">12</text><text id="held" font-size="4"><tspan font-size="9">12</tspan></text></svg>
      <h2 style="position:absolute;width:1px;height:1px;overflow:hidden;white-space:nowrap">Hello <span>there you</span></h2>`);
    const r = await page.evaluate(pkg.kit(['game-check', 'probe']).out);
    assert.deepEqual(r.cut.sort(), ['#dots', '#holder', '#label', '#outer', '#own']);
    assert.deepEqual(r.small.sort(), ['#field 8px', '#pick 8px', '#score 8px', '#tiny 9px']);
    assert.deepEqual(r.thin, ['#thin 100x20']);
    assert.equal(r.sideways, false);
  } finally { await browser.close(); }
});

test('plan: a wish in the owner\'s words gives effects to try', () => {
  const b = block(section(command('w-plan-tdd-swarm'), '⛔ CHECKPOINT 2: Plan'), 'art-brief effects');
  assert.equal(sh(b).status, 1, 'the placeholder is refused');
  const r = sh(b.replace("WISH='<the wish>'", "WISH='make the merge sparkle'"));
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes('make it sparkle') && r.stdout.includes('watch'));
});

test('review: senses, motion and cost speak up, and do not block', () => {
  const b = block(section(command('w-plan-tdd-swarm'), '⛔ CHECKPOINT 6: Review'), 'art-lint check');
  const P = path.join(pkg.dir, 'feel');
  put('feel/channels.json', { events: [{ name: 'level up', important: true, must: ['sound'], fired: [] }] });
  put('feel/motion.json', { fps: 60, regions: [{ name: 'sky', calm: true, changed: [0.5, 0.5] }] });
  const slow = (ms) => Array(40).fill(ms);
  put('feel/cost.json', { device: 'a phone', budget_ms: 16.7, effects: [{ name: 'glow', without_ms: slow(16), with_ms: slow(40) }] });
  const r = sh(b.replace('<printed dir>', P));
  assert.equal(r.status, 0, r.stderr);
  for (const word of ['silent moment', 'too fast for a calm area', 'slow frames go from 16 to 40']) assert.ok(r.stdout.includes(word), word);
});

test('the frame scripts measure a real page', { skip: !chromium && 'playwright is not installed' }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const frames = await page.evaluate(() => [0, 10, 20].map((x) => {
      const c = document.createElement('canvas'); c.width = 100; c.height = 50;
      const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 100, 50); g.fillStyle = '#fff'; g.fillRect(x, 0, 10, 50);
      return c.toDataURL();
    }));
    const compare = pkg.kit(['game-check', 'script', 'compare']).out;
    const r = await page.evaluate(`(${compare})(${JSON.stringify({ frames, regions: { right: [50, 0, 50, 50], left: [0, 0, 20, 50] } })})`);
    assert.deepEqual(r.regions, [{ name: 'whole picture', changed: [0.2, 0.2] }, { name: 'right', changed: [0, 0] }, { name: 'left', changed: [1, 0.5] }]);
    assert.ok(r.sheet.startsWith('data:image/png'));
    const times = await page.evaluate(`(${pkg.kit(['game-check', 'script', 'timer']).out})(30)`);
    assert.ok(times.length === 30 && times.every((t) => t >= 0));
  } finally { await browser.close(); }
});
