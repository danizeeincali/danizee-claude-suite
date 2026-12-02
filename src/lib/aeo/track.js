#!/usr/bin/env node
// The AEO tracker: asks ChatGPT, Claude and Perplexity the buyer questions in aeo/config.json and logs whether we
// are named, in what place, which rivals are named and which sources are cited. Run through cli.js:
//
//   node .claude/helpers/aeo/cli.js run                       every product, every engine that has a key
//   node .claude/helpers/aeo/cli.js run --product x --engine perplexity --limit 3
//   node .claude/helpers/aeo/cli.js plan                      list what would be asked, spend nothing
//   node .claude/helpers/aeo/cli.js check                     check the config and question set, ask nothing
//   node .claude/helpers/aeo/cli.js run --no-branded          skip the questions that name us
//
// Keys come from the environment or from aeo/.env next to the config (git-ignored):
//   AEO_OPENROUTER_API_KEY alone covers all three, or OPENAI_API_KEY, ANTHROPIC_API_KEY, PERPLEXITY_API_KEY
// Output: aeo/runs/<date>.jsonl (one row per answer) and <date>.md (the summary).
// Optional hand-filled files next to the config: baseline.json, page-checks.json, recommended.json.
//
// Ported from the ezi-design AEO tracker, whose ideas come from openaeo (MIT): see NOTICE.md.

import fs from "node:fs";
import path from "node:path";
import { ENGINES, engineFor } from "./engines.js";
import { analyse, summaryMarkdown } from "./lib.js";
import { lintPrompts, lintBranded, brandedPrompts, mixReport } from "./prompt-set.js";
import { compareRuns, compareMarkdown, noiseFloor } from "./compare.js";
import { validatePageChecks } from "./gap.js";
import { normaliseConfig } from "./config.js";


function args(argv) {
  const out = { app: [], engine: [], limit: Infinity, dryRun: false, checkPrompts: false, branded: true, summary: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--product" || argv[i] === "--app") {
      const slug = argv[++i];
      if (typeof slug !== "string" || slug.startsWith("--")) throw new Error(`${argv[i - 1]} needs a product slug, like --product acme`);
      out.app.push(slug);
    }
    else if (argv[i] === "--engine") {
      const name = argv[++i];
      if (!Object.hasOwn(ENGINES, name)) throw new Error(`Unknown engine ${name === undefined ? "(none given)" : name}: use ${Object.keys(ENGINES).join(", ")}`);
      out.engine.push(name);
    } else if (argv[i] === "--limit") {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) throw new Error("--limit needs a number of questions, like --limit 3");
      out.limit = n;
    }
    else if (argv[i] === "--dry-run") out.dryRun = true;
    else if (argv[i] === "--summary") {
      const d = argv[++i];
      if (typeof d !== "string" || !DAY.test(d)) throw new Error("--summary needs the date of a run, like --summary 2026-12-01");
      out.summary = d;
    }
    else if (argv[i] === "--check-prompts") out.checkPrompts = true;
    else if (argv[i] === "--no-branded") out.branded = false;
    else throw new Error(`Unknown option ${argv[i]}`);
  }
  if (out.summary) {
    const others = [out.app.length && "--product", out.engine.length && "--engine", out.limit !== Infinity && "--limit", out.dryRun && "--dry-run", out.checkPrompts && "--check-prompts", !out.branded && "--no-branded"].filter(Boolean);
    if (others.length) throw new Error(`--summary rebuilds the whole run's summary from its saved answers, so it takes no other option (remove ${others.join(", ")})`);
  }
  return out;
}

export function loadEnv(dir, base = process.env) {
  const env = { ...base };
  const file = path.join(dir, ".env");
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function askWithRetry(ask, prompt) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await ask(prompt);
    } catch (err) {
      const retryable = err.status === 429 || err.status >= 500 || err.name === "TimeoutError" || err.name === "TypeError";
      if (!retryable || attempt === 2) throw err;
      await sleep(5000 * (attempt + 1));
    }
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

/** Rows of a .jsonl run file; lines that are not a JSON object are skipped and counted. */
export function readRunFile(file) {
  const rows = [];
  let skipped = 0;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (isObject(row)) rows.push(row);
      else skipped++;
    } catch {
      skipped++;
    }
  }
  return { rows, skipped };
}

