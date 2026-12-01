import test from "node:test";
import assert from "node:assert/strict";
import {
  analyse, classifySource, cleanSourceUrl, citedSources, lostPrompts, validatePageChecks, gapReasons, gapMarkdown, summaryMarkdown,
} from "../src/lib/aeo/lib.js";

const app = { slug: "jobs", ours: ["Orbly Jobs"], competitors: ["Jobber", "Invoice Simple", "Housecall Pro"], prompts: [] };
const ours = ["orbly.example"];
const cls = (u) => classifySource(u, app, ours);

test("classifySource sorts hosts and paths into types", () => {
  assert.equal(cls("https://apps.orbly.example/jobs"), "own");
  assert.equal(cls("https://www.getjobber.com/x"), "competitor");
  assert.equal(cls("https://jobber.com/pricing"), "competitor");
  assert.equal(cls("https://www.invoicesimple.com/"), "competitor");
  assert.equal(cls("https://help.housecallpro.com/a"), "competitor");
  assert.equal(cls("https://www.reddit.com/r/hvac/comments/1"), "forum");
  assert.equal(cls("https://www.quora.com/q"), "forum");
  assert.equal(cls("https://community.example.com/t/1"), "forum");
  assert.equal(cls("https://www.youtube.com/watch"), "video");
  assert.equal(cls("https://vimeo.com/1"), "video");
  assert.equal(cls("https://github.com/a/b"), "docs-or-code");
  assert.equal(cls("https://docs.example.com/start"), "docs-or-code");
  assert.equal(cls("https://www.npmjs.com/package/x"), "docs-or-code");
  assert.equal(cls("https://blog.example.com/jobber-vs-joist"), "comparison");
  assert.equal(cls("https://blog.example.com/alternatives-to-x"), "comparison");
  assert.equal(cls("https://blog.example.com/best-field-apps"), "list-or-review");
  assert.equal(cls("https://blog.example.com/top-10-apps"), "list-or-review");
  assert.equal(cls("https://www.g2.com/products/x"), "list-or-review");
  assert.equal(cls("https://www.capterra.com/p/1"), "list-or-review");
  assert.equal(cls("https://www.trustpilot.com/review/x"), "list-or-review");
  assert.equal(cls("https://www.techcrunch.com/2026/a"), "news");
  assert.equal(cls("https://example.org/about"), "other");
});

test("classifySource: ours beats everything, a competitor host beats a path word, junk never throws", () => {
  assert.equal(cls("https://orbly.example/best-apps"), "own");
  assert.equal(cls("https://jobber.com/compare/jobber-vs-x"), "competitor");
  assert.equal(cls("https://github.com/x/best-of"), "docs-or-code");
  for (const bad of ["", "not a url", null, undefined, 42, {}, "http://", "https://%zz", "x".repeat(5000)]) assert.equal(classifySource(bad, app, ours), "other");
  assert.equal(classifySource("https://jobber.com", null, null), "other");
  assert.equal(classifySource("https://jobber.com", { competitors: "x" }, "orbly.example"), "other");
  assert.equal(classifySource("https://notorbly.example/", app, ours), "other");
});

test("cleanSourceUrl drops query and fragment; analyse keeps cleaned, capped sources", () => {
  assert.equal(cleanSourceUrl("https://A.com/p?utm=1#x"), "https://a.com/p");
  assert.equal(cleanSourceUrl("javascript:alert(1)"), null);
  assert.equal(cleanSourceUrl("nope"), null);
  const sources = Array.from({ length: 30 }, (_, i) => ({ url: `https://s${i}.com/p?utm_source=${i}#f` }));
  const row = analyse({ app, prompt: { id: "p1", tag: "category", text: "q" }, engine: "chatgpt", model: "m", date: "d", text: "Jobber is good.", sources, ourDomains: ours });
  assert.equal(row.sources.length, 20);
  assert.ok(row.sources.every((s) => !s.includes("?") && !s.includes("#")));
  assert.equal(row.domains.length, 30);
  assert.equal(row.promptId, "p1");
});

