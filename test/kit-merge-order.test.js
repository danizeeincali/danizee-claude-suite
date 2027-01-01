/**
 * Tests for the kit merge-order verb (the engine of /w-merge-order) and the /w-merge-order and /mo command content.
 * Each test builds a made-up repository: branches that overlap, conflict, depend on each other, bump a version, or
 * break a test, and checks the order, the verdict and that the real repository is never changed.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { pick, testCounts, parseArgs } from '../src/lib/kit/merge-order.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');
const ENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };

function sh(cwd, cmd) {
  const r = spawnSync('sh', ['-c', cmd], { cwd, encoding: 'utf-8', env: ENV });
  if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr}`);
  return r.stdout.trim();
}
function kit(cwd, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'merge-order', ...args], { cwd, encoding: 'utf-8', env: ENV });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}

const TEST_SH = `#!/bin/sh
if grep -q bad f.txt; then echo "not ok 1 - no bad line"; echo "# pass 0"; echo "# fail 1"; exit 1; fi
echo "ok 1 - no bad line"; echo "# pass 1"; echo "# fail 0"
`;

let repo;
before(async () => {
  repo = await fs.mkdtemp(path.join(os.tmpdir(), 'merge-order-test-'));
  await fs.writeFile(path.join(repo, 'f.txt'), 'a\nb\nc\nd\ne\n');
  await fs.writeFile(path.join(repo, 'VERSION'), '1.0.0\n');
  await fs.writeFile(path.join(repo, 'test.sh'), TEST_SH, { mode: 0o755 });
  sh(repo, 'git init -q -b main && git add -A && git commit -qm base');
  // a and b both change line 1 of f.txt: they conflict. a2 is built on a. bump only changes VERSION.
  sh(repo, 'git checkout -qb a && sed -i.bak "1s/.*/A/" f.txt && rm f.txt.bak && git commit -qam a');
  sh(repo, 'git checkout -qb a2 && echo x > x.txt && git add x.txt && git commit -qm a2');
  sh(repo, 'git checkout -q main && git checkout -qb b && sed -i.bak "1s/.*/B/" f.txt && rm f.txt.bak && git commit -qam b');
  sh(repo, 'git checkout -q main && git checkout -qb bump && echo 1.1.0 > VERSION && git commit -qam bump');
  // tail changes the last line of f.txt: it overlaps a and b on the file but merges cleanly with both.
  sh(repo, 'git checkout -q main && git checkout -qb tail && sed -i.bak "5s/.*/E/" f.txt && rm f.txt.bak && git commit -qam tail');
  sh(repo, 'git checkout -q main && git checkout -qb breaks && sed -i.bak "3s/.*/bad/" f.txt && rm f.txt.bak && git commit -qam breaks');
  sh(repo, 'git checkout -q main');
});
after(async () => { if (repo) await fs.rm(repo, { recursive: true, force: true }); });

describe('merge-order — pure parts', () => {
  it('prefers a clean merge, then pins, then the fewest conflicts left, then smaller, then given order', () => {
    const base = { clean: true, pin: 0, ahead_conflicts: 0, conflict_files: 0, files: 1, index: 0 };
    assert.equal(pick([{ ...base, id: 'x', clean: false }, { ...base, id: 'y', index: 1 }]).id, 'y');
    assert.equal(pick([{ ...base, id: 'x', pin: 1 }, { ...base, id: 'y', index: 1 }]).id, 'y');
    assert.equal(pick([{ ...base, id: 'x', ahead_conflicts: 2 }, { ...base, id: 'y', index: 1 }]).id, 'y');
    assert.equal(pick([{ ...base, id: 'x', files: 9 }, { ...base, id: 'y', index: 1 }]).id, 'y');
    assert.equal(pick([{ ...base, id: 'x' }, { ...base, id: 'y', index: 1 }]).id, 'x');
  });

  it('reads node:test tap and spec counts and failing names', () => {
    assert.deepEqual(testCounts('ok 1 - a\nnot ok 2 - b\n# pass 1\n# fail 1\n'), { pass: 1, fail: 1, failing: ['b'] });
    const spec = testCounts('✖ breaks things (3.2ms)\nℹ pass 10\nℹ fail 1\n');
    assert.equal(spec.pass, 10); assert.equal(spec.fail, 1); assert.deepEqual(spec.failing, ['breaks things']);
    assert.equal(testCounts('  5 passing\n  2 failing').fail, 2);
    assert.equal(testCounts('nothing here').pass, null);
  });

  it('takes --branch repeated or as a comma list', () => {
    assert.deepEqual(parseArgs(['plan', '--branch', 'a,b', '--branch', 'c', '--md']).flags.branch, ['a', 'b', 'c']);
  });
});