/** The most recent `<date>.jsonl` in `dir` strictly before `date`, or null. */
export function previousRunDate(dir, date) {
  if (!fs.existsSync(dir)) return null;
  const days = fs.readdirSync(dir).map((f) => f.match(/^(\d{4}-\d{2}-\d{2})\.jsonl$/)).filter(Boolean).map((m) => m[1]).filter((d) => d < date).sort();
  return days.length ? days[days.length - 1] : null;
}

/**
 * One optional hand-filled JSON file, checked by `check` (returns the cleaned value, or a string saying what is wrong).
 * Missing: undefined, silently. Unreadable, malformed or wrong shape: one line to `err`, then undefined.
 */
function readOptional(file, check, err) {
  if (!fs.existsSync(file)) return undefined;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    err(`Ignoring ${path.basename(file)}: it is not valid JSON (${String(e.message || e).split("\n")[0]}).`);
    return undefined;
  }
  const out = check(data);
  if (typeof out === "string") {
    err(`Ignoring ${path.basename(file)}: ${out}.`);
    return undefined;
  }
  return out;
}

const checkBaseline = (d) => {
  if (!isObject(d)) return "it should be an object with floorRuns and shipped";
  const out = {};
  if (d.floorRuns !== undefined) {
    if (!Array.isArray(d.floorRuns) || d.floorRuns.length !== 2 || !d.floorRuns.every((x) => typeof x === "string" && DAY.test(x)) || d.floorRuns[0] === d.floorRuns[1]) return "floorRuns should be two different dates like 2026-11-10";
    out.floorRuns = d.floorRuns;
  }
  if (d.shipped !== undefined) {
    if (!Array.isArray(d.shipped)) return "shipped should be a list of { date, what, urls }";
    out.shipped = d.shipped;
  }
  return out;
};

const checkPageChecks = (d) => (Array.isArray(d) ? d : isObject(d) ? [d] : "it should be a list of page checks");

const checkRecommended = (d) => {
  if (!isObject(d)) return 'it should be an object like { "run": "2026-12-01", "rot-01|chatgpt": ["Deputy", "Our Product"] }';
  if (typeof d.run !== "string" || !DAY.test(d.run)) return 'it needs "run": the date of the run it describes, like "run": "2026-12-01"';
  const out = {};
  let bad = 0;
  for (const [k, v] of Object.entries(d)) {
    if (k === "note" || k === "run") continue;
    if (Array.isArray(v) && v.every((n) => typeof n === "string")) out[k] = v;
    else bad++;
  }
  Object.defineProperty(out, "skipped", { value: bad, enumerable: false });
  Object.defineProperty(out, "run", { value: d.run, enumerable: false });
  return out;
};

