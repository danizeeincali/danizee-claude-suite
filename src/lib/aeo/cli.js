#!/usr/bin/env node
// /w-aeo helper: is this product the one AI tools name when a buyer asks which to use? One script, these verbs.
// The brand, rivals, questions and site come from the repo's own aeo/config.json (--config or AEO_CONFIG picks
// another), which this helper writes once with `init` and never overwrites.
// Ported from the ezi-design AEO tracker, whose ideas come from openaeo (MIT): see NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { main as track } from "./track.js";
import { configTemplate, normaliseConfig, siteHost } from "./config.js";
import { checkSite, readinessReport, makeFetchGet, LIMITS } from "./readiness.js";
import { makeFixtureGet } from "./readiness-fixture.js";

const HELP = `aeo: answer engine visibility for one repo's product (config: aeo/config.json)

  node .claude/helpers/aeo/cli.js init [--brand <name>] [--site <domain>]
      Writes aeo/config.json (a starting file to fill in) and aeo/.gitignore (keeps aeo/.env out of git).
      Never overwrites either: an existing file is left alone and reported.
  node .claude/helpers/aeo/cli.js check
      Checks the config and the questions (discovery questions never name the brand, branded ones must, each reads
      like a real question, no <placeholder> left) and prints the mix per product. Asks nothing. Exit 1 on a problem.
  node .claude/helpers/aeo/cli.js plan [--product <slug>] [--engine <name>] [--limit N] [--no-branded]
      Lists every question that would be asked and which engines have a key. Asks nothing, costs nothing.
  node .claude/helpers/aeo/cli.js run [--product <slug>] [--engine chatgpt|claude|perplexity] [--limit N] [--no-branded]
      Asks each engine each question with web search on, saves aeo/runs/<date>.jsonl and writes aeo/runs/<date>.md:
      the score table, headline rivals and sources, since last run, the competitor gap and the ranked fix list.
      Costs money: one paid AI call per question per engine. Exit 1 when every question to an engine failed.
  node .claude/helpers/aeo/cli.js summary <date>
      Rebuilds aeo/runs/<date>.md from the saved answers (after filling recommended.json or page-checks.json).
  node .claude/helpers/aeo/cli.js readiness [<domain>] [--pages N] [--fixture <dir>]
      Can AI crawlers read the site? robots.txt per AI bot, CDN blocks, pages with no text without JavaScript,
      prices as text, structured data, canonicals, llms.txt and sitemap dates. Defaults to the config's site.
      GET only, no cookies, at most 60 requests and 3 minutes; run it only on your own site. Exit 2 when nothing
      could be fetched.

  --config <file>   the config to use (default aeo/config.json, or AEO_CONFIG)
  Keys: AEO_OPENROUTER_API_KEY (covers all three engines) or OPENAI_API_KEY, ANTHROPIC_API_KEY, PERPLEXITY_API_KEY,
  from the environment or aeo/.env next to the config.
`;

/** Splits off --config, leaving the rest for the verb. */
function takeConfig(argv, env) {
  const rest = [];
  let config = env.AEO_CONFIG || path.join("aeo", "config.json");
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--config") {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error("--config needs a file, like --config aeo/config.json");
      config = v;
    } else rest.push(argv[i]);
  }
  return { config: path.resolve(config), rest };
}

function options(argv, allowed) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { pos.push(a); continue; }
    const eq = a.indexOf("=");
    if (eq > 2) {
      const name = a.slice(2, eq);
      if (!allowed.includes(name)) throw new Error(`Unknown option --${name}: use ${allowed.map((k) => `--${k}`).join(", ") || "no options"}`);
      opt[name] = a.slice(eq + 1);
      continue;
    }
    const name = a.slice(2);
    if (!allowed.includes(name)) throw new Error(`Unknown option ${a}: use ${allowed.map((k) => `--${k}`).join(", ") || "no options"}`);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
    opt[name] = v;
    i++;
  }
  return { pos, opt };
}

/** Writes a file only when it is not there yet. Returns true when written. */
function writeIfAbsent(file, text) {
  try {
    fs.writeFileSync(file, text, { flag: "wx" });
    return true;
  } catch (e) {
    if (e.code === "EEXIST") return false;
    throw e;
  }
}

function init(configFile, argv, io) {
  const { pos, opt } = options(argv, ["brand", "site"]);
  if (pos.length) throw new Error(`init takes no words (got ${pos[0]}): use --brand and --site`);
  if (opt.site !== undefined && !siteHost(opt.site)) throw new Error(`--site ${opt.site} is not a domain, like example.com`);
  const dir = path.dirname(configFile);
  fs.mkdirSync(dir, { recursive: true });
  const rel = (f) => path.relative(process.cwd(), f) || f;
  const tpl = configTemplate({ brand: opt.brand || "Your Brand", site: opt.site ? siteHost(opt.site) : "example.com" });
  const wroteConfig = writeIfAbsent(configFile, JSON.stringify(tpl, null, 2) + "\n");
  const ignore = path.join(dir, ".gitignore");
  const wroteIgnore = writeIfAbsent(ignore, "# AEO keys stay out of git\n.env\n");
  io.log(wroteConfig ? `Wrote ${rel(configFile)}: fill in the brand, rivals and questions, then run check.` : `${rel(configFile)} already exists, so it was left as it is.`);
  if (wroteIgnore) io.log(`Wrote ${rel(ignore)} (keeps ${rel(path.join(dir, ".env"))} out of git).`);
  return 0;
}

