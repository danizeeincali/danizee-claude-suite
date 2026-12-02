// The generic /w-aeo helper: the per-repo config, the cli verbs, the plugin and update. No AI or network calls:
// fetch is replaced for the whole file and fails the test if anything reaches it, and every run passes a fake `ask`.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseConfig, configTemplate, siteHost, slugify } from "../src/lib/aeo/config.js";
import { cli } from "../src/lib/aeo/cli.js";
import { lintApp } from "../src/lib/aeo/track.js";
import * as aeoPlugin from "../src/plugins/aeo.js";
import dotShortcuts from "../src/plugins/dot-shortcuts.js";
import { DaniZeeSuiteInstaller } from "../src/installer.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FIXTURE = path.join(ROOT, "test", "fixtures", "aeo", "readiness");
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "aeo-cfg-")); made.push(d); return d; };

let realFetch;
let fetched = 0;
before(() => {
  realFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetched++; throw new Error("no network in tests"); };
});
after(() => {
  globalThis.fetch = realFetch;
  for (const d of made) fs.rmSync(d, { recursive: true, force: true });
  assert.equal(fetched, 0, "a test reached fetch");
});

const ACME = {
  site: "https://www.acme.example/",
  brand: "Acme",
  aliases: ["Acme App"],
  confusables: ["Acme Anvils"],
  rivals: ["Rotastar", "ShiftPal"],
  rivalDomains: { ShiftPal: ["shiftpal.io"] },
  prompts: [
    { id: "q1", tag: "category", words: "category", pair: "best", text: "What is the best staff rota app for a small cafe?" },
    { id: "q2", tag: "category", words: "buyer", pair: "best", text: "Which app should a small cafe use to plan the staff rota?" },
    { id: "q3", tag: "versus", words: "buyer", text: "Should I pick Rotastar or ShiftPal for a cafe with six staff?" },
  ],
  branded: [{ id: "b1", tag: "branded", text: "How much does Acme cost per month?" }],
};

function io() {
  const out = [];
  const err = [];
  return { out, err, deps: { log: (s) => out.push(s), err: (s) => err.push(s), out: (s) => out.push(s) } };
}

function project(config = ACME) {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, "aeo"));
  const file = path.join(dir, "aeo", "config.json");
  fs.writeFileSync(file, JSON.stringify(config, null, 2));
  return { dir, file };
}

// ---------- config ----------

test("one brand: a single product named after the brand, our names from brand and aliases, our site from site", () => {
  const c = normaliseConfig(ACME);
  assert.deepEqual(c.problems, []);
  assert.equal(c.site, "acme.example");
  assert.deepEqual(c.ourDomains, ["acme.example"]);
  assert.equal(c.apps.length, 1);
  const [a] = c.apps;
  assert.equal(a.slug, "acme");
  assert.deepEqual(a.ours, ["Acme", "Acme App"]);
  assert.deepEqual(a.competitors, ["Rotastar", "ShiftPal"]);
  assert.deepEqual(a.competitorDomains, { ShiftPal: ["shiftpal.io"] });
  assert.deepEqual(a.confusables, ["Acme Anvils"]);
  assert.equal(a.branded.length, 1);
});

test("several products under one site keep their own slugs, rivals and prompts", () => {
  const c = normaliseConfig({ site: "acme.example", ourDomains: ["acme-cdn.example"], products: [{ ...ACME, slug: "Rota" }, { ...ACME, brand: "Acme Invoice", rivals: ["Billo"] }] });
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.apps.map((a) => a.slug), ["rota", "acme-invoice"]);
  assert.deepEqual(c.apps[1].competitors, ["Billo"]);
  assert.deepEqual(c.ourDomains, ["acme-cdn.example", "acme.example"]);
});

test("the tracker's own field names (apps, ours, competitors) are read as they are", () => {
  const c = normaliseConfig({ ourDomains: ["acme.example"], apps: [{ slug: "x", ours: ["Acme"], competitors: ["Rotastar"], prompts: ACME.prompts }] });
  assert.deepEqual(c.problems, []);
  assert.deepEqual(c.apps[0].ours, ["Acme"]);
});

