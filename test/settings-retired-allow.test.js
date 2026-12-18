/**
 * Allow rules that skip auto mode's classifier: the suite installs only its own helper CLIs,
 * and `update` takes the retired rules out of a project once.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { getDefaultSettings, mergeSettings, RETIRED_ALLOW_RULES } from '../src/utils/settings.js';

async function tmpClaudeDir(settings) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'suite-retired-allow-'));
  if (settings) await fs.writeFile(path.join(dir, 'settings.json'), JSON.stringify(settings));
  return dir;
}

describe('retired allow rules', () => {
  it('a fresh install allows only the suite helper CLIs and the solutions folder', () => {
    const allow = getDefaultSettings().permissions.allow;
    for (const rule of allow) {
      assert.match(rule, /^(Bash\(node \.claude\/helpers\/[a-z]+\/cli\.js:\*\)|(Read|Write)\(docs\/solutions\/\*\*\))$/, rule);
    }
    for (const rule of RETIRED_ALLOW_RULES) assert.ok(!allow.includes(rule), rule);
  });

  it('update removes the retired rules, keeps the project\'s own, and reports what it removed', async () => {
    const dir = await tmpClaudeDir({
      'danizee-suite': { version: '1.0.0' },
      permissions: { allow: ['Bash(npx ruflo:*)', 'Bash(git worktree:*)', 'Bash(make test:*)'], deny: ['Read(/.env)'] }
    });
    let reported = null;
    const merged = await mergeSettings(dir, { onRetiredAllowRules: (rules) => { reported = rules; } });
    assert.deepEqual(reported, ['Bash(npx ruflo:*)', 'Bash(git worktree:*)']);
    assert.ok(merged.permissions.allow.includes('Bash(make test:*)'));
    assert.ok(merged.permissions.allow.includes('Bash(node .claude/helpers/marathon/cli.js:*)'));
    for (const rule of RETIRED_ALLOW_RULES) assert.ok(!merged.permissions.allow.includes(rule), rule);
    assert.deepEqual(merged.permissions.deny, ['Read(/.env)']);
    const onDisk = JSON.parse(await fs.readFile(path.join(dir, 'settings.json'), 'utf-8'));
    assert.deepEqual(onDisk['danizee-suite'].retiredAllowRules, [...RETIRED_ALLOW_RULES]);
  });

  it('a rule the owner puts back after that survives later updates', async () => {
    const dir = await tmpClaudeDir({ permissions: { allow: ['Bash(git worktree:*)'] } });
    await mergeSettings(dir);
    const settings = JSON.parse(await fs.readFile(path.join(dir, 'settings.json'), 'utf-8'));
    settings.permissions.allow.push('Bash(git worktree:*)');
    await fs.writeFile(path.join(dir, 'settings.json'), JSON.stringify(settings));
    let reported = null;
    const merged = await mergeSettings(dir, { force: true, onRetiredAllowRules: (rules) => { reported = rules; } });
    assert.ok(merged.permissions.allow.includes('Bash(git worktree:*)'));
    assert.equal(reported, null);
  });

  it('says nothing when there is nothing to remove', async () => {
    let called = false;
    await mergeSettings(await tmpClaudeDir(), { onRetiredAllowRules: () => { called = true; } });
    assert.equal(called, false);
  });
});