/** The question ids of each app in the config (discovery and branded), for telling added and removed questions apart. */
function promptIdsOf(config) {
  const out = {};
  for (const app of Array.isArray(config.apps) ? config.apps : []) {
    if (!isObject(app) || typeof app.slug !== "string") continue;
    out[app.slug] = [...(Array.isArray(app.prompts) ? app.prompts : []), ...(Array.isArray(app.branded) ? app.branded : [])].filter(isObject).map((p) => String(p.id));
  }
  return out;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * The summary markdown for one run. Pure: everything it reads is passed in.
 * previousRows: the earlier run's rows, or null when there is none.
 * extras: { previousDate, previousSkipped, floor, floorRuns, floorNote, shipped, pageChecks, recommended }.
 */
export function buildReport({ date, rows, config, previousRows, extras = {} }) {
  const x = isObject(extras) ? extras : {};
  const cfg = isObject(config) ? config : {};
  const apps = Array.isArray(cfg.apps) ? cfg.apps : [];
  const ourDomains = Array.isArray(cfg.ourDomains) ? cfg.ourDomains : [];
  let since;
  if (!Array.isArray(previousRows)) {
    since = compareMarkdown(null);
  } else {
    const slugs = new Set((rows || []).map((r) => r && r.app));
    // A run of some apps (--app) is compared on those apps only.
    const before = previousRows.filter((r) => r && slugs.has(r.app));
    const result = compareRuns(before, rows, {
      promptIds: promptIdsOf(cfg),
      floor: x.floor || undefined,
      shipped: x.shipped,
      // recommended.json describes this week's answers only, so the earlier run has no recommended data.
      recommended: x.recommended ? { after: x.recommended } : undefined,
    });
    const notes = [];
    if (x.previousSkipped) notes.push(`${plural(x.previousSkipped, "line", "lines")} of the earlier run file could not be read and ${x.previousSkipped === 1 ? "was" : "were"} skipped.`);
    const thisRunHasRows = Array.isArray(rows) && rows.some((r) => r && typeof r === "object");
    if (result.onlyOne && thisRunHasRows) {
      // The earlier file exists but holds nothing usable for this run's apps: say so once, without "Compared with".
      const what = x.previousDate ? `The run of ${x.previousDate}` : "The earlier run";
      const names = [...slugs].filter((v) => typeof v === "string").sort().join(", ") || "these apps";
      since = `## Since last run\n\n${what} has no readable answers for ${names}, so nothing is compared this week.${notes.length ? ` ${notes.join(" ")}` : ""}\n`;
    } else {
      const compared = !result.onlyOne && result.comparable && result.comparable.ok;
      if (x.previousDate && !result.onlyOne) notes.unshift(`Compared with the run of ${x.previousDate}.`);
      if (!compared) {
        // Nothing was compared, so a floor note would contradict the section.
      } else if (x.floor && x.floorRuns) notes.push(`Changes are held to the noise floor from the runs of ${x.floorRuns[0]} and ${x.floorRuns[1]}.`);
      else if (x.floorNote) notes.push(x.floorNote);
      since = compareMarkdown(result).replace("## Since last run\n", `## Since last run\n${notes.length ? `\n${notes.join(" ")}\n` : ""}`);
    }
  }
  const pageChecks = x.pageChecks;
  return summaryMarkdown(date, rows, {
    recommended: x.recommended || undefined,
    sinceLastRun: since,
    gap: { apps, ourDomains, pageChecks },
    actions: { apps, ourDomains, pageChecks },
  });
}

const PLACEHOLDER = /<[^<>\n]{1,60}>/;

/** Prompt problems, plus any question still holding a <placeholder> from the init template. */
export function lintApp(app) {
  const placeholders = [...(Array.isArray(app.prompts) ? app.prompts : []), ...(Array.isArray(app.branded) ? app.branded : [])]
    .filter((p) => isObject(p) && typeof p.text === "string" && PLACEHOLDER.test(p.text))
    .map((p) => ({ id: String(p.id), problem: `still has a placeholder (${p.text.match(PLACEHOLDER)[0]})`, fix: "write the real question a buyer would type" }));
  return [...lintPrompts(app), ...lintBranded(app), ...placeholders];
}

function mixLines(app) {
  const m = mixReport(app);
  const share = m.buyerShare == null ? "unknown" : `${Math.round(m.buyerShare * 100)}%`;
  const types = Object.entries(m.byTag).map(([t, n]) => `${t} ${n}`).join(", ") || "none";
  const lines = [`${app.slug}: ${m.total} questions, ${Array.isArray(app.branded) ? app.branded.length : 0} branded. Buyer words ${share}. Types: ${types}. Pairs: ${m.pairs}.`];
  for (const f of m.flags) lines.push(`  - ${f}`);
  return lines;
}

/**
 * Runs the tracker. Returns the exit code.
 * deps: configFile (aeo/config.json; its folder holds .env, runs/ and the optional files), env, now() -> Date,
 * ask(engineName, promptText) to replace the real engines, log/err writers, dir (where runs go).
 */
export async function main(argv, deps = {}) {
  const log = deps.log || ((s) => console.log(s));
  const err = deps.err || ((s) => console.error(s));
  const opts = args(argv);
  const configFile = path.resolve(deps.configFile || path.join("aeo", "config.json"));
  const configDir = path.dirname(configFile);
  if (!fs.existsSync(configFile)) throw new Error(`There is no AEO config at ${path.relative(process.cwd(), configFile) || configFile}: run \`node .claude/helpers/aeo/cli.js init --brand <name> --site <domain>\` first`);
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(configFile, "utf8"));
  } catch (e) {
    throw new Error(`${path.basename(configFile)} is not valid JSON (${String(e.message || e).split("\n")[0]})`);
  }
  const config = normaliseConfig(raw);
  const configProblems = config.problems.map((p) => `${p.where} ${p.problem} (fix: ${p.fix})`);
  if (configProblems.length && !opts.checkPrompts) {
    for (const p of configProblems) err(p);
    err(`Fix ${path.basename(configFile)} first (\`cli.js check\` lists every problem); nothing was asked.`);
    return 1;
  }
  const env = deps.env || loadEnv(configDir);
  const apps = config.apps.filter((a) => !opts.app.length || opts.app.includes(a.slug));
  if (!apps.length) throw new Error(`No product matches --product ${opts.app.join(", ")}: use ${config.apps.map((a) => a && a.slug).filter(Boolean).join(", ")}`);

  // Check the questions before anything is asked.
  const problems = [...configProblems, ...apps.flatMap((app) => lintApp(app).map((p) => `${app.slug} ${p.id}: ${p.problem} (fix: ${p.fix})`))];
  if (opts.checkPrompts) {
    for (const app of apps) for (const line of mixLines(app)) log(line);
    log("");
    if (problems.length) {
      for (const p of problems) log(p);
      log(`\n${plural(problems.length, "problem", "problems")} found.`);
      return 1;
    }
    log("No problems found.");
    return 0;
  }
  for (const p of problems) err(p);

  if (opts.summary) {
    // Rebuild a run's summary from its saved answers (after filling recommended.json or page-checks.json). Asks nothing.
    const dir = deps.dir || path.join(configDir, "runs");
    const file = path.join(dir, `${opts.summary}.jsonl`);
    if (!fs.existsSync(file)) {
      err(`There is no run of ${opts.summary} in ${path.relative(process.cwd(), dir) || "."}.`);
      return 1;
    }
    const saved = readRunFile(file);
    if (saved.skipped) err(`Skipped ${plural(saved.skipped, "unreadable line", "unreadable lines")} in ${path.basename(file)}.`);
    const cellKey = (r) => `${r.app}|${r.promptId}|${r.engine}`;
    const latest = [...new Map(saved.rows.map((r) => [cellKey(r), r])).values()];
    writeSummary({ date: opts.summary, rows: latest, config, dir, configDir, log, err });
    return 0;
  }

  const wanted = Object.keys(ENGINES).filter((e) => !opts.engine.length || opts.engine.includes(e));
  const engines = wanted.filter((e) => engineFor(e, env));
  const skipped = wanted.filter((e) => !engineFor(e, env));
  for (const e of skipped) err(`Skipping ${e}: neither ${ENGINES[e].key} nor AEO_OPENROUTER_API_KEY is set (put it in the environment or in ${path.relative(process.cwd(), path.join(configDir, ".env")) || ".env"})`);

  const questions = (app) => [...app.prompts.slice(0, opts.limit), ...(opts.branded ? brandedPrompts(app).slice(0, opts.limit) : [])];
  const jobs = [];
  for (const app of apps) for (const prompt of questions(app)) for (const engine of engines) jobs.push({ app, prompt, engine });

  if (opts.dryRun) {
    for (const app of apps) {
      const qs = questions(app);
      const nBranded = qs.filter((q) => q.branded === true).length;
      log(`${app.slug}: ${qs.length - nBranded} prompts${opts.branded ? `, ${nBranded} branded` : ""}`);
      for (const q of qs) log(`${q.id}  ${q.tag}/${q.words || "–"}  ${q.text}${q.branded === true ? "  (branded: kept out of the scores)" : ""}`);
    }
    log(`Engines with a key: ${engines.join(", ") || "none"}. ${jobs.length} questions would be asked.`);
    return 0;
  }
  if (!engines.length) {
    err("No engine has a key, so nothing was asked.");
    return 1;
  }

  const date = (deps.now ? deps.now() : new Date()).toISOString().slice(0, 10);
  const dir = deps.dir || path.join(configDir, "runs");
  fs.mkdirSync(dir, { recursive: true });
  const jsonl = path.join(dir, `${date}.jsonl`);
  // A second run on the same day adds to the file and skips what is already answered.
  const today = fs.existsSync(jsonl) ? readRunFile(jsonl) : { rows: [], skipped: 0 };
  if (today.skipped) err(`Skipped ${plural(today.skipped, "unreadable line", "unreadable lines")} in ${path.basename(jsonl)}.`);
  const rows = today.rows;
  const cellKey = (r) => `${r.app}|${r.promptId}|${r.engine}`;
  const done = new Set(rows.filter((r) => !r.error).map(cellKey));

  // One question at a time per engine, the engines side by side.
  await Promise.all(
    engines.map(async (name) => {
      const ask = deps.ask ? (text) => deps.ask(name, text) : (text) => engineFor(name, env).ask(text, env);
      for (const job of jobs.filter((j) => j.engine === name)) {
        if (done.has(`${job.app.slug}|${job.prompt.id}|${name}`)) continue;
        const base = { app: job.app, prompt: job.prompt, engine: name, ourDomains: config.ourDomains, date };
        let row;
        try {
          const answer = await askWithRetry(ask, job.prompt.text);
          row = analyse({ ...base, ...answer });
        } catch (e) {
          row = analyse({ ...base, model: "", text: "", sources: [], error: String(e.message || e) });
        }
        rows.push(row);
        fs.appendFileSync(jsonl, JSON.stringify(row) + "\n");
        log(`${name} ${job.prompt.id} ${row.error ? "FAILED " + row.error : row.named ? "named us" : "not named"}`);
      }
    }),
  );

  // Keep the latest row per question, so a retried failure doesn't count twice.
  const latest = [...new Map(rows.map((r) => [cellKey(r), r])).values()];

  log(`\nSaved the answers in ${path.relative(process.cwd(), jsonl)}`);
  writeSummary({ date, rows: latest, config, dir, configDir, log, err });

  // An engine that asked this time and got no answer at all is a broken key or account, not a week of zeros.
  let code = 0;
  for (const name of engines) {
    const mine = latest.filter((r) => r.engine === name && apps.some((a) => a.slug === r.app));
    if (mine.length && mine.every((r) => r.error)) {
      const first = String(mine[0].error).split("\n")[0].slice(0, 160);
      err(`Every question failed for ${name} (first error: ${first}), so its numbers this week are missing, not zero. Check the network, its key or its account, then run again before midnight UTC to fill only the gaps (a later run starts a new week's file).`);
      code = 1;
    }
  }
  return code;
}

