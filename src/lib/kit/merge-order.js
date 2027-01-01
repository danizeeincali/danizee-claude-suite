/**
 * merge-order — one merge order for many open branches or pull requests: which overlap, which conflict, which depend
 * on another, and the order that leaves the least to fix. All of it happens in a throwaway clone; it never merges into
 * the real repository, never pushes, and never changes a ref outside the throwaway copy.
 *
 *   merge-order plan --base <ref> (--branch <ref> ... | --prs 46,48) [--first <ref|pr>] [--last <ref|pr>] [--remote origin] [--md]
 *   merge-order try  ...plan flags... --test "<command>" [--setup "<command>"] [--timeout-min 20] [--keep] [--md]
 *
 * INPUT. `--branch` may repeat (or take a comma list); each is any commit-ish the current repository resolves. `--prs`
 * fetches `pull/<n>/head` from `--remote`'s URL into the throwaway clone only (the current repository's refs are not
 * touched). `--base` is resolved in the current repository: fetch it first (`git fetch origin main`) and pass
 * `origin/main`. At most 20 branches.
 *
 * WHAT IT WORKS OUT (`plan`).
 *   - per branch: commits ahead of and behind the base, the files it changes (against its merge base with the base).
 *   - depends-on: A depends on B when B's head is in A's history and not in the base's (A was built on B).
 *   - pairs: files both change (overlap) and whether merging both conflicts (`git merge-tree --write-tree`, no worktree).
 *   - order: a simulated merge, one branch at a time, onto the base in the throwaway clone. At each step the candidates
 *     are the branches whose dependencies are in; among them a clean merge beats a conflict, then the one that leaves
 *     the fewest remaining branches conflicting with the result (one step of look-ahead), then fewer files changed,
 *     then the order given. `--first` / `--last` pin a branch (a version bump goes `--last`). A branch that cannot merge
 *     cleanly when nothing else can is `blocked` with its conflicting files: it needs a rebase onto the combined result
 *     before it merges; the rest carry on without it.
 * `try` also checks the combined result out in the throwaway clone and runs `--test` there, and on the base alone, so a
 * failure the base already has is not blamed on the branches (`--setup`, such as `npm ci`, runs before each).
 *
 * OUTPUT JSON (or markdown with `--md`). Exit 0 every branch merges in order (and, for try, the combined result fails
 * no more tests than the base), 2 something is blocked or the combined result fails more than the base, 1 invalid input.
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { KitExit } from './kit-exit.js';

export const verb = 'merge-order';
export const usage = 'cli.js merge-order plan|try --base <ref> (--branch <ref> ... | --prs 46,48) [--first <ref|pr>] [--last <ref|pr>] [--remote origin] '
  + '[--test "<cmd>"] [--setup "<cmd>"] [--timeout-min 20] [--keep] [--md] '
  + '(overlaps, conflicts, dependencies and the merge order that leaves the least to fix, worked out in a throwaway clone; never merges into the repo or pushes; '
  + 'try runs the tests on the combined result and on the base; exit 0 clean, 1 invalid input, 2 blocked or more failures than the base)';

const MAX_BRANCHES = 20;
const BOOL = new Set(['keep', 'md']);
const REPEAT = new Set(['branch']);
const invalid = (m) => new KitExit(m, 1);
const NO_PUSH = 'no-push://merge-order-never-pushes';
const GIT_ENV = { GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'merge-order', GIT_AUTHOR_EMAIL: 'merge-order@localhost',
  GIT_COMMITTER_NAME: 'merge-order', GIT_COMMITTER_EMAIL: 'merge-order@localhost' };

export function parseArgs(args) {
  let sub;
  const flags = { branch: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--')) {
      if (sub !== undefined) throw invalid(`unexpected argument "${String(a).slice(0, 40)}"`);
      sub = a; continue;
    }
    const k = a.slice(2);
    if (BOOL.has(k)) { flags[k] = true; continue; }
    const v = args[i + 1];
    if (v === undefined || v.startsWith('--')) throw invalid(`--${k} needs a value`);
    if (REPEAT.has(k)) flags[k].push(...v.split(',').map(s => s.trim()).filter(Boolean));
    else flags[k] = v;
    i++;
  }
  return { sub, flags };
}

function git(cwd, args, opts = {}) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf-8', env: { ...process.env, ...GIT_ENV }, maxBuffer: 64 * 1024 * 1024, ...opts });
  if (r.error) throw invalid(`git could not run: ${r.error.message}`);
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
function gitOk(cwd, args) {
  const r = git(cwd, args);
  if (r.code !== 0) throw invalid(`git ${args.join(' ')} failed: ${r.err.split('\n')[0] || `exit ${r.code}`}`);
  return r.out;
}
const lines = (s) => String(s).split('\n').map(x => x.trim()).filter(Boolean);

/** Merge two commits without a worktree. clean, the result tree, and the conflicted files. */
export function mergeTree(cwd, a, b) {
  const r = git(cwd, ['merge-tree', '--write-tree', '--name-only', '--no-messages', a, b]);
  if (r.code !== 0 && r.code !== 1) throw invalid(`git merge-tree failed: ${r.err.split('\n')[0]}`);
  const [tree, ...files] = lines(r.out);
  return { clean: r.code === 0, tree, files: [...new Set(files)] };
}

