import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { normaliseConfig } from "../src/lib/aeo/config.js";
import { lintPrompts, lintBranded, brandedPrompts, mixReport, analyse, summarise, summaryMarkdown } from "../src/lib/aeo/lib.js";

const config = normaliseConfig(JSON.parse(fs.readFileSync(new URL("./fixtures/aeo/config.json", import.meta.url), "utf8")));
const app = (prompts, extra = {}) => ({ slug: "x", ours: ["Orbly Widget", "Orbly"], competitors: ["Alpha", "Beta", "Gamma", "Delta"], prompts, ...extra });
const P = (id, text, extra = {}) => ({ id, tag: "category", words: "buyer", text, ...extra });
const GOOD = "What is the best widget app for a small shop?";
const problems = (prompts, extra) => lintPrompts(app(prompts, extra));
const has = (list, id, re) => list.some((p) => p.id === id && re.test(p.problem));

test("real prompts.json: zero lint problems, nothing flagged, branded list clean", () => {
  for (const a of config.apps) {
    assert.deepEqual(lintPrompts(a), [], a.slug);
    assert.deepEqual(lintBranded(a), [], a.slug);
    assert.deepEqual(mixReport(a).flags, [], a.slug);
    const b = brandedPrompts(a);
    assert.ok(b.length >= 2 && b.length <= 4, a.slug);
    assert.ok(mixReport(a).pairs >= 2, a.slug);
  }
});

test("real prompts.json: ids stay stable and unique, branded ids do not clash", () => {
  const ids = config.apps.flatMap((a) => [...a.prompts, ...a.branded].map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["inv-01", "inv-c3", "sig-20", "rot-20", "rot-c3", "job-20", "job-c3"]) assert.ok(ids.includes(id), id);
});

test("a clean prompt has no problems", () => assert.deepEqual(problems([P("a", GOOD)]), []));

test("malformed input never throws", () => {
  for (const bad of [null, undefined, 5, "x", [], {}, { prompts: "no" }, { prompts: [null, 3, "s", {}, { id: 1, text: 2 }] }, { prompts: [P("a", GOOD)], ours: "Orbly", competitors: 7 }]) {
    assert.doesNotThrow(() => lintPrompts(bad));
    assert.doesNotThrow(() => lintBranded(bad));
    assert.doesNotThrow(() => mixReport(bad));
    assert.doesNotThrow(() => brandedPrompts(bad));
    assert.ok(Array.isArray(lintPrompts(bad)));
  }
  assert.match(lintPrompts(null)[0].problem, /not an object/);
  assert.match(lintPrompts({ slug: "x" })[0].problem, /prompts/);
  const l = problems([null, { text: GOOD }, { id: "n" }]);
  assert.ok(l.some((p) => /not an object/.test(p.problem)));
  assert.ok(l.some((p) => /no id/.test(p.problem)));
  assert.ok(l.some((p) => p.id === "n" && /no text/.test(p.problem)));
  for (const p of l) assert.ok(p.id && p.problem && p.fix);
});

test("duplicate ids, unknown tag and bad words tag are reported", () => {
  const l = problems([P("a", GOOD), P("a", GOOD + " Really?"), P("b", GOOD, { tag: "nope" }), P("c", GOOD, { words: "jargon" }), P("d", GOOD, { words: undefined })]);
  assert.ok(has(l, "a", /duplicate/));
  assert.ok(has(l, "b", /not a known type/));
  assert.ok(has(l, "c", /category or buyer/));
  assert.ok(has(l, "d", /category or buyer/));
  assert.equal(problems([P("p", GOOD, { tag: "price" }), P("h", GOOD, { tag: "howto" })]).length, 0);
});

test("a discovery prompt must not name us, any case, whole word only", () => {
  assert.ok(has(problems([P("a", "Is orBLY widget any good for a small shop?")]), "a", /names us/));
  assert.ok(has(problems([P("a", "Is Orbly any good for a small shop?")]), "a", /names us/));
  assert.equal(problems([P("a", "Is Orblys the best widget app for a small shop?")]).length, 0);
});

test("bare keywords are rejected, short questions and openers are judged simply", () => {
  assert.ok(has(problems([P("a", "widget app")]), "a", /bare keyword/));
  assert.ok(has(problems([P("a", "best widget app?")]), "a", /bare keyword/));
  assert.ok(has(problems([P("a", "best widget app for small shops")]), "a", /question shape/));
  assert.equal(problems([P("a", "Find me a widget app for a small shop")]).length, 0);
  assert.equal(problems([P("a", "Best widget app for a small shop?")]).length, 0);
});

