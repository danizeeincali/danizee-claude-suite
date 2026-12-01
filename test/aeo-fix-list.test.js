import test from "node:test";
import assert from "node:assert/strict";
import { stillDropped } from "../src/lib/aeo/actions.js";
import {
  buildFacts, proposeActions, gateActions, rankActions, recoverActions, planActions, actionsMarkdown, extractNumbers, TAG_WEIGHTS, summaryMarkdown,
} from "../src/lib/aeo/lib.js";

const app = { slug: "jobs", ours: ["Orbly Jobs"], competitors: ["Jobber", "Housecall Pro"], prompts: [] };
const ours = ["orbly.example"];
const row = (o) => ({ app: "jobs", engine: "chatgpt", promptId: "p03", tag: "price", prompt: "How much does job software cost?", measured: true, named: false, competitors: [], domains: [], sources: [], ...o });
const rank = { minAnswers: 3 };

// p03: 6 measured answers, Jobber in 4, we never. p05: 3 answers, we win.
function fixture() {
  const rows = [];
  const eng = ["chatgpt", "claude", "perplexity"];
  for (let i = 0; i < 6; i++) {
    rows.push(row({ engine: eng[i % 3], competitors: i < 4 ? ["Jobber"] : i === 4 ? ["Housecall Pro"] : [], domains: i < 4 ? ["getjobber.com", "g2.com"] : [], sources: i < 4 ? ["https://getjobber.com/pricing", "https://www.g2.com/best-field-apps"] : [] }));
  }
  for (let i = 0; i < 3; i++) rows.push(row({ engine: eng[i], promptId: "p05", tag: "category", prompt: "best app for plumbers?", named: true, competitors: ["Jobber"] }));
  return rows;
}
const checks = [{ promptId: "p03", theirs: "https://getjobber.com/pricing", ours: "https://orbly.example/jobs/pricing", checks: { answersFirst: { theirs: true, ours: false }, comparisonTable: { theirs: true, ours: false }, plainPrices: { theirs: true, ours: false } } }];
const opts = { ourDomains: ours, rank, pageChecks: checks };

test("buildFacts: numbered, figures copied from the data, only this app's measured non-branded rows", () => {
  const rows = [...fixture(), row({ app: undefined, competitors: ["Jobber"] }), row({ app: "other", competitors: ["Jobber"] }), row({ branded: true, competitors: ["Jobber"] }), row({ measured: false, competitors: ["Jobber"] }), row({ error: "x", competitors: ["Jobber"] })];
  const facts = buildFacts(rows, app, opts);
  assert.deepEqual(facts.map((f) => f.id), facts.map((_, i) => `F${i + 1}`));
  const lost = facts.find((f) => f.kind === "lost");
  assert.match(lost.text, /jobs\/p03/);
  assert.match(lost.text, /4 of 6 measured answers \(67%\) named Jobber and none named us/);
  assert.equal(lost.promptId, "p03");
  assert.ok(lost.numbers.includes("4") && lost.numbers.includes("6") && lost.numbers.includes("67%"));
  const src = facts.find((f) => f.kind === "source" && f.domain === "getjobber.com");
  assert.match(src.text, /getjobber\.com .*was cited in 4 answers across 3 engines/);
  const page = facts.find((f) => f.kind === "page");
  assert.match(page.text, /Page check for jobs\/p03: their first paragraph answers the question and ours does not/);
  assert.equal(page.url, "https://orbly.example/jobs/pricing");
  // the won prompt has no lost fact; every number is in the text
  assert.ok(!facts.some((f) => f.promptId === "p05"));
  for (const f of facts) assert.deepEqual(f.numbers, extractNumbers(f.text));
});

test("buildFacts: junk input never throws and gives no facts", () => {
  for (const [r, a] of [[null, null], [[], app], [undefined, undefined], [[null, 1, "x"], app], [fixture(), { slug: "" }]]) assert.deepEqual(buildFacts(r, a, {}), []);
  const f = buildFacts(fixture(), app, { rank, pageChecks: [null, { promptId: 3 }, "x"] });
  assert.ok(f.length > 0 && !f.some((x) => x.kind === "page"));
});

