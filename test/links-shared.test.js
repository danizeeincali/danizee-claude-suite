import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { briefOf, findItems, initLibrary, isShared, markItem, mergeLibrary, readGoals, readItems, saveItem } from "../src/lib/links/library.js";
import { checkoutDir, libraryDir, readConfig, run, syncRepo } from "../src/lib/links/cli.js";
import { parseFirecrawl } from "../src/lib/links/parse.js";

const tmp = (p = "links-shared-") => fs.mkdtempSync(path.join(os.tmpdir(), p));
const shared = () => {
  const d = tmp();
  initLibrary(d, { shared: true });
  fs.writeFileSync(path.join(d, "goals.md"), "# Goals\n\n## product\n- onboarding: Faster first run\n\n## distribution\n- launch: Spring launch\n- brand/voice: Written under another heading but scoped\n");
  return d;
};
const entry = (n, extra = {}) => ({ url: `https://example.com/${n}`, source: "web", kind: "page", title: `Link ${n}`, text: `Text ${n}`, summary: `Summary ${n}`, ...extra });

test("a shared library is marked, and its goals are scoped by project heading", () => {
  const d = shared();
  assert.equal(isShared(d), true);
  assert.deepEqual(readGoals(d).map((g) => [g.id, g.project]), [["product/onboarding", "product"], ["distribution/launch", "distribution"], ["brand/voice", "brand"]]);
  const solo = tmp();
  initLibrary(solo);
  assert.equal(isShared(solo), false);
  assert.match(fs.readFileSync(path.join(d, "goals.md"), "utf8"), /## product/);
});

test("a link is tagged for the projects its goals belong to, and each project has its own stage", () => {
  const d = shared();
  const r = saveItem(d, entry(1, { goals: ["product/onboarding", "distribution/launch"] }), { now: "2026-12-01" });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(readItems(d)[0].projects, ["distribution", "product"]);
  markItem(d, "https://example.com/1", { stage: "acted", to: "PR #9", project: "distribution", now: "2026-12-03" });
  const it = readItems(d)[0];
  assert.deepEqual(it.stages, { distribution: { stage: "acted", went_to: "PR #9", on: "2026-12-03" } });
  assert.deepEqual(findItems(d, { project: "product", stage: "new" }).map((i) => i.url), ["https://example.com/1"], "still new for product");
  assert.deepEqual(findItems(d, { project: "distribution", stage: "new" }), []);
  assert.equal(findItems(d, { project: "distribution", stage: "acted" })[0].went_to, "PR #9");
  assert.throws(() => markItem(d, "https://example.com/1", { stage: "planned" }), /shared/);
  saveItem(d, entry(1, { goals: ["product/onboarding"], summary: "Again" }), { now: "2026-12-04" });
  const again = readItems(d)[0];
  assert.equal(again.stages.distribution.stage, "acted", "saving again keeps every project's stage");
  assert.deepEqual(again.projects, ["distribution", "product"], "and every project");
  assert.match(saveItem(d, entry(2)).problems.join(" "), /not for any project/);
});

test("the shared index has a section per project, grouped by that project's stages", () => {
  const d = shared();
  saveItem(d, entry(1, { goals: ["product/onboarding"] }), { now: "2026-12-01" });
  saveItem(d, entry(2, { projects: ["distribution"] }), { now: "2026-12-02" });
  markItem(d, "https://example.com/2", { stage: "planned", to: "Plan", project: "distribution" });
  const idx = fs.readFileSync(path.join(d, "index.md"), "utf8");
  assert.match(idx, /## distribution \(1 link, 0 new\)\n\n### New \(0\)[\s\S]*### Planned \(1\)\n\n- \[Link 2\]/);
  assert.match(idx, /## product \(1 link, 1 new\)\n\n### New \(1\)\n\n- \[Link 1\][^\n]*goals: product\/onboarding/);
});

test("merge brings a project's own library in without changing it, and keeps its stages, goals and why", () => {
  const d = shared();
  saveItem(d, entry(1, { goals: ["product/onboarding"], why: "Product reason" }), { now: "2026-12-01" });
  const old = tmp("links-old-");
  initLibrary(old);
  fs.writeFileSync(path.join(old, "goals.md"), "- reach: Reach more people\n");
  saveItem(old, entry(1, { goals: ["reach"], why: "Distribution reason", tags: ["growth"] }), { now: "2026-11-01" });
  saveItem(old, entry(3, { goals: ["reach"] }), { now: "2026-11-02" });
  markItem(old, "https://example.com/3", { stage: "acted", to: "PR #4", now: "2026-11-05" });
  const before = fs.readdirSync(path.join(old, "items")).map((f) => fs.readFileSync(path.join(old, "items", f), "utf8"));

  const dry = mergeLibrary(d, old, "Distribution", { dryRun: true });
  assert.deepEqual([dry.added.length, dry.updated.length, dry.goals_added], [1, 1, ["- reach: Reach more people"]]);
  assert.equal(readItems(d).length, 1, "a dry run writes nothing");

  const r = mergeLibrary(d, old, "distribution");
  assert.deepEqual([r.added.length, r.updated.length, r.stages.acted], [1, 1, 1]);
  assert.deepEqual(fs.readdirSync(path.join(old, "items")).map((f) => fs.readFileSync(path.join(old, "items", f), "utf8")), before, "the old library is untouched");
  const one = readItems(d).find((i) => i.url === "https://example.com/1");
  assert.deepEqual([one.projects, one.goals, one.tags, one.why, one.whyFor], [["distribution", "product"], ["product/onboarding", "distribution/reach"], ["growth"], "Product reason", { distribution: "Distribution reason" }]);
  const three = readItems(d).find((i) => i.url === "https://example.com/3");
  assert.deepEqual([three.projects, three.stages.distribution, three.goals], [["distribution"], { stage: "acted", went_to: "PR #4", on: "2026-11-05" }, ["distribution/reach"]]);
  assert.ok(readGoals(d).some((g) => g.id === "distribution/reach"));
  assert.equal(mergeLibrary(d, old, "distribution").goals_added.length, 0, "goals are added once");
  assert.throws(() => mergeLibrary(old, d, "x"), /not a shared library/);
});

test("brief lists each project's new links, newest first", () => {
  const d = shared();
  saveItem(d, entry(1, { goals: ["product/onboarding"] }), { now: "2026-12-01" });
  saveItem(d, entry(2, { goals: ["product/onboarding", "distribution/launch"] }), { now: "2026-12-05" });
  markItem(d, "https://example.com/2", { stage: "building", project: "distribution" });
  const b = briefOf(d);
  const product = b.find((p) => p.project === "product");
  assert.deepEqual(product.new.map((i) => i.url), ["https://example.com/2", "https://example.com/1"]);
  assert.deepEqual(b.find((p) => p.project === "distribution").counts.building, 1);
  assert.deepEqual(briefOf(d, { project: "product", since: "2026-12-03" })[0].new.map((i) => i.url), ["https://example.com/2"]);
});

test("Firecrawl's answer for an X post and for a page both parse", () => {
  const x = parseFirecrawl("# jack\n\n## 1\n\n- **id**: 20\n- **username**: jack\n- **text**: just setting up\nmy twttr https://t.co/a\n- **name**: jack\n- **created_at**: 2006-03-21T20:50:14.000Z\n");
  assert.deepEqual([x.handle, x.posted, x.text, x.links], ["jack", "2006-03-21", "just setting up\nmy twttr https://t.co/a", ["https://t.co/a"]]);
  const page = parseFirecrawl(JSON.stringify({ markdown: "# A title\n\nSome article text that is long enough." }));
  assert.match(page.text, /Some article text/);
});

test("the settings point every verb at the shared repo's checkout and name the project", async () => {
  const proj = tmp("links-proj-");
  fs.mkdirSync(path.join(proj, ".claude"));
  fs.writeFileSync(path.join(proj, ".claude", "links.json"), JSON.stringify({ repo: "me/link-library", checkout: "../lib", project: "Product" }));
  const cfg = readConfig({}, proj);
  assert.deepEqual([cfg.repo, cfg.project], ["me/link-library", "Product"]);
  assert.equal(checkoutDir(cfg, { cwd: proj }), path.resolve(proj, "../lib"));
  assert.equal(checkoutDir({ repo: "me/link-library" }, { cwd: proj, home: "/h", existsFn: (p) => p === "/h/code/link-library/.git" }), "/h/code/link-library");
  assert.equal(checkoutDir({ repo: "me/link-library" }, { cwd: proj, home: "/h", existsFn: () => false }), "/h/.cache/claude-links/link-library");
  assert.equal(libraryDir({}, {}, () => true, { repo: "me/link-library", checkout: "/x" }), "/x");
  assert.equal(libraryDir({ dir: "/d" }, {}, () => true, { repo: "me/link-library" }), "/d", "--dir still wins");
  fs.writeFileSync(path.join(proj, ".claude", "links.json"), JSON.stringify({ repo: "not a repo" }));
  assert.throws(() => readConfig({}, proj), /owner\/name/);

  const d = shared();
  const env = { LINKS_PROJECT: "product" };
  const f = path.join(tmp(), "e.json");
  fs.writeFileSync(f, JSON.stringify(entry(7)));
  await run(["add", "--file", f, "--dir", d], { env });
  assert.deepEqual(readItems(d)[0].projects, ["product"], "add tags the link for this project");
  await run(["mark", "https://example.com/7", "--stage", "planned", "--dir", d], { env });
  assert.equal(readItems(d)[0].stages.product.stage, "planned");
  const listed = await run(["list", "--stage", "planned", "--dir", d], { env });
  assert.deepEqual([listed.project, listed.count], ["product", 1]);
  assert.equal((await run(["where", "--dir", d], { env })).shared, true);
});

test("sync clones, commits, pulls and pushes; a refused push goes to a side branch", () => {
  const root = tmp("links-git-");
  const g = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: "pipe" });
  const bare = path.join(root, "remote.git");
  g(root, "init", "--bare", "-b", "main", bare);
  const seed = path.join(root, "seed");
  g(root, "clone", bare, seed);
  for (const [k, v] of [["user.email", "t@example.com"], ["user.name", "t"]]) g(seed, "config", k, v);
  initLibrary(seed, { shared: true });
  g(seed, "add", "-A");
  g(seed, "commit", "-m", "init");
  g(seed, "push", "origin", "HEAD:main");
  const work = path.join(root, "work");
  g(root, "clone", bare, work);
  for (const [k, v] of [["user.email", "t@example.com"], ["user.name", "t"]]) g(work, "config", k, v);
  fs.writeFileSync(path.join(work, "goals.md"), "## product\n- a: b\n");
  saveItem(work, entry(1, { goals: ["product/a"] }));
  const r = syncRepo({ repo: "me/lib" }, work, { project: "product" });
  assert.deepEqual([r.committed, r.pulled, r.pushed], [true, true, "main"]);
  assert.match(g(bare, "log", "--oneline", "main"), /links: update \(product\)/);

  const calls = [];
  const fake = (cwd, args) => {
    calls.push(args.join(" "));
    if (args[0] === "diff") return { ok: false, out: "" };
    if (args[0] === "push" && args[2] === "HEAD:main") return { ok: false, out: "denied" };
    return { ok: true, out: "" };
  };
  const side = syncRepo({ repo: "me/lib" }, work, { project: "product", gitFn: fake, now: new Date("2026-12-18T22:00:00Z") });
  assert.equal(side.pushed, "links/product-202612182200");
  assert.match(side.next, /pull request/);
  assert.throws(() => syncRepo({}, work, {}), /repo/);
});
