/**
 * The tester is not the builder: the completion review runs on a model that did not build the stream.
 * From the link library (Greg Isenberg's agent playbook: "the tester should be a different model from the builder").
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { reviewerModel } from '../src/lib/marathon/routing.js';
import { DEFAULT_CONFIG } from '../src/lib/marathon/config.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'marathon', 'cli.js');
const TEMPLATES = path.join(ROOT, 'src', 'templates', 'marathon');
const run = (cwd, args) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf-8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf-8' });
const spawn = (stream, model, role = 'build') => ({ event: 'spawn', id: `${stream}-${model}`, stream, model, role });

describe('reviewerModel', () => {
  const config = { models: { review: 'opus', review_alt: 'sonnet' } };

  it('keeps the review model when it built nothing on the stream', () => {
    assert.deepEqual(reviewerModel(config, [spawn('a', 'haiku'), spawn('a', 'sonnet')], 'a'),
      { model: 'opus', builders: ['haiku', 'sonnet'], independent: true, swapped: false });
  });

  it('swaps to review_alt when the review model built part of the stream', () => {
    const r = reviewerModel(config, [spawn('a', 'opus')], 'a');
    assert.equal(r.model, 'sonnet');
    assert.equal(r.swapped, true);
    assert.equal(r.independent, true);
  });

  it('counts only build spawns of this stream, and the lead\'s own work when named', () => {
    const rows = [spawn('b', 'opus'), spawn('a', 'opus', 'routine'), { event: 'done', helper_id: 'x', stream: 'a', model: 'opus' }];
    assert.equal(reviewerModel(config, rows, 'a').model, 'opus');
    assert.equal(reviewerModel(config, rows, 'a', ['opus']).model, 'sonnet');
  });

  it('says the check is not independent when every candidate built part of it', () => {
    const r = reviewerModel(config, [spawn('a', 'opus'), spawn('a', 'sonnet')], 'a');
    assert.deepEqual(r, { model: 'opus', builders: ['opus', 'sonnet'], independent: false, swapped: false });
  });

  it('accepts a list of fallbacks and ships sonnet as the default', () => {
    const r = reviewerModel({ models: { review: 'opus', review_alt: ['sonnet', 'haiku'] } }, [spawn('a', 'opus'), spawn('a', 'sonnet')], 'a');
    assert.equal(r.model, 'haiku');
    assert.equal(DEFAULT_CONFIG.models.review_alt, 'sonnet');
  });
});

describe('review-brief names the reviewer model', () => {
  let dir;
  before(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'marathon-not-builder-'));
    await fs.mkdir(path.join(dir, '.claude', 'marathon', 'reviewer'), { recursive: true });
    git(dir, 'init', '-q', '-b', 'main', '.');
    git(dir, 'config', 'user.email', 't@t');
    git(dir, 'config', 'user.name', 't');
    for (const f of ['severity.md', 'angles.md']) await fs.copyFile(path.join(TEMPLATES, 'reviewer', f), path.join(dir, '.claude', 'marathon', 'reviewer', f));
    await fs.copyFile(path.join(TEMPLATES, 'rules.md'), path.join(dir, '.claude', 'marathon', 'rules.md'));
    await fs.copyFile(path.join(TEMPLATES, 'finish-line.example.json'), path.join(dir, '.claude', 'marathon', 'finish-line.example.json'));
    await fs.writeFile(path.join(dir, 'a.txt'), 'hi\n');
    git(dir, 'add', '.');
    git(dir, 'commit', '-qm', 'init');
    assert.equal(run(dir, ['init', 'r', '--isolation', 'folder']).code, 0);
    run(dir, ['stream', 'a', 'state=active']);
    await fs.writeFile(path.join(dir, 'code.js'), 'export const x = 1;\n');
    git(dir, 'add', 'code.js');
    git(dir, 'commit', '-qm', 'work');
  });
  after(async () => { try { await fs.rm(dir, { recursive: true }); } catch {} });

  it('uses the review model when no builder shares it', () => {
    const b = run(dir, ['review-brief', '--stream', 'a']);
    assert.equal(b.code, 0, b.err);
    assert.match(b.out, /Reviewer model: opus \(built by: none recorded\)\. Spawn the reviewer with model: opus, and record the review with model=opus\./);
  });

  it('swaps when the lead says it built part of the stream on the review model', () => {
    const b = run(dir, ['review-brief', '--stream', 'a', '--built-by', 'opus']);
    assert.equal(b.code, 0, b.err);
    assert.match(b.out, /Reviewer model: sonnet \(built by: opus\)\. Spawn the reviewer with model: sonnet — not opus, which built part of this stream/);
  });

  it('reads the builders from the helper ledger', () => {
    assert.equal(run(dir, ['record', 'helper', 'stream=a', 'model=opus', 'budget=1000']).code, 0);
    const b = run(dir, ['review-brief', '--stream', 'a', '--built-by', 'sonnet']);
    assert.equal(b.code, 0, b.err);
    assert.match(b.out, /not independent: say so in the stream's report and record the review with model=opus independent=false/);
  });
});
