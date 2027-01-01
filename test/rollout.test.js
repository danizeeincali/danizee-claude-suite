/**
 * rollout: update every suite project under a folder, safely, and record the real version.
 */
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { plan, apply, summarize, renderText, findCandidates } from '../src/lib/rollout.js';
import { SUITE_VERSION, getDefaultSettings } from '../src/utils/settings.js';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'cli.js');
const PKG = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'));
const dirs = [];
after(async () => { for (const d of dirs) await fs.rm(d, { recursive: true, force: true }); });

const gitq = (cwd, ...a) => spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd, encoding: 'utf8' });

async function project(root, name, { version = '4.15.0', git = true, suite = true, settings } = {}) {
  const dir = path.join(root, name);
  await fs.mkdir(path.join(dir, '.claude'), { recursive: true });
  const body = settings ?? JSON.stringify(suite ? { 'danizee-suite': { version } } : { other: true });
  await fs.writeFile(path.join(dir, '.claude', 'settings.json'), body);
  if (git) { gitq(dir, 'init', '-q', '.'); gitq(dir, 'add', '-A'); gitq(dir, 'commit', '-q', '-m', 'init'); }
  return dir;
}

async function fixture() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rollout-'));
  dirs.push(root);
  await project(root, 'behind');
  await project(root, 'current', { version: SUITE_VERSION });
  await project(root, 'old-stamp', { version: '1.0.0' });
  await project(root, 'plain', { suite: false });
  await project(root, 'nogit', { git: false });
  const dirty = await project(root, 'dirty');
  await fs.writeFile(path.join(dirty, '.claude', 'notes.md'), 'work in progress');
  const mara = await project(root, 'mara');
  await fs.mkdir(path.join(mara, '.claude', 'marathon', 'r1'), { recursive: true });
  await fs.writeFile(path.join(mara, '.claude', 'marathon', 'ACTIVE'), 'r1\n');
  await fs.writeFile(path.join(mara, '.claude', 'marathon', 'r1', 'streams.json'), JSON.stringify({ streams: [{ name: 'a', state: 'active' }] }));
  gitq(mara, 'add', '-A'); gitq(mara, 'commit', '-q', '-m', 'run');
  const done = await project(root, 'mara-done');
  await fs.mkdir(path.join(done, '.claude', 'marathon', 'r1'), { recursive: true });
  await fs.writeFile(path.join(done, '.claude', 'marathon', 'ACTIVE'), 'r1\n');
  await fs.writeFile(path.join(done, '.claude', 'marathon', 'r1', 'streams.json'), JSON.stringify({ streams: [{ name: '_meta', state: 'meta', finished: '2026-12-01T00:00:00Z' }] }));
  gitq(done, 'add', '-A'); gitq(done, 'commit', '-q', '-m', 'run');
  // a worktree: .git is a file
  const wt = path.join(root, 'group', 'wt');
  await fs.mkdir(path.join(wt, '.claude'), { recursive: true });
  await fs.writeFile(path.join(wt, '.claude', 'settings.json'), JSON.stringify({ 'danizee-suite': { version: '4.0.0' } }));
  await fs.writeFile(path.join(wt, '.git'), 'gitdir: /elsewhere\n');
  await project(root, 'broken', { settings: '{not json' });
  await project(path.join(root, 'node_modules'), 'hidden');
  return root;
}

describe('rollout — the version stamp', () => {
  it('a fresh install records the package version, not 1.0.0', () => {
    assert.equal(SUITE_VERSION, PKG.version);
    assert.equal(getDefaultSettings()['danizee-suite'].version, PKG.version);
  });
});

describe('rollout — plan', () => {
  it('finds suite projects, skips node_modules, and gives each skip a reason', async () => {
    const root = await fixture();
    const found = await findCandidates(root, 3);
    assert.ok(!found.some(d => d.includes('node_modules')));
    const rows = await plan({ root });
    const by = Object.fromEntries(rows.map(r => [path.relative(root, r.path), r]));
    assert.equal(by.plain, undefined, 'a project without the suite is not listed');
    assert.equal(by.behind.status, 'ready');
    assert.equal(by['old-stamp'].status, 'ready', '1.0.0 says nothing, so it is updated');
    assert.equal(by['mara-done'].status, 'ready', 'a finished marathon does not block');
    assert.equal(by.current.reason, 'current');
    assert.equal(by.nogit.reason, 'not-git');
    assert.equal(by.dirty.reason, 'dirty');
    assert.match(by.dirty.detail, /notes\.md/);
    assert.equal(by.mara.reason, 'marathon');
    assert.equal(by['group/wt'].reason, 'worktree');
    assert.equal(by.broken.reason, 'unreadable');
    const withNoGit = await plan({ root, includeNoGit: true });
    assert.equal(withNoGit.find(r => r.path.endsWith('nogit')).status, 'ready');
  });
});

