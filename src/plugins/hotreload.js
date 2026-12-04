/**
 * Hot reload Plugin for Danizee Claude Suite
 * Installs simulator-only Swift hot reload for agents (InjectionLite 3.0.3, inserted at launch with
 * SIMCTL_CHILD_DYLD_INSERT_LIBRARIES) into .claude/helpers/hotreload/, so an iOS project on a Mac runs
 * `.claude/helpers/hotreload/hotreload.sh <verb>` and an agent sees one JSON line per save. Nothing it installs
 * ships in the app: the loader is a separate library, build overrides live on the xcodebuild command line, and the
 * one app file `setup` adds keeps its code inside `#if DEBUG`. Uninstall leaves the app's Debug file and
 * `.hotreload/` alone (they are the project's).
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LIB_DIR = path.join(__dirname, '..', 'lib', 'hotreload');
const EXECUTABLE = new Set(['hotreload.sh', 'events.mjs']);

export function getNamespace() {
  return 'hotreload';
}

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

/** Every file under lib/hotreload, recursively, relative to it (SwiftPM's .build and .swiftpm are skipped). */
async function listLib(dir, rel = '') {
  const out = [];
  for (const ent of (await fs.readdir(path.join(dir, rel), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name === '.build' || ent.name === '.swiftpm') continue;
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
    const dest = path.join(claudeDir, 'helpers', 'hotreload', rel);
    files.push(path.join('helpers', 'hotreload', rel));
    if (dry) continue;
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(path.join(LIB_DIR, rel), dest);
    if (EXECUTABLE.has(rel)) await fs.chmod(dest, 0o755);
  }
  return { plugin: 'hotreload', namespace: getNamespace(), files };
}

export async function isInstalled(claudeDir) {
  return exists(path.join(claudeDir, 'helpers', 'hotreload', 'hotreload.sh'));
}

/** Removes the helpers only; the app's Debug/HotReload.swift and the project's .hotreload/ are never touched. */
export async function uninstall(claudeDir) {
  try { await fs.rm(path.join(claudeDir, 'helpers', 'hotreload'), { recursive: true }); } catch {}
}

export default { getNamespace, install, isInstalled, uninstall };
