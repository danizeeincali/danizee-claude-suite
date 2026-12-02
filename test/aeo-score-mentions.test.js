import test from "node:test";
import assert from "node:assert/strict";
import { cleanAnswerText, mentionOrder, ourMentions, analyse, summarise, summaryMarkdown } from "../src/lib/aeo/lib.js";

const app = {
  slug: "jobs",
  ours: ["Jobs by Orbly", "OrbJobs"],
  competitors: ["Jobber", "Joist"],
  confusables: ["Jobs Inc"],
  prompts: [{ id: "p1", tag: "buyer", text: "q" }],
};
const run = (text, extra = {}) =>
  analyse({ app: { ...app, ...extra }, prompt: app.prompts[0], engine: "chatgpt", model: "m", date: "d", text, sources: [], ourDomains: ["orbly.example"] });
// A measured answer that names nobody: filler goes BEFORE the text.
const runLong = (text, extra = {}) => run("This is the whole of the reply that was written for the buyer question asked above. " + text, extra);

test("cleanAnswerText blanks bare URLs and citation labels, keeps link labels", () => {
  const t = cleanAnswerText("See https://jobber.com/x and www.joist.com now [1][12] 【3】 [Jobber](https://jobber.com/a) ok");
  assert.doesNotMatch(t, /jobber\.com|joist\.com|\[1\]|\[12\]|【3】|https/i);
  assert.match(t, /Jobber/);
});

test("a URL alone does not count as a mention", () => {
  const r = run("Visit https://www.jobber.com for details.");
  assert.deepEqual(r.competitors, []);
  assert.equal(r.position, null);
  assert.deepEqual(r.order, []);
});

test("citation labels are ignored, markdown link label still counts", () => {
  assert.deepEqual(run("Try Joist [1] [2].").competitors, ["Joist"]);
  assert.deepEqual(run("Try [Jobber](https://example.com/x).").competitors, ["Jobber"]);
});

test("mentionOrder is by first appearance, once each, aliases count", () => {
  const brands = [{ name: "Jobber", aliases: ["Jobber"] }, { name: "Us", aliases: ["Us", "OrbJobs"] }, { name: "Joist", aliases: ["Joist"] }];
  assert.deepEqual(mentionOrder("Joist first, then oRbJobs, then Jobber, Joist again.", brands), ["Joist", "Us", "Jobber"]);
  assert.deepEqual(mentionOrder("Jobberwocky", brands), []);
});

test("analyse order groups ours under the first name and sets position", () => {
  const r = run("Jobber is big. OrbJobs is simple. Joist is cheap.");
  assert.deepEqual(r.order, ["Jobber", "Jobs by Orbly", "Joist"]);
  assert.equal(r.position, 2);
  assert.equal(r.named, true);
  assert.deepEqual(r.namedAs, ["OrbJobs"]);
});

test("confusable sentence drops our mention, a separate sentence still counts", () => {
  assert.deepEqual(ourMentions("OrbJobs shares a name with Jobs Inc, the firm.", app), []);
  const r = run("OrbJobs shares a name with Jobs Inc. But OrbJobs is an app.");
  assert.equal(r.named, true);
  const r2 = run("OrbJobs is not Jobs Inc. Use Joist.");
  assert.equal(r2.named, false);
  assert.equal(r2.position, null);
  assert.deepEqual(r2.competitors, ["Joist"]);
});

test("shareOfVoice, firstPlace and the absent recommended layer", () => {
  const rows = [
    run("OrbJobs then Jobber."),
    run("Jobber, Joist and OrbJobs."),
    run("Nothing."),
    { ...run(""), error: "boom" },
  ];
  const [g] = summarise(rows);
  assert.equal(g.firstPlace, 1);
  assert.equal(g.shareOfVoice, 2 / 5);
  assert.equal(g.recommendedUs, null);
  assert.equal(g.recommendedFirst, null);
  assert.equal(summarise([run("Nothing.")])[0].shareOfVoice, null);
});

test("recommended layer counts our first name", () => {
  const rows = [runLong("a"), runLong("b")];
  rows[1].promptId = "p2";
  const recommended = { "p1|chatgpt": ["Jobs by Orbly", "Jobber"], "p2|chatgpt": ["Jobber", "Jobs by Orbly"] };
  const [g] = summarise(rows, { recommended });
  assert.equal(g.recommendedUs, 2);
  assert.equal(g.recommendedFirst, 1);
});

test("summaryMarkdown adds the new columns", () => {
  const rows = [run("OrbJobs then Jobber."), run("Nothing.")];
  const md = summaryMarkdown("2026-12-01", rows);
  assert.match(md, /Named first \| Share of voice/);
  assert.match(md, /\| 1 \| 50% \|/);
  assert.doesNotMatch(md, /Recommended us/);
  const md2 = summaryMarkdown("2026-12-01", rows, { recommended: { "p1|chatgpt": ["Jobs by Orbly"] } });
  assert.match(md2, /Recommended us/);
  assert.match(summaryMarkdown("d", [run("Nothing.")]), /\| – \|/);
});

test("position and order use the confusable-filtered text for our part", () => {
  const r = run("OrbJobs is not Jobs Inc. Jobber is big. OrbJobs is an app.");
  assert.deepEqual(r.order, ["Jobber", "Jobs by Orbly"]);
  assert.equal(r.position, 2);
});