test("every missing piece is a problem with a fix, and nothing throws", () => {
  const where = (c) => c.problems.map((p) => `${p.where} ${p.problem}`);
  assert.match(where(normaliseConfig({}))[0], /site is missing/);
  const c = normaliseConfig({ site: "acme.example" });
  assert.ok(where(c).includes("config has no brand"));
  assert.ok(where(c).includes("config has no rivals"));
  assert.ok(where(c).includes("config has no prompts"));
  for (const p of c.problems) assert.ok(p.fix);
  assert.ok(where(normaliseConfig({ ...ACME, rivals: ["Acme App"] })).some((w) => /Acme App is both ours and a rival/.test(w)));
  assert.ok(where(normaliseConfig({ site: "acme.example", products: [ACME, ACME] })).some((w) => /share this slug/.test(w)));
  for (const bad of [null, 3, "x", [], { products: [null, 4] }, { products: "no" }]) assert.doesNotThrow(() => normaliseConfig(bad));
  assert.equal(normaliseConfig(null).problems.length, 1);
});

test("siteHost and slugify", () => {
  assert.equal(siteHost("Acme.Example"), "acme.example");
  assert.equal(siteHost("https://www.acme.example/pricing?x=1"), "acme.example");
  for (const bad of ["", "not a host", "localhost", 5, null, "http://"]) assert.equal(siteHost(bad), "");
  assert.equal(slugify("Acme Rota & Shifts"), "acme-rota-shifts");
  assert.equal(slugify(""), "product");
});

test("the init template: its placeholders are flagged, and once filled in it has no prompt problems", () => {
  const tpl = configTemplate({ brand: "Acme", site: "acme.example" });
  const [app] = normaliseConfig(tpl).apps;
  const problems = lintApp(app);
  assert.ok(problems.some((p) => /still has a placeholder/.test(p.problem)));
  const filled = JSON.parse(JSON.stringify(tpl).replace(/<[^<>]+>/g, "plan staff shifts"));
  assert.deepEqual(lintApp(normaliseConfig(filled).apps[0]), []);
  // The template never names the brand in a discovery question, and its branded question does.
  assert.ok(tpl.prompts.every((p) => !/Acme/.test(p.text)));
  assert.match(tpl.branded[0].text, /Acme/);
});

// ---------- cli ----------

test("init writes the config and .gitignore once and never overwrites the project's edits", async () => {
  const dir = tmp();
  const config = path.join(dir, "aeo", "config.json");
  const a = io();
  assert.equal(await cli(["init", "--brand", "Acme", "--site", "acme.example", "--config", config], a.deps), 0);
  const seeded = JSON.parse(fs.readFileSync(config, "utf8"));
  assert.equal(seeded.brand, "Acme");
  assert.equal(seeded.site, "acme.example");
  assert.match(fs.readFileSync(path.join(dir, "aeo", ".gitignore"), "utf8"), /^\.env$/m);
  fs.writeFileSync(config, JSON.stringify(ACME));
  const b = io();
  assert.equal(await cli(["init", "--brand", "Other", "--config", config], b.deps), 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(config, "utf8")), ACME);
  assert.match(b.out.join("\n"), /already exists, so it was left as it is/);
  const bad = io();
  assert.equal(await cli(["init", "--site", "not a site", "--config", path.join(tmp(), "c.json")], bad.deps), 1);
});

