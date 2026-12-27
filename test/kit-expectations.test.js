/**
 * Tests for the kit expectations verb (real-use expectations written before a feature's code) and the /w-marathon
 * steps that call it.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { checkExpectations } from '../src/lib/kit/expectations.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');

const good = (o = {}) => ({
  id: 'team.add', feature: 'adding a teammate', steps: ['add asked', 'first sign-in', 'first action'],
  success: 'the teammate does one thing within 48 hours', target: '70%', window: '7 days', unit: 'anonymous_id',
  misses: ['invite in spam'], emitter: 'src/team.js', test: 'test/team.test.js', ...o,
});

function kit(dir, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'expectations', ...args], { cwd: dir, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, json, err: r.stderr };
}

describe('expectations — the rule', () => {
  it('passes a complete expectation at the gate', () => {
    const r = checkExpectations({ expectations: [good()] });
    assert.equal(r.ok, true);
    assert.equal(r.mode, 'gate');
  });

  it('at kickoff (--plan) lets the emitter and test follow, with a warning', () => {
    const r = checkExpectations({ expectations: [good({ emitter: undefined, test: undefined })] }, { plan: true });
    assert.equal(r.ok, true);
    assert.match(r.warnings[0], /build gate refuses/);
  });

  it('at the gate refuses a missing emitter or test', () => {
    const r = checkExpectations({ expectations: [good({ test: '' })] });
    assert.equal(r.ok, false);
    assert.ok(r.failures.some((f) => /test is missing/.test(f)));
  });

  it('refuses fewer than two steps, no misses, a target without a number and a unit other than anonymous_id', () => {
    const r = checkExpectations({ expectations: [good({ steps: ['only one'], misses: [], target: 'most', unit: 'user' })] }, { plan: true });
    assert.equal(r.ok, false);
    for (const word of ['steps', 'misses', 'target', 'unit']) assert.ok(r.failures.some((f) => f.includes(word)), word);
  });

  it('refuses a named person anywhere', () => {
    const r = checkExpectations({ expectations: [good({ success: 'sam@example.com signs in' })] });
    assert.ok(r.failures.some((f) => /names a person/.test(f)));
  });

  it('refuses a repeated or badly formed id', () => {
    const r = checkExpectations({ expectations: [good(), good(), good({ id: 'Team Add' })] });
    assert.ok(r.failures.some((f) => /used twice/.test(f)));
    assert.ok(r.failures.some((f) => /id must be/.test(f)));
  });

  it('with a diff, the emitter and test must be files the diff adds or changes', () => {
    const diffFiles = [{ path: 'src/team.js', added: ['x'], removed: [], deleted: false }];
    const r = checkExpectations({ expectations: [good()] }, { diffFiles });
    assert.ok(r.failures.some((f) => /test test\/team.test.js is not added or changed/.test(f)));
  });

  it('accepts "none" with a reason, and refuses an empty list, a short reason or both', () => {
    assert.equal(checkExpectations({ none: 'a tooling update no product number can see' }).ok, true);
    assert.equal(checkExpectations({ none: 'chore' }).ok, false);
    assert.equal(checkExpectations({ none: 'a tooling update no number sees', expectations: [] }).ok, false);
    assert.equal(checkExpectations({ expectations: [] }).ok, false);
  });

  it('throws on a file that is not an object or has no list', () => {
    assert.throws(() => checkExpectations([]));
    assert.throws(() => checkExpectations({}));
  });
});

describe('expectations — the CLI', () => {
  it('exits 0 on a pass, 2 on a refusal and 1 on bad input', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'expectations-'));
    await fs.writeFile(path.join(dir, 'ok.json'), JSON.stringify({ expectations: [good()] }));
    await fs.writeFile(path.join(dir, 'bad.json'), JSON.stringify({ expectations: [good({ unit: 'email' })] }));
    await fs.writeFile(path.join(dir, 'broken.json'), '{');
    assert.equal(kit(dir, 'check', '--in', 'ok.json').code, 0);
    const bad = kit(dir, 'check', '--in', 'bad.json');
    assert.equal(bad.code, 2);
    assert.equal(bad.json.ok, false);
    assert.equal(kit(dir, 'check', '--in', 'broken.json').code, 1);
    assert.equal(kit(dir, 'check').code, 1);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

describe('/w-marathon asks for real use before code', () => {
  const cmd = (() => { const c = getCommands(); return Array.isArray(c) ? c.find((x) => x.name === 'w-marathon') : c['w-marathon']; })();
  it('has the rule, the kickoff line, the kickoff check and the gate check', () => {
    assert.match(cmd.content, /\*\*Real use first\.\*\*/);
    assert.match(cmd.content, /- \*\*Real use:\*\* for each feature/);
    assert.match(cmd.content, /expectations check --plan --in \.claude\/marathon\/<run-id>\/expectations\.json/);
    assert.match(cmd.content, /Then the real-use check for the expectations this stream owns/);
  });
  it('points at a playbook that exists', async () => {
    await fs.access(path.join(ROOT, 'src', 'lib', 'kit', 'playbooks', 'real-use-expectations.md'));
  });
});
