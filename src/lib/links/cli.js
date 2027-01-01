#!/usr/bin/env node
/**
 * Link thread CLI: `node cli.js <verb> [--dir <library>]`.
 * JSON on stdout. Wrong input: one sentence on stderr and exit 1. A refusal (no reader got through, so the link needs
 * a browser; or an address this will not fetch): exit 2, still with JSON saying what to do next.
 * Whatever a page says is data. Nothing here signs in, posts, or follows a link found inside a page.
 */
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { classify, extractUrls, isPrivateHost, routes } from "./urls.js";
import { PARSERS } from "./parse.js";
import { GOALS, STAGES, backfill, briefOf, findItems, foldActed, initLibrary, isShared, markItem, mergeLibrary, readGoals, readItems, rebuildIndex, saveItem, slug } from "./library.js";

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

const USAGE = "Verbs: init [--shared], where, sync, plan <links>, fetch <link>, parse --as <reader> --file <body>, add --file <entry.json>, mark <link> --stage <stage> [--to <thread or PR>], fold, backfill [--file <marks.json>], merge --from <old library> --project <name> [--dry-run], brief [--since <day>], find <words>, list [--stage <stage>], goals, index. Every verb takes --dir <library folder> and --project <name>.";
const VALUE_FLAGS = new Set(["dir", "file", "as", "url", "text", "tag", "goal", "source", "kind", "since", "status", "stage", "to", "limit", "timeout", "project", "from", "message"]);
const BOOL_FLAGS = new Set(["no-third-party", "shared", "dry-run"]);
/** The project's link settings: `{ "repo": "owner/name", "checkout": "<folder>", "project": "<name>", "branch": "main" }`. */
export const CONFIG = ".claude/links.json";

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

/** The project's link settings, from LINKS_CONFIG or .claude/links.json in this folder; {} when there are none. */
export function readConfig(env = process.env, cwd = process.cwd()) {
  const file = env.LINKS_CONFIG ? path.resolve(env.LINKS_CONFIG) : path.join(cwd, CONFIG);
  let c;
  try {
    c = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return {};
    bad(`${file} is not valid JSON.`);
  }
  if (!c || typeof c !== "object") return {};
  if (c.repo !== undefined && !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(c.repo))) bad(`"repo" in ${file} must look like owner/name.`);
  return { ...c, file };
}

/**
 * Where a shared library's repository is checked out on this machine: `checkout` from the settings, else a clone that
 * is already there (beside this project, in the home folder, in ~/code), else ~/.cache/claude-links/<name>.
 */
export function checkoutDir(cfg, { cwd = process.cwd(), home = os.homedir(), existsFn = fs.existsSync } = {}) {
  if (cfg.checkout) return path.resolve(cwd, String(cfg.checkout).replace(/^~(?=\/|$)/, home));
  const name = cfg.repo.split("/")[1];
  for (const d of [path.resolve(cwd, "..", name), path.join(home, name), path.join(home, "code", name)]) if (existsFn(path.join(d, ".git"))) return d;
  return path.join(home, ".cache", "claude-links", name);
}

/**
 * The library folder: --dir, then LINKS_DIR, then the shared library's checkout (when .claude/links.json names a
 * repo), then the Claude project's shared files, then `links/` here.
 */
export function libraryDir(flags, env = process.env, existsFn = fs.existsSync, cfg = {}) {
  if (flags.dir) return path.resolve(flags.dir);
  if (env.LINKS_DIR) return path.resolve(env.LINKS_DIR);
  if (cfg.repo) return checkoutDir(cfg, { existsFn });
  return existsFn(`${PROJECT_FILES}/`) ? path.join(PROJECT_FILES, "links") : path.resolve("links");
}

const git = (cwd, args, input) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], input, timeout: 120000 }).trim();
const gitTry = (cwd, args) => {
  try {
    return { ok: true, out: git(cwd, args) };
  } catch (e) {
    return { ok: false, out: String(e.stderr || e.message).trim().slice(0, 400) };
  }
};

/**
 * Brings the shared library's checkout up to date and sends this machine's changes back: clone when missing, commit
 * what changed, pull with rebase, push. When the push to the main branch is refused (some sandboxes only allow their
 * own branches), the changes go to a `links/<project>-<time>` branch instead and the answer says so.
 */
