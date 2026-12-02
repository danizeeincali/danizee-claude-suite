/**
 * AEO Plugin for Danizee Claude Suite
 * Installs the AEO helper (is this product the one AI tools name when a buyer asks?) into .claude/helpers/aeo/,
 * verbatim, so a target project runs `node .claude/helpers/aeo/cli.js <verb>` with no npm package. The project's own
 * aeo/ folder (config.json, .env, runs/, the hand-filled files) is never written here: `cli.js init` seeds the config
 * once and never overwrites it, and uninstall leaves the folder alone.
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_DIR = path.join(__dirname, '..', 'lib', 'aeo');

export function getNamespace() {
  return 'aeo';
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

/** Every file under lib/aeo, recursively, relative to it. */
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
    const dest = path.join(claudeDir, 'helpers', 'aeo', rel);
    files.push(path.join('helpers', 'aeo', rel));
    if (dry) continue;
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(path.join(LIB_DIR, rel), dest);
  }
  return { plugin: 'aeo', namespace: getNamespace(), files };
}

export async function isInstalled(claudeDir) {
  return exists(path.join(claudeDir, 'helpers', 'aeo', 'cli.js'));
}

/** Removes the helpers only; the project's aeo/ folder (config, keys, runs) is never touched. */
export async function uninstall(claudeDir) {
  try { await fs.rm(path.join(claudeDir, 'helpers', 'aeo'), { recursive: true }); } catch {}
}

export default { getNamespace, install, isInstalled, uninstall };
