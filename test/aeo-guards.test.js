import test from "node:test";
import assert from "node:assert/strict";
import { isMeasured, rowMeasured, analyse, summarise, summaryMarkdown, headlines, rankable, twoProportionTest, rankOptions } from "../src/lib/aeo/lib.js";

const app = { slug: "jobs", ours: ["OrbJobs"], competitors: ["Jobber", "Joist"], prompts: [{ id: "p1", tag: "buyer", text: "q" }] };
const LONG = "x".repeat(80);
const make = (text, engine = "chatgpt", extra = {}) =>
  analyse({ app, prompt: app.prompts[0], engine, model: "m", date: "d", text, sources: [], ourDomains: ["orbly.example"], ...extra });
const row = (o = {}) => ({ app: "jobs", engine: "chatgpt", answer: LONG, named: false, cited: false, competitors: [], domains: [], ...o });

test("isMeasured: errors and thin answers are not measurements", () => {
  assert.equal(isMeasured(row()), true);
  assert.equal(isMeasured(row({ error: "boom" })), false);
  assert.equal(isMeasured(row({ answer: "I can't browse right now" })), false);
  assert.equal(isMeasured(row({ answer: "   " + "y".repeat(79) + "   " })), false, "trimmed first");
  assert.equal(isMeasured(row({ answer: "y".repeat(80) })), true, "exactly minChars");
  assert.equal(isMeasured(row({ answer: "y".repeat(79) })), false);
  assert.equal(isMeasured(row({ answer: "y".repeat(10) }), { minChars: 10 }), true);
  const legacy = row();
  delete legacy.answer;
  assert.equal(isMeasured(legacy), true, "legacy row with no answer text cannot be proven thin");
  assert.equal(isMeasured(null), false);
});

test("analyse adds measured and the reason", () => {
  assert.equal(make(LONG).measured, true);
  assert.equal(make(LONG).notMeasuredReason, undefined);
  assert.deepEqual([make("Sorry.").measured, make("Sorry.").notMeasuredReason], [false, "thin"]);
  const e = make("", "chatgpt", { error: "429" });
  assert.deepEqual([e.measured, e.notMeasuredReason], [false, "error"]);
});

test("summarise leaves thin and failed answers out and counts them separately", () => {
  const rows = [
    row({ named: true, position: 1, order: ["OrbJobs"], competitors: ["Jobber"] }),
    row({ answer: "no" }), // thin: short and names nobody
    row({ error: "boom", named: true }),
    row({ measured: true, named: false, order: [], position: null }),
  ];
  const [g] = summarise(rows);
  assert.deepEqual([g.asked, g.failed, g.notMeasured, g.measured, g.named], [4, 1, 2, 2, 1]);
  assert.deepEqual(g.topCompetitors, [["Jobber", 1]]);
});

test("legacy rows (no measured field) are judged on the fly; a stored flag is used when present", () => {
  const [g] = summarise([row({ named: true }), row({ answer: "short" }), row({ named: true, answer: "short", measured: true })]);
  assert.deepEqual([g.notMeasured, g.named], [1, 2]);
  const [h] = summarise([row({ named: true, error: "e", measured: true })]);
  assert.equal(h.notMeasured, 1, "an error always wins");
});

test("an all-error or all-thin group gives dashes, no crash", () => {
  const rows = [row({ error: "a" }), row({ error: "b" }), row({ answer: "hmm" })];
  const [g] = summarise(rows);
  assert.deepEqual([g.measured, g.named, g.cited, g.shareOfVoice, g.firstPlace], [0, null, null, null, null]);
  const md = summaryMarkdown("d", rows);
  assert.match(md, /\| jobs \| chatgpt \| 3 \| 2 \| – \| – \| – \| – \| 3 \|/);
  assert.match(md, /Too few answers to rank yet: 0 measured answers, 10 needed\./);
});

const many = (n, o = {}) => Array.from({ length: n }, (_, i) => row({ engine: i % 2 ? "claude" : "chatgpt", ...(typeof o === "function" ? o(i) : o) }));

test("headlines: too few measured answers means no ranking", () => {
  const h = headlines(many(9, { competitors: ["Jobber"] }), "jobs");
  assert.equal(h.tooFew, true);
  assert.deepEqual(h.competitors, []);
  assert.equal(headlines(many(10, { competitors: ["Jobber"] }), "jobs").tooFew, false);
});

