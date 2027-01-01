/**
 * rollout — bring every project under one folder up to this suite version, the same safe way each time.
 *
 *   danizee-claude-suite rollout --root ~/code            plan only: what would be updated, what is skipped and why
 *   danizee-claude-suite rollout --root ~/code --apply    run `update` in each project the plan marks ready
 *
 * A project is a folder (up to --depth levels under the root, default 3) whose .claude/settings.json has the
 * `danizee-suite` key. The walk never enters node_modules, .git or hidden folders, and never follows a symbolic link.
 *
 * SKIPPED, with the reason, and never touched:
 *   worktree        `.git` is a file: a worktree of another checkout, updated with its main checkout
 *   marathon        a marathon run is ACTIVE and not finished: an update mid-run changes the files it works on
 *   dirty           uncommitted changes under .claude/ or in CLAUDE.md: an update would mix with work in progress
 *   not-git         no git, so nothing could undo the update (pass --include-no-git to update them anyway)
 *   current         already on this version
 *   unreadable      settings.json is not valid JSON
 *   symlink         the folder is a symbolic link to a project elsewhere: listed so it is not missed, never followed;
 *                   run rollout on the folder it points to, or `update` inside it
 *
 * It never commits, pushes, merges or deletes. Each updated project is left with uncommitted changes for the owner to
 * review, and the report lists the changed paths. Exit 0 when every ready project updated (or plan only), 1 for bad
 * input, 3 when at least one update failed.
 */
import fs from 'fs/promises';
import path from 'path';
import { spawnSync } from 'child_process';
import { SUITE_VERSION } from '../utils/settings.js';
import { DEFAULT_CONFIG, loadConfig, activeRunId, runDir } from './marathon/config.js';

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'vendor', 'Pods', 'DerivedData']);
const MAX_PROJECTS = 500;

async function readJson(file) {
  try { return { value: JSON.parse(await fs.readFile(file, 'utf8')) }; } catch (e) {
    if (e.code === 'ENOENT') return { missing: true };
    return { error: e.code || 'invalid JSON' };
  }
}

async function lstatOrNull(p) { try { return await fs.lstat(p); } catch { return null; } }

/**
 * Folders under root (root included) that hold .claude/settings.json, breadth first, sorted. A symbolic link to a
 * folder that holds one is never entered; it goes to `links` (when given), so the plan can list it instead of
 * leaving the project out without a word.
 */
export async function findCandidates(root, depth = 3, links = null) {
  const out = [];
  let level = [root];
  for (let d = 0; d <= depth && level.length; d++) {
    const next = [];
    for (const dir of level) {
      const st = await lstatOrNull(path.join(dir, '.claude', 'settings.json'));
      if (st && st.isFile()) { out.push(dir); if (out.length >= MAX_PROJECTS) return out; }
      if (d === depth) continue;
      let ents = [];
      try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const e of ents.sort((a, b) => a.name.localeCompare(b.name))) {
        if (e.isSymbolicLink()) {
          if (links && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name)) {
            const p = path.join(dir, e.name);
            const s = await readJson(path.join(p, '.claude', 'settings.json')); // follows the link: dangling or none is skipped
            if (s.value && s.value['danizee-suite']) links.push(p);
          }
          continue;
        }
        if (!e.isDirectory()) continue;
        if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
        next.push(path.join(dir, e.name));
      }
    }
    level = next;
  }
  return out;
}

function git(dir, args) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, out: (r.stdout || '').replace(/\s+$/, ''), err: (r.stderr || '').trim() };
}

/** Uncommitted paths under .claude/ and CLAUDE.md, or null when git could not answer. */
export function dirtyPaths(dir) {
  const r = git(dir, ['status', '--porcelain', '--untracked-files=all', '--', '.claude', 'CLAUDE.md']);
  if (r.code !== 0) return null;
  return r.out ? r.out.split('\n').map(l => l.slice(3)) : [];
}

async function marathonActive(dir) {
  let cfg = DEFAULT_CONFIG;
  try { cfg = await loadConfig(dir); } catch { /* a broken marathon.json: fall back to the defaults */ }
  let id = null;
  try { id = await activeRunId(dir, cfg); } catch { return null; }
  if (!id) return null;
  const streams = await readJson(path.join(runDir(dir, id, cfg), 'streams.json'));
  const list = Array.isArray(streams.value) ? streams.value : Array.isArray(streams.value?.streams) ? streams.value.streams : [];
  const meta = list.find(s => s && s.name === '_meta');
  if (meta && meta.finished) return null;
  return id;
}

