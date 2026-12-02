// Reach tests: each power is used through the surface an owner runs (cli.js, track.js's main, the lib entry).
// No network: the engines are replaced by a fake `ask`, and readiness reads a fixture.

import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { normaliseConfig } from "../src/lib/aeo/config.js";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { main, buildReport } from "../src/lib/aeo/track.js";
import { analyse, summarise, summaryMarkdown } from "../src/lib/aeo/lib.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI = "src/lib/aeo/cli.js";
const FIXTURE_CONFIG = fileURLToPath(new URL("./fixtures/aeo/config.json", import.meta.url));
const CONFIG = normaliseConfig(JSON.parse(fs.readFileSync(new URL("./fixtures/aeo/config.json", import.meta.url), "utf8")));
const ROTA = CONFIG.apps.find((a) => a.slug === "rota");
const KEYS = { OPENAI_API_KEY: "x", ANTHROPIC_API_KEY: "x", PERPLEXITY_API_KEY: "x" };
const DATE = "2026-12-01";
const EARLIER = "2026-11-24";

const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "aeo-int-")); made.push(d); return d; };
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
// The helper as an owner runs it: a verb, then options, with the fixture config. No keys in the environment.
const spawnCli = (...args) => spawnSync(process.execPath, [CLI, ...args, "--config", FIXTURE_CONFIG], { cwd: ROOT, encoding: "utf8", env: { PATH: process.env.PATH } });

// A fake answer: competitors named first, a comparison page cited; rot-04 names us on claude only.
function fakeAsk(engine, text) {
  const branded = /Orbly Rota/.test(text);
  if (branded) return { model: "fake-1", text: "Orbly Rota is a simple rota app for small teams. It makes the weekly schedule and shares it with staff.", sources: [{ url: "https://rota.orbly.example/" }] };
  const usToo = text === ROTA.prompts[3].text && engine === "claude";
  return {
    model: "fake-1",
    text: `For a small team, Deputy is the usual pick, and When I Work is also popular with cafes and shops.${usToo ? " Orbly Rota is a simpler option." : ""} Homebase has a free plan.`,
    sources: [{ url: "https://www.capterra.com/compare/deputy-vs-when-i-work" }, { url: "https://www.joinhomebase.com/pricing" }],
  };
}

function earlierRows(date, namedOn) {
  const rows = [];
  for (const prompt of ROTA.prompts.slice(0, 4)) {
    for (const engine of ["chatgpt", "claude", "perplexity"]) {
      const named = namedOn(prompt.id, engine);
      rows.push(analyse({
        app: ROTA, prompt, engine, model: "fake-1", ourDomains: CONFIG.ourDomains, date,
        text: `${named ? "Orbly Rota is a good pick. " : ""}For a small team, Deputy is the usual pick, and When I Work is also popular with cafes and shops.`,
        sources: [{ url: "https://www.capterra.com/compare/deputy-vs-when-i-work" }],
      }));
    }
  }
  return rows;
}

const writeRun = (dir, date, rows, extra = "") => fs.writeFileSync(path.join(dir, `${date}.jsonl`), rows.map((r) => JSON.stringify(r)).join("\n") + "\n" + extra);

function setup({ pageChecks } = {}) {
  const dir = tmp();
  const configDir = tmp();
  writeRun(dir, EARLIER, earlierRows(EARLIER, (id, e) => id === "rot-01" && e === "chatgpt"), "{not json\n");
  writeRun(dir, "2026-11-10", earlierRows("2026-11-10", () => false));
  writeRun(dir, "2026-11-12", earlierRows("2026-11-12", (id, e) => id === "rot-02" && e === "perplexity"));
  writeRun(dir, "2026-12-08", earlierRows("2026-12-08", () => true)); // a later file is never "the last run"
  fs.writeFileSync(path.join(configDir, "baseline.json"), JSON.stringify({ floorRuns: ["2026-11-10", "2026-11-12"], shipped: [{ date: "2026-11-28", what: "Rota pricing page", urls: ["https://rota.orbly.example/pricing"] }] }));
  fs.writeFileSync(path.join(configDir, "page-checks.json"), pageChecks ?? JSON.stringify([{ promptId: "rot-01", theirs: "https://www.capterra.com/compare/deputy-vs-when-i-work", ours: "https://rota.orbly.example/", checks: { answersFirst: { theirs: true, ours: false }, comparisonTable: { theirs: true, ours: false } } }]));
  fs.writeFileSync(path.join(configDir, "recommended.json"), JSON.stringify({ run: DATE, "rot-04|claude": ["Deputy", "Orbly Rota"], "rot-01|chatgpt": ["Deputy"] }));
  return { dir, configDir };
}