test("a list of vendors is rejected; versus may name three", () => {
  assert.ok(has(problems([P("a", "Is Alpha, Beta or Gamma the best widget app?")]), "a", /list of vendors/));
  assert.equal(problems([P("a", "Is Alpha or Beta the best widget app?")]).length, 0);
  assert.equal(problems([P("a", "Alpha vs Beta vs Gamma for a small shop: which one?", { tag: "versus" })]).length, 0);
  assert.ok(has(problems([P("a", "Alpha vs Beta vs Gamma vs Delta for a small shop: which one?", { tag: "versus" })]), "a", /list of vendors/));
});

test("this app, my project, this repo and my code are rejected", () => {
  for (const t of ["How do I improve this app for a small shop?", "What does my project need to sell widgets?", "Can you review this repo for widget sales?", "Which widget library is in my code today?"]) {
    assert.ok(has(problems([P("a", t)]), "a", /search the disk/), t);
  }
  assert.equal(problems([P("a", "Which widget app has a project view for my codes of practice?")]).length, 0);
});

test("pairs must be one category and one buyer prompt", () => {
  const ok = [P("a", GOOD, { words: "category", pair: "p1" }), P("b", "I run a shop and need widgets. What do I use?", { pair: "p1" })];
  assert.deepEqual(problems(ok), []);
  assert.ok(problems([ok[0]]).some((p) => p.id === "p1" && /pair/.test(p.problem)));
  assert.ok(problems([ok[0], { ...ok[1], words: "category" }]).some((p) => p.id === "p1"));
  assert.ok(problems([P("a", GOOD, { pair: "" })]).some((p) => /pair/.test(p.problem)));
});

test("branded list: naming ours is required, tag is branded, ids do not clash with discovery", () => {
  const b = (x) => lintBranded(app([P("a", GOOD)], { branded: x }));
  assert.deepEqual(b([{ id: "b1", tag: "branded", text: "What is Orbly Widget?" }]), []);
  assert.deepEqual(lintBranded(app([P("a", GOOD)])), []);
  assert.ok(has(b([{ id: "b1", tag: "branded", text: "What is the best widget app?" }]), "b1", /does not name us/));
  assert.ok(has(b([{ id: "b1", tag: "category", text: "What is Orbly Widget?" }]), "b1", /branded/));
  assert.ok(has(b([{ id: "a", tag: "branded", text: "What is Orbly Widget?" }]), "a", /duplicate/));
  assert.ok(has(b([{ id: "b1", tag: "branded", text: "Orbly" }]), "b1", /bare keyword/));
  assert.ok(has(b([{ id: "b1", tag: "branded", text: "Is Orbly Widget better than this app?" }]), "b1", /search the disk/));
  assert.ok(has(b("nope"), "x", /not a list/));
  assert.ok(has(b([null, { tag: "branded" }]), "#0", /not an object/));
  assert.ok(has(lintPrompts(app([P("a", "What is Orbly Widget?", { tag: "branded" })])), "a", /discovery list/));
});

test("brandedPrompts returns tagged, well-formed entries only", () => {
  const out = brandedPrompts(app([], { branded: [{ id: "b1", text: "What is Orbly Widget?" }, null, { id: "b2" }, { text: "x" }] }));
  assert.deepEqual(out, [{ id: "b1", text: "What is Orbly Widget?", tag: "branded", branded: true }]);
  assert.deepEqual(brandedPrompts(app([])), []);
  assert.deepEqual(brandedPrompts(null), []);
});

test("mixReport counts tags and words, share, missing types and pairs", () => {
  const prompts = [
    P("a", GOOD, { tag: "category", words: "category", pair: "p" }),
    P("b", GOOD, { tag: "category", pair: "p" }),
    P("c", GOOD, { tag: "persona", words: "category" }),
    P("d", GOOD, { tag: "price" }),
  ];
  const r = mixReport(app(prompts));
  assert.equal(r.total, 4);
  assert.deepEqual(r.byTag, { category: 2, persona: 1, price: 1 });
  assert.deepEqual(r.byWords, { category: 2, buyer: 2 });
  assert.equal(r.buyerShare, 0.5);
  assert.equal(r.shareFlag, null);
  assert.deepEqual(r.missing, ["alternative", "versus", "howto"]);
  assert.equal(r.pairs, 1);
  assert.ok(r.flags.some((f) => /missing question types: alternative, versus, howto/.test(f)));
  assert.ok(r.flags.some((f) => /only 1 question pair /.test(f)));
});

test("mixReport flags a buyer share below 0.3 or above 0.7, and handles junk", () => {
  const many = (n, words) => Array.from({ length: n }, (_, i) => P(`${words}${i}`, GOOD, { words }));
  assert.equal(mixReport(app([...many(8, "category"), ...many(2, "buyer")])).shareFlag, "low");
  assert.equal(mixReport(app([...many(2, "category"), ...many(8, "buyer")])).shareFlag, "high");
  assert.equal(mixReport(app([...many(7, "category"), ...many(3, "buyer")])).shareFlag, null);
  assert.equal(mixReport(app([...many(3, "category"), ...many(7, "buyer")])).shareFlag, null);
  const none = mixReport(null);
  assert.equal(none.buyerShare, null);
  assert.equal(none.total, 0);
  assert.ok(none.flags.length >= 1);
});

