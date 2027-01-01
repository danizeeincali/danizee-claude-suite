// Each entry point decides "am I the script node started?" by comparing process.argv[1] with import.meta.url.
// argv[1] keeps a linked folder (/mnt/project-files, a symlinked checkout) while import.meta.url is the real path, so
// a plain comparison made these commands print nothing and exit 0 when run through a link. (The links tool has the
// same fix in its own file.)
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { isMainScript } from '../src/lib/kit/cli.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('entry points run through a linked folder', { skip: process.platform === 'win32' }, () => {
  let tmp, link;
  before(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cli-linked-'));
    link = path.join(tmp, 'suite');
    await fs.symlink(ROOT, link);
  });
  after(async () => { await fs.rm(tmp, { recursive: true, force: true }); });

  const run = (rel, args = [], cwd = tmp) => spawnSync(process.execPath, [path.join(link, rel), ...args], { cwd, encoding: 'utf-8', input: '' });

  it('kit cli prints its verb list', () => {
    const r = run('src/lib/kit/cli.js');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(JSON.parse(r.stdout).verbs.includes('safe-git'));
  });
  it('aeo cli prints its usage', () => {
    const r = run('src/lib/aeo/cli.js');
    assert.match(r.stdout + r.stderr, /aeo/);
    assert.notEqual((r.stdout + r.stderr).trim(), '');
  });
  it('marathon-measure refuses without --stream (exit 1), not a silent 0', () => {
    const r = run('scripts/marathon-measure.js');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--stream is required/);
  });
  it('ci-step --print-targets prints the test map', () => {
    const r = run('scripts/ci-step.js', ['--print-targets'], link); // the test map is read from the checkout it runs in
    assert.equal(r.status, 0, r.stderr);
    assert.ok(JSON.parse(r.stdout).targets.length > 0);
  });
  it('prompt-size prints its table', () => {
    const r = run('scripts/prompt-size.js');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /w-marathon/);
  });
  it('isMainScript: a linked path matches, another file and no argv do not', () => {
    const self = pathToFileURL(path.join(ROOT, 'src/lib/kit/cli.js')).href;
    assert.equal(isMainScript(path.join(link, 'src/lib/kit/cli.js'), self), true);
    assert.equal(isMainScript(path.join(ROOT, 'src/lib/kit/cli.js'), self), true);
    assert.equal(isMainScript(path.join(ROOT, 'src/lib/aeo/cli.js'), self), false);
    assert.equal(isMainScript(undefined, self), false);
    assert.equal(isMainScript(path.join(tmp, 'missing.js'), self), false, 'an unresolvable path falls back to a plain compare');
  });
});
