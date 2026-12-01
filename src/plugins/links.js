/**
 * Links Plugin for Danizee Claude Suite
 * Installs the link thread library (reads X, LinkedIn and article links and files them in a link library) into
 * .claude/helpers/links/, verbatim, so a target project runs `node .claude/helpers/links/cli.js <verb>` with no npm
 * package. The link library itself (in the project files, or `links/`) is the owner's: uninstall leaves it alone.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_DIR = path.join(__dirname, '..', 'lib', 'links');

export function getNamespace() {
  return 'links';
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

/** Every file under lib/links, recursively, relative to it. */
async function listLib(dir, rel = '') {
  const out = [];
  for (const ent of (await fs.readdir(path.join(dir, rel), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const r = path.join(rel, ent.name);
    if (ent.isDirectory()) out.push(...await listLib(dir, r));
    else if (ent.isFile()) out.push(r);
  }
  return out;
}

export async function install(claudeDir, options = {}) {
  const dry = !!options.dryRun;
  const files = [];
  for (const rel of await listLib(LIB_DIR)) {
    const dest = path.join(claudeDir, 'helpers', 'links', rel);
    files.push(path.join('helpers', 'links', rel));
    if (dry) continue;
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(path.join(LIB_DIR, rel), dest);
  }
  return { plugin: 'links', namespace: getNamespace(), files };
}

export async function isInstalled(claudeDir) {
  return exists(path.join(claudeDir, 'helpers', 'links', 'cli.js'));
}

/** Removes the helpers only; the project's links/ folder (the link library) is never touched. */
export async function uninstall(claudeDir) {
  try { await fs.rm(path.join(claudeDir, 'helpers', 'links'), { recursive: true }); } catch {}
}

export default { getNamespace, install, isInstalled, uninstall };
