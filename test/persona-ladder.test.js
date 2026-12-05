// The ladder in persona testing: rungs a walk starts on, butler-blind walks, the rung a walker reached and the move it
// was (up, stay, down, churn), and reports brought in from outside the connector (a tester that files GitHub issues).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fc from "fast-check";
import { EXAMPLE_PROJECT, checkProject, withDefaults } from "../src/lib/persona/project.js";
import { planRound, checkCoverage, recordRound } from "../src/lib/persona/plan.js";
import { renderBrief, renderGuide } from "../src/lib/persona/brief.js";
import { parseReport, submissionProblems, REPORT_TEMPLATE } from "../src/lib/persona/report-shape.js";
import { collect, ladderMove, MOVE_VALUE } from "../src/lib/persona/read.js";
import { run } from "../src/lib/persona/cli.js";

const copy = (o) => JSON.parse(JSON.stringify(o));
const roots = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "persona-ladder-"));
  roots.push(d);
  return d;
};
after(() => roots.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const RUNGS = [
  { id: 0, name: "Found us" },
  { id: 1, name: "In the app" },
  { id: 2, name: "Hand-off", place: false },
  { id: 3, name: "Same job, bigger" },
];
function ladderProject({ mode = "butler-blind" } = {}) {
  const p = copy(EXAMPLE_PROJECT);
  p.ladder = { rungs: copy(RUNGS) };
  p.doors[0].rung = 1;
  p.doors[1].rung = 3;
  if (mode) p.defaults.mode = mode;
  return p;
}
const paths = (p) => checkProject(p).problems.map((x) => x.path);

test("a project with a ladder, door rungs and a butler-blind mode is valid", () => {
  assert.deepEqual(checkProject(ladderProject()).problems, []);
  const full = withDefaults(ladderProject());
  assert.deepEqual(full.ladder.rungs.map((r) => [r.id, r.place]), [[0, true], [1, true], [2, false], [3, true]]);
  assert.equal(full.doors[0].rung, 1);
  assert.equal(full.doors[2].rung, null);
  assert.equal(full.defaults.mode, "butler-blind");
});

test("a project without a ladder reads as before: no ladder, tasks mode", () => {
  const full = withDefaults(EXAMPLE_PROJECT);
  assert.equal(full.ladder, null);
  assert.equal(full.defaults.mode, "tasks");
});

test("the ladder is checked: rung ids, names, places and door rungs", () => {
  const noLadder = copy(EXAMPLE_PROJECT);
  noLadder.doors[0].rung = 1;
  assert.ok(paths(noLadder).includes("doors[0].rung"), "a door rung needs a ladder");

  const handoff = ladderProject();
  handoff.doors[0].rung = 2;
  assert.ok(paths(handoff).includes("doors[0].rung"), "nobody starts on a rung that is not a place");

  const off = ladderProject();
  off.doors[0].rung = 9;
  assert.ok(paths(off).includes("doors[0].rung"));

  const twice = ladderProject();
  twice.ladder.rungs[1].id = 0;
  assert.ok(paths(twice).includes("ladder.rungs[1].id"));

  const negative = ladderProject();
  negative.ladder.rungs[0].id = -1;
  assert.ok(paths(negative).includes("ladder.rungs[0].id"));

  const unnamed = ladderProject();
  unnamed.ladder.rungs[0].name = "";
  assert.ok(paths(unnamed).includes("ladder.rungs[0].name"));

  const place = ladderProject();
  place.ladder.rungs[0].place = "yes";
  assert.ok(paths(place).includes("ladder.rungs[0].place"));

  const extra = ladderProject();
  extra.ladder.steps = [];
  assert.ok(paths(extra).includes("ladder.steps"));

  const empty = ladderProject();
  empty.ladder.rungs = [];
  for (const d of empty.doors) delete d.rung;
  assert.ok(paths(empty).includes("ladder.rungs"));

  const mode = ladderProject({ mode: "lazy" });
  assert.ok(paths(mode).includes("defaults.mode"));
});

test("a standard plan is unchanged: walks carry no mode and no rung", () => {
  const plan = planRound(EXAMPLE_PROJECT, { round: 1, walks: 6 });
  for (const w of plan.walks) assert.deepEqual(Object.keys(w), ["id", "persona", "door", "jobs", "width"]);
});

test("a butler-blind plan gives each walk one job, its mode, and the rung its door starts on", () => {
  const p = ladderProject();
  const plan = planRound(p, { round: 1, walks: 9 });
  assert.deepEqual(checkCoverage(plan, withDefaults(p)), []);
  for (const w of plan.walks) {
    assert.equal(w.mode, "butler-blind");
    assert.ok(w.jobs.length <= 1, w.id);
    const door = p.doors.find((d) => d.id === w.door);
    if (door.rung === undefined) assert.equal("rung" in w, false, w.id);
    else assert.equal(w.rung, door.rung, w.id);
  }
  const tasks = planRound(p, { round: 1, walks: 9, mode: "tasks" });
  assert.ok(tasks.walks.every((w) => !("mode" in w)));
  assert.ok(tasks.walks.some((w) => w.jobs.length === 2));
  assert.throws(() => planRound(p, { round: 1, mode: "lazy" }), /mode must be "tasks" or "butler-blind"/);
});

test("coverage refuses a butler-blind walk with two jobs", () => {
  const p = ladderProject();
  const plan = planRound(p, { round: 1, walks: 3 });
  const bent = copy(plan);
  const w = bent.walks.find((x) => x.jobs.length === 1);
  w.jobs = ["record-a-sale", "supplier-order"].filter((j) => j !== w.jobs[0]).concat(w.jobs).slice(0, 2);
  assert.ok(checkCoverage(bent, withDefaults(p)).some((s) => /butler-blind walk carries one job/.test(s)));
});

test("a butler-blind brief says the rules, the starting rung and the ladder keys; a standard brief says none of it", () => {
  const p = ladderProject();
  const plan = planRound(p, { round: 1, walks: 6 });
  const w = plan.walks.find((x) => x.rung === 1);
  const brief = renderBrief(p, plan, w);
  assert.match(brief, /## Butler-blind/);
  assert.match(brief, /Ask only for the job you came for/);
  assert.match(brief, /Never ask what else Tillbook can do/);
  assert.match(brief, /say yes or no as Priya Nair would|say yes or no as Marcus Bell would|say yes or no as Lena Fischer would/);
  assert.match(brief, /You start on rung 1, In the app\./);
  for (const k of ["offers", "rung_reached", "would_leave"]) assert.ok(brief.includes(`\`${k}`), k);

  const std = planRound(EXAMPLE_PROJECT, { round: 1, walks: 6 });
  const plain = renderBrief(EXAMPLE_PROJECT, std, std.walks[0]);
  assert.doesNotMatch(plain, /butler|rung_reached|would_leave|offers/i);
  assert.match(renderGuide(p, plan), /`rung_reached`/);
});

const report = (id, extra = {}) => {
  const block = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(REPORT_TEMPLATE(id))[1]);
  return `# Report ${id}\n\n\`\`\`json\n${JSON.stringify({ ...block, ...extra }, null, 2)}\n\`\`\`\n`;
};

test("the report reads rung_reached, offers and would_leave strictly, and only when given", () => {
  const ok = parseReport(report("r1-01-a-b", { rung_reached: 3, offers: [{ what: "Send the invoice for me", said: "yes" }], would_leave: false }));
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.rung_reached, 3);
  assert.deepEqual(ok.offers, [{ what: "Send the invoice for me", said: "yes" }]);
  assert.equal(ok.would_leave, false);

  const plain = parseReport(REPORT_TEMPLATE("r1-01-a-b"));
  for (const k of ["rung_reached", "offers", "would_leave"]) assert.equal(k in plain, false, k);

  const bad = parseReport(report("r1-01-a-b", { rung_reached: -1, offers: [{ what: "x", said: "maybe" }, "nope"], would_leave: "yes" }));
  assert.equal(bad.rung_reached, null);
  assert.equal(bad.offers[0].said, null);
  assert.equal(bad.would_leave, true);
  assert.ok(bad.problems.some((s) => /^rung_reached: -1 is not a whole number from 0/.test(s)));
  assert.ok(bad.problems.some((s) => /said: "maybe" is not yes or no/.test(s)));
  assert.ok(bad.problems.some((s) => /^offer 2: not an object/.test(s)));
  assert.ok(bad.problems.some((s) => /would_leave: format slip/.test(s)));

  assert.deepEqual(submissionProblems(report("r1-01-a-b", { rung_reached: 1, offers: [], would_leave: true }), "r1-01-a-b").problems, []);
});

