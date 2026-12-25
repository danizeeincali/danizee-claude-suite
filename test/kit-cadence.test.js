/**
 * cadence: start often, slow down only when the signal stops changing (Dani's standing rule for loops).
 */
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { run, parseDuration, parseSteps, newLoop, applyRecord, applyReset, applyFailed, isDue, fingerprint } from '../src/lib/kit/cadence.js';
import { installPackaged } from './helpers/packaged.js';

const T0 = Date.parse('2026-12-25T15:00:00Z');
const H = 3_600_000;
const D = 24 * H;

describe('cadence — durations and steps', () => {
  it('reads m, h, d and w', () => {
    assert.equal(parseDuration('90m'), 90 * 60_000);
    assert.equal(parseDuration('1h'), H);
    assert.equal(parseDuration('2d'), 2 * D);
    assert.equal(parseDuration('1w'), 7 * D);
  });
  it('refuses junk, zero and steps out of order', () => {
    for (const bad of ['0h', '1y', 'h', '-1d', '1.5h', '']) assert.throws(() => parseDuration(bad), (e) => e.code === 1);
    assert.throws(() => parseSteps('1d,1h'), /fastest to slowest/);
    assert.throws(() => parseSteps('1d,1d'), /fastest to slowest/);
    assert.deepEqual(parseSteps('1h, 1d,7d'), ['1h', '1d', '7d']);
  });
});

describe('cadence — the state machine', () => {
  it('the first run counts as changed; three same runs step one slower; a change goes back to the fastest', () => {
    let l = newLoop(['1h', '1d', '7d'], 3);
    assert.equal(isDue(l, T0), true, 'a loop that never ran is due');
    let r = applyRecord(l, { sig: 'a', now: T0 });
    assert.equal(r.event, 'changed'); l = r.loop;
    assert.equal(l.next_at, new Date(T0 + H).toISOString());
    assert.equal(isDue(l, T0 + H - 1), false);
    assert.equal(isDue(l, T0 + H), true);
    for (let i = 1; i <= 2; i++) { r = applyRecord(l, { sig: 'a', now: T0 + i * H }); assert.equal(r.event, 'same'); l = r.loop; }
    r = applyRecord(l, { sig: 'a', now: T0 + 3 * H });
    assert.equal(r.event, 'slowed'); assert.equal(r.to, '1d'); l = r.loop;
    assert.equal(l.unchanged, 0);
    r = applyRecord(l, { sig: 'b', now: T0 + 3 * H + D });
    assert.equal(r.event, 'changed-back-to-fastest'); assert.equal(r.to, '1h');
  });
  it('stays at the slowest step once there', () => {
    let l = newLoop(['1h', '1d'], 1);
    l = applyRecord(l, { sig: 'a', now: T0 }).loop;
    l = applyRecord(l, { sig: 'a', now: T0 + H }).loop;
    const r = applyRecord(l, { sig: 'a', now: T0 + H + D });
    assert.equal(r.event, 'same-at-slowest'); assert.equal(r.to, '1d');
  });
  it('a reset with a hold keeps the fastest step until the hold ends', () => {
    let l = newLoop(['1h', '1d'], 2);
    l = applyRecord(l, { sig: 'a', now: T0 }).loop;
    l = applyReset(l, { now: T0 + H, hold: '7d', reason: 'released 1.0.4' }).loop;
    assert.equal(isDue(l, T0 + H), true, 'due right after a reset');
    let t = T0 + H;
    for (let i = 0; i < 5; i++) { t += H; const r = applyRecord(l, { sig: 'a', now: t }); l = r.loop; if (i >= 1) assert.equal(r.event, 'same-held'); }
    assert.equal(l.steps[l.step], '1h');
    const after = applyRecord(l, { sig: 'a', now: T0 + 8 * D });
    assert.equal(after.event, 'slowed');
  });
  it('a failed run counts neither way and keeps the step', () => {
    let l = newLoop(['1h', '1d'], 2);
    l = applyRecord(l, { sig: 'a', now: T0 }).loop;
    l = applyRecord(l, { sig: 'a', now: T0 + H }).loop;
    const f = applyFailed(l, { now: T0 + 2 * H, note: 'connector down' });
    assert.equal(f.loop.unchanged, l.unchanged);
    assert.equal(f.loop.failures, 1);
    assert.equal(applyRecord(f.loop, { sig: 'a', now: T0 + 3 * H }).event, 'slowed');
  });
  it('fingerprints are stable and short; the signal text is not stored', () => {
    assert.equal(fingerprint('x'), fingerprint('x'));
    assert.notEqual(fingerprint('x'), fingerprint('y'));
    const l = applyRecord(newLoop(), { sig: fingerprint('secret numbers 42'), now: T0 }).loop;
    assert.doesNotMatch(JSON.stringify(l), /secret numbers/);
  });
});

