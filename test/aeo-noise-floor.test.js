import { test } from "node:test";
import assert from "node:assert/strict";
import { comparable, noiseFloor, compareRuns, compareMarkdown, twoProportionTest } from "../src/lib/aeo/lib.js";

const ANSWER = "x".repeat(120);
let n = 0;
const row = (o = {}) => ({
  date: "2026-12-01", app: "jobs", promptId: `p${n++}`, tag: "words", prompt: "text", engine: "chatgpt", model: "m1",
  named: false, cited: false, position: null, order: [], sources: [], domains: [], answer: ANSWER, measured: true, ...o,
});
// k rows with ids p0..p(k-1), `named` decided by a function of index.
const run = (k, fn = () => ({}), base = {}) =>
  Array.from({ length: k }, (_, i) => row({ promptId: `p${i}`, prompt: `q${i}`, ...base, ...fn(i) }));

test("comparable: identical sets are comparable", () => {
  const a = run(3);
  const r = comparable(a, run(3, () => ({ date: "2026-12-08" })));
  assert.equal(r.ok, true);
  assert.deepEqual(r.reasons, []);
  assert.equal(r.cells.length, 3);
});

test("comparable: reworded prompt is a different question and is never compared", () => {
  const r = comparable(run(3), run(3, (i) => (i === 1 ? { prompt: "new words" } : {})));
  assert.equal(r.cells.length, 2);
  assert.ok(r.reasons.some((s) => /reworded/.test(s) && /p1/.test(s)));
  assert.equal(r.mismatched.length, 1);
  assert.equal(r.ok, true);
});

test("comparable: prompts added and removed are listed", () => {
  const r = comparable(run(3), [...run(2), row({ promptId: "new", prompt: "q" })]);
  assert.ok(r.reasons.some((s) => /added/.test(s) && /new/.test(s)));
  assert.ok(r.reasons.some((s) => /removed/.test(s) && /p2/.test(s)));
  assert.equal(r.cells.length, 2);
});

test("comparable: a model change per engine is reported and those cells are not compared", () => {
  const before = [...run(2), ...run(2, () => ({}), { engine: "claude", model: "c1" })];
  const after = [...run(2), ...run(2, () => ({}), { engine: "claude", model: "c2" })];
  const r = comparable(before, after);
  assert.ok(r.reasons.some((s) => /claude/.test(s) && /c1/.test(s) && /c2/.test(s)));
  assert.equal(r.cells.length, 2);
  assert.ok(r.cells.every((c) => c.engine === "chatgpt"));
});

test("comparable: a missing engine is reported", () => {
  const r = comparable([...run(2), ...run(2, () => ({}), { engine: "claude" })], run(2));
  assert.ok(r.reasons.some((s) => /claude/.test(s) && /missing|not in/.test(s)));
});

test("comparable: nothing in common is not ok", () => {
  const r = comparable(run(2), run(2, () => ({ prompt: "other" })));
  assert.equal(r.ok, false);
});

test("comparable: settings differences make the whole pair not comparable", () => {
  const meta = { before: { settings: { location: "US", scoring: 1 } }, after: { settings: { location: "UK", scoring: 1 } } };
  const r = comparable(run(3), run(3), meta);
  assert.equal(r.ok, false);
  assert.ok(r.reasons.some((s) => /location/.test(s) && /US/.test(s) && /UK/.test(s)));
  const viaRows = comparable(run(3, () => ({ settings: { login: true } })), run(3, () => ({ settings: { login: false } })));
  assert.equal(viaRows.ok, false);
  assert.equal(comparable(run(3, () => ({ settings: { a: 1, b: 2 } })), run(3, () => ({ settings: { b: 2, a: 1 } }))).ok, true);
});

test("comparable: junk input never throws", () => {
  assert.equal(comparable(null, undefined).ok, false);
  assert.equal(comparable([null, 5, {}], [null]).ok, false);
});

test("noiseFloor: absolute difference per metric over matched, measured, non-branded cells", () => {
  const a = run(20, (i) => ({ named: i < 10, cited: i < 4, position: i < 2 ? 1 : null }));
  const b = run(20, (i) => ({ named: i < 8, cited: i < 4, position: i < 2 ? 1 : null }));
  const f = noiseFloor(a, b);
  assert.equal(f.matched, 20);
  assert.ok(Math.abs(f.metrics.named - 0.1) < 1e-9);
  assert.equal(f.metrics.cited, 0);
  assert.equal(f.metrics.firstPlace, 0);
});