describe('merge-order — on a made-up repository', () => {
  it('finds the dependency, the overlap and the conflict, and blocks one of the conflicting pair', () => {
    const r = kit(repo, 'plan', '--base', 'main', '--branch', 'a2,a,b,tail');
    assert.equal(r.code, 2, r.err);
    const { json } = r;
    assert.deepEqual(json.branches.find(b => b.name === 'a2').depends_on, ['a']);
    const ab = json.pairs.find(p => [p.a, p.b].sort().join() === 'a,b');
    assert.equal(ab.conflict, true); assert.deepEqual(ab.conflict_files, ['f.txt']);
    const at = json.pairs.find(p => [p.a, p.b].sort().join() === 'a,tail');
    assert.deepEqual(at.overlap, ['f.txt']); assert.equal(at.conflict, false);
    const names = json.order.map(o => o.name);
    assert.ok(names.indexOf('a') < names.indexOf('a2'), 'a2 goes after a, which it was built on');
    assert.equal(json.blocked.length, 1);
    assert.deepEqual(json.blocked[0].conflict_files, ['f.txt']);
    assert.match(json.verdict, /blocked/);
  });

  it('puts a --last branch last and is clean when nothing conflicts', () => {
    const r = kit(repo, 'plan', '--base', 'main', '--branch', 'bump,a,tail', '--last', 'bump');
    assert.equal(r.code, 0, r.err);
    assert.equal(r.json.order.at(-1).name, 'bump');
    assert.equal(r.json.verdict, 'clean');
  });

  it('try: runs the tests on the base and the combined result and names only new failures', () => {
    const ok = kit(repo, 'try', '--base', 'main', '--branch', 'a,tail', '--test', './test.sh');
    assert.equal(ok.code, 0, ok.err);
    assert.equal(ok.json.tests.base.fail, 0); assert.equal(ok.json.tests.combined.fail, 0);
    const bad = kit(repo, 'try', '--base', 'main', '--branch', 'tail,breaks', '--test', './test.sh', '--md');
    assert.equal(bad.code, 2);
    assert.match(bad.out, /New failures in the combined result: `no bad line`/);
    assert.match(bad.out, /combined tests worse than the base/);
  });

  it('never changes the real repository: same branches, same HEAD, clean tree, no leftover clone', async () => {
    const refs = sh(repo, 'git for-each-ref --format="%(refname) %(objectname)"');
    const head = sh(repo, 'git rev-parse HEAD');
    const before = (await fs.readdir(os.tmpdir())).filter(f => f.startsWith('merge-order-') && !f.startsWith('merge-order-test-'));
    kit(repo, 'try', '--base', 'main', '--branch', 'a,b,tail', '--test', './test.sh');
    assert.equal(sh(repo, 'git for-each-ref --format="%(refname) %(objectname)"'), refs);
    assert.equal(sh(repo, 'git rev-parse HEAD'), head);
    assert.equal(sh(repo, 'git status --porcelain'), '');
    const after = (await fs.readdir(os.tmpdir())).filter(f => f.startsWith('merge-order-') && !f.startsWith('merge-order-test-'));
    assert.deepEqual(after.sort(), before.sort());
  });

  it('refuses bad input', () => {
    assert.equal(kit(repo, 'plan', '--branch', 'a').code, 1);
    assert.equal(kit(repo, 'plan', '--base', 'main').code, 1);
    assert.equal(kit(repo, 'plan', '--base', 'main', '--branch', 'nope').code, 1);
    assert.equal(kit(repo, 'plan', '--base', 'main', '--prs', '4x').code, 1);
    assert.equal(kit(repo, 'try', '--base', 'main', '--branch', 'a').code, 1);
  });
});

describe('/w-merge-order and /mo command content', () => {
  const cmds = getCommands();
  it('ships both, matching the repo copies', async () => {
    for (const n of ['w-merge-order', 'mo']) {
      const file = await fs.readFile(path.join(ROOT, '.claude', 'commands', '.shortcuts', `${n}.md`), 'utf-8');
      assert.equal(cmds[n].content, file);
    }
  });
  it('is read-only and compares against the base', () => {
    const c = cmds['w-merge-order'].content;
    assert.match(c, /never merges, pushes, rebases/);
    assert.match(c, /Compare with the base, not with zero/);
    assert.match(c, /\$M try .*--test/);
  });
  it('the helper copy matches the source', async () => {
    assert.equal(await fs.readFile(path.join(ROOT, '.claude', 'helpers', 'kit', 'merge-order.js'), 'utf-8'),
      await fs.readFile(path.join(ROOT, 'src', 'lib', 'kit', 'merge-order.js'), 'utf-8'));
  });
});
