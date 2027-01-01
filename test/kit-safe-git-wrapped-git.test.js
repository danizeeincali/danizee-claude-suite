import './helpers/real-git.js'; // first: the wrapper below must wrap a real git
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { resolveProgram } from '../src/lib/kit/safe-git.js';

// A git wrapper on PATH (Claude Code's read guard for untrusted folders is one) opens GIT_DIR/objects itself.
// safe-git's shadow git dir had no objects/ (objects come from GIT_OBJECT_DIRECTORY), so every safe-git call under
// such a wrapper failed with "can't cd to .../objects", and scrub, graph, impact, callers, diff-range and /bbs failed
// with it. This stands in for that wrapper on any machine.
const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'lib', 'kit', 'cli.js');
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

describe('safe-git — under a git wrapper that opens GIT_DIR/objects', () => {
  let root, repo, wrapDir;
  before(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'safe-git-wrapped-'));
    repo = path.join(root, 'repo');
    wrapDir = path.join(root, 'bin');
    await fs.mkdir(repo);
    await fs.mkdir(wrapDir);
    const realGit = resolveProgram('git', CLEAN_ENV);
    assert.ok(realGit, 'a git on PATH');
    await fs.writeFile(path.join(wrapDir, 'git'),
      `#!/bin/sh\n[ -z "$GIT_DIR" ] || ( cd "$GIT_DIR/objects" ) || { echo "wrapper: can't cd to $GIT_DIR/objects" >&2; exit 1; }\nexec '${realGit}' "$@"\n`,
      { mode: 0o755 });
    const g = (...a) => { const r = spawnSync(realGit, ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd: repo, env: CLEAN_ENV, encoding: 'utf-8' }); assert.equal(r.status, 0, r.stderr); };
    g('init', '-q');
    await fs.writeFile(path.join(repo, 'f.txt'), 'one\n');
    g('add', 'f.txt');
    g('commit', '-q', '-m', 'first');
    await fs.writeFile(path.join(repo, 'f.txt'), 'two\n');
  });
  after(async () => { await fs.rm(root, { recursive: true, force: true }); });

  it('reads status and log through the wrapper', { skip: process.platform === 'win32' }, () => {
    const env = { ...CLEAN_ENV, PATH: `${wrapDir}${path.delimiter}${CLEAN_ENV.PATH}` };
    const st = spawnSync(process.execPath, [CLI, 'safe-git', '--dir', repo, '--', 'status', '--porcelain'], { cwd: root, env, encoding: 'utf-8' });
    assert.equal(st.status, 0, st.stderr);
    assert.doesNotMatch(st.stderr, /can't cd/);
    assert.match(JSON.parse(st.stdout).stdout, / M f\.txt/);
    const log = spawnSync(process.execPath, [CLI, 'safe-git', '--dir', repo, '--', 'log', '--format=%s'], { cwd: root, env, encoding: 'utf-8' });
    assert.equal(log.status, 0, log.stderr);
    assert.match(JSON.parse(log.stdout).stdout, /first/);
  });
});