describe('rollout — a project reached through a symbolic link', () => {
  it('is listed as skip (symlink) with its target, never followed or updated; a linked non-suite folder is not listed', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rollout-link-'));
    dirs.push(root);
    const code = path.join(root, 'code');
    await fs.mkdir(code);
    const elsewhere = await project(path.join(root, 'elsewhere'), 'proj');
    const plainElsewhere = await project(path.join(root, 'elsewhere'), 'plain', { suite: false });
    await fs.symlink(elsewhere, path.join(code, 'linked'));
    await fs.symlink(plainElsewhere, path.join(code, 'plainlink'));
    await fs.symlink(path.join(root, 'gone'), path.join(code, 'dangling'));
    await project(code, 'real');
    const rows = await plan({ root: code });
    const by = Object.fromEntries(rows.map(r => [path.relative(code, r.path), r]));
    assert.equal(by.real.status, 'ready');
    assert.equal(by.linked.status, 'skip');
    assert.equal(by.linked.reason, 'symlink');
    assert.match(by.linked.detail, new RegExp(`links to .*elsewhere.proj`));
    assert.equal(by.plainlink, undefined);
    assert.equal(by.dangling, undefined);
    let called = [];
    await apply(rows, async (d) => { called.push(d); });
    assert.deepEqual(called, [path.join(code, 'real')], 'the linked project is never updated');
  });
});

describe('rollout — apply', () => {
  it('updates only ready rows, reports changed paths and failures, never commits', async () => {
    const root = await fixture();
    const rows = await plan({ root });
    const touched = [];
    const out = await apply(rows, async (dir) => {
      if (dir.endsWith('old-stamp')) throw new Error('boom\nstack');
      touched.push(path.basename(dir));
      await fs.writeFile(path.join(dir, '.claude', 'settings.json'), JSON.stringify({ 'danizee-suite': { version: SUITE_VERSION } }));
    });
    assert.deepEqual(touched.sort(), ['behind', 'mara-done']);
    const behind = out.find(r => r.path.endsWith('behind'));
    assert.equal(behind.status, 'updated');
    assert.deepEqual(behind.changed, ['.claude/settings.json']);
    assert.equal(out.find(r => r.path.endsWith('old-stamp')).detail, 'boom');
    assert.equal(gitq(path.join(root, 'behind'), 'log', '--oneline').stdout.trim().split('\n').length, 1, 'nothing committed');
    const s = summarize(out, { applied: true });
    assert.equal(s.updated, 2); assert.equal(s.failed, 1);
    assert.match(renderText(out, s), /Nothing was committed or pushed/);
  });
});

describe('rollout — the command', () => {
  it('plan only by default; --apply runs the real installer; a missing root is exit 1', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'rollout-cli-'));
    dirs.push(root);
    const dir = await project(root, 'p');
    const planRun = spawnSync(process.execPath, [CLI, 'rollout', '--root', root, '--json'], { encoding: 'utf8' });
    assert.equal(planRun.status, 0, planRun.stderr);
    const j = JSON.parse(planRun.stdout);
    assert.equal(j.ready, 1); assert.equal(j.applied, false);
    assert.equal(JSON.parse(await fs.readFile(path.join(dir, '.claude', 'settings.json'), 'utf8'))['danizee-suite'].version, '4.15.0', 'plan changes nothing');
    const applyRun = spawnSync(process.execPath, [CLI, 'rollout', '--root', root, '--apply', '--json'], { encoding: 'utf8' });
    assert.equal(applyRun.status, 0, applyRun.stderr);
    const a = JSON.parse(applyRun.stdout);
    assert.equal(a.updated, 1);
    assert.equal(JSON.parse(await fs.readFile(path.join(dir, '.claude', 'settings.json'), 'utf8'))['danizee-suite'].version, PKG.version);
    const again = JSON.parse(spawnSync(process.execPath, [CLI, 'rollout', '--root', root, '--json'], { encoding: 'utf8' }).stdout);
    assert.equal(again.skipped_by_reason.dirty, 1, 'the uncommitted update now shows as dirty until the owner commits it');
    const bad = spawnSync(process.execPath, [CLI, 'rollout', '--root', path.join(root, 'nope')], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
  });
});