test("noiseFloor: churn is the fraction of matched cells whose named flipped", () => {
  const a = run(20, (i) => ({ named: i < 10 }));
  const b = run(20, (i) => ({ named: i >= 5 && i < 15 })); // flips: 0-4 lost, 10-14 gained
  const f = noiseFloor(a, b);
  assert.equal(f.churn, 0.5);
});

test("noiseFloor: errors, thin rows and branded rows are excluded", () => {
  const a = run(14, (i) => ({ named: true, ...(i === 0 ? { error: "boom" } : {}), ...(i === 1 ? { measured: false } : {}), ...(i === 2 ? { branded: true } : {}) }));
  const b = run(14, () => ({ named: false }));
  const f = noiseFloor(a, b);
  assert.equal(f.matched, 11);
  assert.equal(f.metrics.named, 1);
});

test("noiseFloor: null below the minimum, and min only takes finite non-negative numbers", () => {
  const a = run(9, () => ({ named: true }));
  const b = run(9, () => ({ named: false }));
  assert.equal(noiseFloor(a, b).metrics.named, null);
  assert.equal(noiseFloor(a, b).churn, null);
  assert.equal(noiseFloor(a, b, { min: 5 }).metrics.named, 1);
  for (const bad of [NaN, -1, "3", Infinity, null]) assert.equal(noiseFloor(a, b, { min: bad }).metrics.named, null);
  assert.equal(noiseFloor(a, b, { min: 0 }).metrics.named, 1);
});

test("noiseFloor: legacy rows missing fields leave that metric null, not zero", () => {
  const legacy = (k, named) => Array.from({ length: k }, (_, i) => ({ app: "jobs", promptId: `p${i}`, prompt: `q${i}`, engine: "chatgpt", model: "m1", named }));
  const f = noiseFloor(legacy(12, true), legacy(12, false));
  assert.equal(f.metrics.named, 1);
  assert.equal(f.metrics.cited, null);
  assert.equal(f.metrics.firstPlace, null);
  assert.equal(f.metrics.shareOfVoice, null);
});

test("noiseFloor: share of voice where order is present", () => {
  const mk = (ours) => run(12, (i) => ({ order: ["Rival", "Jobs"], position: i < ours ? 2 : null, ...(i < ours ? {} : { order: ["Rival"] }) }));
  const f = noiseFloor(mk(6), mk(3));
  // mentions: a = 12 rival + 6 ours = 18, ours 6 -> 1/3; b = 12 + 3 = 15, ours 3 -> 0.2
  assert.ok(Math.abs(f.metrics.shareOfVoice - (1 / 3 - 0.2)) < 1e-9);
});

test("noiseFloor: differing settings give no floor", () => {
  const f = noiseFloor(run(12), run(12), { before: { settings: { x: 1 } }, after: { settings: { x: 2 } } });
  assert.equal(f.metrics.named, null);
});

const rows = (k, named, extra = {}) => run(k, (i) => ({ named: i < named, ...(typeof extra === "function" ? extra(i) : extra) }));

test("compareRuns: verdict uses the floor: at the floor is within noise, above is likely real", () => {
  const floor = { metrics: { named: 0.1, cited: 0.1, firstPlace: 0.1, shareOfVoice: 0.1, recommended: null } };
  const within = compareRuns(rows(20, 10), rows(20, 12), { floor });
  assert.equal(within.apps.jobs.named.verdict, "within noise");
  const real = compareRuns(rows(20, 10), rows(20, 13), { floor });
  assert.equal(real.apps.jobs.named.verdict, "likely real");
  assert.ok(Math.abs(real.apps.jobs.named.change - 0.15) < 1e-9);
  assert.equal(real.apps.jobs.named.before, 0.5);
  assert.equal(real.apps.jobs.named.after, 0.65);
});

test("compareRuns: below the minimum is too few to tell", () => {
  const r = compareRuns(rows(9, 1), rows(9, 9), { floor: { metrics: { named: 0 } } });
  assert.equal(r.apps.jobs.named.verdict, "too few to tell");
  assert.equal(compareRuns(rows(9, 1), rows(9, 9), { min: 5 }).apps.jobs.named.verdict, "likely real");
  assert.equal(compareRuns(rows(9, 1), rows(9, 9), { min: NaN }).apps.jobs.named.verdict, "too few to tell");
});