test("headlines: thin and failed answers do not count toward the minimum", () => {
  const rows = [...many(9, { competitors: ["Jobber"] }), row({ answer: "no" }), row({ error: "e" })];
  assert.equal(headlines(rows, "jobs").tooFew, true);
});

test("headlines: thresholds hold exactly at each minimum", () => {
  // 20 answers; Jobber in exactly 3 (>= minCiting) over both engines, share 15%.
  const rows = many(20, (i) => ({ competitors: i < 3 ? ["Jobber"] : [], domains: i < 3 ? ["a.com"] : [] }));
  let h = headlines(rows, "jobs");
  assert.deepEqual(h.competitors, [{ name: "Jobber", answers: 3, share: 0.15, engines: 2 }]);
  assert.equal(h.domains[0].name, "a.com");
  // one fewer citing answer
  h = headlines(many(20, (i) => ({ competitors: i < 2 ? ["Jobber"] : [] })), "jobs");
  assert.deepEqual(h.competitors, []);
  // exactly minShare: 5% of 100 answers is 5 answers
  const hundred = many(100, (i) => ({ competitors: i < 5 ? ["Jobber"] : i < 9 ? ["Joist"] : [] }));
  h = headlines(hundred, "jobs");
  assert.deepEqual(h.competitors.map((c) => c.name), ["Jobber"], "5% passes, 4% (and 4 answers) does not");
  // a single engine is not enough
  h = headlines(many(20, { engine: "claude", competitors: ["Jobber"] }), "jobs");
  assert.deepEqual(h.competitors, []);
  assert.equal(h.tooFew, false);
  // options override
  h = headlines(many(20, { engine: "claude", competitors: ["Jobber"] }), "jobs", { minEngines: 1 });
  assert.equal(h.competitors.length, 1);
});

test("headlines: names merge case-insensitively, count once per answer, and filter by app", () => {
  const rows = [
    ...many(10, (i) => ({ competitors: i < 4 ? ["Jobber", "jobber"] : [] })),
    row({ app: "other", competitors: ["Zed"] }),
  ];
  rows[0].competitors = ["jobber"];
  const h = headlines(rows, { slug: "jobs" });
  assert.deepEqual(h.competitors.map((c) => [c.name, c.answers]), [["jobber", 4]]);
});

test("rankable filters plain items", () => {
  const items = [{ name: "a", answers: 3, share: 0.05, engines: 2 }, { name: "b", answers: 2, share: 0.5, engines: 2 }, { name: "c", answers: 9, share: 0.9, engines: 1 }];
  assert.deepEqual(rankable(items).map((i) => i.name), ["a"]);
  assert.deepEqual(rankable(null), []);
});

test("twoProportionTest matches known values", () => {
  const t = twoProportionTest(50, 100, 30, 100);
  assert.ok(Math.abs(t.diff - 0.2) < 1e-12);
  assert.ok(Math.abs(t.z - 2.8868) < 1e-3);
  assert.ok(Math.abs(t.p - 0.003892) < 2e-5, String(t.p));
  assert.ok(Math.abs(twoProportionTest(60, 100, 40, 100).p - 0.00466) < 2e-4, "z=2.828 gives p of about 0.0047");
  const same = twoProportionTest(10, 50, 10, 50);
  assert.deepEqual([same.diff, same.z, same.p], [0, 0, 1]);
  assert.ok(twoProportionTest(10, 100, 30, 100).z < 0 && twoProportionTest(10, 100, 30, 100).p < 0.01, "sign flips, p stays two-sided");
});

test("twoProportionTest gives p null when it cannot be run", () => {
  assert.equal(twoProportionTest(1, 0, 1, 10).p, null);
  assert.equal(twoProportionTest(1, 10, 0, 0).p, null);
  assert.equal(twoProportionTest(0, 10, 0, 20).p, null, "pooled rate 0");
  assert.equal(twoProportionTest(10, 10, 20, 20).p, null, "pooled rate 1");
  assert.equal(twoProportionTest(11, 10, 1, 10).p, null, "x above n");
  assert.equal(twoProportionTest(NaN, 10, 1, 10).p, null);
});