test("ladderMove: leaving is churn whatever the rung; otherwise up, stay or down by the rung (property)", () => {
  fc.assert(
    fc.property(fc.nat(9), fc.nat(9), fc.boolean(), (start, reached, leave) => {
      const m = ladderMove(start, reached, leave);
      if (leave) return m === "churn";
      return m === (reached > start ? "up" : reached < start ? "down" : "stay");
    }),
  );
  assert.equal(ladderMove(null, 3, false), null);
  assert.equal(ladderMove(1, null, false), null);
  assert.equal(ladderMove(1, null, true), "churn");
  assert.ok(MOVE_VALUE.up > MOVE_VALUE.stay && MOVE_VALUE.stay > MOVE_VALUE.down && MOVE_VALUE.down > MOVE_VALUE.churn);
});

function ladderRound() {
  const dir = tmp();
  const p = ladderProject();
  p.secret_paths = ["/sign-in/tester"];
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(p));
  const plan = recordRound(dir, planRound(p, { round: 1, walks: 6 }));
  return { dir, plan, p };
}

test("read tallies the ladder: each walk's move from its starting rung, the round's value and its offers", () => {
  const { dir, plan } = ladderRound();
  const onRungs = plan.walks.filter((w) => "rung" in w);
  assert.ok(onRungs.length >= 4);
  const [a, b, c, d] = onRungs;
  fs.mkdirSync(path.join(dir, "reports"));
  const put = (w, extra) => fs.writeFileSync(path.join(dir, "reports", `${w.id}.md`), report(w.id, extra));
  put(a, { rung_reached: a.rung + 2, offers: [{ what: "A second job", said: "yes" }], would_leave: false });
  put(b, { rung_reached: b.rung, offers: [{ what: "A second job", said: "no" }], would_leave: false });
  put(c, { rung_reached: c.rung - 1, would_leave: false });
  put(d, { rung_reached: d.rung, would_leave: true });
  const f = collect(dir, 1);
  assert.deepEqual(f.ladder, { walks: 4, up: 1, stay: 1, down: 1, churn: 1, unknown: 0, value: 2.5, offers: { made: 2, yes: 1, no: 1 } });
  const byId = Object.fromEntries(f.walks.map((w) => [w.id, w.ladder]));
  assert.deepEqual(byId[a.id], { start: a.rung, reached: a.rung + 2, move: "up", offers: 1, said_yes: 1 });
  assert.deepEqual(byId[d.id], { start: d.rung, reached: d.rung, move: "churn", offers: 0, said_yes: 0 });
});