test("proposeActions: one page action per lost prompt naming target, deliverable, winners, why, cites, needs", () => {
  const facts = buildFacts(fixture(), app, opts);
  const acts = proposeActions(facts);
  const a = acts.find((x) => x.kind === "page");
  assert.match(a.title, /^Write or fix the page that answers "How much does job software cost\?"/);
  assert.equal(a.target, "https://orbly.example/jobs/pricing");
  assert.match(a.deliverable, /put the answer in the first paragraph/);
  assert.match(a.deliverable, /add a comparison table/);
  assert.deepEqual(a.winners, ["Jobber", "Housecall Pro"]);
  assert.match(a.why, /getjobber\.com/);
  assert.ok(a.needs.includes("our current price and limits"));
  assert.ok(a.cites.length >= 2 && a.cites.every((id) => facts.some((f) => f.id === id)));
  assert.deepEqual(a.tags, ["price"]);
  // third-party list domain -> get listed
  const g = acts.find((x) => x.kind === "listing");
  assert.equal(g.title, "Get listed on g2.com");
  assert.ok(g.winners.includes("Jobber"));
});

test("proposeActions: no page check or no page of ours means a new page", () => {
  const none = proposeActions(buildFacts(fixture(), app, { rank, ourDomains: ours }));
  assert.match(none.find((x) => x.kind === "page").target, /^a new page/);
  const noPage = [{ ...checks[0], ours: null }];
  const f = buildFacts(fixture(), app, { rank, pageChecks: noPage });
  assert.match(proposeActions(f).find((x) => x.kind === "page").target, /^a new page/);
  assert.match(f.find((x) => x.kind === "page").text, /no page for this question/);
});

test("gateActions drops no-cite, unknown-cite and invented numbers, with plain reasons", () => {
  const facts = buildFacts(fixture(), app, opts);
  const good = proposeActions(facts)[0];
  const noCite = { ...good, id: "X1", cites: [] };
  const unknown = { ...good, id: "X2", cites: ["F99"] };
  const invented = { ...good, id: "X3", why: "Jobber won 777 answers." };
  const pctInvented = { ...good, id: "X4", why: "That is 99% of answers." };
  const junk = [null, "x", 3];
  const { kept, dropped } = gateActions([good, noCite, unknown, invented, pctInvented, ...junk], facts);
  assert.deepEqual(kept.map((a) => a.id), [good.id]);
  assert.equal(dropped.length, 7);
  const why = (id) => dropped.find((d) => d.action && d.action.id === id).reason;
  assert.match(why("X1"), /cites no fact/);
  assert.match(why("X2"), /F99.*does not exist/);
  assert.match(why("X3"), /number 777.*no cited fact/);
  assert.match(why("X4"), /number 99%/);
  assert.deepEqual(gateActions(null, null), { kept: [], dropped: [] });
});

test("gateActions: a number is allowed only if a cited fact has it, not just any fact", () => {
  const facts = [{ id: "F1", numbers: ["4"], text: "4" }, { id: "F2", numbers: ["8"], text: "8" }];
  const a = (cites, why) => ({ id: "A1", title: "t", target: "x", deliverable: "d", winners: [], why, needs: [], cites });
  assert.equal(gateActions([a(["F1"], "Seen 4 times.")], facts).kept.length, 1);
  assert.equal(gateActions([a(["F1"], "Seen 8 times.")], facts).kept.length, 0);
  assert.equal(gateActions([a(["F1", "F2"], "Seen 8 times.")], facts).kept.length, 1);
});

test("extractNumbers is linear on a 100k-char input and ignores ids like p03 and F2", () => {
  assert.deepEqual(extractNumbers("jobs/p03 F2 cites 4 of 6 (67%) and 1,200 or 3.5"), ["4", "6", "67%", "1200", "3.5"]);
  for (const s of ["1".repeat(100000), "1,".repeat(50000), "a1".repeat(50000), "9.".repeat(50000), " 1".repeat(50000), "%".repeat(100000)]) {
    const t = Date.now();
    const found = extractNumbers(s);
    assert.ok(Date.now() - t < 2000);
    assert.ok(Array.isArray(found) && (s === "%".repeat(100000) ? found.length === 0 : found.length >= 0));
  }
  const t = Date.now();
  const gated = gateActions([{ id: "A1", title: "x".repeat(100000) + " 7", target: "", deliverable: "", winners: [], why: "", needs: [], cites: ["F1"] }], [{ id: "F1", numbers: [], text: "" }]);
  assert.ok(Date.now() - t < 2000);
  assert.equal(gated.dropped.length, 1);
  assert.match(gated.dropped[0].reason, /number 7/);
});

