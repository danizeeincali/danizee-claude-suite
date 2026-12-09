#!/usr/bin/env node
// Rewrites .claude/commands/.shortcuts/*.md from src/plugins/dot-shortcuts.js, the source of truth.
// Only commands already installed here are written; --all adds the missing ones.
//   node scripts/sync-commands.js           write
//   node scripts/sync-commands.js --check   exit 1 when a copy differs
import fs from 'node:fs';
import path from 'node:path';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const dir = path.join(process.cwd(), '.claude', 'commands', '.shortcuts');
const check = process.argv.includes('--check');
const stale = [];
for (const c of Object.values(getCommands())) {
  const p = path.join(dir, `${c.name}.md`);
  const cur = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  if (cur === c.content) continue;
  if (cur === null && !process.argv.includes('--all')) continue;
  stale.push(c.name);
  if (!check) fs.writeFileSync(p, c.content);
}
console.log(JSON.stringify({ [check ? 'stale' : 'written']: stale }));
if (check && stale.length) process.exit(1);