test("read of a round without a ladder has no ladder key", () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(EXAMPLE_PROJECT));
  const plan = recordRound(dir, planRound(EXAMPLE_PROJECT, { round: 1, walks: 3 }));
  fs.mkdirSync(path.join(dir, "reports"));
  fs.writeFileSync(path.join(dir, "reports", `${plan.walks[0].id}.md`), REPORT_TEMPLATE(plan.walks[0].id));
  const f = collect(dir, 1);
  assert.equal("ladder" in f, false);
  assert.equal("ladder" in f.walks[0], false);
});

async function cli(cwd, args) {
  let out = "";
  let err = "";
  const r = await run(args, { cwd, env: { PATH: process.env.PATH }, out: (s) => (out += s), err: (s) => (err += s) });
  let data = null;
  try {
    data = JSON.parse(out);
  } catch {
    // not JSON
  }
  return { code: r.code, data, err };
}

test("import brings in a report from outside the connector (a GitHub issue body), stripped, for a planned walk only", async () => {
  const { dir, plan } = ladderRound();
  const w = plan.walks[0];
  const issue = path.join(dir, "issue.md");
  fs.writeFileSync(issue, `Walked as asked. Signed in at https://app.example.com/sign-in/tester?t=abc and went on.\n\n${report(w.id, { rung_reached: 1, would_leave: false })}`);
  const ok = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", w.id, "--file", "issue.md"]);
  assert.equal(ok.code, 0, ok.err);
  assert.equal(ok.data.walk, w.id);
  assert.deepEqual(ok.data.problems, []);
  const saved = fs.readFileSync(path.join(dir, "reports", `${w.id}.md`), "utf8");
  assert.doesNotMatch(saved, /t=abc/); // the secret path keeps its name and loses what follows it
  assert.equal(parseReport(saved).rung_reached, 1);

  const again = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", w.id, "--file", "issue.md"]);
  assert.equal(again.code, 2);
  assert.match(again.err, /already has a report: add --replace/);
  const replaced = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", w.id, "--file", "issue.md", "--replace"]);
  assert.equal(replaced.code, 0, replaced.err);

  const stranger = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", "r1-99-nobody-nowhere", "--file", "issue.md"]);
  assert.equal(stranger.code, 1);
  assert.match(stranger.err, /is not a walk of round 1/);

  const other = plan.walks[1];
  const wrongId = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", other.id, "--file", "issue.md"]);
  assert.equal(wrongId.code, 2);
  assert.match(wrongId.err, /is not this walk's id/);
  assert.equal(fs.existsSync(path.join(dir, "reports", `${other.id}.md`)), false);

  fs.writeFileSync(path.join(dir, "prose.md"), "I liked it.");
  const prose = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", other.id, "--file", "prose.md"]);
  assert.equal(prose.code, 2);
  assert.match(prose.err, /no fenced json block/);
  assert.equal(fs.existsSync(path.join(dir, "reports", `${other.id}.md`)), false);

  const missing = await cli(dir, ["import", "--dir", ".", "--round", "1", "--walk", other.id]);
  assert.equal(missing.code, 1);
  assert.match(missing.err, /import needs --round, --walk and --file/);
});

test("plan --mode butler-blind plans butler-blind walks from the command line", async () => {
  const dir = tmp();
  const p = ladderProject({ mode: null });
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(p));
  const r = await cli(dir, ["plan", "--dir", ".", "--round", "1", "--walks", "4", "--mode", "butler-blind"]);
  assert.equal(r.code, 0, r.err);
  assert.ok(r.data.walks.every((w) => w.mode === "butler-blind" && w.jobs.length <= 1));
});