test("summaryMarkdown: Not measured column and a raw-counts section when there are too few answers", () => {
  const rows = [row({ competitors: ["Jobber"], domains: ["a.com"] }), row({ answer: "no" })];
  const md = summaryMarkdown("d", rows);
  assert.match(md, /Share of voice \| Not measured \|/);
  assert.match(md, /## jobs: headline competitors and sources/);
  assert.match(md, /Too few answers to rank yet: 1 measured answer, 10 needed\./);
  assert.match(md, /Competitors named \(raw counts, not a ranking\): Jobber \(1\)/);
  assert.match(md, /Sources cited \(raw counts, not a ranking\): a\.com \(1\)/);
  assert.doesNotMatch(md, /most/i, "no unguarded ranking wording anywhere");
});

test("summaryMarkdown: per-engine lists are labelled raw counts, even when the headline clears the bar", () => {
  const md = summaryMarkdown("d", many(20, (i) => ({ competitors: i < 6 ? ["Jobber"] : [], domains: i < 6 ? ["a.com"] : [] })));
  const perEngine = md.split("## jobs, chatgpt")[1];
  assert.match(perEngine, /Competitors named \(raw counts, not a ranking\): Jobber \(3\)/);
  assert.match(perEngine, /Sources cited \(raw counts, not a ranking\): a\.com \(3\)/);
  assert.doesNotMatch(perEngine, /most/i);
});

test("summaryMarkdown: singular and plural for measured answers", () => {
  assert.match(summaryMarkdown("d", [row()]), /1 measured answer, 10 needed/);
  assert.match(summaryMarkdown("d", [row(), row()]), /2 measured answers, 10 needed/);
});

const withSources = (text, urls) => make(text, "chatgpt", { sources: urls.map((url) => ({ url })) });

test("a short answer that names us, a competitor or cites a domain is measured", () => {
  assert.equal(make("Use OrbJobs.").measured, true, "names us");
  assert.equal(make("Try Joist.").measured, true, "names a competitor");
  const cited = withSources("Use it.", ["https://orbly.example/jobs"]);
  assert.equal(cited.measured, true, "cites a domain");
  assert.equal(cited.notMeasuredReason, undefined);
  assert.equal(make("Use OrbJobs by orbly.example").measured, true);
});

test("a short answer naming nobody and citing nothing is thin; an error still wins", () => {
  const t = make("I can't browse right now");
  assert.deepEqual([t.measured, t.notMeasuredReason], [false, "thin"]);
  assert.equal(make("See https://jobber.com").measured, false, "a bare URL in text is not a name");
  const e = make("Use OrbJobs.", "chatgpt", { error: "429" });
  assert.deepEqual([e.measured, e.notMeasuredReason], [false, "error"]);
});

test("summaryMarkdown headlines only what clears the bar", () => {
  const rows = many(20, (i) => ({ competitors: i < 6 ? ["Jobber"] : i < 7 ? ["Joist"] : [] }));
  const md = summaryMarkdown("d", rows);
  assert.match(md, /Competitors named most: Jobber \(6 answers, 30%, 2 engines\)\n/);
  assert.doesNotMatch(md.split("jobs, chatgpt")[0], /Joist/);
  assert.doesNotMatch(md, /Too few answers/);
});

test("the guards are linear on a huge answer", () => {
  const t = Date.now();
  make("a ".repeat(50000));
  assert.ok(Date.now() - t < 2000);
});

test("a short legacy row that named a competitor still counts as measured", () => {
  assert.equal(rowMeasured({ answer: "Use Jobber.", competitors: ["Jobber"], domains: [] }), true);
  assert.equal(rowMeasured({ answer: "Use Orbly.", named: true, competitors: [], domains: [] }), true);
  assert.equal(rowMeasured({ answer: "I can't browse.", competitors: [], domains: [] }), false);
});

test("undefined, NaN or non-number thresholds fall back to the defaults", () => {
  const three = many(3, { competitors: ["Jobber"] });
  for (const bad of [undefined, NaN, "5", null, Infinity, -1]) {
    const h = headlines(three, "jobs", { minAnswers: bad });
    assert.equal(h.tooFew, true, String(bad));
  }
  assert.deepEqual(rankOptions({ minCiting: NaN, minShare: 0.1 }), { ...rankOptions(), minShare: 0.1 });
  assert.deepEqual(rankOptions({ minShare: 2, minEngines: -3 }), rankOptions());
  assert.equal(rankable([{ name: "a", answers: 3, share: 0.05, engines: 2 }], { minEngines: undefined }).length, 1);
});

test("rows with no app get their own consistent headline section", () => {
  const rows = many(10, { app: undefined, competitors: ["Jobber"] }).map((r) => { delete r.app; return r; });
  const md = summaryMarkdown("d", rows);
  assert.doesNotMatch(md, /0 measured answers/);
  assert.match(md, /Competitors named most: Jobber \(10 answers/);
});