test("compareRuns: no floor falls back to a two-proportion test plus a 5 point gap", () => {
  assert.equal(compareRuns(rows(100, 20), rows(100, 50)).apps.jobs.named.verdict, "likely real");
  assert.equal(compareRuns(rows(100, 20), rows(100, 22)).apps.jobs.named.verdict, "within noise");
  // 4 point gap, large n so p < 0.05 but under 5 points: still noise
  assert.equal(compareRuns(rows(4000, 2000), rows(4000, 2160)).apps.jobs.named.verdict, "within noise");
  // 5 points exactly with small n: gap big enough but p high
  assert.equal(compareRuns(rows(20, 10), rows(20, 11)).apps.jobs.named.verdict, "within noise");
  // a null floor for the metric behaves as no floor
  assert.equal(compareRuns(rows(100, 20), rows(100, 50), { floor: { metrics: { named: null } } }).apps.jobs.named.verdict, "likely real");
  const t = twoProportionTest(50, 100, 20, 100);
  assert.ok(t.p < 0.05);
});

test("compareRuns: levels are reported separately and unknown ones are null", () => {
  const before = rows(12, 6, (i) => ({ cited: i < 2, position: i < 1 ? 1 : null }));
  const after = rows(12, 6, (i) => ({ cited: i < 6, position: i < 1 ? 1 : null }));
  const r = compareRuns(before, after, { floor: { metrics: { cited: 0.1, named: 0.1, firstPlace: 0.1 } } });
  assert.equal(r.apps.jobs.cited.verdict, "likely real");
  assert.equal(r.apps.jobs.named.verdict, "within noise");
  assert.equal(r.apps.jobs.firstPlace.change, 0);
  assert.equal(r.apps.jobs.recommended.before, null);
  assert.equal(r.apps.jobs.recommended.verdict, "too few to tell");
});

test("compareRuns: recommended is used when rows carry it", () => {
  const r = compareRuns(rows(20, 0, (i) => ({ recommended: i < 2 })), rows(20, 0, (i) => ({ recommended: i < 12 })));
  assert.equal(r.apps.jobs.recommended.verdict, "likely real");
});

test("compareRuns: apps are separate and rows with no app are counted, not merged", () => {
  const before = [...rows(12, 6), ...run(12, () => ({ named: true }), { app: "till" }), row({ app: undefined, promptId: "z" })];
  const after = [...rows(12, 6), ...run(12, () => ({ named: false }), { app: "till" })];
  const r = compareRuns(before, after);
  assert.deepEqual(Object.keys(r.apps).sort(), ["jobs", "till"]);
  assert.equal(r.apps.till.named.change, -1);
  assert.equal(r.apps.jobs.named.change, 0);
  assert.equal(r.skipped, 1);
});

test("compareRuns: a pair that is not comparable gives no verdicts", () => {
  const r = compareRuns(run(12), run(12), { before: { settings: { a: 1 } }, after: { settings: { a: 2 } } });
  assert.equal(r.comparable.ok, false);
  assert.deepEqual(r.apps, {});
});

test("compareRuns: only one run", () => {
  assert.equal(compareRuns([], run(3)).onlyOne, true);
  assert.equal(compareRuns(run(3), []).onlyOne, true);
});

const shipped = [{ date: "2026-12-03", what: "Jobs guide", urls: ["https://www.orbly.example/jobs/guide/"] }];

test("shipped tie-in: a flip citing a shipped url is attributed, others are probably noise", () => {
  const before = run(12, () => ({ named: false }));
  const after = run(12, (i) => ({
    date: "2026-12-08", // fixture: the after run is dated, so the 2026-12-03 ship falls in the window
    named: i < 2,
    sources: i === 0 ? ["https://orbly.example/jobs/guide?utm=x"] : i === 1 ? ["https://other.com/a"] : [],
    domains: i === 0 ? ["orbly.example"] : [],
  }));
  const r = compareRuns(before, after, { shipped });
  assert.equal(r.flips.length, 2);
  const f0 = r.flips.find((f) => f.promptId === "p0");
  assert.equal(f0.to, true);
  assert.deepEqual(f0.shipped.map((s) => s.what), ["Jobs guide"]);
  const f1 = r.flips.find((f) => f.promptId === "p1");
  assert.equal(f1.shipped.length, 0);
  assert.equal(f1.label, "probably noise or a competitor move");
});