// main() reads the config from configFile; its folder holds the hand-filled files. A test's configDir gets the fixture
// config (or its own promptsFile) copied in as config.json.
async function run(argv, deps = {}) {
  const out = [];
  const err = [];
  const { configDir = tmp(), promptsFile, ...rest } = deps;
  const configFile = path.join(configDir, "config.json");
  fs.copyFileSync(promptsFile || FIXTURE_CONFIG, configFile);
  const code = await main(argv, { env: KEYS, now: () => new Date(`${DATE}T12:00:00Z`), ask: async (e, t) => fakeAsk(e, t), log: (s) => out.push(s), err: (s) => err.push(s), configFile, ...rest });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

test("buyer-question-prompt-set reach: cli.js plan lists each question with id, tag/words and branded marked", () => {
  const r = spawnCli("plan", "--product", "rota", "--limit", "2");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^rot-01 {2}category\/category {2}What is the best employee scheduling app for a small cafe\?$/m);
  assert.match(r.stdout, /^rot-b1 {2}branded\/– {2}What is Orbly Rota\? {2}\(branded: kept out of the scores\)$/m);
  assert.match(r.stdout, /questions would be asked/);
  const none = spawnCli("plan", "--product", "rota", "--limit", "2", "--no-branded");
  assert.doesNotMatch(none.stdout, /rot-b1/);
});

test("buyer-question-prompt-set reach: cli.js check passes the fixture config and prints the mix", () => {
  const r = spawnCli("check");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const a of CONFIG.apps) assert.match(r.stdout, new RegExp(`^${a.slug}: \\d+ questions`, "m"));
  assert.match(r.stdout, /No problems found/);
});

test("buyer-question-prompt-set reach: --check-prompts exits 1 and names the problem on a bad set", async () => {
  const configDir = tmp();
  const bad = { ...CONFIG, apps: [{ ...ROTA, prompts: [{ id: "x1", tag: "category", words: "buyer", text: "What is Orbly Rota for?" }, ...ROTA.prompts] }] };
  const promptsFile = path.join(configDir, "prompts.json");
  fs.writeFileSync(promptsFile, JSON.stringify(bad));
  const r = await run(["--check-prompts"], { dir: tmp(), configDir, promptsFile, ask: () => { throw new Error("must not ask"); } });
  assert.equal(r.code, 1);
  assert.match(r.out, /rota x1: discovery prompt names us/);
});