const row = (o) => ({ app: "jobs", engine: "chatgpt", promptId: "p1", prompt: "best app?", measured: true, named: false, competitors: [], domains: [], sources: [], ...o });

test("citedSources counts measured non-branded rows of one app only", () => {
  const rows = [
    row({ domains: ["jobber.com", "reddit.com"], sources: ["https://jobber.com/pricing", "https://reddit.com/r/x"] }),
    row({ engine: "claude", domains: ["jobber.com"], sources: ["https://jobber.com/a"] }),
    row({ domains: ["jobber.com"], branded: true }),
    row({ domains: ["jobber.com"], measured: false }),
    row({ domains: ["jobber.com"], error: "x" }),
    row({ app: undefined, domains: ["jobber.com"] }),
    row({ app: "other", domains: ["jobber.com"] }),
    row({ app: "jobs", domains: ["blog.com"] }),
  ];
  const c = citedSources(rows, app, { ourDomains: ours });
  assert.equal(c.measured, 3);
  const j = c.domains.find((d) => d.domain === "jobber.com");
  assert.deepEqual([j.answers, j.engines, j.type], [2, 2, "competitor"]);
  assert.equal(c.domains.find((d) => d.domain === "reddit.com").type, "forum");
  assert.equal(c.domains.find((d) => d.domain === "blog.com").type, "other"); // legacy: domain only
  assert.equal(c.byType.find((t) => t.type === "competitor").answers, 2);
  assert.equal(citedSources([], app).domains.length, 0);
  assert.equal(citedSources(null, null).measured, 0);
});

test("lostPrompts finds prompts where competitors were named and we never were", () => {
  const rows = [
    row({ promptId: "a", competitors: ["Jobber"], domains: ["blog.com", "jobber.com"], sources: ["https://blog.com/best-apps", "https://jobber.com/x"] }),
    row({ promptId: "a", engine: "claude", competitors: ["Jobber", "Housecall Pro"], domains: ["blog.com"], sources: ["https://blog.com/best-apps"] }),
    row({ promptId: "b", competitors: ["Jobber"] }),
    row({ promptId: "b", engine: "claude", named: true, competitors: ["Jobber"] }),
    row({ promptId: "c", competitors: [] }),
    row({ promptId: "d", competitors: ["Jobber"], measured: false }),
    row({ promptId: "e", competitors: ["Jobber"], branded: true }),
    row({ promptId: undefined, competitors: ["Jobber"] }),
    row({ promptId: "f", competitors: ["Jobber"], app: "other" }),
    row({ promptId: "g", competitors: ["Jobber"], named: undefined }),
  ];
  const lost = lostPrompts(rows, app, { ourDomains: ours });
  assert.deepEqual(lost.map((l) => l.promptId), ["a"]);
  assert.deepEqual(lost[0].competitors.map((c) => [c.name, c.answers]), [["Jobber", 2], ["Housecall Pro", 1]]);
  assert.equal(lost[0].prompt, "best app?");
  assert.equal(lost[0].answers, 2);
  assert.equal(lost[0].sources[0].type, "competitor");
  assert.equal(lost[0].sources[1].url, "https://blog.com/best-apps");
  assert.equal(lost[0].sources[1].answers, 2);
  assert.deepEqual(lostPrompts([], app), []);
});

const ok = { promptId: "a", theirs: "https://jobber.com/x", ours: "https://orbly.example/y", checks: {} };

test("validatePageChecks skips and reports bad entries", () => {
  const input = [
    { ...ok, checks: { answersFirst: { theirs: true, ours: false } } },
    null, "str", { ...ok, promptId: "" }, { ...ok, theirs: "nope" }, { ...ok, ours: "nope" }, { ...ok, ours: undefined },
    { ...ok, checks: { answersFirst: { theirs: "yes", ours: false } } },
    { ...ok, checks: { bogus: { theirs: true, ours: true } } },
    { ...ok, checks: null },
    { ...ok, promptId: "a" },
  ];
  const { valid, skipped } = validatePageChecks(input);
  assert.equal(valid.length, 1);
  assert.equal(skipped.length, 10);
  assert.ok(skipped.every((s) => typeof s.index === "number" && s.reason));
  assert.equal(validatePageChecks("junk").valid.length, 0);
  assert.equal(validatePageChecks(undefined).skipped.length, 0);
  assert.equal(validatePageChecks({ ...ok }).valid.length, 1);
});

