/**
 * Tests for the kit share-loop verb (the ledger of /w-share-loop) and the /w-share-loop and /share command content.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { personalDetail, parseCount, checkLoop, analyse, report } from '../src/lib/kit/share-loop.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');

async function tmp() { return fs.mkdtemp(path.join(os.tmpdir(), 'share-loop-')); }
function kit(dir, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'share-loop', ...args], { cwd: dir, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}
const st = (key, part, count, o = {}) => ({ key, part, label: key, count, source: count === null ? null : 'db', choice: 'user', ...o });
const loop = (steps) => ({ version: 1, project: 'Made up', steps });
const FULL = [st('active', 'share', 1000), st('shared', 'share', 200), st('sent', 'send', 600), st('opened', 'see', 300), st('joined', 'join', 30)];

describe('share-loop — rules', () => {
  it('finds personal details and lets plain counts through', () => {
    assert.equal(personalDetail('opened by jo@example.com'), 'an e-mail address');
    assert.equal(personalDetail('call +1 415 555 0100'), 'a phone number');
    assert.equal(personalDetail('from 10.0.0.12'), 'an IP address');
    assert.equal(personalDetail('shared by @dani'), 'an @handle');
    assert.equal(personalDetail('https://x.app/j?ref=u_8812'), 'an address that names a person');
    for (const ok of ['Hosts who pressed Invite guests', 'links sent in 30 days', 'sign-ups with invite=1', 'v4.17.0 release']) assert.equal(personalDetail(ok), null, ok);
  });

  it('reads counts as whole numbers or unknown, never a blank as zero', () => {
    assert.equal(parseCount('1,200'), 1200);
    assert.equal(parseCount('0'), 0);
    assert.equal(parseCount('unknown'), null);
    for (const bad of ['', '-3', '2.5', 'lots', undefined]) assert.throws(() => parseCount(bad), /whole number or "unknown"/);
  });

  it('a full loop in order passes; missing parts, order, automatic sends and unsourced zeros are issues', () => {
    assert.deepEqual(checkLoop(loop(FULL)), []);
    const rules = (steps) => checkLoop(loop(steps)).map((i) => i.rule).sort();
    assert.deepEqual(rules(FULL.filter((x) => x.part !== 'see')), ['all-parts']);
    assert.deepEqual(rules([FULL[0], FULL[3], FULL[2], FULL[4]]), ['order']);
    assert.deepEqual(rules([...FULL.slice(0, 2), { ...FULL[2], choice: 'automatic' }, ...FULL.slice(3)]), ['user-choice']);
    assert.deepEqual(rules([...FULL.slice(0, 4), st('joined', 'join', 0, { source: null })]), ['unknown-is-not-zero']);
    assert.deepEqual(rules([...FULL.slice(0, 4), st('joined', 'join', 5, { label: 'jo@example.com joined' })]), ['no-personal-details']);
  });
});

describe('share-loop — report', () => {
  it('rates each step from the one before and names the weakest step and new users per sharer', () => {
    const a = analyse(loop(FULL));
    assert.deepEqual(a.rows.map((r) => r.rate), [null, 0.2, 3, 0.5, 0.1]);
    assert.equal(a.weakest.key, 'joined');
    assert.equal(a.weakest_is_partial, false);
    assert.equal(a.new_users_per_sharer, 30 / 200);
  });

  it('an unknown makes the rates beside it unknown and the weakest step only the weakest known', () => {
    const a = analyse(loop([FULL[0], FULL[1], FULL[2], st('opened', 'see', null), FULL[4]]));
    assert.deepEqual(a.rows.map((r) => r.rate), [null, 0.2, 3, null, null]);
    assert.equal(a.weakest.key, 'shared');
    assert.equal(a.weakest_is_partial, true);
    assert.deepEqual(a.measure_first, ['opened', 'joined']);
  });

  it('a 0 with no source is read as unknown, so it cannot pass for the weakest step', () => {
    const s = loop([...FULL.slice(0, 4), st('joined', 'join', 0, { source: null })]);
    const a = analyse(s);
    assert.equal(a.rows[4].rate, null);
    assert.equal(a.weakest.key, 'shared');
    assert.equal(a.new_users_per_sharer, null);
    const md = report(s);
    assert.match(md, /0 with no source, read as unknown/);
    assert.match(md, /## Check/);
  });

  it('with nothing known, the weakest step is unknown; the report writes unknown, never 0', () => {
    const md = report(loop([st('a', 'share', null), st('b', 'send', null), st('c', 'see', null), st('d', 'join', null)]));
    assert.match(md, /Weakest step: unknown/);
    assert.match(md, /New users per sharer: unknown/);
    assert.doesNotMatch(md, /\| 0 \|/);
  });
});

describe('share-loop — cli', () => {
  it('init, steps, check and report on a made-up project; refusals never reach the file', async () => {
    const d = await tmp();
    assert.equal(kit(d, 'init', '--project', 'Potluck Planner (made up)', '--period', 'Dec 2026').code, 0);
    assert.equal(kit(d, 'init', '--project', 'again').code, 2);
    const add = (...a) => kit(d, 'step', ...a);
    assert.equal(add('--key', 'active', '--part', 'share', '--label', 'Hosts who planned a potluck', '--count', '1200', '--source', 'events').code, 0);
    assert.equal(add('--key', 'sent', '--part', 'send', '--label', 'Invite links sent', '--count', '3100', '--source', 'links').code, 0);
    assert.equal(add('--key', 'opened', '--part', 'see', '--label', 'Guests who opened the invite', '--count', 'unknown').code, 0);
    assert.equal(add('--key', 'joined', '--part', 'join', '--label', 'Guests who made an account', '--count', '90', '--source', 'sign-ups').code, 0);
    // put a step in the middle, then update a count in place
    assert.equal(add('--key', 'pressed', '--part', 'share', '--label', 'Hosts who pressed Invite', '--count', '540', '--source', 'clicks', '--after', 'active').code, 0);
    const up = add('--key', 'opened', '--part', 'see', '--label', 'Guests who opened the invite', '--count', '1400', '--source', 'page views');
    assert.equal(up.code, 0);
    assert.deepEqual(up.json.steps.map((s) => s.key), ['active', 'pressed', 'sent', 'opened', 'joined']);

    const auto = add('--key', 'x', '--part', 'send', '--label', 'Auto-invite contacts', '--count', '5', '--choice', 'automatic');
    assert.equal(auto.code, 1); assert.match(auto.err, /user's own choice/);
    const pii = add('--key', 'x', '--part', 'see', '--label', 'opened by jo@example.com', '--count', '1');
    assert.equal(pii.code, 1); assert.match(pii.err, /e-mail address/); assert.doesNotMatch(pii.err, /jo@example/);
    assert.equal(add('--key', 'x', '--part', 'see', '--label', 'blank', '--count', '').code, 1);
    assert.equal(add('--key', 'x', '--part', 'see', '--label', 'none').code, 1);

    const saved = JSON.parse(await fs.readFile(path.join(d, 'share-loop', 'loop.json'), 'utf-8'));
    assert.equal(saved.steps.length, 5);
    assert.doesNotMatch(JSON.stringify(saved), /jo@example|Auto-invite/);

    const c = kit(d, 'check');
    assert.equal(c.code, 0, c.out); assert.equal(c.json.ok, true);
    const r = kit(d, 'report');
    assert.equal(r.code, 0);
    assert.match(r.out, /^# Sharing loop: Potluck Planner \(made up\)/);
    assert.match(r.out, /Guests who made an account \*\*\(weakest\)\*\* \| 90 \| 6\.4%/);
    assert.match(r.out, /New users per sharer: 0\.17/);

    // a hand-edited file is re-checked
    saved.steps[2].choice = 'automatic';
    await fs.writeFile(path.join(d, 'share-loop', 'loop.json'), JSON.stringify(saved));
    const c2 = kit(d, 'check');
    assert.equal(c2.code, 2); assert.equal(c2.json.issues[0].rule, 'user-choice');

    assert.equal(kit(d, 'remove', '--key', 'nope').code, 2);
    assert.equal(kit(d, 'remove', '--key', 'sent').json.steps.length, 4);
    assert.equal(kit(d, 'bogus').code, 1);
  });
});

describe('/w-share-loop and /share', () => {
  const commands = getCommands();
  const c = () => commands['w-share-loop'].content;

  it('exist, and the alias hands over to the parent skill', () => {
    assert.ok(c().startsWith('# /w-share-loop\n'));
    assert.ok(commands.share.content.startsWith('# /share — alias for /w-share-loop\n'));
    assert.match(commands.share.content, /\.shortcuts:w-share-loop/);
  });

  it('states the three rules and uses the kit verb for every count', () => {
    assert.match(c(), /Counts only, no personal details/);
    assert.match(c(), /Sharing is always the user's own choice/);
    assert.match(c(), /Unknown is not zero/);
    assert.match(c(), /cli\.js share-loop/);
    assert.match(c(), /--part share\|send\|see\|join/);
    assert.match(c(), /waits for the owner's yes/);
  });

  it('is listed in the docs, and the command files match the plugin byte for byte', async () => {
    for (const f of ['README.md', 'WORKFLOW-SHORTCUTS.md', 'CHANGELOG.md']) assert.ok((await fs.readFile(path.join(ROOT, f), 'utf-8')).includes('/w-share-loop'), f);
    for (const n of ['w-share-loop', 'share']) assert.equal(await fs.readFile(path.join(ROOT, '.claude/commands/.shortcuts', `${n}.md`), 'utf-8'), commands[n].content, n);
  });
});
