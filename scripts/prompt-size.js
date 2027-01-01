#!/usr/bin/env node
// Measures what each installed command costs to load and counts ritual lines in it.
// Tokens are estimated as bytes / 4 (no API call); use the same estimate before and after.
//   node scripts/prompt-size.js            table
//   node scripts/prompt-size.js --json     machine-readable
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

export const BUILD_PATH = [
  'w-marathon', 'w-marathon-times', 'w-bug-hunt', 'w-plan-tdd-swarm', 'w-tdd-swarm', 'w-swarm',
  'w-agent-tdd-swarm', 'w-agent-interview-swarm', 'w-review', 'w-bg-review', 'w-fix', 'w-debug',
  'w-hotfix', 'w-background-compound', 'w-compound',
];

export const RITUALS = [
  ['mandatory', /MANDATORY/g],
  ['violation', /VIOLATION/g],
  ['restart', /restart (the )?workflow/gi],
  ['double_check', /double[- ]check|re-verify|verify (your|it) again/gi],
];

export function measure(commands = getCommands()) {
  const rows = Object.values(commands).map((c) => {
    const bytes = Buffer.byteLength(c.content, 'utf8');
    const rituals = Object.fromEntries(RITUALS.map(([k, re]) => [k, (c.content.match(re) || []).length]));
    return { name: c.name, bytes, tokens: Math.ceil(bytes / 4), rituals, ritualTotal: Object.values(rituals).reduce((a, b) => a + b, 0) };
  }).sort((a, b) => b.bytes - a.bytes);
  const sum = (rs) => rs.reduce((a, r) => a + r.tokens, 0);
  const build = rows.filter((r) => BUILD_PATH.includes(r.name));
  return {
    rows,
    totals: {
      all_tokens: sum(rows),
      build_path_tokens: sum(build),
      rituals_left: rows.reduce((a, r) => a + r.ritualTotal, 0),
    },
  };
}

/** True when this file is the script node was started with. argv[1] keeps a linked folder (/mnt/project-files, a
 * symlinked checkout) while import.meta.url is the real path, so both are resolved through links before comparing:
 * a plain comparison made the command print nothing and exit 0 when run through a link. */
export function isMainScript(argv1, selfUrl = import.meta.url, realpath = fs.realpathSync) {
  if (!argv1) return false;
  const self = fileURLToPath(selfUrl);
  try { return realpath(path.resolve(argv1)) === realpath(self); } catch { return path.resolve(argv1) === self; }
}

if (isMainScript(process.argv[1])) {
  const m = measure();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(m, null, 2));
  } else {
    for (const r of m.rows) console.log(`${String(r.tokens).padStart(7)}  ${String(r.ritualTotal).padStart(3)}  ${r.name}`);
    console.log(JSON.stringify(m.totals));
  }
}
