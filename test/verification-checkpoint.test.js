/**
 * Tests for Verification Checkpoint — cross-method validation in all workflows
 * Validates: verification block present, independent checks, retry logic
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.dirname(__dirname);
const SHORTCUTS_DIR = path.join(PROJECT_ROOT, '.claude', 'commands', '.shortcuts');

// Workflows that SHOULD have verification checkpoint
const VERIFIED_WORKFLOWS = [
  'w-tdd-swarm.md', 'w-plan-tdd-swarm.md', 'w-swarm.md'
];

// Workflows that should NOT have verification checkpoint
const NO_VERIFY_WORKFLOWS = [
  'w-compound.md', 'w-start.md', 'w-end.md', 'w-search.md',
  'w-multi-repo.md', 'w-ralph-batch.md', 'w-ralph-goals.md',
  'w-ralph-pick.md', 'w-ralph-this.md',
];

// Workflows with dot-shortcuts.js inline entries
const DOT_SHORTCUTS_WORKFLOWS = [
  'w-swarm', 'w-tdd-swarm', 'w-plan-tdd-swarm'
];

describe('Verification checkpoint — shortcut files', () => {
  const contents = {};

  before(async () => {
    for (const file of [...VERIFIED_WORKFLOWS, ...NO_VERIFY_WORKFLOWS]) {
      try {
        contents[file] = await fs.readFile(path.join(SHORTCUTS_DIR, file), 'utf-8');
      } catch {
        contents[file] = null;
      }
    }
  });

  for (const file of VERIFIED_WORKFLOWS) {
    it(`${file} has VERIFICATION checkpoint`, () => {
      assert.ok(contents[file], `${file} must exist`);
      const lower = contents[file].toLowerCase();
      assert.ok(
        lower.includes('verification'),
        `${file} must contain a VERIFICATION checkpoint`
      );
    });
  }

  for (const file of VERIFIED_WORKFLOWS) {
    it(`${file} has independent/cross-method language`, () => {
      const lower = contents[file].toLowerCase();
      assert.ok(
        lower.includes('independent') || lower.includes('cross-method'),
        `${file} must reference independent or cross-method validation`
      );
    });
  }

  for (const file of VERIFIED_WORKFLOWS) {
    it(`${file} has test re-run instruction`, () => {
      const lower = contents[file].toLowerCase();
      assert.ok(
        (lower.includes('re-run') || lower.includes('rerun') || lower.includes('run tests') || lower.includes('run the test')) &&
        lower.includes('independent'),
        `${file} must instruct to independently re-run tests`
      );
    });
  }

  for (const file of VERIFIED_WORKFLOWS) {
    it(`${file} has retry/escalation logic`, () => {
      const lower = contents[file].toLowerCase();
      assert.ok(
        lower.includes('retry') || lower.includes('retries') || lower.includes('escalat'),
        `${file} must include retry or escalation logic`
      );
    });
  }

  for (const file of NO_VERIFY_WORKFLOWS) {
    it(`${file} does NOT have VERIFICATION checkpoint`, () => {
      if (contents[file]) {
        // Check for the specific verification checkpoint, not just the word
        assert.ok(
          !contents[file].includes('VERIFICATION CHECKPOINT') &&
          !contents[file].includes('Cross-Method Verification'),
          `${file} should NOT have a verification checkpoint`
        );
      }
    });
  }
});

describe('Verification checkpoint — dot-shortcuts.js', () => {
  let content;

  before(async () => {
    content = await fs.readFile(
      path.join(PROJECT_ROOT, 'src', 'plugins', 'dot-shortcuts.js'),
      'utf-8'
    );
  });

  for (const name of DOT_SHORTCUTS_WORKFLOWS) {
    it(`dot-shortcuts.js '${name}' has verification block`, () => {
      const entryStart = content.indexOf(`'${name}':`);
      assert.ok(entryStart !== -1, `Entry '${name}' must exist`);

      // Find the content between this entry and the next
      const nextEntries = DOT_SHORTCUTS_WORKFLOWS
        .filter(n => n !== name)
        .map(n => content.indexOf(`'${n}':`, entryStart + 1))
        .filter(i => i > entryStart);
      const entryEnd = nextEntries.length > 0 ? Math.min(...nextEntries) : content.length;

      const entryContent = content.substring(entryStart, entryEnd).toLowerCase();
      assert.ok(
        entryContent.includes('verification'),
        `dot-shortcuts.js '${name}' must contain verification checkpoint`
      );
    });
  }
});

// The 2026-12-09 unhobble pass: these commands check the finished work once (tests and build run once, a green run
// is not repeated) instead of a cross-method verification checkpoint after every phase.
describe('Finished-work check — commands that no longer carry the verification ritual', () => {
  const FINISHED_ONCE = ['w-debug.md', 'w-fix.md', 'w-hotfix.md', 'w-perf.md', 'w-security.md', 'w-review.md', 'w-bg-debug.md', 'w-bg-idea-tdd-swarm.md', 'w-bg-perf.md', 'w-bg-review.md', 'w-bg-security.md', 'w-bg-tdd-swarm.md'];
  const contents = {};
  before(async () => {
    for (const f of FINISHED_ONCE) contents[f] = await fs.readFile(path.join(SHORTCUTS_DIR, f), 'utf-8');
  });
  for (const f of FINISHED_ONCE) {
    it(`${f} runs the tests once on the finished change and names what stops a loop`, () => {
      const c = contents[f];
      assert.match(c, /tests[^.\n]{0,60}\bonce\b|run once|is not repeated|once on the finished/i, 'the tests run once on the finished change');
      assert.match(c, /three rounds|3 retries|after three/i, 'a retry bound is stated');
      assert.ok(!/Cross-Method|Do NOT trust self-reported|Independent re-run/i.test(c), 'no re-verification ritual');
    });
  }
  it('w-debug keeps its two fixed orders as plain rules', () => {
    const c = contents['w-debug.md'];
    assert.match(c, /confirmed before any fix/);
    assert.match(c, /seen failing before the fix is built/);
  });
});
