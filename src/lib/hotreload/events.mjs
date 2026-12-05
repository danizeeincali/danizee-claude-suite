#!/usr/bin/env node
// Turns InjectionLite's console output into one JSON line per event, and waits for the result of
// a save. Used by hotreload.sh; plain Node 18+, no dependencies.
//   node events.mjs follow <app.log> <events.jsonl>     (runs in the background while the app runs)
//   node events.mjs wait <events.jsonl> [--file <path>] [--timeout <seconds>]
//   node events.mjs tail <events.jsonl> [count]
import { readFileSync, appendFileSync, statSync, existsSync, openSync, readSync, closeSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const PREFIX = "🔥";
const ERROR_ROW = /^(\/[^:]+):(\d+):(\d+): error: (.*)$/;

export function createParser({ now = () => new Date() } = {}) {
  let file = null;
  let startedAt = null;
  let collecting = null; // pending compile failure
  let sizeTypes = [];

  const stamp = (e) => ({ ts: now().toISOString(), ...e });
  const closePending = () => {
    if (!collecting) return [];
    const ev = stamp({ event: "failed", file, reason: "compile", action: "fix", errors: collecting.errors, log: collecting.lines.slice(-40) });
    collecting = null;
    return [ev];
  };

  function push(raw) {
    const line = String(raw).replace(/\r$/, "");
    const ours = line.startsWith(PREFIX);
    if (!ours) {
      if (collecting) {
        collecting.lines.push(line);
        const m = ERROR_ROW.exec(line.trim());
        if (m) collecting.errors.push({ path: m[1], line: Number(m[2]), column: Number(m[3]), message: m[4] });
      }
      return [];
    }
    const out = closePending();
    const body = line.slice(PREFIX.length).trim();
    let m;
    if ((m = /Watching for source changes under (.*)$/.exec(body))) {
      out.push(stamp({ event: "ready", dirs: m[1].split(", ").map((d) => d.replace(/\/\.\.\.$/, "")) }));
    } else if ((m = /🔄 \[(.+?)\] Recompiling/.exec(body))) {
      file = m[1];
      startedAt = now().getTime();
      sizeTypes = [];
      out.push(stamp({ event: "compiling", file }));
    } else if ((m = /⚡ Compiled in (\d+)ms/.exec(body))) {
      out.push(stamp({ event: "compiled", file, compile_ms: Number(m[1]) }));
    } else if ((m = /✅ Hot reload complete - Rebound (\d+) symbols/.exec(body))) {
      out.push(stamp({ event: "reloaded", file, symbols: Number(m[1]), ms: startedAt == null ? null : now().getTime() - startedAt }));
    } else if (/❌ Compilation failed/.test(body)) {
      collecting = { errors: [], lines: [] };
    } else if (/❌ Linking failed/.test(body)) {
      out.push(stamp({ event: "failed", file, reason: "link", action: "rebuild" }));
    } else if ((m = /Size of type '(.+?)' changed from/.exec(body))) {
      sizeTypes.push(m[1]);
    } else if (/Size of a type changed over injection.*blocked/.test(body)) {
      out.push(stamp({ event: "failed", file, reason: "type-shape", action: "rebuild", types: sizeTypes }));
    } else if ((m = /Could not locate command for (\S+)/.exec(body))) {
      // The build log has no compile command for this file (seen with a cut-off log): rebuild.
      out.push(stamp({ event: "failed", file: m[1].replace(/[.,:]+$/, "").split("/").pop(), reason: "no-build-log", action: "rebuild" }));
    } else if (/Logs dir not initialised|Log scanning failed/.test(body)) {
      out.push(stamp({ event: "failed", file, reason: "no-build-log", action: "rebuild" }));
    } else if ((m = /✨ Redrawn (\d+)/.exec(body))) {
      out.push(stamp({ event: "redrawn", generation: Number(m[1]) }));
    } else if (/No symbols replaced/.test(body)) {
      out.push(stamp({ event: "warning", file, message: body }));
    }
    return out;
  }

  return { push, flush: closePending };
}

const sameFile = (want, got) => !want || (got && basename(want) === basename(got));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readEvents(path) {
  return readFileSync(path, "utf8").split("\n").filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
}

/** Resolves {code, event, hint}: 0 reloaded, 1 failed, 2 timed out, 3 hot reload not running. */
export async function waitForReload({ events, file, since, timeoutMs = 30000, pollMs = 100, settleMs = 1500, redrawMs = 3000 }) {
  const deadline = Date.now() + timeoutMs;
  let failure = null;
  let failureSeenAt = 0;
  for (;;) {
    if (!existsSync(events)) return { code: 3, hint: "Hot reload is not running here. Start it with .claude/helpers/hotreload/hotreload.sh run." };
    // A failure InjectionLite can't tie to a file (no readable build log) is the answer for any file.
    const list = readEvents(events).filter((e) => Date.parse(e.ts) >= since && (sameFile(file, e.file) || (e.event === "failed" && !e.file)));
    let last = null;
    for (const e of list) if (["reloaded", "failed", "compiling"].includes(e.event)) last = e;
    if (last?.event === "reloaded") {
      if (last.symbols === 0) return { code: 1, event: last, hint: "Nothing was replaced: build with .claude/helpers/hotreload/hotreload.sh build, which adds -Xlinker -interposable." };
      return waitForRedraw(events, last, redrawMs, pollMs);
    }
    if (last?.event === "failed") {
      if (failure?.ts !== last.ts) { failure = last; failureSeenAt = Date.now(); }
      if (Date.now() - failureSeenAt >= settleMs) {
        const hint = last.action === "rebuild" ? "This change needs a rebuild: .claude/helpers/hotreload/hotreload.sh build && .claude/helpers/hotreload/hotreload.sh run" : "Fix the errors and save again.";
        return { code: 1, event: last, hint };
      }
    } else {
      failure = null;
    }
    if (Date.now() >= deadline) return { code: 2, hint: "No reload result yet. Is the app running and was the file saved?" };
    await sleep(pollMs);
  }
}

// The screen can lag the reload by seconds, so a screenshot taken at once may show the old
// view. HotReload.swift prints "Redrawn" once the new view is on screen; wait for it.
async function waitForRedraw(events, reloaded, redrawMs, pollMs) {
  const deadline = Date.now() + redrawMs;
  const after = Date.parse(reloaded.ts);
  for (;;) {
    if (readEvents(events).some((e) => e.event === "redrawn" && Date.parse(e.ts) >= after)) {
      return { code: 0, event: { ...reloaded, redrawn: true } };
    }
    if (Date.now() >= deadline) {
      return { code: 0, event: { ...reloaded, redrawn: false }, hint: "Reloaded; the redraw was not reported within 3 s, so wait a moment before a screenshot. (.hotReloadable() on the root view reports it.)" };
    }
    await sleep(pollMs);
  }
}

async function follow(logPath, eventsPath) {
  const parser = createParser();
  let offset = 0;
  let rest = "";
  let quietSince = Date.now();
  const write = (evs) => { for (const e of evs) appendFileSync(eventsPath, JSON.stringify(e) + "\n"); };
  for (;;) {
    let size = 0;
    try { size = statSync(logPath).size; } catch { size = 0; }
    if (size < offset) { offset = 0; rest = ""; } // log was restarted
    if (size > offset) {
      const fd = openSync(logPath, "r");
      const buf = Buffer.alloc(size - offset);
      readSync(fd, buf, 0, buf.length, offset);
      closeSync(fd);
      offset = size;
      const lines = (rest + buf.toString("utf8")).split("\n");
      rest = lines.pop();
      for (const l of lines) write(parser.push(l));
      quietSince = Date.now();
    } else if (Date.now() - quietSince > 300) {
      write(parser.flush());
    }
    await sleep(100);
  }
}

async function main(argv) {
  const [cmd, a, b] = argv;
  const opt = (name) => { const i = argv.indexOf(name); return i > 0 ? argv[i + 1] : undefined; };
  if (cmd === "follow" && a && b) return follow(a, b);
  if (cmd === "wait" && a) {
    const file = opt("--file");
    let since = Date.now() - 3000;
    if (file && existsSync(file)) since = statSync(file).mtimeMs - 1000;
    const r = await waitForReload({ events: a, file, since, timeoutMs: Number(opt("--timeout") ?? 30) * 1000 });
    process.stdout.write(JSON.stringify({ result: ["reloaded", "failed", "timeout", "not-running"][r.code], ...r.event, hint: r.hint }) + "\n");
    for (const e of r.event?.errors ?? []) process.stderr.write(`${e.path}:${e.line}:${e.column}: error: ${e.message}\n`);
    if (r.hint) process.stderr.write(r.hint + "\n");
    process.exit(r.code);
  }
  if (cmd === "tail" && a) {
    if (!existsSync(a)) { process.stderr.write("No events yet.\n"); process.exit(3); }
    for (const e of readEvents(a).slice(-Number(b ?? 20))) process.stdout.write(JSON.stringify(e) + "\n");
    return;
  }
  process.stderr.write("usage: events.mjs follow <app.log> <events.jsonl> | wait <events.jsonl> [--file f] [--timeout s] | tail <events.jsonl> [n]\n");
  process.exit(64);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv.slice(2)).catch((err) => {
    process.stderr.write(`hotreload events: ${err?.stack ?? err}\n`);
    process.exit(70);
  });
}