describe('cadence — the verb', () => {
  const dirs = [];
  after(async () => { for (const d of dirs) await fs.rm(d, { recursive: true, force: true }); });
  const tmp = async () => { const d = await fs.mkdtemp(path.join(os.tmpdir(), 'cadence-')); dirs.push(d); return d; };

  it('init, due, record and status through the default state file', async () => {
    const cwd = await tmp();
    const init = await run(['init', '--name', 'aeo-gaps', '--steps', '1d,2d,7d'], { cwd });
    assert.equal(init.created, true); assert.equal(init.due, true); assert.equal(init.schedule_at, '1d');
    const again = await run(['init', '--name', 'aeo-gaps', '--steps', '1h,1d'], { cwd });
    assert.equal(again.created, false); assert.match(again.note, /other settings/);
    const rec = await run(['record', '--name', 'aeo-gaps', '--signal', 'named 3, cited 1', '--now', '2026-12-25T15:00:00Z'], { cwd });
    assert.equal(rec.event, 'changed');
    const due = await run(['due', '--name', 'aeo-gaps', '--now', '2026-12-25T16:00:00Z'], { cwd });
    assert.equal(due.exit, 3); assert.equal(due.next_at, '2026-12-26T15:00:00.000Z');
    const st = await run(['status'], { cwd });
    assert.equal(st.loops.length, 1);
    const saved = JSON.parse(await fs.readFile(path.join(cwd, '.claude', 'kit', 'cadence.json'), 'utf8'));
    assert.equal(saved.loops['aeo-gaps'].steps.length, 3);
  });
  it('a signal file is fingerprinted', async () => {
    const cwd = await tmp();
    await fs.writeFile(path.join(cwd, 'sig.txt'), 'counts: 1 2 3');
    await run(['init', '--name', 'x', '--quiet', '1', '--steps', '1h,1d'], { cwd });
    await run(['record', '--name', 'x', '--signal-file', 'sig.txt', '--now', '2026-12-25T15:00:00Z'], { cwd });
    const r = await run(['record', '--name', 'x', '--signal-file', 'sig.txt', '--now', '2026-12-25T16:00:00Z'], { cwd });
    assert.equal(r.event, 'slowed'); assert.equal(r.every, '1d');
  });
  it('refuses bad input with exit 1 and a linked default path with exit 2', async () => {
    const cwd = await tmp();
    await assert.rejects(run(['record', '--name', 'nope', '--same'], { cwd }), (e) => e.code === 1 && /cadence init/.test(e.message));
    await run(['init', '--name', 'y'], { cwd });
    await assert.rejects(run(['record', '--name', 'y'], { cwd }), (e) => e.code === 1 && /exactly one/.test(e.message));
    await assert.rejects(run(['record', '--name', 'y', '--same', '--changed'], { cwd }), (e) => e.code === 1);
    await assert.rejects(run(['init', '--name', 'Bad Name'], { cwd }), (e) => e.code === 1);
    await assert.rejects(run(['bogus'], { cwd }), (e) => e.code === 1);
    const linked = await tmp();
    const elsewhere = await tmp();
    await fs.symlink(elsewhere, path.join(linked, '.claude'));
    await assert.rejects(run(['status'], { cwd: linked }), (e) => e.code === 2);
  });
  it('a corrupt state file is exit 1, never overwritten', async () => {
    const cwd = await tmp();
    const f = path.join(cwd, '.claude', 'kit', 'cadence.json');
    await fs.mkdir(path.dirname(f), { recursive: true });
    await fs.writeFile(f, '{"version":1,"loops":{"a":{"steps":[],"step":0,"quiet":3}}}');
    await assert.rejects(run(['record', '--name', 'a', '--same'], { cwd }), (e) => e.code === 1 && /corrupt/.test(e.message));
    assert.match(await fs.readFile(f, 'utf8'), /"steps":\[\]/);
  });
});