const lostA = { promptId: "a", prompt: "best app?", competitors: [], sources: [], answers: 1 };

test("gapReasons names the reason, or says not checked, never guesses", () => {
  const checked = { promptId: "a", theirs: "https://jobber.com/x", ours: "https://orbly.example/y", checks: {
    answersFirst: { theirs: true, ours: false }, plainPrices: { theirs: true, ours: false }, comparisonTable: { theirs: false, ours: false }, honestDate: { theirs: true, ours: null },
  } };
  const [r] = gapReasons([lostA], [checked]);
  assert.deepEqual(r.reasons, ["answersFirst", "plainPrices"]);
  assert.match(r.line, /first paragraph/i);
  assert.match(r.line, /prices/i);
  assert.doesNotMatch(r.line, /table/i);
  assert.match(gapReasons([lostA], [])[0].line, /Not checked yet/);
  assert.match(gapReasons([lostA], null)[0].line, /Not checked yet/);
  assert.match(gapReasons([lostA], [{ ...checked, ours: null }])[0].line, /We have no page for this question/);
  assert.match(gapReasons([lostA], [{ ...checked, checks: {} }])[0].line, /Not checked yet/);
  const same = gapReasons([lostA], [{ ...checked, checks: { answersFirst: { theirs: true, ours: true } } }])[0];
  assert.match(same.line, /no difference/i);
  assert.deepEqual(same.reasons, []);
  assert.deepEqual(gapReasons(null, null), []);
});

const rows12 = () => [
  ...Array.from({ length: 12 }, (_, i) => row({ engine: i % 2 ? "claude" : "chatgpt", promptId: "a", competitors: ["Jobber"], domains: ["jobber.com"], sources: ["https://jobber.com/p"] })),
];

test("gapMarkdown: raw counts when too few answers, ranked list when enough, lost prompts with reasons", () => {
  const few = gapMarkdown(rows12().slice(0, 3), app, [], { ourDomains: ours });
  assert.match(few, /Where answers get their facts/);
  assert.match(few, /raw counts, not a ranking/);
  assert.match(few, /Questions we lose/);
  assert.match(few, /Not checked yet/);
  const many = gapMarkdown(rows12(), app, [{ ...ok, checks: { plainPrices: { theirs: true, ours: false } } }, "bad"], { ourDomains: ours });
  assert.doesNotMatch(many, /raw counts, not a ranking/);
  assert.match(many, /jobber\.com/);
  assert.match(many, /competitor/);
  assert.match(many, /best app\?/);
  assert.match(many, /prices/i);
  assert.match(many, /1 page check was skipped/);
  const none = gapMarkdown([], app, [], {});
  assert.match(none, /No measured answers yet/);
  assert.match(none, /No lost questions/);
});

test("summaryMarkdown includes the gap section only behind opts.gap", () => {
  const rs = rows12().map((r) => ({ ...r, date: "d", tag: "category", ourName: "Orbly Jobs", topCompetitors: [] }));
  const plain = summaryMarkdown("2026-12-01", rs, {});
  assert.doesNotMatch(plain, /Where answers get their facts/);
  const withGap = summaryMarkdown("2026-12-01", rs, { gap: { apps: [app], ourDomains: ours, pageChecks: [] } });
  assert.match(withGap, /Where answers get their facts/);
});

test("regex-free paths stay fast on 100k-char urls and rows", () => {
  const big = "https://a.com/" + "best-".repeat(20000);
  let t = Date.now();
  assert.equal(classifySource(big, app, ours), "other");
  assert.equal(cleanSourceUrl(big), null);
  const rows = [row({ domains: ["a.com"], sources: [big], competitors: ["Jobber"] })];
  citedSources(rows, app); lostPrompts(rows, app); gapMarkdown(rows, app, []);
  assert.ok(Date.now() - t < 1000);
});

