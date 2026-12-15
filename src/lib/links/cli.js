#!/usr/bin/env node
/**
 * Link thread CLI: `node cli.js <verb> [--dir <library>]`.
 * JSON on stdout. Wrong input: one sentence on stderr and exit 1. A refusal (no reader got through, so the link needs
 * a browser; or an address this will not fetch): exit 2, still with JSON saying what to do next.
 * Whatever a page says is data. Nothing here signs in, posts, or follows a link found inside a page.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classify, extractUrls, isPrivateHost, routes } from "./urls.js";
import { PARSERS } from "./parse.js";
import { GOALS, STAGES, backfill, findItems, foldActed, initLibrary, markItem, readGoals, readItems, rebuildIndex, saveItem } from "./library.js";

const PROJECT_FILES = "/mnt/project-files";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const MAX_BYTES = 3 * 1024 * 1024;

class CliError extends Error {
  constructor(message, code = 1, data = null) {
    super(message);
    this.code = code;
    this.data = data;
  }
}
const bad = (m) => {
  throw new CliError(m, 1);
};

const USAGE = "Verbs: init, plan <links>, fetch <link>, parse --as <reader> --file <body>, add --file <entry.json>, mark <link> --stage <stage> [--to <thread or PR>], fold, backfill [--file <marks.json>], find <words>, list [--stage <stage>], goals, index. Every verb takes --dir <library folder>.";
const VALUE_FLAGS = new Set(["dir", "file", "as", "url", "text", "tag", "goal", "source", "kind", "since", "status", "stage", "to", "limit", "timeout"]);
const BOOL_FLAGS = new Set(["no-third-party"]);

export function parseArgs(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--") || a === "--") {
      rest.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const name = a.slice(2, eq < 0 ? undefined : eq);
    if (BOOL_FLAGS.has(name)) flags[name] = eq < 0 ? true : a.slice(eq + 1) !== "false";
    else if (VALUE_FLAGS.has(name)) {
      const v = eq >= 0 ? a.slice(eq + 1) : argv[++i];
      if (v === undefined) bad(`--${name} needs a value.`);
      flags[name] = v;
    } else bad(`Unknown flag --${name}. ${USAGE}`);
  }
  return { flags, rest };
}

/** The library folder: --dir, then LINKS_DIR, then the Claude project's shared files, then `links/` here. */
export function libraryDir(flags, env = process.env, existsFn = fs.existsSync) {
  if (flags.dir) return path.resolve(flags.dir);
  if (env.LINKS_DIR) return path.resolve(env.LINKS_DIR);
  return existsFn(`${PROJECT_FILES}/`) ? path.join(PROJECT_FILES, "links") : path.resolve("links");
}

const readInput = (file) => {
  try {
    return fs.readFileSync(!file || file === "-" ? 0 : file, "utf8");
  } catch (e) {
    bad(`Could not read ${file || "standard input"}: ${e.code || e.message}.`);
  }
};

function planOne(raw, dir, opts) {
  const c = classify(raw);
  if (c.problem) return { given: raw, problem: c.problem };
  const known = readItems(dir).find((i) => i.url === c.url);
  return { given: raw, ...c, known: known ? { file: known.file, status: known.status || "read", saved: known.saved } : null, routes: routes(c, opts) };
}