describe('cadence — packaged', () => {
  it('the installed kit runs it and exits 3 when not due', async () => {
    const pkg = await installPackaged({ git: false });
    try {
      assert.equal(pkg.kit(['cadence', 'init', '--name', 'loop']).code, 0);
      assert.equal(pkg.kit(['cadence', 'record', '--name', 'loop', '--changed']).code, 0);
      const r = pkg.kit(['cadence', 'due', '--name', 'loop']);
      assert.equal(r.code, 3);
      assert.equal(r.json.due, false);
      assert.deepEqual(pkg.egress(), []);
    } finally { await pkg.cleanup(); }
  });
});

describe('automation — ready prompts for scheduled tasks', async () => {
  const { run: runAutomation, loadTemplates, fill } = await import('../src/lib/kit/automation.js');
  const { getCommands } = await import('../src/plugins/dot-shortcuts.js');
  const tdirs = [];
  after(async () => { for (const d of tdirs) await fs.rm(d, { recursive: true, force: true }); });

  it('lists the four templates, each with params', async () => {
    const r = await runAutomation(['list'], {});
    assert.deepEqual(r.templates.map(t => t.name), ['backoff-loop', 'overnight-summary', 'suite-rollout', 'test-round-loop']);
    for (const t of r.templates) assert.ok(t.params.length >= 1, t.name);
  });
  it('every template fills with only its required params, and keeps its never-do lines', async () => {
    const vals = { loop: 'aeo-gaps', project: 'P', check: 'run the tracker', signal: 'counts', post_to: 'this thread', due: '7:30 AM PT', threads: 'a, b', product: 'X', tester: 'the tester connector', root: '/Users/me/code' };
    for (const t of await loadTemplates()) {
      const only = Object.fromEntries(t.params.map(p => [p, vals[p]]));
      const out = fill(t, only);
      assert.doesNotMatch(out.prompt, /\{\{/, t.name);
      assert.match(out.prompt, /Never/, `${t.name} keeps its limits`);
      assert.doesNotMatch(out.prompt, /--note "/, `${t.name} puts no model text in a quoted shell argument`);
    }
  });
  it('loops keep their cadence state in the project files by default', async () => {
    const t = (await loadTemplates()).find(x => x.name === 'backoff-loop');
    const out = fill(t, { loop: 'l', project: 'P', check: 'c', signal: 's', post_to: 'here' });
    assert.match(out.prompt, /--state \/mnt\/project-files\/loops\/cadence\.json/);
    assert.match(out.schedule, /cron "[0-9]{1,2} \* \* \* \*"/);
    assert.doesNotMatch(out.schedule, /cron "0 /, 'never on the hour');
  });
  it('refuses a missing param, an unknown param, bad steps, and a params file that is not an object', async () => {
    const t = (await loadTemplates()).find(x => x.name === 'backoff-loop');
    assert.throws(() => fill(t, { loop: 'l' }), /needs: project, check, signal, post_to/);
    assert.throws(() => fill(t, { loop: 'l', project: 'P', check: 'c', signal: 's', post_to: 'p', bogus: 1 }), /does not take: bogus/);
    assert.throws(() => fill(t, { loop: 'l', project: 'P', check: 'c', signal: 's', post_to: 'p', steps: '1d,1h' }), /fastest to slowest/);
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'automation-')); tdirs.push(cwd);
    await fs.writeFile(path.join(cwd, 'p.json'), '[1]');
    await assert.rejects(runAutomation(['fill', '--name', 'backoff-loop', '--params', 'p.json'], { cwd }), /one JSON object/);
    await assert.rejects(runAutomation(['fill', '--name', 'nope', '--params', 'p.json'], { cwd }), /no template/);
  });
  it('/w-automate and /auto are installed commands; switching on needs the owner', () => {
    const c = getCommands();
    assert.ok(c['w-automate'] && c.auto);
    assert.match(c['w-automate'].content, /only on the owner's yes/);
    assert.match(c['w-automate'].content, /cadence due/);
    assert.match(c.auto.content, /\.shortcuts:w-automate/);
    assert.doesNotMatch(c['w-automate'].content, /\\`/, 'no stray escaped backticks');
  });
});