test("classifySource: competitorDomains map, 5-letter contains rule, generic names need an exact label", () => {
  const a = {
    slug: "x", competitors: ["Jobber", "Square Invoices", "Zoho Invoice", "Wave", "Preview", "Excel", "Sign Dropbox"],
    competitorDomains: { jobber: ["getjobber.com"], "Zoho Invoice": ["zoho.com"], Wave: ["waveapps.com", 5, ""], Bad: "nope" },
  };
  const c = (u) => classifySource(u, a, ours);
  assert.equal(c("https://zoho.com/invoice"), "competitor");
  assert.equal(c("https://www.zoho.com/invoice/pricing"), "competitor");
  assert.equal(c("https://help.waveapps.com/x"), "competitor");
  assert.equal(c("https://notwaveapps.com/x"), "other");
  assert.equal(c("https://squareup.com/us/en"), "competitor"); // "square" is 6 letters
  assert.equal(c("https://zohoinvoice.example.org/"), "competitor"); // full name, exact label not needed
  assert.equal(c("https://waveform.com/"), "other"); // "wave" is under 5 letters: exact or map only
  assert.equal(c("https://wave.com/"), "competitor");
  assert.equal(c("https://preview.com/"), "competitor"); // label exactly the name
  assert.equal(c("https://previewing-houses.com/"), "other"); // generic name, label only contains it
  assert.equal(c("https://excellent.com/"), "other");
  assert.equal(c("https://excel.com/"), "competitor");
  assert.equal(classifySource("https://zoho.com/", { competitors: [], competitorDomains: null }, ours), "other");
  assert.equal(classifySource("https://zoho.com/", { competitors: ["X"], competitorDomains: [] }, ours), "other");
  assert.equal(classifySource("https://orbly.example/", a, ours), "own");
});