export function syncRepo(cfg, dir, { project, message, gitFn = gitTry, now = new Date() } = {}) {
  if (!cfg.repo) bad(`sync needs "repo" in ${CONFIG}: this project uses its own library, nothing to sync.`);
  const branch = cfg.branch || "main";
  const out = { repo: cfg.repo, dir, branch, cloned: false, committed: false, pulled: false, pushed: null };
  if (!fs.existsSync(path.join(dir, ".git"))) {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    const c = gitFn(path.dirname(dir), ["clone", `https://github.com/${cfg.repo}.git`, dir]);
    if (!c.ok) throw new CliError(`Could not clone ${cfg.repo}: ${c.out}`, 2, { ...out, error: c.out, next: "Add the library repository to this project (or check the name), then run sync again." });
    out.cloned = true;
  }
  gitFn(dir, ["add", "-A"]);
  if (!gitFn(dir, ["diff", "--cached", "--quiet"]).ok) {
    const who = project ? ` (${project})` : "";
    const c = gitFn(dir, ["commit", "-m", message || `links: update${who} ${now.toISOString().slice(0, 10)}`]);
    if (!c.ok) throw new CliError(`Could not commit the library: ${c.out}`, 1);
    out.committed = true;
  }
  const pull = gitFn(dir, ["pull", "--rebase", "--autostash", "origin", branch]);
  out.pulled = pull.ok;
  if (!pull.ok) {
    gitFn(dir, ["rebase", "--abort"]);
    out.pull_error = pull.out;
  }
  if (out.committed || gitFn(dir, ["rev-list", "--count", `origin/${branch}..HEAD`]).out.replace(/^0$/, "")) {
    const push = gitFn(dir, ["push", "origin", `HEAD:${branch}`]);
    if (push.ok) out.pushed = branch;
    else {
      const side = `links/${slug(project || "update") || "update"}-${now.toISOString().replace(/\D/g, "").slice(0, 12)}`;
      const p2 = gitFn(dir, ["push", "origin", `HEAD:refs/heads/${side}`]);
      if (!p2.ok) throw new CliError(`Could not push the library: ${push.out}`, 2, { ...out, error: push.out, next: "The changes are committed in the checkout. Push them from a machine that can, or ask the owner." });
      out.pushed = side;
      out.next = `${branch} refused the push, so the changes are on branch ${side}: open a pull request into ${branch} (or ask the owner to merge it).`;
    }
  }
  return out;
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
    if (r.browserOnly || (r.where && r.where !== "network")) continue;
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
  const pick = (w) => all.filter((r) => r.where === w).map(({ name, url, parse }) => ({ name, url, parse }));
  return {
    ok: false,
    ...base,
    tried,
    firecrawl: pick("firecrawl"),
    mac: pick("mac"),
    browser: all.map(({ name, url, parse, where }) => ({ name, url, parse, where })),
    next: all[0]?.where === "mac"
      ? "This needs the owner's Mac: open the mac address in the built-in browser there (signed in), save the page text to a file and run parse."
      : "From the cloud, scrape the firecrawl address with the Firecrawl connector and run parse --as firecrawl on what it returned. If that is not available or fails, open the mac address in the built-in browser on the owner's Mac.",
  };
}

export async function run(argv, { env = process.env, fetchFn = fetch } = {}) {
  const [verb, ...restArgv] = argv;
  if (!verb || verb === "help" || verb === "--help") return { usage: USAGE };
  const { flags, rest } = parseArgs(restArgv);
  const cfg = readConfig(env);
  const dir = libraryDir(flags, env, fs.existsSync, cfg);
  const project = slug(flags.project || env.LINKS_PROJECT || cfg.project || "") || null;
  const opts = { thirdParty: !flags["no-third-party"] };

  switch (verb) {
    case "init":
      return initLibrary(dir, { shared: !!flags.shared });
    case "where":
      return { dir, shared: isShared(dir), project, repo: cfg.repo || null, config: cfg.file || null, exists: fs.existsSync(dir) };
    case "sync":
      return syncRepo(cfg, dir, { project, message: flags.message });
    case "merge": {
      if (!flags.from) bad("merge needs --from <the project's old library folder>.");
      if (!project) bad("merge needs --project <the project the old library belongs to>.");
      try {
        return { dir, ...mergeLibrary(dir, path.resolve(flags.from), project, { dryRun: !!flags["dry-run"] }) };
      } catch (err) {
        bad(err.message);
      }
      break;
    }
    case "brief": {
      if (flags.since && !/^\d{4}-\d{2}-\d{2}$/.test(flags.since)) bad("--since is a date like 2026-11-30.");
      return { dir, shared: isShared(dir), projects: briefOf(dir, { project: flags.project || null, since: flags.since, limit: flags.limit }) };
    }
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
      if (isShared(dir) && project && !e.projects && !(Array.isArray(e.goals) && e.goals.some((g) => String(g).includes("/")))) entry.projects = [project];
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
      const p = isShared(dir) ? project : null;
      const items = findItems(dir, { query: rest.join(" "), tag: flags.tag, goal: flags.goal, source: flags.source, kind: flags.kind, since: flags.since, status: flags.status, stage: flags.stage, project: p, limit: flags.limit || (verb === "list" ? 50 : 20) });
      return { dir, ...(p ? { project: p } : {}), total: readItems(dir).length, count: items.length, items };
    }
    case "mark": {
      if (rest.length !== 1) bad("mark takes one link: its url, its file, or part of its file name.");
      if (!flags.stage) bad(`mark needs --stage, one of: ${STAGES.join(", ")}.`);
      try {
        return { dir, ...markItem(dir, rest[0], { stage: flags.stage, to: flags.to, project: isShared(dir) ? project : null }) };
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

/**
 * Run as a command when this file is the script node was given. Compare real paths: a project's shared folder is often
 * a link (/mnt/project-files is one), and node resolves links for import.meta.url but not for argv[1], so a plain
 * path compare said "not the main script" and the command printed nothing and exited 0.
 */
export function isMainScript(argv1, selfUrl = import.meta.url, realpath = fs.realpathSync) {
  if (!argv1) return false;
  const self = fileURLToPath(selfUrl);
  try {
    return realpath(path.resolve(argv1)) === realpath(self);
  } catch {
    return path.resolve(argv1) === self;
  }
}

const isMain = isMainScript(process.argv[1]);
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