/** Candidate choice at one step. Pure: takes the scored candidates and returns the chosen one. */
export function pick(scored) {
  return [...scored].sort((x, y) =>
    (x.clean === y.clean ? 0 : x.clean ? -1 : 1)
    || (x.pin - y.pin)
    || (x.ahead_conflicts - y.ahead_conflicts)
    || (x.conflict_files - y.conflict_files)
    || (x.files - y.files)
    || (x.index - y.index))[0];
}

async function makeClone(repo, remote, prs) {
  const top = gitOk(repo, ['rev-parse', '--show-toplevel']);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'merge-order-'));
  const clone = path.join(dir, 'clone');
  gitOk(dir, ['clone', '--quiet', '--no-checkout', '--shared', top, clone]);
  gitOk(clone, ['remote', 'set-url', '--push', 'origin', NO_PUSH]);
  if (prs.length) {
    const url = gitOk(repo, ['remote', 'get-url', remote]);
    const specs = prs.map(n => `+pull/${n}/head:refs/merge-order/pr-${n}`);
    const r = git(clone, ['fetch', '--quiet', '--no-tags', url, ...specs]);
    if (r.code !== 0) { await fs.rm(dir, { recursive: true, force: true }); throw invalid(`could not fetch pull requests ${prs.join(', ')} from ${remote}: ${r.err.split('\n')[0]}`); }
  }
  return { dir, clone, top };
}

/** The whole analysis, inside the throwaway clone. */
export function analyse(clone, baseSha, branches, { first, last } = {}) {
  for (const b of branches) {
    b.merge_base = gitOk(clone, ['merge-base', baseSha, b.sha]);
    const [behind, ahead] = gitOk(clone, ['rev-list', '--left-right', '--count', `${baseSha}...${b.sha}`]).split(/\s+/).map(Number);
    Object.assign(b, { ahead, behind, files: lines(gitOk(clone, ['diff', '--name-only', b.merge_base, b.sha])) });
  }
  const isAnc = (a, d) => git(clone, ['merge-base', '--is-ancestor', a, d]).code === 0;
  for (const b of branches) {
    b.depends_on = branches.filter(o => o !== b && o.sha !== b.sha && !isAnc(o.sha, baseSha) && isAnc(o.sha, b.sha)).map(o => o.name);
    b.already_in_base = isAnc(b.sha, baseSha);
  }
  const pairs = [];
  for (let i = 0; i < branches.length; i++) for (let j = i + 1; j < branches.length; j++) {
    const a = branches[i]; const b = branches[j];
    const overlap = a.files.filter(f => b.files.includes(f));
    const m = overlap.length ? mergeTree(clone, a.sha, b.sha) : { clean: true, files: [] };
    pairs.push({ a: a.name, b: b.name, overlap, conflict: !m.clean, conflict_files: m.files });
  }

  // simulated merge
  let current = baseSha;
  const merged = new Set(); const order = []; const blocked = [];
  let remaining = branches.filter(b => !b.already_in_base);
  const commitOf = (tree, parent, b) => gitOk(clone, ['commit-tree', tree, '-p', parent, '-p', b.sha, '-m', `merge-order: ${b.name}`]);
  while (remaining.length) {
    const ready = remaining.filter(b => b.depends_on.every(d => merged.has(d) || !remaining.some(r => r.name === d)));
    const pool = ready.length ? ready : remaining; // a dependency cycle or blocked dependency: fall back to all
    const scored = pool.map((b) => {
      const m = mergeTree(clone, current, b.sha);
      let ahead_conflicts = 0;
      if (m.clean) {
        const trial = commitOf(m.tree, current, b);
        ahead_conflicts = remaining.filter(o => o !== b && !mergeTree(clone, trial, o.sha).clean).length;
      }
      const pin = b.name === first ? -1 : (b.name === last && remaining.length > 1 ? 1 : 0);
      return { b, m, clean: m.clean, pin, ahead_conflicts, conflict_files: m.files.length, files: b.files.length, index: branches.indexOf(b) };
    });
    const best = pick(scored);
    if (!best.clean) {
      for (const s of scored) blocked.push({ name: s.b.name, conflict_files: s.m.files, reason: 'conflicts with the branches merged before it: rebase it onto the combined result' });
      for (const b of remaining.filter(r => !pool.includes(r))) blocked.push({ name: b.name, conflict_files: [], reason: `waits on ${b.depends_on.join(', ')}` });
      break;
    }
    current = commitOf(best.m.tree, current, best.b);
    merged.add(best.b.name);
    order.push({ step: order.length + 1, name: best.b.name, leaves_conflicting: best.ahead_conflicts });
    remaining = remaining.filter(b => b !== best.b);
  }
  return {
    branches: branches.map(({ name, sha, ahead, behind, files, depends_on, already_in_base }) => ({ name, sha, ahead, behind, files: files.length, changed: files.slice(0, 50), depends_on, already_in_base })),
    pairs: pairs.filter(p => p.overlap.length || p.conflict),
    order, blocked, combined: current,
  };
}