test("shipped tie-in: false hit on a different path, host-only entries match domains, junk urls skipped", () => {
  const before = run(1, () => ({ named: false }));
  const mk = (o) => run(1, () => ({ named: true, date: "2026-12-08", ...o }));
  const wrongPath = compareRuns(before, mk({ sources: ["https://orbly.example/jobs/other"] }), { shipped });
  assert.equal(wrongPath.flips[0].shipped.length, 0);
  const hostOnly = compareRuns(before, mk({ domains: ["blog.example.com"] }), { shipped: [{ date: "2026-12-05", what: "Blog", urls: ["https://blog.example.com"] }] });
  assert.equal(hostOnly.flips[0].shipped.length, 1);
  const junk = compareRuns(before, mk({}), { shipped: [null, { date: "2026-12-05", what: "x", urls: ["not a url", 5, null] }, { urls: "nope" }] });
  assert.equal(junk.flips[0].shipped.length, 0);
});

test("flips are only on matched cells and without shipped list carry no label claim", () => {
  const r = compareRuns(run(12, () => ({ named: false })), run(12, (i) => ({ named: i === 0, ...(i === 1 ? { prompt: "reworded", named: true } : {}) })));
  assert.equal(r.flips.length, 1);
  assert.equal(r.flips[0].label, null);
});

