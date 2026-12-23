import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import * as lint from '../src/lib/kit/art-lint.js';
import * as brief from '../src/lib/kit/art-brief.js';
import * as game from '../src/lib/kit/game-check.js';

let dir;
before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-game-')); });
after(() => { fs.rmSync(dir, { recursive: true, force: true }); });
const put = (name, body) => {
  const p = path.join(dir, name);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, typeof body === 'string' ? body : JSON.stringify(body));
  return name;
};
const go = (mod, ...args) => mod.run(args, { cwd: dir });
const code = (n) => (e) => e.code === n;
const STYLE = { ...lint.TEMPLATE, colors: { ink: '#0b0d12', main: '#f2a25c' } };
const svg = (inner, attrs = 'viewBox="0 0 24 24" fill="none"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`;
const GOOD = svg('<path d="M2 2h9v9z" fill="#F2A25C" stroke="#0b0d12" stroke-width="1.7"/>');
const rules = (source, name = 'sock') => lint.lintDrawing(name, source, STYLE).map((f) => f.rule);

describe('art-lint', () => {
  it('a drawing on the style passes, and each rule catches its own fault', () => {
    assert.deepEqual(rules(GOOD), []);
    assert.deepEqual(rules(GOOD.replace('#F2A25C', '#ff0000')), ['unknown-color']);
    for (const c of ['var(--x)', 'currentColor', 'red', 'rgb(1,2,3)']) assert.deepEqual(rules(GOOD.replace('#F2A25C', c)), ['unknown-color'], c);
    assert.deepEqual(rules(svg('<path d="M0 0z" style="fill:#123456"/>')), ['unknown-color'], 'a style attribute counts');
    assert.deepEqual(rules(GOOD.replace('1.7', '0.2')), ['line-width']);
    assert.deepEqual(rules(GOOD.replace('1.7', 'wide')), ['line-width']);
    assert.deepEqual(rules(GOOD.replace('0 0 24 24', '0 0 32 32')), ['viewbox']);
    assert.deepEqual(rules(svg('')), ['empty']);
    assert.deepEqual(rules('not a drawing'), ['empty']);
    assert.deepEqual(rules(svg('<path d="M0 0z"/>', 'viewBox="0 0 24 24"')), ['missing-fill']);
    assert.deepEqual(rules(svg('<g fill="#0b0d12"><path d="M0 0z"/></g><path d="M1 1z"/>', 'viewBox="0 0 24 24"')), ['missing-fill'], 'a closed group no longer gives its fill');
  });
  it('nothing in a drawing may run or load', () => {
    for (const x of ['<script>1</script>', '<style>*{fill:red}</style>', '<image href="#a"/>', '<foreignObject/>', '<a href="https://x.test/"/>', '<use xlink:href="other.svg#a"/>', '<g onload="x()"/>', '<g filter="url(https://x.test/f)"/>']) {
      assert.ok(rules(GOOD.replace('</svg>', `${x}</svg>`)).includes('forbidden'), x);
    }
    assert.deepEqual(rules(GOOD.replace('</svg>', '<use href="#part"/></svg>')), []);
    assert.deepEqual(rules(GOOD.replace('</svg>', '<!-- <script>1</script> --></svg>')), [], 'a comment is not content');
  });
  it('a file no browser can show is not clean', () => {
    for (const x of ['<path d="M0', '<path d="M0 0z fill="#f2a25c"/></svg>', '<g></svg>', '</g></svg>', '<g id=a/></svg>', '</svg><svg/>', '<g id="a & b"/></svg>', '<g id="a" id="b"/></svg>', '<g id="a"class="b"/></svg>', '<use xlink:href="#a"/></svg>', '</svg>more', '<!-- a -- b --></svg>', '\u0001</svg>']) {
      assert.ok(rules(GOOD.replace('</svg>', x)).includes('broken'), x);
    }
    assert.deepEqual(rules(GOOD.replace(/ xmlns="[^"]*"/, '')), ['broken']);
    assert.deepEqual(rules(`<?xml version="1.0"?>\n<!DOCTYPE svg>\n${GOOD}`), []);
    for (const x of [`\n<?xml version="1.0"?>${GOOD}`, `words ${GOOD}`]) assert.ok(rules(x).includes('broken'), x);
    for (const x of ['<title>A > b</title>', '<desc><![CDATA[a<b & c]]></desc>', '<g xmlns:x="http://www.w3.org/1999/xlink"><use x:href="#a"/></g>']) assert.deepEqual(rules(GOOD.replace('</svg>', `${x}</svg>`)), [], x);
    assert.deepEqual(rules(GOOD.replace('<svg ', '<svg data-a="a>b" ')), []);
  });
  it('correct drawings raise no alarm: quoted links to a part, px widths, and shapes that never draw black', () => {
    const plain = (x) => rules(svg(x, 'viewBox="0 0 24 24"'));
    const part = '<defs><path id="a" d="M0 0z"/></defs>';
    for (const u of ["url('#g')", 'url( #g )', 'url(#g)']) assert.deepEqual(plain(`<path d="M0 0z" fill="${u}"/>`), [], u);
    assert.deepEqual(plain('<path d="M0 0z" fill="none" style="stroke:#0b0d12;stroke-width:2px"/>'), []);
    assert.deepEqual(plain('<line x2="4" stroke="#0b0d12"/><clipPath id="c"><rect width="4" height="4"/></clipPath>'), []);
    assert.deepEqual(plain(`${part}<use href="#a" fill="#f2a25c"/>`), []);
    assert.deepEqual(plain(`${part}<use href="#a"/>`), ['missing-fill']);
    assert.deepEqual(plain(`${part}<clipPath id="c"><use href="#a"/></clipPath>`), []);
    const nested = '<defs><g id="b"><use href="#a"/></g><path id="a" d="M0 0z"/></defs>';
    assert.deepEqual(plain(`${nested}<use href="#b" fill="#f2a25c"/>`), []);
    assert.deepEqual(plain(`${nested}<use href="#b"/>`), ['missing-fill']);
    for (const t of ['marker', 'pattern']) assert.deepEqual(plain(`<defs><${t} id="k"><path d="M0 0z"/></${t}></defs><line x2="3" stroke="#0b0d12"/>`), ['missing-fill'], t);
  });
  it('a prefix hides nothing, and what a drawing inherits counts', () => {
    for (const x of ['<s:script xmlns:s="http://www.w3.org/2000/svg">1</s:script>', '<s:image/>', '<animate attributeName="fill" values="red;blue"/>', '<use a:href="x.svg#a"/>']) assert.ok(rules(GOOD.replace('</svg>', `${x}</svg>`)).includes('forbidden'), x);
    const thick = { ...STYLE, sets: [{ ...STYLE.sets[0], widths: { min: 1.4, max: 3 } }] };
    const widths = (x) => lint.lintDrawing('a', svg(x), thick).map((f) => f.rule);
    assert.deepEqual(widths('<path d="M0 0z" stroke="#0b0d12"/>'), ['line-width'], 'no width is 1');
    assert.deepEqual(widths('<g stroke="#0b0d12" stroke-width="2"><path d="M0 0z"/><path d="M1 1z" stroke-width="inherit"/></g>'), []);
    assert.deepEqual(rules(svg('<path d="M0 0z" fill="inherit"/>', 'viewBox="0 0 24 24"')), ['missing-fill']);
  });
  it('sets: the first that fits the name decides', () => {
    const style = { ...STYLE, sets: [{ ...STYLE.sets[0], match: 'avatar-*', viewbox: '0 0 96 128' }, { ...STYLE.sets[0], match: 'item-*-0' }] };
    assert.equal(lint.lintDrawing('avatar-sad', GOOD, style)[0].rule, 'viewbox');
    assert.deepEqual(lint.lintDrawing('item-sock-0', GOOD, style), []);
    assert.equal(lint.lintDrawing('item-sock-1', GOOD, style)[0].rule, 'no-set');
    assert.equal(lint.matches('a*a', 'a'), false, 'one letter cannot be both ends');
  });
  it('style: names what is unusable, and a line too thin to see', async () => {
    put('ok.json', STYLE);
    assert.deepEqual(await go(lint, 'style', '--style', 'ok.json'), { ok: true, findings: [], exit: 0 });
    put('thin.json', { ...STYLE, sets: [{ ...STYLE.sets[0], smallest_px: 12 }] });
    const thin = await go(lint, 'style', '--style', 'thin.json');
    assert.deepEqual([thin.exit, thin.findings[0].rule], [2, 'thin-line']);
    put('bad.json', { colors: { a: 'red' } });
    const r = await go(lint, 'style', '--style', 'bad.json');
    assert.equal(r.exit, 2);
    assert.equal(r.findings.length, 3);
    assert.equal((await go(lint, 'check', '--style', 'bad.json', '--in', 'nowhere')).exit, 2, 'a broken style is never a clean check');
    await assert.rejects(go(lint, 'style', '--style', 'gone.json'), code(1));
  });
  it('check: folders, duplicates, and an empty folder is an error, not a pass', async () => {
    put('ok.json', STYLE);
    put('art/a.svg', GOOD); put('art/deep/b.svg', GOOD);
    const r = await go(lint, 'check', '--style', 'ok.json', '--in', 'art');
    assert.equal(r.checked, 2);
    assert.deepEqual(r.findings.map((f) => f.rule), ['duplicate']);
    assert.equal(r.exit, 2);
    assert.equal((await go(lint, 'check', '--style', 'ok.json', '--in', 'art/a.svg')).exit, 0);
    fs.mkdirSync(path.join(dir, 'none'));
    await assert.rejects(go(lint, 'check', '--style', 'ok.json', '--in', 'none'), code(1));
    await assert.rejects(go(lint, 'check', '--style', 'ok.json', '--in', 'missing'), code(1));
  });
  it('sheet: every drawing at three sizes and a zoomed region, with nothing from a drawing live in the page', async () => {
    put('ok.json', STYLE);
    put('two/x<b>.svg', GOOD.replace('</svg>', '<script>alert(1)</script></svg>'));
    const r = await go(lint, 'sheet', '--style', 'ok.json', '--in', 'two', '--out', 'out/sheet.html', '--zoom', 'x<b>:2,2,6,6');
    assert.deepEqual([r.drawings, r.exit], [1, 0]);
    const html = fs.readFileSync(path.join(dir, 'out/sheet.html'), 'utf-8');
    assert.equal(html.match(/<img /g).length, 4);
    assert.ok(!/<script|<b>/.test(html));
    const zoomed = Buffer.from(/base64,([^"]+)"/.exec(html)[1], 'base64').toString();
    assert.ok(zoomed.includes('viewBox="2 2 6 6"'));
    await assert.rejects(go(lint, 'sheet', '--style', 'ok.json', '--in', 'two', '--out', 'ok.json'), code(1));
    await assert.rejects(go(lint, 'sheet', '--style', 'ok.json', '--in', 'two', '--out', 's.html', '--zoom', 'y:1,1,1,1'), code(1));
  });
});

describe('art-brief', () => {
  const whole = () => {
    put('style.json', STYLE); put('ref.png', 'x'); put('sample.svg', GOOD); put('board.png', 'x');
    return { display: { where: 'a board tile', smallest_px: 28 }, view: 'flat', sizes: '24 by 24', transparency: 'outside the outline', palette: 'style.json', edges: 'dark', motion: 'quick', references: ['ref.png'],
      target: { sample: 'sample.svg', at_px: 28, background: 'board.png', approved: { quote: 'Yes, like this', sample_sha256: '' } } };
  };
  const check = (b, ...more) => { put('brief.json', b); return go(brief, 'check', '--file', 'brief.json', ...more); };
  it('effects: a wish gives the rows that fit, best first, each with something to watch; no fit gives all', async () => {
    const r = await go(brief, 'effects', 'Can', 'the merge feel more rewarding and', 'JUICY?');
    assert.deepEqual([r.matched, r.rows[0].wish, r.rows[0].fits], [true, 'make it rewarding', 'best']);
    assert.equal((await go(brief, 'effects', 'make it sparkle')).rows[0].wish, 'make it sparkle');
    assert.equal((await go(brief, 'effects', 'more cinematic')).rows[0].wish, 'make it cinematic');
    const first = async (w) => (await go(brief, 'effects', w)).rows[0].wish;
    for (const [w, row] of [['sparkly', 'sparkle'], ['more sparkles', 'sparkle'], ['juicier', 'rewarding'], ['cosier', 'cozy'], ['let it glow', 'magical'], ['Not too shiny, calm', 'cozy'], ["don't make it epic, make it snappier", 'fast']]) assert.equal(await first(w), `make it ${row}`, w);
    assert.equal((await go(brief, 'effects', 'moving fundamentals')).matched, false);
    const all = await go(brief, 'effects', 'zzz');
    assert.deepEqual([all.matched, all.rows.length], [false, brief.EFFECTS.length]);
    for (const row of brief.EFFECTS) assert.ok(row.effects.length >= 2 && row.watch.length > 20 && row.words.length, row.wish);
  });
  it('the template is all gaps, advisory without --target and blocking with it', async () => {
    const soft = await check(brief.TEMPLATE);
    assert.deepEqual([soft.ok, soft.exit, soft.missing.length], [false, 0, 9]);
    assert.equal((await check(brief.TEMPLATE, '--target')).exit, 2);
  });
  it('an approval holds for that exact sample, at the size players see', async () => {
    const b = whole();
    const first = await check(b, '--target');
    assert.deepEqual([first.exit, first.missing], [2, []]);
    b.target.approved.sample_sha256 = first.target.sample_sha256;
    assert.deepEqual([(await check(b, '--target')).exit, (await check(b)).ok], [0, true]);
    put('sample.svg', GOOD.replace('M2 2', 'M3 3'));
    assert.match((await check(b, '--target')).target.why, /changed after it was approved/);
    assert.match((await check({ ...whole(), target: { ...b.target, at_px: 200 } }, '--target')).target.why, /judge it at that size/);
    assert.match((await check({ ...whole(), target: { ...b.target, approved: { quote: ' ', sample_sha256: first.target.sample_sha256 } } }, '--target')).target.why, /not approved/);
  });
  it('only the sample holds the work back: a style file still to come is advice', async () => {
    const b = { ...whole(), palette: 'later.json' };
    b.target.approved.sample_sha256 = (await check(b)).target.sample_sha256;
    const r = await check(b, '--target');
    assert.deepEqual([r.exit, r.ok, r.missing.length], [0, false, 1]);
  });
  it('a palette or a reference that is not there is a gap; no references needs its reason', async () => {
    assert.match((await check({ ...whole(), palette: 'ref.png' })).missing[0], /not a readable style file/);
    assert.match((await check({ ...whole(), references: ['gone.png'] })).missing[0], /gone\.png/);
    assert.deepEqual((await check({ ...whole(), references: [] })).missing.length, 1);
    assert.deepEqual((await check({ ...whole(), references: 'The first art of a new game.' })).missing, []);
    await assert.rejects(check('{'), code(1));
    await assert.rejects(go(brief, 'check'), code(1));
  });
});

describe('game-check', () => {
  const check = (mode, record) => { put('r.json', record); return go(game, mode, '--file', 'r.json'); };
  it('no template passes as it is', async () => {
    for (const mode of ['screens', 'assets']) assert.equal((await check(mode, game.TEMPLATES[mode])).exit, 2, mode);
  });
  it('screens: every state on every size needs a real picture; default can not be skipped', async () => {
    put('p.png', 'x'); put('zero.png', '');
    const all = (state) => Object.fromEntries(game.DEVICES.map((d) => [d, put(`${state}-${d}.png`, `${state} ${d}`)]));
    const s = { name: 'Board', states: { default: all('default'), empty: { skip: 'the board is never empty' }, loading: all('loading'), error: all('error'), locked: all('locked') }, console_errors: 0, first_action_free: true, value_actions: 'none' };
    assert.equal((await check('screens', { screens: [s] })).exit, 0);
    const fails = async (more) => (await check('screens', { screens: [{ ...s, ...more }] })).failures;
    assert.equal((await fails({ states: { ...s.states, default: { skip: 'no time' } } })).length, 3);
    assert.equal((await fails({ states: { ...s.states, error: undefined } })).length, 3);
    assert.match((await fails({ states: { ...s.states, error: { ...s.states.error, phone: 'zero.png' } } }))[0], /picture of error on phone is missing/);
    put('copy.png', 'default phone');
    for (const twice of ['default-phone.png', 'copy.png']) assert.match((await fails({ states: { ...s.states, error: { ...s.states.error, phone: twice } } }))[0], /same picture as Board, default on phone/);
    assert.match((await fails({ console_errors: 2 }))[0], /2 new console errors/);
    assert.match((await fails({ console_errors: undefined }))[0], /not counted/);
    assert.match((await fails({ first_action_free: false }))[0], /first action/);
    assert.match((await fails({ value_actions: '' }))[0], /value_actions/);
  });
  it('text: each screen at 100 and 200, and any probe finding fails', async () => {
    const clean = { small: [], cut: [], thin: [], sideways: false };
    const runs = (...r) => ({ runs: r.map(([scale, more]) => ({ screen: 'Board', scale, probe: { ...clean, ...more } })) });
    assert.equal((await check('text', runs([100], [200]))).exit, 0);
    assert.match((await check('text', runs([100]))).failures[0], /not checked at 200%/);
    for (const more of [{ small: ['.tl 9px'] }, { cut: ['.want'] }, { thin: ['.btn 30x30'] }, { sideways: true }]) assert.equal((await check('text', runs([100], [200, more]))).failures.length, 1);
    await assert.rejects(check('text', { runs: [{ screen: 'Board', scale: 100, probe: {} }] }), code(1));
  });
  it('feedback: must move, be fired twice, come to rest, and not leak into a new round', async () => {
    const e = game.TEMPLATES.feedback.effects[0];
    const fails = async (more) => (await check('feedback', { effects: [{ ...e, ...more }] })).failures;
    assert.deepEqual(await fails({}), []);
    assert.match((await fails({ fired_ms: [0] }))[0], /never fired twice/);
    assert.match((await fails({ fired_ms: [0, 300], settle_ms: 100 }))[0], /never fired twice/);
    assert.match((await fails({ samples: [{ t: 0, scale: 1, shake: 0 }, { t: 500, scale: 1, shake: 0 }] }))[0], /nothing was tested/);
    assert.match((await fails({ samples: e.samples.slice(0, 1) }))[0], /no sample after 430 ms/);
    assert.match((await fails({ samples: [...e.samples, { t: 600, scale: 1.1, shake: 0 }] }))[0], /scale not back at rest/);
    assert.match((await fails({ samples: [e.samples[0], { t: 500, scale: 1 }] }))[0], /shake not back at rest/, 'a value nobody sampled is not at rest');
    assert.match((await fails({ after_new_round: undefined }))[0], /not checked after a new round/);
    assert.match((await fails({ after_new_round: { scale: 1, shake: 2 } }))[0], /shake carried over/);
    await assert.rejects(check('feedback', { effects: [{ ...e, rest: {} }] }), code(1));
    await assert.rejects(check('feedback', { effects: [] }), code(1));
  });
  it('assets: each kind has its own checks, and evidence is a file', async () => {
    put('p.png', 'x');
    for (const [kind, need] of Object.entries(game.ASSET_CHECKS)) {
      const a = { name: 'A', kind, device: 'phone', evidence: 'p.png', checks: Object.fromEntries(need.map((c) => [c, 'ok'])) };
      assert.equal((await check('assets', { assets: [a] })).exit, 0, kind);
      assert.equal((await check('assets', { assets: [{ ...a, checks: { ...a.checks, [need[0]]: 'a pale edge' } }] })).failures.length, 1);
      assert.equal((await check('assets', { assets: [{ ...a, checks: undefined }] })).failures.length, need.length);
      assert.equal((await check('assets', { assets: [{ ...a, evidence: 'gone.png' }] })).failures.length, 1);
    }
    await assert.rejects(check('assets', { assets: [{ kind: 'constructor' }] }), code(1));
  });
  it('playtest: ranks by players and by how early it stops them, and never blocks', async () => {
    const r = await check('playtest', { players: [
      { first_action_s: 9, stuck: [{ where: 'Merging', seconds: 20 }], missed_taps: [{ control: 'sound', times: 2 }, { control: 'sound', times: 1 }] },
      { first_action_s: 2, stuck: [{ where: 'merging', seconds: 5 }] },
      { first_action_s: 3, interruptions: ['an ad before the first round'] },
    ] });
    assert.equal(r.exit, 0);
    assert.equal(r.median_first_action_s, 3);
    assert.deepEqual(r.fixes.map((f) => [f.kind, f.players]), [['stuck', 2], ['slow-start', 1], ['interruption', 1], ['hard-to-tap', 1]]);
    await assert.rejects(check('playtest', { players: [{}] }), code(1));
    await assert.rejects(check('playtest', game.TEMPLATES.playtest), code(1), 'an unfilled template is not a finding');
  });
  it('channels: a silent moment, a missed sense and one nobody asked for, and never blocks', async () => {
    const ev = (name, important, must, fired) => ({ name, important, must, fired });
    const r = await go(game, 'channels', '--file', put('channels.json', { events: [
      ev('merge', true, ['screen', 'sound'], ['sound', 'screen']), ev('level up', true, ['screen', 'sound', 'vibration'], []),
      ev('warning', true, ['vibration', 'sound'], ['sound']), ev('tap', false, [], ['vibration']), ev('new', true, [], ['screen']), ev('scroll', false, [], []),
    ] }));
    assert.equal(r.exit, 0);
    assert.deepEqual(r.grid[0], { event: 'merge', screen: 'yes', vibration: '-', sound: 'yes' });
    assert.equal(r.grid[2].vibration, 'MISSING');
    assert.equal(r.findings.filter((f) => f.startsWith('merge') || f.startsWith('scroll')).length, 0);
    assert.match(r.findings.join('\n'), /level up: a silent moment[^]*warning: does not reach vibration[^]*tap: also reaches vibration[^]*new: important, but no sense/);
    await assert.rejects(go(game, 'channels', '--file', put('x.json', { events: [ev('a', true, ['smell'], [])] })), code(1));
    await assert.rejects(go(game, 'channels', '--file', put('x.json', { events: [{ name: 'a', must: [], fired: [] }] })), code(1));
  });
  it('motion: a calm area that moves too fast, one frame that pops, a part that skips', async () => {
    const check = async (regions, parts) => (await go(game, 'motion', '--file', put('motion.json', { fps: 60, regions, parts }))).findings;
    const area = (changed, more) => ({ name: 'sky', changed, ...more });
    assert.deepEqual(await check([area([0.02, 0.03, 0.02], { calm: true }), area([0.4, 0.5, 0.45])]), []);
    assert.match((await check([area([0.3, 0.25, 0.28], { calm: true })])).join(), /too fast for a calm area, 30%/);
    assert.deepEqual(await check([area([0.1, 0.2, 0.2], { calm: true })]), [], 'a fifth is still calm');
    assert.match((await check([area([0.01, 0.6, 0.02])])).join(), /pops between frame 2 and 3, 60%/);
    assert.match((await check([area([0.6, 0.01, 0.02])])).join(), /between frame 1 and 2/);
    assert.deepEqual(await check([area([0.01, 0.6, 0.02], { jump_ok: 'the result opens' })]), []);
    assert.match((await check([area([0, 0, 0.9, 0.9, 0, 0])])).join(';'), /^sky: something shows for frame 4 only[^;]*$/, 'there for one frame, told once');
    assert.deepEqual(await check([area([0, 0.4, 0.5, 0.4, 0])]), [], 'a move of several frames is not a pop');
    assert.deepEqual(await check([area([0.6])]), [], 'one step has nothing to stand out from');
    const parts = [{ name: 'spark', px_per_s: 1200, size_px: 10 }, { name: 'fog', scroll_per_s: 0.5, noise_scale: 0.01, size_px: 40 }];
    assert.match((await check([area([0])], parts)).join(), /^spark: moves 20 px a frame/);
    const r = await go(game, 'motion', '--file', 'motion.json');
    assert.deepEqual([r.exit, r.travel[1].px_per_frame], [0, 0.83]);
    for (const wrong of [{ regions: [area([0.1])] }, { fps: 60, regions: [area([12])] }, { fps: 60, regions: [area([0])], parts: [{ name: 'x', size_px: 3 }] }]) await assert.rejects(go(game, 'motion', '--file', put('x.json', wrong)), code(1));
  });
  it('cost: the effect is named only when it is the cause, on a named device, over enough frames', async () => {
    const times = (ms, slow = ms) => Array.from({ length: 60 }, (_, i) => (i % 10 ? ms : slow));
    const check = async (without_ms, with_ms, device = 'an old phone') => (await go(game, 'cost', '--file', put('cost.json', { device, budget_ms: 16.7, effects: [{ name: 'glow', without_ms, with_ms }] }))).findings;
    assert.deepEqual(await check(times(16.7), times(16.7, 17)), []);
    assert.match((await check(times(16.7), times(16.7, 33.3))).join(), /slow frames go from 16.7 to 33.3 ms[^]*notice least first/);
    assert.match((await check(times(33.3), times(33.4))).join(), /without it too/);
    assert.match((await check(times(20), times(50))).join(), /slow frames go from 20 to 50/);
    assert.match((await check(times(16.7), [...times(16.7), 200, 200])).join(), /it stutters, the longest frame goes from 16.7 to 200/);
    await assert.rejects(check(times(16), [16, 16]), code(1));
    await assert.rejects(check(times(16), times(16), ''), code(1));
  });
  it('script: two functions that parse, and nothing else', async () => {
    for (const s of ['compare', 'timer']) assert.equal(typeof vm.runInNewContext((await go(game, 'script', s)).raw), 'function');
    await assert.rejects(go(game, 'script', 'toString'), code(1));
  });
  it('probe: a script that parses, with the asked floors', async () => {
    const { raw } = await go(game, 'probe', '--min-text', '24');
    assert.doesNotThrow(() => new vm.Script(raw));
    assert.ok(raw.includes('px < 24') && raw.includes('r.width < 44'));
    await assert.rejects(go(game, 'probe', '--min-text', 'big'), code(1));
    await assert.rejects(go(game, 'constructor', '--file', 'x'), code(1));
    await assert.rejects(go(game, 'template', 'toString'), code(1));
  });
});
