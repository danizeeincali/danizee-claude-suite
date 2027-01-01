#!/usr/bin/env node
/**
 * kit helper CLI — `node cli.js <verb> [args]`.
 * Verbs are discovered: every sibling module that exports `verb` (a string) and `run(args, io)` is one verb.
 * `run` returns a JSON-serialisable result or throws a KitExit. Output is JSON on stdout, errors on stderr.
 * Built from ideas audited by /w-bbs (run 2026-10-10-openqodex-2); no foreign code.
 *
 * A result with a string or Buffer `raw` property is written to stdout as is (a Buffer undecoded) (no JSON, no added newline) and `exit` still applies.
 *
 * Exit codes: 0 ok · 1 invalid input / broken state · 2 policy refusal (the verb said no) · any other code a verb
 * returns as `exit` in its result and documents in its usage (safe-git: 3 = git ran and failed).
 */

import fs from 'fs/promises';
import { realpathSync } from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { KitExit } from './kit-exit.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Map of verb → module, from the sibling modules that export a verb. A module whose import throws is skipped with a stderr note naming it. */
export async function loadVerbs(dir = HERE) {
  const verbs = new Map();
  const files = (await fs.readdir(dir)).filter(f => f.endsWith('.js') && f !== 'cli.js' && f !== 'kit-exit.js').sort();
  for (const f of files) {
    let mod;
    try { mod = await import(pathToFileURL(path.join(dir, f)).href); } catch (e) {
      // a module that cannot load (e.g. it needs a newer node) must not take the other verbs down, `doctor` above all
      process.stderr.write(`kit: skipping ${f}: ${String(e && e.message).split('\n')[0]}\n`);
      continue;
    }
    if (typeof mod.verb !== 'string' || typeof mod.run !== 'function') continue;
    if (verbs.has(mod.verb)) throw new Error(`verb "${mod.verb}" is exported by ${verbs.get(mod.verb).file} and ${f}`);
    verbs.set(mod.verb, { file: f, run: mod.run, usage: mod.usage || `cli.js ${mod.verb}` });
  }
  return verbs;
}

// opts.maxBytes bounds the read: it stops (and destroys the stream) as soon as the running byte count passes it, returning what was read so far
// (longer than maxBytes, so the caller can tell the input was over the cap). Without it the whole of stdin is read.
async function readStdinBytes(opts = {}) {
  if (process.stdin.isTTY) return Buffer.alloc(0);
  const max = Number.isFinite(opts && opts.maxBytes) ? opts.maxBytes : Infinity;
  const chunks = [];
  let total = 0;
  for await (const c of process.stdin) {
    chunks.push(c);
    total += c.length;
    if (total > max) break;
  }
  return Buffer.concat(chunks);
}

async function readStdin(opts) { return (await readStdinBytes(opts)).toString('utf-8'); }

export async function main(argv = process.argv.slice(2)) {
  const verbs = await loadVerbs();
  const [verb, ...args] = argv;
  if (!verb || verb === '--help' || verb === 'help') {
    process.stdout.write(JSON.stringify({ verbs: [...verbs.keys()], usage: [...verbs.values()].map(v => v.usage) }, null, 2) + '\n');
    return 0;
  }
  const entry = verbs.get(verb);
  if (!entry) {
    process.stderr.write(`kit: unknown verb "${verb}" — known: ${[...verbs.keys()].join(', ') || 'none'}\n`);
    return 1;
  }
  try {
    const result = await entry.run(args, { cwd: process.cwd(), stdin: readStdin, stdinBytes: readStdinBytes, stdinIsTTY: !!process.stdin.isTTY, env: process.env });
    if (result && (typeof result.raw === 'string' || Buffer.isBuffer(result.raw))) process.stdout.write(result.raw);
    else process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    return result && typeof result.exit === 'number' ? result.exit : 0;
  } catch (err) {
    if (err instanceof KitExit) {
      process.stderr.write(`kit: ${err.code === 2 ? 'refused: ' : ''}${err.message}\n`);
      return err.code;
    }
    process.stderr.write(`kit: ${err.message}\n`);
    return 1;
  }
}

/** True when this file is the script node was started with. argv[1] keeps a linked folder (/mnt/project-files, a
 * symlinked checkout) while import.meta.url is the real path, so both are resolved through links before comparing:
 * a plain comparison made the command print nothing and exit 0 when run through a link. */
export function isMainScript(argv1, selfUrl = import.meta.url, realpath = realpathSync) {
  if (!argv1) return false;
  const self = fileURLToPath(selfUrl);
  try { return realpath(path.resolve(argv1)) === realpath(self); } catch { return path.resolve(argv1) === self; }
}

const invoked = isMainScript(process.argv[1]);
if (invoked) main().then(code => { process.exitCode = code; });