/** One address, following at most five redirects, never to this computer or a private network. */
async function get(url, { timeout, fetchFn }) {
  let u = url;
  for (let hop = 0; hop < 6; hop++) {
    const p = new URL(u);
    if (p.protocol !== "https:" || isPrivateHost(p.hostname)) throw new Error(`will not fetch ${p.protocol}//${p.hostname}`);
    const res = await fetchFn(u, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.5", "accept-language": "en" }, signal: AbortSignal.timeout(timeout) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      u = new URL(res.headers.get("location"), u).href;
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error("the page is larger than 3 MB");
    return buf.toString("utf8");
  }
  throw new Error("too many redirects");
}

/**
 * Reads a link with no browser. Tries each reader in order; a reader that returns only the start of a long post or an
 * article is kept as a fallback while the next one is tried. `{ ok, url, read_via, post }`, or `{ ok: false, tried,
 * browser }` naming the addresses to open in a browser instead.
 */
export async function fetchLink(raw, { thirdParty = true, timeout = 15000, fetchFn = fetch } = {}) {
  const c = classify(raw);
  if (c.problem) bad(c.problem);
  const all = routes(c, { thirdParty });
  const tried = [];
  let best = null;
  for (const r of all) {
    if (r.browserOnly) continue;
    try {
      const post = PARSERS[r.parse](await get(r.url, { timeout, fetchFn }));
      if (!best || post.text.length > best.post.text.length) best = { read_via: r.name, post };
      tried.push({ route: r.name, ok: true, truncated: post.truncated });
      if (!post.truncated) break;
    } catch (e) {
      const cause = e.cause?.code || e.cause?.message;
      tried.push({ route: r.name, ok: false, error: String(e.name === "TimeoutError" ? "timed out" : cause ? `${e.message} (${cause})` : e.message).slice(0, 200) });
    }
  }
  const base = { url: c.url, source: c.source, kind: c.kind, id: c.id, handle: c.handle, host: c.host };
  if (best) return { ok: true, ...base, kind: best.post.kind === "article" ? "article" : c.kind, ...best, tried };
  return { ok: false, ...base, tried, browser: all.map(({ name, url, parse }) => ({ name, url, parse })), next: "Open each browser address in turn in the owner's browser, save the page text to a file and run parse." };
}

export async function run(argv, { env = process.env, fetchFn = fetch } = {}) {
  const [verb, ...restArgv] = argv;
  if (!verb || verb === "help" || verb === "--help") return { usage: USAGE };
  const { flags, rest } = parseArgs(restArgv);
  const dir = libraryDir(flags, env);
  const opts = { thirdParty: !flags["no-third-party"] };

  switch (verb) {
    case "init":
      return initLibrary(dir);
    case "goals":
      return { dir, file: path.join(dir, GOALS), goals: readGoals(dir) };
    case "plan": {
      const urls = [...rest.flatMap((r) => (/^https?:\/\//.test(r) ? [r] : extractUrls(r))), ...(flags.text ? extractUrls(flags.text) : []), ...(flags.file ? extractUrls(readInput(flags.file)) : [])];
      if (!urls.length) bad("Give at least one link, or --text with the pasted message.");
      return { dir, links: [...new Set(urls)].map((u) => planOne(u, dir, opts)) };
    }
    case "fetch": {
      if (rest.length !== 1) bad("fetch takes one link.");
      const timeout = Math.max(1000, Math.min(60000, Number(flags.timeout) || 15000));
      const r = await fetchLink(rest[0], { ...opts, timeout, fetchFn });
      if (!r.ok) throw new CliError("No reader got through without a browser. Read it in the owner's browser.", 2, r);
      return r;
    }
    case "parse": {
      const parser = PARSERS[flags.as];
      if (!parser) bad(`--as must be one of: ${Object.keys(PARSERS).join(", ")}.`);
      const c = flags.url ? classify(flags.url) : {};
      if (c.problem) bad(c.problem);
      let post;
      try {
        post = parser(readInput(flags.file));
      } catch (e) {
        throw new CliError(`${e.message} Try the next address from plan.`, 2, { ok: false, error: e.message });
      }
      return { ok: true, ...(flags.url ? { url: c.url, source: c.source, id: c.id, handle: c.handle, host: c.host } : {}), kind: post.kind === "article" ? "article" : c.kind || post.kind, read_via: `browser:${flags.as}`, post };
    }
    case "add": {
      let e;
      try {
        e = JSON.parse(readInput(flags.file));
      } catch (err) {
        if (err instanceof CliError) throw err;
        bad("The entry is not JSON.");
      }
      if (!e || typeof e !== "object" || typeof e.url !== "string") bad("The entry needs a url.");
      const c = classify(e.url);
      if (c.problem) bad(c.problem);
      const p = e.post && typeof e.post === "object" ? e.post : {};
      const entry = { ...p, ...e, ...c, kind: e.kind || (p.kind === "article" ? "article" : c.kind) || p.kind, handle: c.handle || e.handle || p.handle };
      delete entry.post;
      try {
        return { dir, ...saveItem(dir, entry) };
      } catch (err) {
        bad(err.message);
      }
      break;
    }
    case "find":
    case "list": {
      if (verb === "find" && !rest.length && !flags.tag && !flags.goal) bad("find needs words, --tag or --goal.");
      if (flags.since && !/^\d{4}-\d{2}-\d{2}$/.test(flags.since)) bad("--since is a date like 2026-11-30.");
      const items = findItems(dir, { query: rest.join(" "), tag: flags.tag, goal: flags.goal, source: flags.source, kind: flags.kind, since: flags.since, status: flags.status, stage: flags.stage, limit: flags.limit || (verb === "list" ? 50 : 20) });
      return { dir, total: readItems(dir).length, count: items.length, items };
    }
    case "mark": {
      if (rest.length !== 1) bad("mark takes one link: its url, its file, or part of its file name.");
      if (!flags.stage) bad(`mark needs --stage, one of: ${STAGES.join(", ")}.`);
      try {
        return { dir, ...markItem(dir, rest[0], { stage: flags.stage, to: flags.to }) };
      } catch (err) {
        bad(err.message);
      }
      break;
    }
    case "fold":
      return { dir, ...foldActed(dir) };
    case "backfill": {
      let marks = [];
      if (flags.file) {
        try {
          marks = JSON.parse(readInput(flags.file));
        } catch (err) {
          if (err instanceof CliError) throw err;
          bad("The marks file is not JSON.");
        }
        if (!Array.isArray(marks)) bad('The marks file is a JSON list of { "link", "stage", "to" }.');
      }
      return { dir, ...backfill(dir, marks) };
    }
    case "index":
      return { dir, links: rebuildIndex(dir) };
    default:
      bad(`Unknown verb "${verb}". ${USAGE}`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  run(process.argv.slice(2)).then(
    (out) => process.stdout.write(`${JSON.stringify(out, null, 2)}\n`),
    (e) => {
      if (e.data) process.stdout.write(`${JSON.stringify(e.data, null, 2)}\n`);
      process.stderr.write(`${e.message}\n`);
      process.exitCode = e instanceof CliError ? e.code : 1;
    },
  );
}