/** Pass and fail counts from a test run's output: node:test (tap or spec), mocha, jest, pytest. null when none are found. */
export function testCounts(text) {
  const t = String(text);
  const node = (k) => { const m = [...t.matchAll(new RegExp(`^[#ℹ]\\s*${k}\\s+(\\d+)\\s*$`, 'gm'))].pop(); return m ? Number(m[1]) : null; };
  let pass = node('pass'); let fail = node('fail');
  if (pass === null && fail === null) {
    const mp = /(\d+)\s+passing/.exec(t); const mf = /(\d+)\s+failing/.exec(t);
    const jf = /Tests:.*?(\d+)\s+failed/.exec(t); const jp = /Tests:.*?(\d+)\s+passed/.exec(t);
    const pf = /=+.*?(\d+)\s+failed/.exec(t); const pp = /=+.*?(\d+)\s+passed/.exec(t);
    pass = mp ? +mp[1] : jp ? +jp[1] : pp ? +pp[1] : null;
    fail = mf ? +mf[1] : jf ? +jf[1] : pf ? +pf[1] : (pass !== null ? 0 : null);
  }
  const failing = [...new Set([...t.matchAll(/^\s*not ok \d+ - (.+)$/gm), ...t.matchAll(/^\s*✖ (.+?)(?: \([\d.]+m?s\))?$/gm)].map(m => m[1].trim()))]
    .filter(n => !/^failing tests:?$/i.test(n));
  return { pass, fail, failing };
}