test("check passes a good config, and fails with a line per problem on a discovery question that names the brand", async () => {
  const { file } = project();
  const ok = io();
  assert.equal(await cli(["check", "--config", file], ok.deps), 0, ok.err.join("\n"));
  assert.match(ok.out.join("\n"), /^acme: 3 questions, 1 branded\./m);
  assert.match(ok.out.join("\n"), /No problems found\./);
  const { file: bad } = project({ ...ACME, prompts: [...ACME.prompts, { id: "q9", tag: "category", words: "buyer", text: "Is Acme App any good for a cafe rota?" }] });
  const r = io();
  assert.equal(await cli(["check", "--config", bad], r.deps), 1);
  assert.match(r.out.join("\n"), /acme q9: discovery prompt names us/);
  const { file: broken } = project({ site: "acme.example", brand: "Acme" });
  const r2 = io();
  assert.equal(await cli(["check", "--config", broken], r2.deps), 1);
  assert.match(r2.out.join("\n"), /config has no rivals/);
});

test("a run refuses a config with problems, and with no key asks nothing and writes nothing", async () => {
  const { file: broken, dir: d1 } = project({ site: "acme.example", brand: "Acme", prompts: ACME.prompts });
  const r = io();
  assert.equal(await cli(["run", "--config", broken], { ...r.deps, env: {}, ask: async () => assert.fail("asked") }), 1);
  assert.match(r.err.join("\n"), /nothing was asked/);
  assert.equal(fs.existsSync(path.join(d1, "aeo", "runs")), false);
  const { file, dir } = project();
  const k = io();
  assert.equal(await cli(["run", "--config", file], { ...k.deps, env: {} }), 1);
  assert.match(k.err.join("\n"), /No engine has a key, so nothing was asked/);
  assert.equal(fs.existsSync(path.join(dir, "aeo", "runs")), false);
  const missing = io();
  assert.equal(await cli(["plan", "--config", path.join(tmp(), "aeo", "config.json")], missing.deps), 1);
  assert.match(missing.err.join("\n"), /There is no AEO config .* run `node \.claude\/helpers\/aeo\/cli\.js init/);
});

test("a full run on one brand: scored against each rival, branded kept apart, a failed engine is missing, fixes cite facts", async () => {
  const { file, dir } = project();
  const asked = [];
  const ask = async (engine, text) => {
    asked.push([engine, text]);
    if (engine === "perplexity") throw new Error("401 bad key");
    if (/Acme/.test(text)) return { model: "fake", text: "Acme is a rota app for small teams and costs a few dollars a month for the whole team.", sources: [{ url: "https://acme.example/pricing" }] };
    // Acme Anvils is a same-name product: that sentence never counts as us.
    return {
      model: "fake",
      text: `Rotastar is the usual pick for a cafe, and ShiftPal is cheaper.${engine === "claude" ? " Acme is simpler still." : ""} Acme Anvils are not software at all.`,
      sources: [{ url: "https://www.g2.com/compare/rotastar-vs-shiftpal" }, { url: "https://shiftpal.io/pricing" }],
    };
  };
  const r = io();
  const code = await cli(["run", "--config", file], { ...r.deps, env: { OPENAI_API_KEY: "x", ANTHROPIC_API_KEY: "x", PERPLEXITY_API_KEY: "x" }, ask, now: () => new Date("2026-12-01T09:00:00Z") });
  assert.equal(code, 1, "every perplexity question failed, so the run says so");
  assert.match(r.err.join("\n"), /Every question failed for perplexity .* missing, not zero/);
  assert.equal(asked.length, (3 + 1) * 3);
  const rows = fs.readFileSync(path.join(dir, "aeo", "runs", "2026-12-01.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const chat = rows.filter((x) => x.engine === "chatgpt" && !x.branded);
  assert.ok(chat.every((x) => x.named === false && x.position === null), "the Acme Anvils sentence is not us");
  const claude = rows.find((x) => x.engine === "claude" && x.promptId === "q1");
  assert.deepEqual(claude.order, ["Rotastar", "ShiftPal", "Acme"]);
  assert.equal(claude.position, 3);
  const pplx = rows.filter((x) => x.engine === "perplexity");
  assert.ok(pplx.every((x) => x.error && x.measured === false));
  const md = fs.readFileSync(path.join(dir, "aeo", "runs", "2026-12-01.md"), "utf8");
  assert.match(md, /\| Product \| Engine \| Asked \| Failed \| Named us \| Cited our site \| Named first \| Share of voice \| Not measured \|/);
  assert.match(md, /\| acme \| claude \| 3 \| 0 \| 3 \| 0 \| 0 \| 33% \| 0 \|/);
  assert.match(md, /\| acme \| perplexity \| 3 \| 3 \| – \| – \| – \| – \| 3 \|/);
  assert.match(md, /Branded accuracy questions \(those that name us\): 3 asked, 2 answered, kept out of every number above\./);
  assert.match(md, /Only one run so far/);
  assert.match(md, /## acme: competitor gap/);
  assert.doesNotMatch(md, /ezi/i);
});

test("a second week compares with the first, and a change inside the noise floor is not called real", async () => {
  const { file, dir } = project();
  const keys = { OPENAI_API_KEY: "x" };
  const week = (named) => async (engine, text) => ({ model: "fake", text: `Rotastar is the usual pick and ShiftPal is cheaper for a small team.${named(text) ? " Acme is simpler." : ""}`, sources: [] });
  await cli(["run", "--no-branded", "--config", file], { ...io().deps, env: keys, ask: week(() => false), now: () => new Date("2026-11-24T09:00:00Z") });
  await cli(["run", "--no-branded", "--config", file], { ...io().deps, env: keys, ask: week((t) => t === ACME.prompts[0].text), now: () => new Date("2026-12-01T09:00:00Z") });
  const md = fs.readFileSync(path.join(dir, "aeo", "runs", "2026-12-01.md"), "utf8");
  assert.match(md, /## Since last run/);
  assert.match(md, /Compared with the run of 2026-11-24\./);
  // 3 questions are too few to call a change: it is never reported as a real gain.
  assert.doesNotMatch(md, /\breal (gain|rise)\b/i);
});

test("summary rebuilds a saved run and asks nothing; plan lists discovery and branded questions apart", async () => {
  const { file, dir } = project();
  const keys = { OPENAI_API_KEY: "x" };
  await cli(["run", "--config", file], { ...io().deps, env: keys, ask: async () => ({ model: "fake", text: "Rotastar is the usual pick and ShiftPal is cheaper for a small team.", sources: [] }), now: () => new Date("2026-12-01T09:00:00Z") });
  fs.rmSync(path.join(dir, "aeo", "runs", "2026-12-01.md"));
  const s = io();
  assert.equal(await cli(["summary", "2026-12-01", "--config", file], { ...s.deps, env: {}, ask: async () => assert.fail("asked") }), 0);
  assert.ok(fs.existsSync(path.join(dir, "aeo", "runs", "2026-12-01.md")));
  const bad = io();
  assert.equal(await cli(["summary", "--config", file], bad.deps), 1);
  const p = io();
  assert.equal(await cli(["plan", "--config", file], { ...p.deps, env: keys }), 0);
  const out = p.out.join("\n");
  assert.match(out, /^acme: 3 prompts, 1 branded$/m);
  assert.match(out, /^b1 {2}branded\/– {2}How much does Acme cost per month\? {2}\(branded: kept out of the scores\)$/m);
  assert.match(out, /Engines with a key: chatgpt\. 4 questions would be asked\./);
});

test("readiness defaults to the config's site and reads a fixture; unknown verbs and options are one plain line", async () => {
  const { file } = project({ ...ACME, site: "example-shop.test" });
  const r = io();
  assert.equal(await cli(["readiness", "--fixture", FIXTURE, "--config", file], r.deps), 0, r.err.join("\n"));
  assert.match(r.out.join(""), /# Site readiness for AI crawlers: example-shop\.test/);
  for (const argv of [["nope"], ["readiness", "--fixtures", FIXTURE], ["run", "--dry-run", "--config", file], ["check", "--summary", "2026-12-01", "--config", file]]) {
    const e = io();
    assert.equal(await cli(argv, { ...e.deps, env: {} }), 1, argv.join(" "));
    assert.equal(e.err.length, 1, e.err.join("\n"));
  }
  const h = io();
  assert.equal(await cli(["help"], h.deps), 0);
  assert.match(h.out.join(""), /readiness/);
});

// ---------- plugin, command, update ----------

test("the plugin installs the helper verbatim, and uninstall leaves the project's aeo/ alone", async () => {
  const dir = tmp();
  const claudeDir = path.join(dir, ".claude");
  const r = await aeoPlugin.install(claudeDir);
  for (const f of ["cli.js", "track.js", "config.js", "readiness.js", "NOTICE.md", "package.json", "examples/baseline.example.json"]) {
    assert.ok(r.files.includes(path.join("helpers", "aeo", f)), f);
  }
  assert.equal(await aeoPlugin.isInstalled(claudeDir), true);
  assert.match(fs.readFileSync(path.join(claudeDir, "helpers", "aeo", "NOTICE.md"), "utf8"), /openaeo[\s\S]*MIT License/);
  fs.mkdirSync(path.join(dir, "aeo"));
  fs.writeFileSync(path.join(dir, "aeo", "config.json"), "{}");
  await aeoPlugin.uninstall(claudeDir);
  assert.equal(await aeoPlugin.isInstalled(claudeDir), false);
  assert.equal(fs.readFileSync(path.join(dir, "aeo", "config.json"), "utf8"), "{}");
});

test("the installed helper is product-agnostic: no ezi-design names, paths or keys", () => {
  const lib = path.join(ROOT, "src", "lib", "aeo");
  for (const f of fs.readdirSync(lib, { recursive: true })) {
    const p = path.join(lib, f);
    if (!fs.statSync(p).isFile() || f === "NOTICE.md") continue;
    // The one line naming where it was ported from is attribution, kept on purpose.
    const text = fs.readFileSync(p, "utf8").split("\n").filter((l) => !/Ported from the ezi-design AEO tracker/.test(l)).join("\n");
    assert.doesNotMatch(text, /ezi|EZI_|marketing\/|rota\.|jam\b/i, f);
  }
});

test("/w-aeo and /aeo are commands, and the alias hands off to /w-aeo", () => {
  const sc = dotShortcuts.getCommands();
  assert.ok(sc["w-aeo"] && sc.aeo);
  const body = sc["w-aeo"].content;
  for (const needle of ["cli.js init", "cli.js check", "cli.js readiness", "cli.js run", "cli.js summary", "never name the brand", "missing, not zero", "within noise"]) assert.ok(body.includes(needle), needle);
  assert.match(sc.aeo.content, /\.shortcuts:w-aeo/);
  for (const n of ["w-aeo", "aeo"]) assert.equal(fs.readFileSync(path.join(ROOT, ".claude", "commands", ".shortcuts", `${n}.md`), "utf8"), sc[n].content, n);
  for (const f of ["README.md", "WORKFLOW-SHORTCUTS.md", "CHANGELOG.md"]) assert.ok(fs.readFileSync(path.join(ROOT, f), "utf8").includes("/w-aeo"), f);
});

test("init installs the helper, and update leaves the project's aeo/config.json as it is", async () => {
  const dir = tmp();
  const home = tmp();
  await new DaniZeeSuiteInstaller({ path: dir, homeDir: home }).install();
  assert.ok(fs.existsSync(path.join(dir, ".claude", "helpers", "aeo", "cli.js")));
  assert.equal(fs.existsSync(path.join(dir, "aeo")), false, "the suite never seeds aeo/ on its own");
  fs.mkdirSync(path.join(dir, "aeo"));
  const mine = JSON.stringify(ACME);
  fs.writeFileSync(path.join(dir, "aeo", "config.json"), mine);
  await new DaniZeeSuiteInstaller({ path: dir, homeDir: home, force: true }).install();
  assert.equal(fs.readFileSync(path.join(dir, "aeo", "config.json"), "utf8"), mine);
  assert.ok(fs.existsSync(path.join(dir, ".claude", "commands", ".shortcuts", "w-aeo.md")));
});