test("compareMarkdown: one run, not comparable, and a full section", () => {
  assert.match(compareMarkdown(compareRuns([], run(3))), /Only one run so far, so there is nothing to compare yet\./);
  assert.match(compareMarkdown(null), /Only one run so far/);
  const bad = compareMarkdown(compareRuns(run(12), run(12, () => ({ prompt: "z" }))));
  assert.match(bad, /^## Since last run/);
  assert.match(bad, /nothing is comparable/i);
  const r = compareRuns(rows(20, 10), rows(20, 14, (i) => ({ sources: i === 0 ? ["https://orbly.example/jobs/guide"] : [] })), { shipped, floor: { metrics: { named: 0.1 } } });
  const md = compareMarkdown(r);
  assert.match(md, /^## Since last run/);
  assert.match(md, /^### /m);
  assert.match(md, /\| Level \|/);
  assert.match(md, /likely real|within noise/);
  assert.match(md, /Recommended \| – \|/);
  assert.doesNotMatch(md, /^# /m);
  assert.doesNotMatch(md, /NaN|undefined|null/);
});

test("compareMarkdown: lists mismatched cells, never silently", () => {
  const md = compareMarkdown(compareRuns(run(12), run(12, (i) => (i === 0 ? { prompt: "changed" } : {}))));
  assert.match(md, /reworded/);
});

// ---- review fixes ----

const allFloors = (v) => ({ metrics: { cited: v, named: v, recommended: v, firstPlace: v, shareOfVoice: v } });

test("rule per level: floor, test, or null, and the markdown words only the rules used", () => {
  const f = compareRuns(rows(20, 10), rows(20, 12), { floor: { metrics: { named: 0.1, cited: null } } });
  assert.equal(f.apps.jobs.named.rule, "floor");
  assert.equal(f.apps.jobs.cited.rule, "test");
  assert.equal(f.apps.jobs.recommended.rule, null);
  const allNull = compareRuns(rows(20, 10), rows(20, 12), { floor: { metrics: { named: null, cited: null, firstPlace: null, shareOfVoice: null, recommended: null } } });
  assert.equal(allNull.floorUsed, false);
  const mdNull = compareRuns(rows(20, 10), rows(20, 12), { floor: { metrics: { named: null } } });
  assert.doesNotMatch(compareMarkdown(mdNull), /two earlier runs/);
  assert.match(compareMarkdown(mdNull), /statistical test/);
  const onlyFloor = compareRuns(rows(20, 10), rows(20, 12), { floor: allFloors(0.1) });
  const md = compareMarkdown(onlyFloor);
  assert.match(md, /two earlier runs/);
  assert.doesNotMatch(md, /statistical test/);
  const mixed = compareMarkdown(f);
  assert.match(mixed, /two earlier runs/);
  assert.match(mixed, /statistical test/);
});

test("a floor of 0 does not make one flipped answer likely real", () => {
  const r = compareRuns(rows(10, 5), rows(10, 6), { floor: { metrics: { named: 0 } } });
  assert.notEqual(r.apps.jobs.named.verdict, "likely real");
  assert.equal(r.apps.jobs.named.verdict, "within noise");
  const big = compareRuns(rows(100, 20), rows(100, 50), { floor: { metrics: { named: 0 } } });
  assert.equal(big.apps.jobs.named.verdict, "likely real");
  // a 4 point change with floor 0 stays under the 5 point minimum
  assert.equal(compareRuns(rows(4000, 2000), rows(4000, 2160), { floor: { metrics: { named: 0 } } }).apps.jobs.named.verdict, "within noise");
});

const eng = (engine, k, settings, fn = () => ({})) => run(k, (i) => ({ ...(settings ? { settings } : {}), ...fn(i) }), { engine });

test("settings are compared per engine, whatever the row order", () => {
  const before = [...eng("chatgpt", 3, { loc: "US" }), ...eng("claude", 3, { loc: "UK" })];
  const after = [...eng("claude", 3, { loc: "UK" }), ...eng("chatgpt", 3, { loc: "US" })];
  const r = comparable(before, after);
  assert.equal(r.ok, true);
  assert.deepEqual(r.reasons, []);
  assert.equal(r.cells.length, 6);
});

test("a settings change in one engine only excludes that engine, and is named", () => {
  const before = [...eng("chatgpt", 3, { loc: "US" }), ...eng("claude", 3, { loc: "UK" })];
  const after = [...eng("chatgpt", 3, { loc: "US" }), ...eng("claude", 3, { loc: "FR" })];
  const r = comparable(before, after);
  assert.equal(r.ok, true);
  assert.ok(r.cells.every((c) => c.engine === "chatgpt"));
  assert.ok(r.reasons.some((s) => /claude/.test(s) && /loc/.test(s) && /UK/.test(s) && /FR/.test(s)));
  assert.ok(r.mismatched.every((m) => m.engine === "claude"));
});

test("a settings change on a later row is caught, and several settings within one engine are reported", () => {
  const before = eng("claude", 3, { loc: "UK" }, () => ({}));
  const after = eng("claude", 3, { loc: "UK" }, (i) => (i === 2 ? { settings: { loc: "FR" } } : {}));
  const r = comparable([...before, ...eng("chatgpt", 2)], [...after, ...eng("chatgpt", 2)]);
  assert.ok(r.cells.every((c) => c.engine === "chatgpt"));
  assert.ok(r.reasons.some((s) => /claude/.test(s) && /several|more than one/i.test(s)));
});

const dated = (rowsIn, date) => rowsIn.map((r) => ({ ...r, date }));
const B = (k, o) => dated(run(k, () => ({ named: false, ...o })), "2026-12-01");

test("shipped tie-in: a gain uses the after sources and the window; an out-of-window entry is not attributed", () => {
  const before = B(12);
  const after = dated(run(12, (i) => ({ named: i === 0, sources: i === 0 ? ["https://orbly.example/jobs/guide"] : [] })), "2026-12-08");
  const inWindow = compareRuns(before, after, { shipped: [{ date: "2026-12-08", what: "Guide", urls: ["https://orbly.example/jobs/guide"] }] });
  assert.equal(inWindow.flips[0].shipped.length, 1);
  assert.equal(inWindow.flips[0].shipped[0].direction, "gain");
  for (const d of ["2026-12-01", "2026-11-20", "2026-12-09"]) {
    const r = compareRuns(before, after, { shipped: [{ date: d, what: "Guide", urls: ["https://orbly.example/jobs/guide"] }] });
    assert.equal(r.flips[0].shipped.length, 0, d);
    assert.equal(r.flips[0].label, NOISY);
  }
});

const NOISY = "probably noise or a competitor move";

test("shipped tie-in: a loss matches the before sources and says used to cite", () => {
  const before = dated(run(12, (i) => ({ named: i === 0, sources: i === 0 ? ["https://orbly.example/jobs/guide"] : [] })), "2026-12-01");
  const after = dated(run(12, () => ({ named: false })), "2026-12-08");
  const r = compareRuns(before, after, { shipped: [{ date: "2026-12-05", what: "Guide", urls: ["https://orbly.example/jobs/guide"] }] });
  assert.equal(r.flips[0].to, false);
  assert.equal(r.flips[0].shipped[0].direction, "loss");
  assert.match(compareMarkdown(r), /used to cite Guide/);
});

test("shipped entries with no parseable date or a non-string what are skipped and counted", () => {
  const before = B(12);
  const after = dated(run(12, (i) => ({ named: i === 0, sources: i === 0 ? ["https://orbly.example/jobs/guide"] : [] })), "2026-12-08");
  const shippedBad = [
    { what: "No date", urls: ["https://orbly.example/jobs/guide"] },
    { date: "soon", what: "Bad date", urls: ["https://orbly.example/jobs/guide"] },
    { date: "2026-12-05", what: 42, urls: ["https://orbly.example/jobs/guide"] },
    { date: "2026-12-05", what: { x: 1 }, urls: ["https://orbly.example/jobs/guide"] },
    { date: "2026-12-05", what: "Good", urls: ["https://orbly.example/jobs/guide"] },
  ];
  const r = compareRuns(before, after, { shipped: shippedBad });
  assert.deepEqual(r.flips[0].shipped.map((s) => s.what), ["Good"]);
  assert.equal(r.shippedMalformed, 4);
  assert.match(compareMarkdown(r), /4 shipped entries? .*(skipped|left out)/);
});

test("shipped url matching is on whole path segments", () => {
  const before = B(1);
  const mk = (src) => dated(run(1, () => ({ named: true, sources: [src] })), "2026-12-08");
  const s = [{ date: "2026-12-05", what: "Guide", urls: ["https://orbly.example/jobs/guide"] }];
  assert.equal(compareRuns(before, mk("https://orbly.example/jobs/guide/part-2"), { shipped: s }).flips[0].shipped.length, 1);
  assert.equal(compareRuns(before, mk("https://orbly.example/jobs/guidebook"), { shipped: s }).flips[0].shipped.length, 0);
});

test("opts.recommended derives the recommended level per row; a boolean on the row wins", () => {
  const withName = (k, fn) => run(k, (i) => ({ ourName: "Jobs", ...fn(i) }));
  const listsFor = (n) => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`p${i}|chatgpt`, i < n ? ["Rival", "jobs"] : ["Rival"]]));
  const r = compareRuns(withName(20, () => ({})), withName(20, () => ({})), { recommended: { before: listsFor(2), after: listsFor(12) } });
  assert.equal(r.apps.jobs.recommended.before, 0.1);
  assert.equal(r.apps.jobs.recommended.after, 0.6);
  assert.equal(r.apps.jobs.recommended.verdict, "likely real");
  const wins = compareRuns(withName(20, () => ({ recommended: false })), withName(20, () => ({ recommended: false })), { recommended: { before: listsFor(20), after: listsFor(20) } });
  assert.equal(wins.apps.jobs.recommended.after, 0);
  // a missing list, junk lists or a row with no name is not measured, not zero
  const junk = compareRuns(withName(20, () => ({})), run(20), { recommended: { before: "x", after: { "p0|chatgpt": "nope" } } });
  assert.equal(junk.apps.jobs.recommended.before, null);
  assert.equal(compareRuns(run(20), run(20), { recommended: null }).apps.jobs.recommended.before, null);
});

test("markdown says how many answers were left out, and nothing when none", () => {
  const before = run(14, (i) => ({ named: i < 7, ...(i === 0 ? { error: "boom" } : {}), ...(i === 1 ? { branded: true } : {}), ...(i === 2 ? { branded: true } : {}) }));
  const md = compareMarkdown(compareRuns(before, run(14)));
  assert.match(md, /3 answers left out: 1 failed or too short, 2 branded questions\./);
  assert.doesNotMatch(compareMarkdown(compareRuns(run(12), run(12))), /answers left out/);
});

test("duplicate cells are counted and mentioned", () => {
  const before = [...run(12), row({ promptId: "p0", prompt: "q0", named: true })];
  const r = compareRuns(before, run(12));
  assert.equal(r.duplicates, 1);
  assert.match(compareMarkdown(r), /1 repeated answer/);
  assert.equal(comparable(before, run(12)).duplicates, 1);
  assert.doesNotMatch(compareMarkdown(compareRuns(run(12), run(12))), /repeated answer/);
});

test("every interpolated string is flattened to one line", () => {
  const evil = "jobs\n# Injected\n| x |";
  const md = compareMarkdown(compareRuns(run(12, () => ({}), { app: evil }), run(12, () => ({}), { app: evil })));
  assert.doesNotMatch(md, /^# Injected/m);
  assert.doesNotMatch(md, /^\| x \|/m);
  const withSettings = compareMarkdown(compareRuns(run(12), run(12), { before: { settings: { a: "x\n# Bad" } }, after: { settings: { a: "y" } } }));
  assert.doesNotMatch(withSettings, /^# Bad/m);
  const flipBefore = dated(run(12, () => ({ named: false })), "2026-12-01");
  const flipAfter = dated(run(12, (i) => ({ named: i === 0, sources: i === 0 ? ["https://orbly.example/jobs/gu\nide"] : [] })), "2026-12-08");
  const flipMd = compareMarkdown(compareRuns(flipBefore, flipAfter, { shipped: [{ date: "2026-12-05", what: "", urls: ["https://orbly.example/jobs/gu\nide"] }] }));
  assert.doesNotMatch(flipMd, /^ide/m);
});

// ---- review fixes ----

test("a failed row (empty model) on one side is not a model change and counts as failed", () => {
  const before = run(12, (i) => ({ named: i < 6 }));
  const after = run(12, (i) => (i === 0 ? { error: "boom", model: "" } : { named: i < 6 }));
  const c = comparable(before, after);
  assert.ok(!c.reasons.some((s) => /model changed/i.test(s)));
  const r = compareRuns(before, after);
  assert.equal(r.excluded.errorsOrThin, 1);
  assert.ok(!r.comparable.reasons.some((s) => /model changed/i.test(s)));
  const empty = comparable(before, run(12, (i) => (i === 0 ? { model: "" } : {})));
  assert.ok(!empty.reasons.some((s) => /model changed/i.test(s)));
});

test("an engine that failed for every cell in the later run is said plainly once", () => {
  const before = [...run(3), ...run(3, () => ({}), { engine: "claude", model: "c1" })];
  const after = [...run(3), ...run(3, () => ({ error: "x", model: "" }), { engine: "claude" })];
  const c = comparable(before, after);
  assert.equal(c.reasons.filter((s) => /All claude answers failed in the later run/.test(s)).length, 1);
  assert.ok(!c.reasons.some((s) => /model changed/i.test(s)));
});

test("noise floor is per app: compareRuns holds each app to its own floor", () => {
  const mk = (flips) => (app) => (k, named) => run(k, (i) => ({ named: i < named }), { app });
  const apps = ["a", "b", "c", "d"];
  const early = apps.flatMap((app) => run(12, (i) => ({ named: i < 6 }), { app }));
  // app a flips 5 of 12 between the two floor runs, the others none
  const late = apps.flatMap((app) => run(12, (i) => ({ named: app === "a" ? i < 1 : i < 6 }), { app }));
  const f = noiseFloor(early, late);
  assert.ok(f.metrics.named < 0.15, "pooled floor is small");
  assert.ok(f.apps.a.named > 0.4);
  assert.equal(f.apps.b.named, 0);
  void mk;
  // app a: 6/12 to 1/12... a swing of 0.25 sits under its own floor 0.417 but over the pooled one
  const before = run(40, (i) => ({ named: i < 20 }), { app: "a" });
  const after = run(40, (i) => ({ named: i < 30 }), { app: "a" });
  const pooled = compareRuns(before, after, { floor: { metrics: { named: f.metrics.named } } });
  assert.equal(pooled.apps.a.named.verdict, "likely real");
  const per = compareRuns(before, after, { floor: f });
  assert.equal(per.apps.a.named.verdict, "within noise");
  assert.equal(per.apps.a.named.rule, "floor");
});

test("an app with no per-app floor falls back to the test path", () => {
  const before = run(100, (i) => ({ named: i < 20 }), { app: "z" });
  const after = run(100, (i) => ({ named: i < 50 }), { app: "z" });
  const r = compareRuns(before, after, { floor: { metrics: { named: 0.9 }, apps: { other: { named: 0.9 } } } });
  assert.equal(r.apps.z.named.rule, "test");
  assert.equal(r.apps.z.named.verdict, "likely real");
});

test("a same-day retry is not a repeated answer; a later error keeps the earlier success", () => {
  const retry = [row({ promptId: "p0", prompt: "q0", error: "boom", model: "" }), ...run(12, (i) => ({ named: i < 6 }))];
  assert.equal(comparable(retry, run(12)).duplicates, 0);
  const ok = comparable(retry, run(12));
  assert.ok(ok.cells.some((c) => c.promptId === "p0"));
  const failedLater = [...run(12, (i) => ({ named: i < 6 })), row({ promptId: "p0", prompt: "q0", error: "boom", model: "" })];
  const c = comparable(failedLater, run(12));
  assert.equal(c.duplicates, 0);
  assert.equal(compareRuns(failedLater, run(12)).excluded.errorsOrThin, 0);
  const real = comparable([...run(12), row({ promptId: "p0", prompt: "q0", named: true })], run(12));
  assert.equal(real.duplicates, 1);
});

// ---- review round 2 ----

test("floor decides alone only when the current pair has at least the floor's own cells; else the test must agree", () => {
  const f = noiseFloor(run(30, (i) => ({ named: i < 6 }), { app: "a" }), run(30, (i) => ({ named: i < 8 }), { app: "a" }));
  assert.ok(f.apps.a.named >= 0.05 && f.apps.a.named < 0.1);
  assert.equal(f.appCells.a.named, 30);
  // 18 of 30 later answers fail; 12 survive; 6/12 to 7/12 is one answer
  const before = run(30, (i) => ({ named: i < 6 }), { app: "a" });
  const thin = run(30, (i) => (i >= 12 ? { error: "boom", model: "" } : { named: i < 7 }), { app: "a" });
  const r = compareRuns(before, thin, { floor: f });
  assert.equal(r.apps.a.named.n, 12);
  assert.equal(r.apps.a.named.verdict, "within noise");
  // with every cell surviving, the floor alone still decides a big move
  const full = compareRuns(before, run(30, (i) => ({ named: i < 18 }), { app: "a" }), { floor: f });
  assert.equal(full.apps.a.named.verdict, "likely real");
  // a thin pair with a big move still passes when the test agrees
  const bigThin = compareRuns(run(30, () => ({ named: false }), { app: "a" }), run(30, (i) => (i >= 12 ? { error: "x", model: "" } : { named: true }), { app: "a" }), { floor: f });
  assert.equal(bigThin.apps.a.named.verdict, "likely real");
});

test("partial later run: unasked questions are 'not asked', and only ids missing from promptIds are 'removed'", () => {
  const before = run(4);
  const after = run(2);
  const plain = comparable(before, after);
  assert.ok(plain.reasons.some((s) => /Not asked in the new run/.test(s) && /p2/.test(s)));
  assert.ok(!plain.reasons.some((s) => /Questions removed/.test(s)));
  const ids = { jobs: ["p0", "p1", "p2", "p3"] };
  const withIds = comparable(before, after, { promptIds: ids });
  assert.ok(withIds.reasons.some((s) => /Not asked in the new run/.test(s) && /p3/.test(s)));
  assert.ok(!withIds.reasons.some((s) => /Questions removed/.test(s)));
  const dropped = comparable(before, after, { promptIds: { jobs: ["p0", "p1"] } });
  assert.ok(dropped.reasons.some((s) => /Questions removed: jobs\/p2, jobs\/p3/.test(s)));
  const added = comparable(run(2), [...run(2), row({ promptId: "n1", prompt: "q" })], { promptIds: { jobs: ["p0", "p1", "n1"] } });
  assert.ok(added.reasons.some((s) => /Questions added: jobs\/n1/.test(s)));
  const notIn = comparable(run(2), [...run(2), row({ promptId: "n1", prompt: "q" })], { promptIds: { jobs: ["p0", "p1"] } });
  assert.ok(!notIn.reasons.some((s) => /Questions added/.test(s)));
  const unlisted = comparable(run(2), [...run(2), row({ promptId: "n1", prompt: "q" })]);
  assert.ok(unlisted.reasons.some((s) => /Not asked in the earlier run/.test(s) && /n1/.test(s)));
  assert.ok(!unlisted.reasons.some((s) => /Questions added/.test(s)));
  assert.equal(compareRuns(before, after, { promptIds: "junk" }).comparable.ok, true);
});

test("an engine that failed for every cell in the earlier run is said plainly once", () => {
  const before = [...run(3), ...run(3, () => ({ error: "x", model: "" }), { engine: "claude" })];
  const after = [...run(3), ...run(3, () => ({}), { engine: "claude", model: "c1" })];
  const c = comparable(before, after);
  assert.equal(c.reasons.filter((s) => /All claude answers failed in the earlier run\./.test(s)).length, 1);
  assert.ok(!c.reasons.some((s) => /later run/.test(s)));
});

test("a failed row does not hide a rewording", () => {
  const before = run(3);
  const after = run(3, (i) => (i === 1 ? { error: "x", model: "", prompt: "new words" } : {}));
  const c = comparable(before, after);
  assert.ok(c.reasons.some((s) => /reworded/.test(s) && /p1/.test(s)));
  assert.equal(c.cells.length, 2);
  assert.ok(!c.reasons.some((s) => /model changed/i.test(s)));
});