function runShell(cwd, cmd, timeoutMs) {
  const started = Date.now();
  const r = spawnSync('sh', ['-c', cmd], { cwd, encoding: 'utf-8', env: { ...process.env, ...GIT_ENV, CI: process.env.CI || '1' }, timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  return { exit: r.status, timed_out: !!(r.error && r.error.code === 'ETIMEDOUT'), seconds: Math.round((Date.now() - started) / 1000), out };
}

function testAt(clone, sha, test, setup, timeoutMs) {
  gitOk(clone, ['checkout', '--quiet', '--force', '--detach', sha]);
  gitOk(clone, ['clean', '-qfdx', '-e', 'node_modules']);
  if (setup) {
    const s = runShell(clone, setup, timeoutMs);
    if (s.exit !== 0) return { sha, setup_failed: true, exit: s.exit, tail: lines(s.out).slice(-15) };
  }
  const r = runShell(clone, test, timeoutMs);
  const c = testCounts(r.out);
  return { sha, exit: r.exit, timed_out: r.timed_out, seconds: r.seconds, pass: c.pass, fail: c.fail, failing: c.failing, tail: lines(r.out).slice(-15) };
}

export function toMarkdown(res) {
  const out = [`# Merge order — ${res.base.name} (${res.base.sha.slice(0, 8)})`, ''];
  out.push(res.order.length ? 'Recommended order:' : 'No branch merges cleanly onto the base.');
  for (const o of res.order) out.push(`${o.step}. ${o.name}${o.leaves_conflicting ? ` (after it, ${o.leaves_conflicting} of the rest conflict)` : ''}`);
  if (res.blocked.length) { out.push('', 'Blocked (needs a rebase before it merges):'); for (const b of res.blocked) out.push(`- ${b.name}: ${b.reason}${b.conflict_files.length ? ` (${b.conflict_files.join(', ')})` : ''}`); }
  out.push('', '| Branch | Ahead | Behind | Files | Depends on |', '|---|---|---|---|---|');
  for (const b of res.branches) out.push(`| ${b.name} | ${b.ahead} | ${b.behind} | ${b.files} | ${b.depends_on.join(', ') || (b.already_in_base ? 'already in base' : '–')} |`);
  if (res.pairs.length) {
    out.push('', '| Pair | Shared files | Conflict if merged together |', '|---|---|---|');
    for (const p of res.pairs) out.push(`| ${p.a} + ${p.b} | ${p.overlap.length}${p.overlap.length ? ` (${p.overlap.slice(0, 5).join(', ')}${p.overlap.length > 5 ? ', …' : ''})` : ''} | ${p.conflict ? `yes: ${p.conflict_files.join(', ')}` : 'no'} |`);
  }
  if (res.tests) {
    const t = res.tests; const f = (x) => x.setup_failed ? `setup failed (exit ${x.exit})` : `exit ${x.exit}${x.timed_out ? ' (timed out)' : ''}, ${x.pass ?? '?'} pass, ${x.fail ?? '?'} fail, ${x.seconds}s`;
    out.push('', '## Tests', `- Base alone: ${f(t.base)}`, `- Combined result: ${f(t.combined)}`);
    out.push(`- New failures in the combined result: ${t.new_failures.length ? t.new_failures.map(n => `\`${n}\``).join(', ') : 'none'}`);
    if (t.fixed.length) out.push(`- Failing on the base, passing combined: ${t.fixed.length}`);
  }
  out.push('', `Verdict: ${res.verdict}. Nothing was merged or pushed; this ran in a throwaway clone.`, '');
  return out.join('\n');
}

export async function run(args, io = {}) {
  const { sub, flags } = parseArgs(args);
  if (sub !== 'plan' && sub !== 'try') throw invalid(`usage: ${usage}`);
  if (!flags.base) throw invalid('--base <ref> is required (fetch it first, e.g. origin/main)');
  const prs = flags.prs ? String(flags.prs).split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean) : [];
  if (prs.some(p => !/^\d{1,7}$/.test(p))) throw invalid('--prs takes pull request numbers, e.g. 46,48');
  for (const b of flags.branch) if (b.startsWith('-') || /[\s\0]/.test(b)) throw invalid(`bad --branch "${b.slice(0, 40)}"`);
  if (!prs.length && !flags.branch.length) throw invalid('give --branch <ref> (repeatable) or --prs <n,n>');
  if (prs.length + flags.branch.length > MAX_BRANCHES) throw invalid(`at most ${MAX_BRANCHES} branches`);
  if (sub === 'try' && !flags.test) throw invalid('try needs --test "<command>"');
  const timeoutMs = Math.max(1, Number(flags['timeout-min'] || 20)) * 60000;
  const repo = io.cwd || process.cwd();
  const remote = flags.remote || 'origin';
  const norm = (x) => (x && /^#?\d+$/.test(x) && prs.includes(x.replace('#', '')) ? `#${x.replace('#', '')}` : x);

  const baseSha = gitOk(repo, ['rev-parse', '--verify', '--quiet', `${flags.base}^{commit}`]);
  const shas = flags.branch.map(b => {
    const r = git(repo, ['rev-parse', '--verify', '--quiet', `${b}^{commit}`]);
    if (r.code !== 0) throw invalid(`cannot resolve --branch ${b}`);
    return { name: b, sha: r.out };
  });
  const { dir, clone } = await makeClone(repo, remote, prs);
  try {
    const branches = [...shas, ...prs.map(n => ({ name: `#${n}`, sha: gitOk(clone, ['rev-parse', `refs/merge-order/pr-${n}^{commit}`]) }))];
    const a = analyse(clone, baseSha, branches, { first: norm(flags.first), last: norm(flags.last) });
    const res = { base: { name: flags.base, sha: baseSha }, ...a };
    let ok = a.blocked.length === 0;
    if (sub === 'try') {
      const base = testAt(clone, baseSha, flags.test, flags.setup, timeoutMs);
      const combined = testAt(clone, a.combined, flags.test, flags.setup, timeoutMs);
      const baseFail = new Set(base.failing || []);
      const new_failures = (combined.failing || []).filter(n => !baseFail.has(n));
      const fixed = [...baseFail].filter(n => !(combined.failing || []).includes(n));
      const worse = combined.setup_failed || combined.timed_out || new_failures.length > 0
        || (combined.fail ?? 0) > (base.fail ?? 0) || (combined.exit !== 0 && base.exit === 0);
      res.tests = { command: flags.test, base, combined, new_failures, fixed };
      if (worse) ok = false;
      res.tests_note = a.blocked.length ? 'the combined result leaves out the blocked branches' : undefined;
    }
    const why = [];
    if (a.blocked.length) why.push(`${a.blocked.length} blocked`);
    if (res.tests && !ok && (res.tests.new_failures.length || res.tests.combined.setup_failed || res.tests.combined.timed_out || (res.tests.combined.fail ?? 0) > (res.tests.base.fail ?? 0) || (res.tests.combined.exit !== 0 && res.tests.base.exit === 0))) why.push('combined tests worse than the base');
    res.verdict = ok ? 'clean' : why.join(', ');
    res.throwaway = flags.keep ? dir : null;
    res.exit = ok ? 0 : 2;
    if (flags.md) return { raw: toMarkdown(res), exit: res.exit };
    return res;
  } finally {
    if (!flags.keep) await fs.rm(dir, { recursive: true, force: true });
  }
}
