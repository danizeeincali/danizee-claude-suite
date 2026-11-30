/**
 * Projects Plugin for Danizee Claude Suite
 * Installs the rules for working in a Claude project (a coordinator plus one thread per piece of work) into
 * .claude/rules/, which Claude Code reads at the start of every session:
 *   - claude-projects.md, the suite's: standing threads (deploy, build, bug list), /mt and /pt, /bc, pushing.
 *     Rewritten on every install.
 *   - project-threads.md, the project's: its actual threads and deploy commands. Written once, never overwritten,
 *     and left in place on uninstall.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = path.join(__dirname, '..', 'templates', 'projects');
const RULES = 'claude-projects.md';
const THREADS = 'project-threads.md';

export function getNamespace() {
  return 'projects';
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

export async function install(claudeDir, options = {}) {
  const dry = !!options.dryRun;
  const rulesDir = path.join(claudeDir, 'rules');
  const files = [];
  for (const [name, onlyIfAbsent] of [[RULES, false], [THREADS, true]]) {
    const dest = path.join(rulesDir, name);
    if (onlyIfAbsent && await exists(dest)) continue;
    files.push(path.join('rules', name));
    if (dry) continue;
    await fs.mkdir(rulesDir, { recursive: true });
    await fs.copyFile(path.join(TEMPLATES_DIR, name), dest);
  }
  return { plugin: 'projects', namespace: getNamespace(), files };
}

export async function isInstalled(claudeDir) {
  return exists(path.join(claudeDir, 'rules', RULES));
}

/** Removes the suite's rules only; project-threads.md and any other rules are the project's. */
export async function uninstall(claudeDir) {
  try { await fs.unlink(path.join(claudeDir, 'rules', RULES)); } catch {}
}

export default { getNamespace, install, isInstalled, uninstall };