test("rankActions scores by tag weight plus sources, marks the top third high, ties break by id", () => {
  assert.ok(TAG_WEIGHTS.price > TAG_WEIGHTS.category && TAG_WEIGHTS.category > TAG_WEIGHTS.howto);
  const mk = (id, tags, sources = []) => ({ id, tags, sources, promptIds: tags.map((_, i) => `${id}${i}`) });
  const list = [mk("A1", ["howto"]), mk("A2", ["price"]), mk("A3", ["category", "persona"]), mk("A4", ["feature"]), mk("A5", ["howto"], ["x.com", "y.com"]), mk("A6", ["howto"])];
  const r = rankActions(list, {});
  assert.deepEqual(r.map((a) => a.id), ["A3", "A2", "A5", "A1", "A4", "A6"]);
  assert.deepEqual(r.map((a) => a.impact), ["high", "high", undefined, undefined, undefined, undefined].map((v) => v || "normal"));
  assert.equal(r[0].score, TAG_WEIGHTS.category + TAG_WEIGHTS.persona);
  assert.equal(rankActions([mk("A1", ["howto"])], {})[0].impact, "high");
  assert.deepEqual(rankActions([], {}), []);
  assert.deepEqual(rankActions(null), []);
  const ten = Array.from({ length: 10 }, (_, i) => mk(`A${i + 1}`, ["price"]));
  assert.deepEqual(rankActions(ten).map((a) => a.id), ten.map((a) => a.id)); // A10 after A9
  assert.equal(rankActions(ten).filter((a) => a.impact === "high").length, 4);
});

test("rankActions: tagWeights accept only finite, non-negative numbers", () => {
  const a = { id: "A1", tags: ["price", "howto"], sources: [] };
  const base = rankActions([a])[0].score;
  assert.equal(rankActions([a], { tagWeights: { price: 10 } })[0].score, 10 + TAG_WEIGHTS.howto);
  assert.equal(rankActions([a], { tagWeights: { price: 0 } })[0].score, TAG_WEIGHTS.howto);
  for (const bad of [NaN, -1, Infinity, "5", null, undefined, {}, []]) assert.equal(rankActions([a], { tagWeights: { price: bad } })[0].score, base);
  for (const bad of [null, "x", 5, []]) assert.equal(rankActions([a], { tagWeights: bad })[0].score, base);
});

test("recoverActions: unused lost and competitor-source facts get one gated fallback each", () => {
  const facts = buildFacts(fixture(), app, opts);
  const all = proposeActions(facts);
  const none = recoverActions(facts, []);
  assert.ok(none.recovered.length >= 1);
  assert.ok(none.recovered.every((a) => a.fallback === true && a.cites.length === 1));
  assert.equal(none.dropped.length, 0);
  const usedLost = recoverActions(facts, all);
  assert.deepEqual(usedLost.recovered, []);
  // ids continue after the kept ones
  const some = recoverActions(facts, [{ ...all[0], id: "A7", cites: all[0].cites }]);
  assert.ok(some.recovered.every((a) => /^A(\d+)$/.test(a.id) && Number(a.id.slice(1)) > 7));
  // only lost and competitor-source facts are recovered, never page or other-source facts
  const kinds = new Set(none.recovered.flatMap((a) => a.cites.map((id) => facts.find((f) => f.id === id).kind)));
  assert.ok([...kinds].every((k) => k === "lost" || k === "source"));
  assert.deepEqual(recoverActions(null, null), { recovered: [], dropped: [] });
});

test("planActions: the winning case says so only when there is enough data", () => {
  const win = [];
  for (let i = 0; i < 4; i++) win.push(row({ promptId: `w${i}`, named: true, competitors: ["Jobber"] }));
  const p = planActions(win, app, { rank });
  assert.equal(p.status, "won");
  assert.equal(p.actions.length, 0);
  assert.equal(p.message, "We are named in every answered question, so there is nothing to fix this week.");
  const thin = planActions(win.slice(0, 2), app, { rank });
  assert.equal(thin.status, "too-few");
  assert.equal(thin.message, "Too few answers to plan fixes yet.");
  assert.equal(planActions(win, app, {}).status, "too-few"); // default minimum is 10
  assert.equal(planActions([], app, {}).status, "too-few");
  // thin data with a lost prompt is still not a plan
  assert.equal(planActions(fixture().slice(0, 2), app, { rank }).status, "too-few");
  // nobody named and no competitor either: not a win
  const quiet = [];
  for (let i = 0; i < 4; i++) quiet.push(row({ promptId: `q${i}`, named: false, competitors: [] }));
  const q = planActions(quiet, app, { rank });
  assert.equal(q.status, "no-competitor");
  assert.doesNotMatch(q.message, /named in every answered question/);
});