async function readiness(configFile, argv, io, deps) {
  const { pos, opt } = options(argv, ["pages", "fixture"]);
  let domain = pos[0];
  if (pos.length > 1) throw new Error("readiness takes one domain");
  if (!domain) {
    if (fs.existsSync(configFile)) {
      try { domain = normaliseConfig(JSON.parse(fs.readFileSync(configFile, "utf8"))).site; } catch {}
    }
    if (!domain) throw new Error("Give the domain to check, like: cli.js readiness example.com (or set \"site\" in aeo/config.json)");
  }
  let pages = LIMITS.pages;
  if (opt.pages !== undefined) {
    const n = Number(opt.pages);
    if (Number.isInteger(n) && n >= 1 && n <= LIMITS.maxPages) pages = n;
    else io.err(`--pages ${opt.pages} is not a whole number from 1 to ${LIMITS.maxPages}; checking ${LIMITS.pages} pages.`);
  }
  let get;
  if (opt.fixture) {
    const dir = path.resolve(opt.fixture);
    try {
      get = makeFixtureGet(dir);
    } catch (e) {
      throw new Error(`Could not read ${path.join(dir, "manifest.json")}: ${String(e?.message ?? e).split("\n")[0]}`);
    }
  } else {
    get = deps.get || makeFetchGet(deps.fetch || globalThis.fetch, { timeoutMs: LIMITS.timeoutMs, maxBytes: LIMITS.maxBytes });
  }
  const result = await checkSite(domain, { get, pages, now: deps.now ? deps.now() : new Date(), onProgress: (what) => io.err(`checking ${what}...`) });
  io.out(readinessReport(result));
  // 2: nothing could be fetched, so the report says nothing about the site.
  return result.nothingFetched ? 2 : 0;
}

const TRACK_VERBS = {
  check: (rest) => ["--check-prompts", ...rest],
  plan: (rest) => ["--dry-run", ...rest],
  run: (rest) => rest,
  summary: (rest) => {
    if (rest.length !== 1 || rest[0].startsWith("--")) throw new Error("summary takes the date of one run and nothing else, like: cli.js summary 2026-12-01");
    return ["--summary", rest[0]];
  },
};

/**
 * Runs one verb. Returns the exit code. deps (tests): env, ask(engine, text), now() -> Date, fetch, get, log, err, out.
 * Without deps.ask a run calls the real engines; tests always pass one.
 */
export async function cli(argv, deps = {}) {
  const io = {
    log: deps.log || ((s) => console.log(s)),
    err: deps.err || ((s) => console.error(s)),
    out: deps.out || ((s) => process.stdout.write(s)),
  };
  const [verb, ...more] = argv;
  if (!verb || verb === "help" || verb === "--help" || verb === "-h") {
    io.out(HELP);
    return verb ? 0 : 1;
  }
  try {
    const { config, rest } = takeConfig(more, deps.env || process.env);
    if (verb === "init") return init(config, rest, io);
    if (verb === "readiness") return await readiness(config, rest, io, deps);
    if (Object.hasOwn(TRACK_VERBS, verb)) {
      if (verb === "run" && rest.includes("--dry-run")) throw new Error("Use plan to list the questions without asking");
      if (rest.some((a) => a === "--check-prompts" || a === "--summary" || (verb !== "run" && a === "--dry-run"))) throw new Error(`Use the verbs check, plan and summary, not their flags`);
      return await track(TRACK_VERBS[verb](rest), {
        configFile: config,
        log: io.log,
        err: io.err,
        ...(deps.env ? { env: deps.env } : {}),
        ...(deps.ask ? { ask: deps.ask } : {}),
        ...(deps.now ? { now: deps.now } : {}),
      });
    }
    throw new Error(`Unknown verb ${verb}: use init, check, plan, run, summary or readiness (help lists them)`);
  } catch (e) {
    io.err(String((e && e.message) || e));
    return 1;
  }
}

/** True when this file is the script node was started with. argv[1] keeps a linked folder (/mnt/project-files, a
 * symlinked checkout) while import.meta.url is the real path, so both are resolved through links before comparing:
 * a plain comparison made the command print nothing and exit 0 when run through a link. */
export function isMainScript(argv1, selfUrl = import.meta.url, realpath = fs.realpathSync) {
  if (!argv1) return false;
  const self = fileURLToPath(selfUrl);
  try { return realpath(path.resolve(argv1)) === realpath(self); } catch { return path.resolve(argv1) === self; }
}

const isMain = isMainScript(process.argv[1]);
if (isMain) process.exitCode = await cli(process.argv.slice(2));
