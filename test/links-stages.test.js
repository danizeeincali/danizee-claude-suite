import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backfill, findItems, foldActed, markItem, readItems, rebuildIndex, saveItem, stageOf } from "../src/lib/links/library.js";
import { run } from "../src/lib/links/cli.js";

const lib = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "links-"));
  fs.writeFileSync(path.join(d, "goals.md"), "- investors: raise money\n");
  return d;
};
const entry = (n, extra = {}) => ({ url: `https://example.com/${n}`, source: "web", kind: "page", title: `Link ${n}`, text: `Text ${n}`, summary: `Summary ${n}`, goals: ["investors"], ...extra });

test("a saved link starts as new and keeps its stage when saved again", () => {
  const d = lib();
  saveItem(d, entry(1), { now: "2026-12-01" });
  assert.equal(readItems(d)[0].stage, "new");
  markItem(d, "https://example.com/1", { stage: "planned", to: "Plan doc", now: "2026-12-02" });
  saveItem(d, entry(1, { summary: "Updated" }), { now: "2026-12-03" });
  const it = readItems(d)[0];
  assert.equal(it.stage, "planned");
  assert.equal(it.went_to, "Plan doc");
  assert.equal(it.summary, "Updated");
});

test("mark changes only the header, by url, file or part of the file name", () => {
  const d = lib();
  const { file } = saveItem(d, entry(2), { now: "2026-12-01" });
  const before = fs.readFileSync(path.join(d, file), "utf8").split("\n---\n")[1];
  const r = markItem(d, path.basename(file).slice(0, 18), { stage: "acted on", to: "bos PR #1", now: "2026-12-05" });
  assert.equal(r.stage, "acted");
  assert.equal(r.was, "new");
  const text = fs.readFileSync(path.join(d, file), "utf8");
  assert.equal(text.split("\n---\n")[1], before);
  assert.match(text, /stage: "acted"\nwent_to: "bos PR #1"\nstage_on: "2026-12-05"\ntitle:/);
  markItem(d, file, { stage: "set aside" });
  const it = readItems(d)[0];
  assert.equal(it.stage, "set-aside");
  assert.equal(it.went_to, "bos PR #1");
  assert.throws(() => markItem(d, file, { stage: "done" }), /Stage must be one of/);
  assert.throws(() => markItem(d, "nothing-like-this", { stage: "new" }), /No link matches/);
});

test("the index groups links by stage, new first, and counts each", () => {
  const d = lib();
  saveItem(d, entry(3), { now: "2026-12-01" });
  saveItem(d, entry(4), { now: "2026-12-02" });
  markItem(d, "https://example.com/4", { stage: "building", to: "thread X" });
  fs.mkdirSync(path.join(d, "acted"));
  fs.writeFileSync(path.join(d, "acted", "old.md"), '---\nurl: "https://example.com/old"\nsource: "web"\ntitle: "Old"\nsaved: "2026-11-30"\n---\n\n# Old\n');
  rebuildIndex(d);
  const idx = fs.readFileSync(path.join(d, "index.md"), "utf8");
  assert.match(idx, /3 links: 1 new, 0 planned, 1 building, 1 acted on, 0 set aside\./);
  assert.ok(idx.indexOf("## New (1)") < idx.indexOf("## Building (1)"));
  assert.ok(idx.indexOf("## Building (1)") < idx.indexOf("## Acted on (1)"));
  assert.match(idx, /went to: thread X/);
  assert.match(idx, /\(acted\/old\.md\)/);
  assert.deepEqual(findItems(d, { stage: "new" }).map((i) => i.url), ["https://example.com/3"]);
});

test("the cli marks and lists by stage", async () => {
  const d = lib();
  saveItem(d, entry(5), { now: "2026-12-01" });
  const r = await run(["mark", "https://example.com/5", "--stage", "planned", "--to", "Plan", "--dir", d]);
  assert.equal(r.stage, "planned");
  const l = await run(["list", "--stage", "planned", "--dir", d]);
  assert.equal(l.count, 1);
  await assert.rejects(run(["mark", "https://example.com/5", "--dir", d]), /needs --stage/);
  assert.equal(stageOf("Acted on"), "acted");
});

const oldActed = (d, name, url, extra = "") => {
  fs.mkdirSync(path.join(d, "acted"), { recursive: true });
  fs.writeFileSync(path.join(d, "acted", name), `---\nurl: ${JSON.stringify(url)}\nsource: "web"\nstatus: "read"\n${extra}title: "Old ${name}"\nsaved: "2026-11-30"\n---\n\n# Old\n\n## Summary\n\nKept as it was.\n`);
};

test("fold moves acted/ into items/ as acted, keeps the body, and never overwrites", () => {
  const d = lib();
  saveItem(d, entry(6), { now: "2026-12-01" });
  oldActed(d, "a.md", "https://example.com/a");
  oldActed(d, "b.md", "https://example.com/b", 'stage: "set-aside"\nwent_to: "parked"\n');
  oldActed(d, "dup.md", "https://example.com/6");
  const r = foldActed(d, { now: "2026-12-15" });
  assert.deepEqual(r.moved, [path.join("items", "a.md"), path.join("items", "b.md")]);
  assert.equal(r.skipped.length, 1);
  assert.match(r.skipped[0].problem, /already in items/);
  const a = fs.readFileSync(path.join(d, "items", "a.md"), "utf8");
  assert.match(a, /stage: "acted"\nstage_on: "2026-12-15"\ntitle: "Old a\.md"/);
  assert.match(a, /## Summary\n\nKept as it was\./);
  const byUrl = Object.fromEntries(readItems(d).map((i) => [i.url, i]));
  assert.equal(byUrl["https://example.com/a"].stage, "acted");
  assert.equal(byUrl["https://example.com/b"].stage, "set-aside", "a stage the file already had is kept");
  assert.ok(fs.existsSync(path.join(d, "acted", "dup.md")), "a clash stays where it was");
  fs.rmSync(path.join(d, "acted", "dup.md"));
  assert.deepEqual(foldActed(d).moved, []);
  assert.ok(!fs.existsSync(path.join(d, "acted")), "the emptied folder is removed");
  assert.deepEqual(foldActed(d), { moved: [], skipped: [] }, "running again does nothing");
});

test("backfill folds acted/ and applies a list of marks, reporting the ones that miss", async () => {
  const d = lib();
  saveItem(d, entry(7), { now: "2026-12-01" });
  saveItem(d, entry(8), { now: "2026-12-02" });
  oldActed(d, "c.md", "https://example.com/c");
  const marks = path.join(d, "marks.json");
  fs.writeFileSync(marks, JSON.stringify([{ link: "https://example.com/7", stage: "acted", to: "PR #9" }, { link: "https://example.com/8", stage: "planned", to: "Plan doc" }, { link: "nope-nothing", stage: "acted" }]));
  const r = await run(["backfill", "--file", marks, "--dir", d]);
  assert.deepEqual(r.folded, [path.join("items", "c.md")]);
  assert.equal(r.marked.length, 2);
  assert.equal(r.problems.length, 1);
  assert.deepEqual(r.counts, { new: 0, planned: 1, building: 0, acted: 2, "set-aside": 0 });
  const idx = fs.readFileSync(path.join(d, "index.md"), "utf8");
  assert.match(idx, /## Acted on \(2\)/);
  assert.match(idx, /went to: PR #9/);
  assert.deepEqual(backfill(d).folded, [], "with no marks and no acted/ it only rebuilds");
});