test("planActions: facts, kept ranked actions, dropped and recovered", () => {
  const p = planActions(fixture(), app, opts);
  assert.equal(p.status, "actions");
  assert.ok(p.facts.length >= 3);
  assert.ok(p.actions.length >= 2);
  assert.ok(p.actions.every((a) => a.cites.length > 0 && typeof a.score === "number" && (a.impact === "high" || a.impact === "normal")));
  assert.equal(p.actions.filter((a) => a.impact === "high").length, Math.max(1, Math.ceil(p.actions.length / 3)));
  assert.deepEqual(p.dropped, []);
  assert.equal(planActions(fixture(), app, { rank }).status, "actions");
});

test("actionsMarkdown: facts then ranked actions citing facts, plain words, dashes for unknown", () => {
  const md = actionsMarkdown(fixture(), app, opts);
  assert.match(md, /^## jobs: what to fix\n/);
  assert.ok(md.indexOf("### Facts") < md.indexOf("### Actions"));
  assert.match(md, /- F1: jobs\/p03/);
  assert.match(md, /\[F\d(, F\d)*\]/);
  assert.match(md, /High impact/);
  assert.match(md, /Write or fix the page that answers/);
  assert.match(md, /Get listed on g2\.com/);
  assert.doesNotMatch(md, /undefined|NaN|null/);
  assert.equal(md.split("\n# ").length, 1);
  const noChecks = actionsMarkdown(fixture(), app, { rank, ourDomains: ours });
  assert.match(noChecks, /a new page/);
  assert.match(actionsMarkdown(fixture().slice(0, 2), app, { rank }), /Too few answers to plan fixes yet\./);
  assert.doesNotMatch(actionsMarkdown(fixture().slice(0, 2), app, { rank }), /### Facts/);
  assert.match(actionsMarkdown([], null, {}), /^## –: what to fix/);
});

test("summaryMarkdown adds the actions section only behind opts.actions", () => {
  const rs = fixture().map((r) => ({ ...r, model: "m", date: "d" }));
  assert.doesNotMatch(summaryMarkdown("2026-12-01", rs, { rank }), /what to fix/);
  const withIt = summaryMarkdown("2026-12-01", rs, { rank, actions: { apps: [app], ourDomains: ours, pageChecks: checks } });
  assert.match(withIt, /## jobs: what to fix/);
  assert.equal(withIt.split("\n# ").length, 1);
});

// Review fixes.
test("a numbered fifth competitor does not make the page action vanish", () => {
  const names = ["Jobber", "Housecall Pro", "ServiceTitan", "Workiz", "Microsoft 365"];
  const rows = [];
  for (let i = 0; i < 6; i++) rows.push(row({ competitors: names.slice(0, 5 - (i % 2)) }));
  const facts = buildFacts(rows, app, { rank });
  const lost = facts.find((f) => f.kind === "lost");
  for (const n of lost.competitors) assert.ok(lost.text.includes(n), `${n} is named in the fact text`);
  const plan = planActions(rows, app, { rank });
  assert.equal(plan.status, "actions");
  assert.ok(plan.actions.some((a) => a.kind === "page" && !a.fallback));
});

test("whitespace-only competitors are skipped: nothing throws, with or without actions", () => {
  const rows = [];
  for (let i = 0; i < 4; i++) rows.push(row({ competitors: ["  ", ""] }));
  assert.deepEqual(buildFacts(rows, app, { rank }), []);
  assert.doesNotThrow(() => planActions(rows, app, { rank }));
  assert.doesNotThrow(() => actionsMarkdown(rows, app, { rank }));
  assert.doesNotThrow(() => summaryMarkdown("2026-12-01", rows, { rank, actions: { apps: [app], pageChecks: [] } }));
  const mixed = [...fixture(), ...[0, 1, 2, 3].map(() => row({ promptId: "p09", competitors: [" "] }))];
  const f = buildFacts(mixed, app, opts);
  assert.ok(f.some((x) => x.promptId === "p03") && !f.some((x) => x.promptId === "p09"));
});

test("listing winners are deduped case-insensitively, keeping the first spelling", () => {
  const facts = [
    { id: "F1", kind: "lost", promptId: "p1", prompt: "q one", tag: "price", competitors: ["Jobber"], numbers: [] },
    { id: "F2", kind: "lost", promptId: "p2", prompt: "q two", tag: "price", competitors: ["jobber", "Workiz"], numbers: [] },
    { id: "F3", kind: "source", domain: "g2.com", sourceType: "list-or-review", answers: 2, engines: 1, promptIds: ["p1", "p2"], numbers: [] },
  ];
  const l = proposeActions(facts).find((a) => a.kind === "listing");
  assert.deepEqual(l.winners, ["Jobber", "Workiz"]);
});

test("a page check with our page but no checks filled targets our page, not 'a new page'", () => {
  const pc = [{ promptId: "p03", theirs: "https://getjobber.com/pricing", ours: "https://orbly.example/jobs/pricing", checks: { answersFirst: { theirs: null, ours: null } } }];
  const facts = buildFacts(fixture(), app, { ...opts, pageChecks: pc });
  const page = facts.find((f) => f.kind === "page");
  assert.ok(page);
  assert.match(page.text, /Our page: https:\/\/orbly\.example\/jobs\/pricing/);
  assert.match(page.text, /not checked yet/);
  const a = proposeActions(facts).find((x) => x.kind === "page");
  assert.equal(a.target, "https://orbly.example/jobs/pricing (not checked yet)");
  assert.equal(gateActions([a], facts).kept.length, 1);
});

// Review round 2.
const SKIP_NOTE = /1 page check was skipped because it was not filled in correctly\./g;
const badCheck = [{ promptId: "p03", theirs: "not a url", ours: null, checks: {} }];

test("actionsMarkdown prints the skipped page-check note when a check was malformed", () => {
  const md = actionsMarkdown(fixture(), app, { rank, ourDomains: ours, pageChecks: badCheck });
  assert.equal((md.match(SKIP_NOTE) || []).length, 1);
  assert.doesNotMatch(actionsMarkdown(fixture(), app, { rank, ourDomains: ours, pageChecks: checks }), /skipped/);
});

test("summaryMarkdown prints the skipped note once with actions only and with gap and actions both on", () => {
  const rs = fixture().map((r) => ({ ...r, model: "m", date: "d" }));
  const only = summaryMarkdown("2026-12-01", rs, { rank, actions: { apps: [app], ourDomains: ours, pageChecks: badCheck } });
  assert.equal((only.match(SKIP_NOTE) || []).length, 1);
  const both = summaryMarkdown("2026-12-01", rs, { rank, gap: { apps: [app], ourDomains: ours, pageChecks: badCheck }, actions: { apps: [app], ourDomains: ours, pageChecks: badCheck } });
  assert.equal((both.match(SKIP_NOTE) || []).length, 1);
});

test("blank competitor names only: status is no-competitor, not none-kept", () => {
  const rows = [];
  for (let i = 0; i < 4; i++) rows.push(row({ competitors: ["  ", ""] }));
  const p = planActions(rows, app, { rank });
  assert.equal(p.status, "no-competitor");
  assert.match(p.message, /no competitor was named/);
});


test("gateActions drops an action with more numbers than the scan cap", () => {
  const nums = Array.from({ length: 501 }, (_, i) => String(i + 1));
  const facts = [{ id: "F1", kind: "lost", numbers: nums, text: "" }];
  const base = { title: "t", target: "x", deliverable: "d", winners: [], needs: [], cites: ["F1"] };
  const big = { ...base, why: nums.join(" ") };
  const ok = { ...base, why: nums.slice(0, 500).join(" ") };
  const { kept, dropped } = gateActions([big, ok], facts);
  assert.deepEqual(kept, [ok]);
  assert.match(dropped[0].reason, /too many numbers/i);
});

test("a first-pass drop whose lost fact was recovered is not counted as left out", () => {
  const page = { id: "A1", kind: "page", cites: ["F1", "F2"] };
  const listing = { id: "A2", kind: "listing", cites: ["F3", "F1"] };
  const dropped = [{ action: page, reason: "r" }, { action: listing, reason: "r" }, { action: { id: "A3", kind: "page", cites: ["F9"] }, reason: "r" }];
  const left = stillDropped(dropped, [{ id: "A4", kind: "page", fallback: true, cites: ["F1"] }]);
  assert.deepEqual(left.map((d) => d.action.id), ["A2", "A3"]);
  assert.equal(stillDropped(dropped, []).length, 3);
  assert.deepEqual(stillDropped(null, null), []);
});
