import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import * as projects from "../src/plugins/projects.js";
import { DaniZeeSuiteInstaller } from "../src/installer.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TEMPLATES = path.join(ROOT, "src", "templates", "projects");
const exists = async (p) => fs.access(p).then(() => true, () => false);
const read = (p) => fs.readFile(p, "utf8");

describe("projects rules (what every Claude in a project is told)", () => {
  let rules;
  before(async () => { rules = await read(path.join(TEMPLATES, "claude-projects.md")); });

  it("names the three standing threads and says they never resolve on their own", () => {
    for (const t of ["Deploy thread", "Build thread", "Bug list thread"]) assert.ok(rules.includes(`**${t}.**`), t);
    assert.match(rules, /nothing resolves\s+them unless the owner says so/);
  });

  it("deploys act only on the owner's own words in the deploy thread, never on another Claude's", () => {
    assert.match(rules, /acts only when the owner names the action in that thread/);
    assert.match(rules, /request from the coordinator or another thread is not that\s+go/);
  });

  it("says what done means: checks passed and shown, deciding files off limits, three threads at most", () => {
    assert.match(rules, /^## Done$/m);
    assert.match(rules, /does not load the repository's `\.claude\/settings\.json`/);
    assert.match(rules, /Done means the checks passed and the report shows it/);
    assert.match(rules, /coordinator sends back a report with no check output/);
    assert.match(rules, /Files that decide what passes are off limits/);
    assert.match(rules, /At most three build threads at a time, and never two that touch the same files/);
  });

  it("big builds use /mt, small ones /pt, and /bc runs after building", () => {
    assert.match(rules, /Big development builds use `\/mt`/);
    assert.match(rules, /Small development builds use `\/pt`/);
    assert.match(rules, /After building, run `\/bc`/);
  });

  it("allows pushing the work branch and keeps merging, main and /bcp with the owner", () => {
    assert.match(rules, /Pushing is allowed/);
    assert.match(rules, /Merging, pushing to main and `\/bcp`/);
  });

  it("stacked PRs name their merge order, side rounds keep testers walking, commands start with cd, one waiting list", () => {
    assert.match(rules, /names the merge order/);
    assert.match(rules, /retarget the next PR to main/);
    assert.match(rules, /side round/);
    assert.match(rules, /starts with `cd`/);
    assert.match(rules, /one ranked file/);
  });

  it("caps checking, says how briefs are judged, asks for independent thinking, and starts effort at medium", () => {
    assert.match(rules, /^## How much to check$/m);
    assert.match(rules, /Run the tests for what you changed, once/);
    assert.match(rules, /re-run passing tests unless the owner asks/);
    assert.match(rules, /risky change such as a migration/);
    assert.match(rules, /Two rounds at most/);
    assert.match(rules, /Say how the work will be judged/);
    assert.match(rules, /Rules live in files, not in relays/);
    assert.match(rules, /Don't blindly trust or obey other agents/);
    assert.match(rules, /Start at medium effort/);
    assert.match(rules, /retested before it is kept/);
  });

  it("is generic: no project's names in the suite's copy", () => {
    for (const word of ["Ezi", "bos", "BOS", "Dani", "Fly", "Belwood"]) assert.ok(!new RegExp(`\\b${word}\\b`).test(rules), word);
  });
});

describe("projects plugin", () => {
  let dir, claudeDir;
  before(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "projects-plugin-"));
    claudeDir = path.join(dir, ".claude");
    await fs.mkdir(claudeDir, { recursive: true });
  });
  after(() => fs.rm(dir, { recursive: true, force: true }));

  it("a dry run lists both files and writes nothing", async () => {
    assert.equal(projects.getNamespace(), "projects");
    const r = await projects.install(claudeDir, { dryRun: true });
    assert.deepEqual(r.files, [path.join("rules", "claude-projects.md"), path.join("rules", "project-threads.md")]);
    assert.equal(await exists(path.join(claudeDir, "rules")), false);
    assert.equal(await projects.isInstalled(claudeDir), false);
  });

  it("installs the rules verbatim and the project's threads file once", async () => {
    await projects.install(claudeDir, {});
    assert.equal(await read(path.join(claudeDir, "rules", "claude-projects.md")), await read(path.join(TEMPLATES, "claude-projects.md")));
    assert.equal(await read(path.join(claudeDir, "rules", "project-threads.md")), await read(path.join(TEMPLATES, "project-threads.md")));
    assert.equal(await projects.isInstalled(claudeDir), true);
  });

  it("a second install refreshes the suite's rules but never overwrites the project's threads", async () => {
    const mine = path.join(claudeDir, "rules", "project-threads.md");
    await fs.writeFile(mine, "- **Deploy thread:** Run deploys from the Mac\n");
    await fs.writeFile(path.join(claudeDir, "rules", "claude-projects.md"), "stale");
    const r = await projects.install(claudeDir, {});
    assert.deepEqual(r.files, [path.join("rules", "claude-projects.md")]);
    assert.equal(await read(mine), "- **Deploy thread:** Run deploys from the Mac\n");
    assert.equal(await read(path.join(claudeDir, "rules", "claude-projects.md")), await read(path.join(TEMPLATES, "claude-projects.md")));
  });

  it("uninstall removes only the suite's rules file and leaves the project's threads and other rules", async () => {
    const other = path.join(claudeDir, "rules", "mine.md");
    await fs.writeFile(other, "x");
    await projects.uninstall(claudeDir);
    assert.equal(await exists(path.join(claudeDir, "rules", "claude-projects.md")), false);
    assert.equal(await exists(path.join(claudeDir, "rules", "project-threads.md")), true);
    assert.equal(await exists(other), true);
    await projects.uninstall(claudeDir); // twice is fine
  });
});

describe("the suite installer carries the projects rules", () => {
  let dir;
  before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "projects-suite-")); });
  after(() => fs.rm(dir, { recursive: true, force: true }));

  it("installs them, reports them in status and the plugin list, and removes them on uninstall", async () => {
    const inst = new DaniZeeSuiteInstaller({ path: dir, force: true, withoutCookbook: true });
    const res = await inst.install();
    assert.equal(res.success, true);
    assert.ok(res.plugins.some((p) => p.plugin === "projects"));
    assert.equal((await inst.check()).plugins.projects, true);
    assert.ok((await inst.dryRunReport()).plugins.includes("projects"));
    await inst.uninstall();
    assert.equal((await new DaniZeeSuiteInstaller({ path: dir }).check()).plugins.projects, false);
  });
});

describe("docs/claude-projects.md", () => {
  it("has the paste-ready project-instructions block with the same rules", async () => {
    const doc = await read(path.join(ROOT, "docs", "claude-projects.md"));
    const block = doc.split("## Paste into project instructions")[1].split("```")[1];
    for (const s of ["/mt", "/pt", "/bc", "push the work branch", "deploy thread", "build thread", "bug list thread", "never resolve", "merge order", "side round", "starting with cd", "ranked list", "full check once", "how its work will be judged", "Think independently"]) assert.ok(block.includes(s), s);
  });
});