test("score-ai-answers-for-brand-mentions + false-conclusion-guards reach: the weekly run writes rows and a summary with Named first, Share of voice, Not measured, branded kept out", async () => {
  const { dir, configDir } = setup();
  const r = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  assert.equal(r.code, 0, r.err);
  const rows = fs.readFileSync(path.join(dir, `${DATE}.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(rows.length, 4 * 3 + 3 * 3);
  for (const row of rows) for (const f of ["order", "position", "measured", "sources"]) assert.ok(f in row, `row lacks ${f}`);
  assert.equal(rows.filter((x) => x.branded === true).length, 9);
  const us = rows.find((x) => x.promptId === "rot-04" && x.engine === "claude");
  assert.deepEqual(us.order, ["Deputy", "When I Work", "Orbly Rota", "Homebase"]);
  assert.equal(us.position, 3);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /\| Named first \| Share of voice \| Not measured \|/);
  assert.match(md, /\| rota \| claude \| 4 \| 0 \|/); // Asked counts discovery questions only
  assert.match(md, /Branded accuracy questions \(those that name us\): 9 asked, 9 answered, kept out of every number above\./);
  assert.match(md, /## rota: headline competitors and sources/);
});

test("rerun-comparison-with-noise-floor reach: the weekly run compares with the last earlier run, using the baseline floor", async () => {
  const { dir, configDir } = setup();
  const r = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  assert.equal(r.code, 0, r.err);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /## Since last run/);
  assert.match(md, /Compared with the run of 2026-11-24\./);
  assert.match(md, /1 line of the earlier run file could not be read and was skipped\./);
  assert.match(md, /noise floor from the runs of 2026-11-10 and 2026-11-12/);
  assert.match(md, /\| Named \| 8% \| 8% \|/);
  assert.match(md, /no longer names us/);
  assert.match(md, /now names us/);
  assert.ok(md.indexOf("## Since last run") > md.indexOf("headline competitors"));

  const fresh = tmp();
  const r2 = await run(["--app", "rota", "--limit", "2", "--no-branded"], { dir: fresh, configDir: tmp() });
  assert.equal(r2.code, 0);
  assert.match(fs.readFileSync(path.join(fresh, `${DATE}.md`), "utf8"), /Only one run so far, so there is nothing to compare yet\./);
});

test("ai-competitor-gap-audit reach: the weekly summary has the competitor gap section, using page-checks.json", async () => {
  const { dir, configDir } = setup();
  await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /## rota: competitor gap/);
  assert.ok(md.indexOf("## rota: competitor gap") > md.indexOf("## Since last run"));
  assert.match(md, /capterra\.com/);
});

test("evidence-gated-action-ranking reach: the weekly summary has what to fix, facts first and an action citing a fact", async () => {
  const { dir, configDir } = setup();
  await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /## rota: what to fix/);
  assert.ok(md.indexOf("## rota: what to fix") > md.indexOf("## rota: competitor gap"));
  assert.match(md, /### Facts\n\n- F1: /);
  assert.match(md, /Based on: \[F\d+/);
  assert.match(md, /\| Recommended us \| Recommended first \|/);
});

test("false-conclusion-guards reach: a malformed optional file prints one stderr line and the run still succeeds", async () => {
  const { dir, configDir } = setup({ pageChecks: "{not json" });
  fs.writeFileSync(path.join(configDir, "recommended.json"), "[1, 2]");
  const r = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  assert.equal(r.code, 0);
  const lines = r.err.split("\n").filter(Boolean);
  assert.equal(lines.filter((l) => l.includes("page-checks.json")).length, 1);
  assert.equal(lines.filter((l) => l.includes("recommended.json")).length, 1);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /## rota: what to fix/);
  assert.doesNotMatch(md, /Recommended us/);
});

test("buildReport is pure: same summary from rows, with nothing to compare when there is no earlier run", () => {
  const rows = earlierRows(DATE, () => false);
  const md = buildReport({ date: DATE, rows, config: CONFIG, previousRows: null, extras: {} });
  assert.match(md, /^# AEO tracker, 2026-12-01/);
  assert.match(md, /Only one run so far/);
  assert.match(md, /## rota: what to fix/);
});

test("score-ai-answers-for-brand-mentions reach: analyse, summarise and summaryMarkdown come from the package entry lib.mjs", () => {
  const row = analyse({ app: ROTA, prompt: ROTA.prompts[0], engine: "claude", model: "m", ourDomains: CONFIG.ourDomains, date: DATE, text: "Deputy first, then Orbly Rota for small cafes that want something simple and cheap to run.", sources: [{ url: "https://rota.orbly.example/" }] });
  assert.equal(row.position, 2);
  assert.equal(row.cited, true);
  const [g] = summarise([row]);
  assert.equal(g.firstPlace, 0);
  assert.match(summaryMarkdown(DATE, [row]), /\| rota \| claude \| 1 \| 0 \| 1 \| 1 \| 0 \|/);
});

test("site-readiness-check-for-ai-crawlers reach: cli.js readiness runs on the fixture and exits 0", () => {
  const r = spawnSync(process.execPath, [CLI, "readiness", "example-shop.test", "--fixture", "test/fixtures/aeo/readiness"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /# Site readiness for AI crawlers: example-shop\.test/);
});

test("the committed *.example.json files are accepted by the weekly run without a warning", async () => {
  const { dir } = setup();
  const configDir = tmp();
  for (const name of ["baseline", "page-checks", "recommended"]) fs.copyFileSync(new URL(`../src/lib/aeo/examples/${name}.example.json`, import.meta.url), path.join(configDir, `${name}.json`));
  const r = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  assert.equal(r.code, 0);
  assert.doesNotMatch(r.err, /Ignoring (baseline|page-checks|recommended)\.json: it|not valid JSON/);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.doesNotMatch(md, /page checks? (was|were) skipped/);
  assert.match(md, /\| Recommended us \| Recommended first \|/);
});

test("integration fix: an earlier run with only other apps says so once, never 'Compared with' and 'Only one run'", async () => {
  const dir = tmp();
  const configDir = tmp();
  const other = earlierRows(EARLIER, () => false).map((r) => ({ ...r, app: "jobs" }));
  writeRun(dir, EARLIER, other);
  const r = await run(["--app", "rota", "--limit", "2"], { dir, configDir });
  assert.equal(r.code, 0);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /The run of 2026-11-24 has no readable answers for rota, so nothing is compared this week\./);
  assert.doesNotMatch(md, /Compared with the run of/);
  assert.doesNotMatch(md, /Only one run so far/);
});

test("integration fix: an earlier run file with every line unreadable says so once and counts the skipped lines", async () => {
  const dir = tmp();
  const configDir = tmp();
  fs.writeFileSync(path.join(dir, `${EARLIER}.jsonl`), "{not json\n");
  const r = await run(["--app", "rota", "--limit", "2"], { dir, configDir });
  assert.equal(r.code, 0);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /The run of 2026-11-24 has no readable answers for rota, so nothing is compared this week\. 1 line of the earlier run file could not be read and was skipped\./);
  assert.doesNotMatch(md, /Compared with the run of/);
  assert.doesNotMatch(md, /Only one run so far/);
});

test("integration fix: with no earlier run file at all, the summary still says only one run so far", async () => {
  const dir = tmp();
  const configDir = tmp();
  const r = await run(["--app", "rota", "--limit", "2"], { dir, configDir });
  assert.equal(r.code, 0);
  assert.match(fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8"), /Only one run so far/);
});

test("integration fix: --limit must be a whole number of 1 or more; nothing is asked otherwise", async () => {
  for (const bad of [["--limit", "abc"], ["--limit"], ["--limit", "0"], ["--limit", "-2"], ["--limit", "1.5"]]) {
    const dir = tmp();
    let asked = 0;
    await assert.rejects(() => run(bad, { dir, configDir: tmp(), ask: async (e, t) => { asked++; return fakeAsk(e, t); } }), /--limit needs a number of questions, like --limit 3/);
    assert.equal(asked, 0);
    assert.deepEqual(fs.readdirSync(dir), []);
  }
  const r = spawnCli("plan", "--limit", "abc");
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /--limit needs a number of questions/);
});

test("integration fix: a mistyped --engine names the valid engines instead of blaming keys", async () => {
  await assert.rejects(() => run(["--engine", "chatgtp"], { dir: tmp(), configDir: tmp() }), /Unknown engine chatgtp: use chatgpt, claude, perplexity/);
  await assert.rejects(() => run(["--engine"], { dir: tmp(), configDir: tmp() }), /Unknown engine \(none given\)/);
  const ok = await run(["--engine", "claude", "--dry-run", "--app", "rota", "--limit", "1"], { dir: tmp(), configDir: tmp() });
  assert.equal(ok.code, 0);
});

test("integration fix: malformed recommended.json entries are counted in one line and the good ones are kept", async () => {
  const { dir, configDir } = setup();
  fs.writeFileSync(path.join(configDir, "recommended.json"), JSON.stringify({ run: DATE, note: "hand-filled", "rot-04|claude": ["Deputy", "Orbly Rota"], "rot-01|chatgpt": "Deputy", "rot-02|claude": [1, 2] }));
  const r = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  assert.equal(r.code, 0);
  assert.match(r.err, /recommended\.json: 2 entries are not a list of names and will be skipped\./);
  assert.equal(r.err.split("\n").filter((l) => /recommended\.json/.test(l)).length, 1);
});

test("integration fix r2: recommended.json for another run, or with no run date, is left out with one line", async () => {
  for (const [body, line] of [
    [{ run: EARLIER, "rot-04|claude": ["Orbly Rota"] }, /Ignoring recommended\.json: it is for the run of 2026-11-24, not 2026-12-01\./],
    [{ "rot-04|claude": ["Orbly Rota"] }, /Ignoring recommended\.json: it needs "run"/],
  ]) {
    const { dir, configDir } = setup();
    fs.writeFileSync(path.join(configDir, "recommended.json"), JSON.stringify(body));
    const r = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
    assert.equal(r.code, 0);
    assert.match(r.err, line);
    assert.equal(r.err.split("\n").filter((l) => /recommended\.json/.test(l)).length, 1);
    const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
    assert.doesNotMatch(md, /Recommended us/);
  }
});

test("integration fix r2: --summary rebuilds a run's summary from its saved answers on a later day and asks nothing", async () => {
  const { dir, configDir } = setup();
  fs.rmSync(path.join(configDir, "recommended.json"));
  const first = await run(["--app", "rota", "--limit", "4"], { dir, configDir });
  assert.equal(first.code, 0);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8"), /Recommended us/);
  fs.writeFileSync(path.join(configDir, "recommended.json"), JSON.stringify({ run: DATE, "rot-04|claude": ["Deputy", "Orbly Rota"] }));
  let asked = 0;
  const again = await run(["--summary", DATE], { dir, configDir, env: {}, now: () => new Date("2026-12-03T12:00:00Z"), ask: async () => { asked++; throw new Error("no"); } });
  assert.equal(again.code, 0);
  assert.equal(asked, 0);
  assert.ok(!fs.existsSync(path.join(dir, "2026-12-03.jsonl")));
  assert.match(fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8"), /Recommended us/);
  const missing = await run(["--summary", "2026-10-01"], { dir, configDir });
  assert.equal(missing.code, 1);
  assert.match(missing.err, /There is no run of 2026-10-01/);
  await assert.rejects(() => run(["--summary", "yesterday"], { dir, configDir }), /--summary needs the date of a run/);
});

test("integration fix r2: an engine whose every question failed is named and the run exits 1, other engines still counted", async () => {
  const dir = tmp();
  const configDir = tmp();
  const r = await run(["--app", "rota", "--limit", "2"], { dir, configDir, ask: async (e, t) => { if (e === "perplexity") throw new Error("401 bad key"); return fakeAsk(e, t); } });
  assert.equal(r.code, 1);
  assert.match(r.err, /Every question failed for perplexity \(first error: 401 bad key\), so its numbers this week are missing, not zero\..*before midnight UTC/);
  assert.doesNotMatch(r.err, /failed for chatgpt|failed for claude/);
  assert.ok(fs.existsSync(path.join(dir, `${DATE}.md`)));
});

test("integration fix r2: no floor note and no 'Compared with' when nothing was compared", () => {
  const rows = earlierRows(DATE, () => false);
  const md = buildReport({ date: DATE, rows: [], config: CONFIG, previousRows: rows, extras: { previousDate: EARLIER, floor: { metrics: { named: 0.1 } }, floorRuns: ["2026-11-10", "2026-11-12"] } });
  assert.doesNotMatch(md, /Compared with the run of/);
  assert.doesNotMatch(md, /Changes are held to the noise floor/);
});

test("integration fix r2: a bad option from the command line prints one plain line, no stack trace", () => {
  for (const [argv, msg] of [[["run", "--engine", "chatgtp"], /^Unknown engine chatgtp: use chatgpt, claude, perplexity$/], [["plan", "--product", "rotaa"], /^No product matches --product rotaa: use .*rota/]]) {
    const r = spawnCli(...argv);
    assert.equal(r.status, 1);
    const lines = r.stderr.trim().split("\n");
    assert.equal(lines.length, 1, r.stderr);
    assert.match(lines[0], msg);
  }
});

test("integration fix r3: --summary takes no other option, and rebuilds every app of the run", async () => {
  for (const extra of [["--product", "rota"], ["--dry-run"], ["--engine", "claude"], ["--limit", "2"], ["--no-branded"]]) {
    await assert.rejects(() => run(["--summary", DATE, ...extra], { dir: tmp(), configDir: tmp() }), /--summary rebuilds the whole run's summary from its saved answers, so it takes no other option \(remove --/);
  }
  const dir = tmp();
  const configDir = tmp();
  const jobs = CONFIG.apps.find((a) => a.slug === "jobs");
  const rows = [...earlierRows(DATE, () => false), ...earlierRows(DATE, () => false).map((r) => ({ ...r, app: jobs.slug }))];
  writeRun(dir, DATE, rows);
  const r = await run(["--summary", DATE], { dir, configDir });
  assert.equal(r.code, 0);
  const md = fs.readFileSync(path.join(dir, `${DATE}.md`), "utf8");
  assert.match(md, /rota/i);
  assert.match(md, /jobs/i);
});