/** Reads the optional hand-filled files, finds the earlier run and writes runs/<date>.md. */
function writeSummary({ date, rows, config, dir, configDir, log, err }) {
  // The optional hand-filled files; a bad one is reported and treated as absent.
  const baseline = readOptional(path.join(configDir, "baseline.json"), checkBaseline, err) || {};
  const pageChecks = readOptional(path.join(configDir, "page-checks.json"), checkPageChecks, err);
  if (pageChecks) {
    const bad = validatePageChecks(pageChecks).skipped.length;
    if (bad) err(`page-checks.json: ${bad} entr${bad === 1 ? "y is" : "ies are"} not filled in correctly and will be skipped.`);
  }
  let recommended = readOptional(path.join(configDir, "recommended.json"), checkRecommended, err);
  if (recommended && recommended.run !== date) {
    err(`Ignoring recommended.json: it is for the run of ${recommended.run}, not ${date}.`);
    recommended = undefined;
  }
  if (recommended && recommended.skipped) {
    const bad = recommended.skipped;
    err(`recommended.json: ${bad} entr${bad === 1 ? "y is" : "ies are"} not a list of names and will be skipped.`);
  }

  const extras = { pageChecks, recommended, shipped: baseline.shipped };
  if (baseline.floorRuns) {
    const files = baseline.floorRuns.map((d) => path.join(dir, `${d}.jsonl`));
    const missing = baseline.floorRuns.filter((d, i) => !fs.existsSync(files[i]));
    if (missing.length) {
      err(`Ignoring baseline.json floorRuns: no run file for ${missing.join(" and ")}.`);
    } else {
      const floor = noiseFloor(readRunFile(files[0]).rows, readRunFile(files[1]).rows);
      if (Object.values(floor.metrics).some((v) => v !== null)) Object.assign(extras, { floor, floorRuns: baseline.floorRuns });
      else extras.floorNote = `The runs of ${baseline.floorRuns[0]} and ${baseline.floorRuns[1]} named in baseline.json share too few questions for a noise floor, so a statistical test is used instead.`;
    }
  }
  const prevDate = previousRunDate(dir, date);
  let previousRows = null;
  if (prevDate) {
    const prev = readRunFile(path.join(dir, `${prevDate}.jsonl`));
    previousRows = prev.rows;
    Object.assign(extras, { previousDate: prevDate, previousSkipped: prev.skipped });
  }

  const md = path.join(dir, `${date}.md`);
  fs.writeFileSync(md, buildReport({ date, rows, config, previousRows, extras }));
  log(`\nWrote ${path.relative(process.cwd(), md)}`);
}