test("summaryMarkdown: gap sections use ## with ### sub-headings, no H1; skipped checks reported once", () => {
  const two = [...rows12(), ...rows12().map((r) => ({ ...r, app: "jobs2" }))];
  const rs = two.map((r) => ({ ...r, date: "d", tag: "category", ourName: "Orbly Jobs", topCompetitors: [] }));
  const apps = [app, { ...app, slug: "jobs2" }];
  const md = summaryMarkdown("2026-12-01", rs, { gap: { apps, ourDomains: ours, pageChecks: [{ ...ok }, "bad", 7] } });
  assert.doesNotMatch(md, /^# \S+: competitor gap/m);
  assert.match(md, /^## jobs: competitor gap$/m);
  assert.match(md, /^## jobs2: competitor gap$/m);
  assert.match(md, /^### Where answers get their facts$/m);
  assert.match(md, /^### Questions we lose$/m);
  assert.doesNotMatch(md, /^## (Where answers get their facts|Questions we lose)$/m);
  assert.equal(md.match(/page checks? w(as|ere) skipped/g).length, 1);
  assert.match(md, /2 page checks were skipped/);
  assert.ok(md.indexOf("2 page checks were skipped") > md.lastIndexOf("### Questions we lose"));
  // direct calls keep ## and their own skipped line
  const direct = gapMarkdown(rows12(), app, ["bad"], {});
  assert.match(direct, /^## Where answers get their facts$/m);
  assert.match(direct, /1 page check was skipped/);
  assert.doesNotMatch(gapMarkdown(rows12(), app, ["bad"], { headingLevel: 3, skippedNote: false }), /skipped/);
  assert.match(gapMarkdown(rows12(), app, [], { headingLevel: 3 }), /^### Where answers get their facts$/m);
});

test("long (~2000 char) valid urls with many path words stay fast", () => {
  const url = "https://blog.example.com/" + "best-top-review-vs-".repeat(100) + "end";
  assert.ok(url.length > 1900 && url.length <= 2048);
  const t = Date.now();
  for (let i = 0; i < 200; i++) classifySource(url, app, ours);
  const rows = Array.from({ length: 50 }, () => row({ domains: ["blog.example.com"], sources: [url], competitors: ["Jobber"] }));
  assert.equal(classifySource(url, app, ours), "comparison");
  citedSources(rows, app, { ourDomains: ours });
  assert.equal(lostPrompts(rows, app, { ourDomains: ours }).length, 1);
  gapMarkdown(rows, app, []);
  assert.ok(Date.now() - t < 1000);
});

// ---- review fixes ----
const lostApp = { slug: "jobs", ours: ["Orbly Jobs"], competitors: ["Jobber"], prompts: [] };
const rowFor = (sources) => analyse({ app: lostApp, prompt: { id: "p1", tag: "category", text: "q" }, engine: "chatgpt", model: "m", date: "d", text: "Jobber.", sources: sources.map((url) => ({ url })), ourDomains: ["orbly.example"] });

test("cleanSourceUrl returns null when percent-encoding pushes it past the limit; summary survives", () => {
  const long = `https://blog.example.com/${"é".repeat(700)}`;
  assert.ok(long.length < 2048);
  assert.equal(cleanSourceUrl(long), null);
  const row = rowFor([long, "https://blog.example.com/ok"]);
  assert.deepEqual(row.sources, ["https://blog.example.com/ok"]);
  const lostRow = { ...row, sources: [long, "https://blog.example.com/ok"], domains: ["blog.example.com"] };
  const md = summaryMarkdown("2026-12-01", [lostRow], { gap: { apps: [lostApp], ourDomains: ["orbly.example"], pageChecks: [] } });
  assert.match(md, /competitor gap/);
  assert.ok(lostPrompts([lostRow], lostApp).length >= 0);
});

test("query params that identify a page are kept (sorted); tracking ones and fragments dropped", () => {
  assert.equal(cleanSourceUrl("https://www.youtube.com/watch?v=aaa&utm_source=x#t=3"), "https://youtube.com/watch?v=aaa");
  assert.equal(cleanSourceUrl("https://a.com/p?b=2&a=1&fbclid=z&ref=tw&gclid=1&mc_cid=1&mc_eid=2&srsltid=3&ref_src=x&utm_medium=m"), "https://a.com/p?a=1&b=2");
  assert.equal(cleanSourceUrl("https://a.com/p?utm_source=x"), "https://a.com/p");
  const row = rowFor(["https://youtube.com/watch?v=aaa", "https://youtube.com/watch?v=bbb", "https://youtube.com/watch?utm_x=1&v=aaa", "https://youtube.com/watch?v=aaa&utm_source=q"]);
  assert.deepEqual(row.sources, ["https://youtube.com/watch?v=aaa", "https://youtube.com/watch?v=bbb"]);
  assert.equal(cleanSourceUrl("https://a.com/p?b=1&a=2"), cleanSourceUrl("https://a.com/p?a=2&b=1"));
});

test("a configured competitor domain stops that name's loose first-word match", () => {
  const a = { slug: "x", ours: ["X"], competitors: ["Square Invoices", "Toast", "Dropbox Sign"], competitorDomains: { "Square Invoices": ["squareup.com"], Toast: ["toasttab.com"], "Dropbox Sign": ["hellosign.com"] }, prompts: [] };
  const c = (u) => classifySource(u, a, []);
  assert.notEqual(c("https://www.squarespace.com/x"), "competitor");
  assert.notEqual(c("https://www.toastmasters.org/x"), "competitor");
  assert.notEqual(c("https://www.dropbox.com/x"), "competitor");
  assert.equal(c("https://squareup.com/x"), "competitor");
  assert.equal(c("https://pos.toasttab.com/x"), "competitor");
});

test("configured domains written with www., spaces or capitals still match", () => {
  const a = { slug: "x", ours: ["X"], competitors: ["Zed"], competitorDomains: { Zed: [" WWW.Zedapp.com "] }, prompts: [] };
  assert.equal(classifySource("https://zedapp.com/a", a, []), "competitor");
  assert.equal(classifySource("https://www.mine.com/a", a, [" www.Mine.com "]), "own");
});