test("bare domains without a scheme or www are not mentions", () => {
  assert.deepEqual(run("Visit jobber.com for details.").competitors, []);
  assert.deepEqual(run("See getjobber.com/pricing and joist.co.uk too.").competitors, []);
  assert.doesNotMatch(cleanAnswerText("Go to orbly.co.uk now"), /orbly/);
});

test("sentences ending in a period and abbreviations still work", () => {
  assert.deepEqual(run("I use Jobber.").competitors, ["Jobber"]);
  assert.deepEqual(run("Tools, e.g. Joist, are fine.").competitors, ["Joist"]);
  assert.deepEqual(run("Try Jobber. Joist is cheaper.").competitors, ["Jobber", "Joist"]);
});

test("recommended layer counts any of our names, and the table shows Recommended first", () => {
  const r = run("OrbJobs is good.");
  const opts = { recommended: { "p1|chatgpt": ["orbjobs", "Jobber"] } };
  const [g] = summarise([r], opts);
  assert.equal(g.recommendedUs, 1);
  assert.equal(g.recommendedFirst, 1);
  const md = summaryMarkdown("d", [r], opts);
  assert.match(md, /Recommended first/);
});

test("case-variant competitors are listed once, keeping the first spelling", () => {
  const r = run("Try SignNow or Orbly Sign.", { ours: ["Orbly Sign"], competitors: ["SignNow", "signNow"] });
  assert.deepEqual(r.order, ["SignNow", "Orbly Sign"]);
  assert.equal(r.position, 2);
  const [g] = summarise([r]);
  assert.equal(g.shareOfVoice, 1 / 2);
});

test("a hand-filled recommended entry that is not an array is skipped", () => {
  const r = run("Jobber.");
  for (const bad of ["Jobs by Orbly", { a: 1 }, null]) {
    const [g] = summarise([r], { recommended: { "p1|chatgpt": bad } });
    assert.equal(g.recommendedUs, 0);
    assert.equal(g.recommendedChecked, 0);
  }
  const [ok] = summarise([r], { recommended: { "p1|chatgpt": ["Jobs by Orbly"] } });
  assert.equal(ok.recommendedChecked, 1);
});

test("summary shows n of m for recommended, or a dash when none were checked", () => {
  const r = run("Jobber.");
  const some = summaryMarkdown("d", [r], { recommended: { "p1|chatgpt": ["Jobs by Orbly"] } });
  assert.match(some, /\| 1 of 1 \| 1 of 1 \|/);
  const none = summaryMarkdown("d", [r], { recommended: {} });
  assert.match(none, /\| – \| – \|/);
});

test("a bare domain with an uppercase TLD is not a mention, sentence ends still are", () => {
  assert.deepEqual(run("Visit Jobber.COM today.").competitors, []);
  assert.deepEqual(run("I use Jobber.").competitors, ["Jobber"]);
  assert.deepEqual(run("Tools, e.g. Joist.").competitors, ["Joist"]);
});

test("email addresses are blanked, not read as names", () => {
  assert.equal(run("Email hello@orbly.example for help.", { ours: ["orbly"] }).named, false);
  assert.deepEqual(run("Email support@jobber.com for help.").competitors, []);
  assert.deepEqual(run("Email support@jobber.com. Joist is cheaper.").competitors, ["Joist"]);
});

test("a TLD must be all lowercase or all uppercase to be a domain", () => {
  assert.deepEqual(run("1.Jobber is good").competitors, ["Jobber"]);
  assert.deepEqual(run("Jobber.It works").competitors, ["Jobber"]);
  assert.deepEqual(run("Visit jobber.com or Jobber.COM now.").competitors, []);
});

test("full-width sentence ends split confusable sentences", () => {
  const r = run("OrbJobs is not Jobs Inc。OrbJobs is an app。");
  assert.equal(r.named, true);
  assert.equal(run("OrbJobs is not Jobs Inc！Joist is cheaper").named, false);
});

test("legacy rows without a position field do not count as not-first", () => {
  const legacy = { ...run("OrbJobs then Jobber.") };
  delete legacy.position;
  delete legacy.order;
  assert.equal(summarise([legacy])[0].firstPlace, null);
  assert.match(summaryMarkdown("d", [legacy]), /\| – \| \d+% \|/);
  const mixed = summarise([legacy, run("OrbJobs then Jobber.")])[0];
  assert.equal(mixed.firstPlace, 1);
});

test("analyse uses the exported ourMentions and mentionOrder", () => {
  const text = "Jobber is big. OrbJobs is simple. Jobs by Orbly too.";
  const r = run(text);
  assert.deepEqual(r.namedAs, ourMentions(text, app));
  assert.deepEqual(r.order, mentionOrder(text, [
    { name: "Jobber", aliases: ["Jobber"] },
    { name: "Joist", aliases: ["Joist"] },
    { name: "Jobs by Orbly", aliases: app.ours, confusables: app.confusables },
  ]));
});

test("cleanAnswerText stays fast on a long run with no @", () => {
  const start = Date.now();
  cleanAnswerText("a".repeat(100000));
  assert.ok(Date.now() - start < 500, "took too long");
});