test("lint stays fast on very long text", () => {
  const t0 = Date.now();
  lintPrompts(app([P("a", "What " + "widget ".repeat(15000) + "?")]));
  lintBranded(app([], { branded: [{ id: "b", tag: "branded", text: "Orbly ".repeat(15000) }] }));
  assert.ok(Date.now() - t0 < 1000);
});

const ourApp = config.apps[0];
const answer = "Orbly Invoice and Joist are good picks for a plumber who needs invoices on the go from a phone.";
const rowFor = (prompt) => analyse({ app: ourApp, prompt, engine: "chatgpt", model: "m", date: "2026-12-01", text: answer, sources: [], ourDomains: ["orbly.example"] });

test("analyse marks branded rows; discovery rows carry no branded field", () => {
  assert.equal(rowFor({ id: "b1", tag: "branded", text: "What is Orbly Invoice?" }).branded, true);
  assert.equal(rowFor({ id: "b1", tag: "category", branded: true, text: "x" }).branded, true);
  assert.equal("branded" in rowFor(ourApp.prompts[0]), false);
});

test("summarise leaves branded rows out of every rate and counts them separately; legacy rows are not branded", () => {
  const scored = rowFor(ourApp.prompts[0]);
  const branded = rowFor({ id: "b1", tag: "branded", text: "What is Orbly Invoice?" });
  const { branded: _b, ...legacy } = scored;
  const rows = [scored, branded, branded, legacy];
  const [g] = summarise(rows);
  assert.equal(g.asked, 2);
  assert.equal(g.named, 2);
  assert.equal(g.branded, 2);
  assert.equal(g.shareOfVoice, 0.5);
  const [alone] = summarise([branded]);
  assert.equal(alone.asked, 0);
  assert.equal(alone.branded, 1);
  assert.equal(alone.named, null);
  const [none] = summarise([scored]);
  assert.equal(none.branded, 0);
});

test("summaryMarkdown keeps branded rows out of the table and headlines and says so", () => {
  const branded = { ...rowFor({ id: "b1", tag: "branded", text: "What is Orbly Invoice?" }), competitors: ["Joist"], domains: ["reddit.com"] };
  const md = summaryMarkdown("2026-12-01", [branded]);
  assert.match(md, /\| invoice-by-voice \| chatgpt \| 0 \| 0 \| – \|/);
  assert.match(md, /Branded accuracy questions \(those that name us\): 1 asked, 1 answered, kept out of every number above\./);
  assert.doesNotMatch(md, /Joist \(1\)|reddit\.com \(1\)/);
  assert.doesNotMatch(summaryMarkdown("2026-12-01", [rowFor(ourApp.prompts[0])]), /Branded accuracy/);
});

test("a failed branded answer is asked but not answered", () => {
  const failed = { ...rowFor({ id: "b1", tag: "branded", text: "What is Orbly Invoice?" }), error: "429" };
  assert.match(summaryMarkdown("2026-12-01", [failed]), /1 asked, 0 answered/);
});

test("brandedPrompts drops entries lintBranded rejects", () => {
  const app = { slug: "x", ours: ["Orbly Invoice"], competitors: [], prompts: [], branded: [
    { id: "b1", text: "What is Orbly Invoice and who is it for?" },
    { id: "b2", text: "What is the best invoice app for a plumber?" },
  ] };
  assert.deepEqual(brandedPrompts(app).map((p) => p.id), ["b1"]);
});

test("a discovery prompt tagged branded gets one problem, pointing to the branded list", () => {
  const app = { slug: "x", ours: ["Orbly Invoice"], competitors: [], prompts: [
    { id: "d1", tag: "branded", words: "buyer", text: "Which app should a plumber use to send invoices?" },
  ] };
  assert.deepEqual(lintPrompts(app).map((p) => p.problem), ["branded prompt in the discovery list"]);
});

test("a repeated branded id keeps the first good entry", () => {
  const app = { slug: "x", ours: ["Orbly Invoice"], competitors: [], prompts: [], branded: [
    { id: "b1", text: "What is Orbly Invoice and who is it for?" },
    { id: "b1", text: "How much does Orbly Invoice cost per month?" },
  ] };
  assert.deepEqual(brandedPrompts(app).map((p) => p.text), ["What is Orbly Invoice and who is it for?"]);
});

test("only branded: true marks a row branded", () => {
  for (const v of ["false", "no", 1]) assert.equal(rowFor({ id: "d1", tag: "category", text: "Which invoice app is best?", branded: v }).branded, undefined, String(v));
  assert.equal(rowFor({ id: "d1", tag: "category", text: "Which invoice app is best?", branded: true }).branded, true);
});
