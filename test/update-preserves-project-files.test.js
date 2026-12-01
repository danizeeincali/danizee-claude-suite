/**
 * `update` re-runs the installer with force. Files the project owns after the first install
 * (seeds it then edits) must come through an update untouched. Regression: update wiped a
 * project's own entries in .claude/ralph-candidates.md.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { DaniZeeSuiteInstaller } from '../src/installer.js';

describe('update keeps project-owned files', () => {
  let testDir;
  let homeDir;
  let claudeDir;
  const edits = {};

  before(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'suite-update-keep-'));
    homeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'suite-update-home-'));
    claudeDir = path.join(testDir, '.claude');

    // First install seeds the files
    await new DaniZeeSuiteInstaller({ path: testDir, homeDir }).install();

    // The project then makes them its own
    edits.ralphCandidates = [path.join(claudeDir, 'ralph-candidates.md'),
      '# Ralph Candidates\n\n| RC-001 | P1 | Project entry | /w-compound | tests pass | ready |\n'];
    edits.agents = [path.join(claudeDir, 'ralph', 'AGENTS.md'), '# Operational Commands\n\npnpm test:unit\n'];
    edits.plan = [path.join(claudeDir, 'ralph', 'IMPLEMENTATION_PLAN.md'), '# Implementation Plan\n\n- [x] Task one\n- [ ] Task two\n'];
    edits.specsKeep = [path.join(testDir, 'specs', '.gitkeep'), 'project note\n'];
    edits.solutionsKeep = [path.join(testDir, 'docs', 'solutions', 'bugs', '.gitkeep'), 'project note\n'];
    for (const [file, text] of Object.values(edits)) await fs.writeFile(file, text, 'utf-8');

    await fs.writeFile(path.join(claudeDir, 'agent-cookbook.json'),
      JSON.stringify({ enabled: false, registry: 'https://example.test/registry', note: 'ours' }, null, 2), 'utf-8');

    // `update` is install with force
    await new DaniZeeSuiteInstaller({ path: testDir, homeDir, force: true }).install();
  });

  after(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
    await fs.rm(homeDir, { recursive: true, force: true });
  });

  for (const [name, label] of [
    ['ralphCandidates', '.claude/ralph-candidates.md'],
    ['agents', '.claude/ralph/AGENTS.md'],
    ['plan', '.claude/ralph/IMPLEMENTATION_PLAN.md'],
    ['specsKeep', 'specs/.gitkeep'],
    ['solutionsKeep', 'docs/solutions/bugs/.gitkeep']
  ]) {
    it(`keeps the project's ${label}`, async () => {
      const [file, text] = edits[name];
      assert.equal(await fs.readFile(file, 'utf-8'), text);
    });
  }

  it("keeps the project's agent-cookbook.json values", async () => {
    const marker = JSON.parse(await fs.readFile(path.join(claudeDir, 'agent-cookbook.json'), 'utf-8'));
    assert.deepEqual(marker, { enabled: false, registry: 'https://example.test/registry', note: 'ours' });
  });

  it('still refreshes suite-owned Ralph files', async () => {
    const loop = path.join(claudeDir, 'ralph', 'loop.sh');
    await fs.writeFile(loop, 'stale\n', 'utf-8');
    await new DaniZeeSuiteInstaller({ path: testDir, homeDir, force: true }).install();
    assert.notEqual(await fs.readFile(loop, 'utf-8'), 'stale\n');
  });
});

describe('update seeds project-owned files that are missing', () => {
  let testDir;
  let homeDir;

  before(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'suite-update-seed-'));
    homeDir = await fs.mkdtemp(path.join(os.tmpdir(), 'suite-update-home-'));
    await new DaniZeeSuiteInstaller({ path: testDir, homeDir }).install();
    await fs.rm(path.join(testDir, '.claude', 'ralph-candidates.md'));
    await fs.rm(path.join(testDir, '.claude', 'ralph', 'IMPLEMENTATION_PLAN.md'));
    await new DaniZeeSuiteInstaller({ path: testDir, homeDir, force: true }).install();
  });

  after(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
    await fs.rm(homeDir, { recursive: true, force: true });
  });

  it('writes the ralph-candidates.md template again', async () => {
    const text = await fs.readFile(path.join(testDir, '.claude', 'ralph-candidates.md'), 'utf-8');
    assert.match(text, /^# Ralph Candidates/);
    assert.match(text, /## Active Candidates/);
  });

  it('writes the IMPLEMENTATION_PLAN.md template again', async () => {
    const text = await fs.readFile(path.join(testDir, '.claude', 'ralph', 'IMPLEMENTATION_PLAN.md'), 'utf-8');
    assert.match(text, /^# Implementation Plan/);
  });
});