/** Classify one candidate. Returns { path, version, status: 'ready'|'skip', reason? , detail? }. */
export async function classify(dir, { version = SUITE_VERSION, includeNoGit = false } = {}) {
  const settings = await readJson(path.join(dir, '.claude', 'settings.json'));
  if (settings.error) return { path: dir, status: 'skip', reason: 'unreadable', detail: `settings.json: ${settings.error}` };
  const suite = settings.value && settings.value['danizee-suite'];
  if (!suite) return null; // not a suite project
  const recorded = typeof suite.version === 'string' ? suite.version : null;
  const base = { path: dir, version: recorded };
  const dotGit = await lstatOrNull(path.join(dir, '.git'));
  if (dotGit && dotGit.isFile()) return { ...base, status: 'skip', reason: 'worktree' };
  const run = await marathonActive(dir);
  if (run) return { ...base, status: 'skip', reason: 'marathon', detail: `run ${run} is active` };
  if (!dotGit) {
    if (!includeNoGit) return { ...base, status: 'skip', reason: 'not-git', detail: 'no git, so the update could not be undone (--include-no-git to update anyway)' };
  } else {
    const dirty = dirtyPaths(dir);
    if (dirty === null) return { ...base, status: 'skip', reason: 'dirty', detail: 'git status failed' };
    if (dirty.length) return { ...base, status: 'skip', reason: 'dirty', detail: `${dirty.length} uncommitted: ${dirty.slice(0, 5).join(', ')}${dirty.length > 5 ? ', …' : ''}` };
  }
  // 1.0.0 was stamped by every install before the version fix, so it says nothing: treat it as unknown, update it.
  if (recorded === version && recorded !== '1.0.0') return { ...base, status: 'skip', reason: 'current' };
  return { ...base, status: 'ready', ...(dotGit ? {} : { detail: 'no git: back it up first' }) };
}

export async function plan({ root, depth = 3, includeNoGit = false, version = SUITE_VERSION }) {
  const rows = [];
  const links = [];
  for (const dir of await findCandidates(root, depth, links)) {
    const row = await classify(dir, { version, includeNoGit });
    if (row) rows.push(row);
  }
  for (const link of links) {
    let target = link;
    try { target = await fs.realpath(link); } catch { /* keep the link */ }
    rows.push({ path: link, version: null, status: 'skip', reason: 'symlink', detail: `links to ${target}; run rollout there or update inside it` });
  }
  return rows;
}

/**
 * Update each ready row with `update(dir)` (the installer, injected for tests). Never commits.
 * Returns the rows with status updated|failed and, for git projects, the changed paths.
 */
export async function apply(rows, update) {
  const out = [];
  for (const row of rows) {
    if (row.status !== 'ready') { out.push(row); continue; }
    try {
      await update(row.path);
      const changed = dirtyPaths(row.path);
      out.push({ ...row, status: 'updated', ...(changed ? { changed } : {}) });
    } catch (e) {
      out.push({ ...row, status: 'failed', detail: String(e && e.message || e).split('\n')[0] });
    }
  }
  return out;
}

export function summarize(rows, { applied, version = SUITE_VERSION }) {
  const count = (s) => rows.filter(r => r.status === s).length;
  const reasons = {};
  for (const r of rows) if (r.status === 'skip') reasons[r.reason] = (reasons[r.reason] || 0) + 1;
  return {
    version, applied: !!applied, projects: rows.length,
    ready: applied ? undefined : count('ready'),
    updated: applied ? count('updated') : undefined,
    failed: applied ? count('failed') : undefined,
    skipped: count('skip'), skipped_by_reason: reasons
  };
}

export function renderText(rows, summary) {
  const lines = [];
  lines.push(`Suite ${summary.version}: ${summary.projects} project(s) found. ${summary.applied ? `${summary.updated} updated, ${summary.failed} failed` : `${summary.ready} ready to update`}, ${summary.skipped} skipped.`);
  for (const r of rows) {
    const what = r.status === 'skip' ? `skip (${r.reason})` : r.status;
    lines.push(`  ${what.padEnd(18)} ${r.path}  [${r.version || 'no version'}]${r.detail ? `  ${r.detail}` : ''}${r.changed ? `  ${r.changed.length} changed path(s)` : ''}`);
  }
  if (!summary.applied && summary.ready) lines.push('', 'Plan only. Run again with --apply to update the ready projects. Nothing is committed or pushed.');
  if (summary.applied && summary.updated) lines.push('', 'Each updated project has uncommitted changes to review. Nothing was committed or pushed.');
  return lines.join('\n');
}
