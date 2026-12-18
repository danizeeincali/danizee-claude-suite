// Site readiness for AI crawlers. Every test uses an injected get (in-memory or file-backed): no sockets, no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  CRAWLERS, BROWSER_UA, parseRobots, robotsAllows, robotsPatternMatches, visibleText, jsonLdTypes, canonicalOf, hasNoindex,
  hasPlainPrices, pageLinks, parseSitemap, sitemapAge, pickSample, pagePriority, registrableDomain, sameSite, isBlockedResponse,
  normaliseDomain, checkSite, readinessReport, makeFetchGet, LIMITS, cp1252Controls,
} from "../src/lib/aeo/readiness.js";
import { makeFixtureGet } from "../src/lib/aeo/readiness-fixture.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(here, "fixtures", "aeo", "readiness");
const CLI = path.join(here, "..", "src", "lib", "aeo", "cli.js");
const NOWHERE = fs.mkdtempSync(path.join(os.tmpdir(), "aeo-cwd-"));
const NOW = new Date("2026-12-01T00:00:00Z");

// ---------- crawlers ----------
test("CRAWLERS lists search and user bots apart from training bots", () => {
  const kind = (t) => CRAWLERS.find((c) => c.token === t)?.kind;
  for (const t of ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Perplexity-User", "Claude-SearchBot", "Claude-User", "Googlebot", "Bingbot"]) assert.ok(["search", "user"].includes(kind(t)), t);
  for (const t of ["GPTBot", "ClaudeBot", "Google-Extended", "CCBot", "Applebot-Extended", "meta-externalagent"]) assert.equal(kind(t), "training", t);
  for (const c of CRAWLERS) assert.ok(c.ua.toLowerCase().includes(c.token.toLowerCase()), `${c.token} UA carries its token`);
  assert.match(BROWSER_UA, /Mozilla/);
});

// ---------- robots.txt ----------
const ROBOTS = `# comment
User-agent: *
Disallow: /private
Allow: /private/ok

User-agent: GPTBot
User-agent: perplexitybot
Disallow: /pricing
Disallow: /tmp/*.pdf$

User-agent: CCBot
Disallow: /

User-agent: Bingbot
Disallow:

Sitemap: https://example.com/sitemap.xml
`;

test("parseRobots groups consecutive user-agent lines and collects Sitemap lines", () => {
  const r = parseRobots(ROBOTS);
  assert.deepEqual(r.sitemaps, ["https://example.com/sitemap.xml"]);
  const g = r.groups.find((x) => x.agents.includes("gptbot"));
  assert.deepEqual(g.agents, ["gptbot", "perplexitybot"]);
  assert.equal(g.rules.length, 2);
});

test("robotsAllows matches the product token case-insensitively and falls back to *", () => {
  const r = parseRobots(ROBOTS);
  assert.equal(robotsAllows(r, "GPTBot", "/pricing"), false);
  assert.equal(robotsAllows(r, "PerplexityBot", "/pricing/team"), false);
  assert.equal(robotsAllows(r, "gptbot", "/private"), true, "a named group replaces *");
  assert.equal(robotsAllows(r, "ClaudeBot", "/private/x"), false, "* applies");
  assert.equal(robotsAllows(r, "ClaudeBot", "/private/ok/1"), true, "longer Allow wins");
  assert.equal(robotsAllows(r, "CCBot", "/"), false);
  assert.equal(robotsAllows(r, "Bingbot", "/private"), true, "empty Disallow blocks nothing");
  assert.equal(robotsAllows(r, "CCBot", "/robots.txt"), true, "robots.txt itself is always allowed");
  assert.equal(robotsAllows(parseRobots(""), "GPTBot", "/"), true);
  assert.equal(robotsAllows(null, "GPTBot", "/"), true);
});

test("robots wildcards: * anywhere, $ anchors the end, Allow wins a tie", () => {
  const r = parseRobots(ROBOTS);
  assert.equal(robotsAllows(r, "GPTBot", "/tmp/a/b.pdf"), false);
  assert.equal(robotsAllows(r, "GPTBot", "/tmp/a/b.pdf?x=1"), true, "$ anchors");
  assert.equal(robotsPatternMatches("/a*b*c", "/a-x-b-y-c-z"), true);
  assert.equal(robotsPatternMatches("/a*b*c$", "/a-x-b-y-c-z"), false);
  assert.equal(robotsPatternMatches("/a*c$", "/abcabc"), true);
  assert.equal(robotsPatternMatches("/*", "/anything"), true);
  assert.equal(robotsPatternMatches("/x$", "/x"), true);
  const tie = parseRobots("User-agent: *\nDisallow: /page\nAllow: /page\n");
  assert.equal(robotsAllows(tie, "Googlebot", "/page"), true);
  const tie2 = parseRobots("User-agent: *\nDisallow: /p*e\nAllow: /pa*\n");
  assert.equal(robotsAllows(tie2, "Googlebot", "/page"), true);
});

test("robots rules spread over several groups for the same agent are merged", () => {
  const r = parseRobots("User-agent: GPTBot\nDisallow: /a\n\nUser-agent: gptbot\nDisallow: /b\n");
  assert.equal(robotsAllows(r, "GPTBot", "/a"), false);
  assert.equal(robotsAllows(r, "GPTBot", "/b"), false);
});

test("robots parsing and matching stay linear on 100k-char input", () => {
  const huge = "User-agent: *\nDisallow: /" + "*a".repeat(50_000) + "$\n";
  const t0 = performance.now();
  const r = parseRobots(huge);
  robotsAllows(r, "GPTBot", "/" + "a".repeat(100_000) + "b");
  robotsPatternMatches("/" + "*a".repeat(50_000), "/" + "ab".repeat(50_000));
  parseRobots("x".repeat(100_000));
  assert.ok(performance.now() - t0 < 500, `took ${performance.now() - t0}ms`);
});

// ---------- HTML checks ----------
test("visibleText drops script, style and tags and collapses spaces", () => {
  const html = `<html><head><style>p{color:red}</style><script>var a = "<p>hidden</p>";</script></head><body><h1>Hello &amp; welcome</h1>\n<p>Plain   text</p><SCRIPT type="x">bad()</SCRIPT></body></html>`;
  assert.equal(visibleText(html), "Hello & welcome Plain text");
  assert.equal(visibleText(""), "");
  assert.equal(visibleText("<div id=root></div><script src=app.js></script>"), "");
  assert.equal(visibleText("<p>open <script>never closed"), "open");
});

test("jsonLdTypes reads @type from objects, arrays and @graph, and skips bad JSON", () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization"}</script>
<script type='application/ld+json'>[{"@type":["Product","Thing"]},{"@graph":[{"@type":"Offer"}]}]</script>
<script type="application/ld+json">{not json</script>`;
  assert.deepEqual(jsonLdTypes(html), ["Organization", "Product", "Thing", "Offer"]);
  assert.deepEqual(jsonLdTypes("<p>none</p>"), []);
});

test("canonical, noindex (meta and header) and plain prices", () => {
  assert.equal(canonicalOf(`<link rel="canonical" href="https://x.test/a">`, "https://x.test/b"), "https://x.test/a");
  assert.equal(canonicalOf(`<link href="/a" rel="Canonical">`, "https://x.test/b"), "https://x.test/a");
  assert.equal(canonicalOf(`<p>none</p>`, "https://x.test/b"), null);
  assert.equal(hasNoindex(`<meta name="robots" content="noindex, follow">`, {}), true);
  assert.equal(hasNoindex(`<meta content="index" name="robots">`, {}), false);
  assert.equal(hasNoindex(`<p></p>`, { "x-robots-tag": "noindex" }), true);
  assert.equal(hasPlainPrices("Pro is $9.99 a month"), true);
  assert.equal(hasPlainPrices("Team £ 12 per seat"), true);
  assert.equal(hasPlainPrices("USD 40 a year"), true);
  assert.equal(hasPlainPrices("Contact us for pricing"), false);
  assert.equal(hasPlainPrices("$ signs only $"), false);
});

test("pageLinks resolves hrefs and drops non-http links", () => {
  const links = pageLinks(`<a href="/pricing">p</a><a href='https://docs.x.test/'>d</a><a href="mailto:a@b">m</a><a href="#top">t</a><a href=blog>b</a>`, "https://x.test/");
  assert.deepEqual(links, ["https://x.test/pricing", "https://docs.x.test/", "https://x.test/blog"]);
});

test("HTML helpers stay linear on 100k-char hostile HTML", () => {
  const hostile = "<".repeat(30_000) + "<script" + " a=".repeat(20_000) + "<a href=\"" + "x".repeat(20_000) + "$".repeat(10_000) + "1".repeat(10_000);
  const t0 = performance.now();
  visibleText(hostile); jsonLdTypes(hostile); canonicalOf(hostile, "https://x.test/"); hasNoindex(hostile, {}); hasPlainPrices(hostile);
  pageLinks(hostile, "https://x.test/"); parseSitemap(hostile);
  visibleText("<p>" + "a ".repeat(50_000)); hasPlainPrices("$ ".repeat(50_000));
  assert.ok(performance.now() - t0 < 1000, `took ${performance.now() - t0}ms`);
});

// ---------- sitemap ----------
test("parseSitemap reads locs and lastmods; sitemapAge flags none or older than 180 days", () => {
  const sm = parseSitemap(`<urlset><url><loc>https://x.test/a</loc><lastmod>2026-11-01</lastmod></url><url><loc> https://x.test/b </loc></url></urlset>`);
  assert.deepEqual(sm.locs, ["https://x.test/a", "https://x.test/b"]);
  assert.equal(sm.isIndex, false);
  assert.deepEqual(sitemapAge(sm.lastmods, NOW), { newest: "2026-11-01", days: 30, stale: false });
  assert.equal(sitemapAge(["2023-01-02T10:00:00Z", "garbage"], NOW).stale, true);
  assert.deepEqual(sitemapAge([], NOW), { newest: null, days: null, stale: true });
  assert.equal(parseSitemap("<sitemapindex><sitemap><loc>https://x.test/s1.xml</loc></sitemap></sitemapindex>").isIndex, true);
});

// ---------- sampling ----------
test("pickSample keeps the same host, dedupes, orders by priority and caps at N", () => {
  const urls = ["https://x.test/privacy", "https://x.test/team", "https://x.test/blog/one", "https://x.test/pricing", "https://x.test/pricing#a",
    "https://other.test/pricing", "https://x.test/compare/rival", "https://x.test/features", "https://x.test/", "https://x.test/about", "https://x.test/a.png"];
  const s = pickSample(urls, "https://x.test/", 5);
  assert.deepEqual(s, ["https://x.test/pricing", "https://x.test/features", "https://x.test/compare/rival", "https://x.test/blog/one", "https://x.test/about"]);
  assert.ok(pagePriority("/pricing") < pagePriority("/terms"));
  assert.equal(pickSample(urls, "https://x.test/", 0).length, 7, "bad N keeps the default 12 (all 7 here)");
  assert.equal(pickSample(urls, "https://x.test/", NaN).length, 7);
  assert.equal(pickSample(urls, "https://x.test/", "3").length, 7, "wrong type keeps the default");
  assert.equal(pickSample(urls, "https://x.test/", 1).length, 1);
});

test("registrable domain and same-site redirects", () => {
  assert.equal(registrableDomain("www.shop.example.co.uk"), "example.co.uk");
  assert.equal(registrableDomain("docs.example.com"), "example.com");
  assert.equal(sameSite("https://www.x.test/a", "https://x.test/"), true);
  assert.equal(sameSite("https://evil.test/a", "https://x.test/"), false);
  assert.equal(sameSite("http://x.test.evil.test/", "https://x.test/"), false);
});

test("normaliseDomain accepts a bare domain or URL and refuses junk", () => {
  assert.equal(normaliseDomain("Example.com"), "example.com");
  assert.equal(normaliseDomain("https://www.example.com/path?q"), "www.example.com");
  assert.equal(normaliseDomain("not a domain"), null);
  assert.equal(normaliseDomain(""), null);
  assert.equal(normaliseDomain("localhost"), null);
  assert.equal(normaliseDomain(undefined), null);
});

test("isBlockedResponse spots block statuses and challenge pages", () => {
  assert.equal(isBlockedResponse({ status: 403, text: "" }), true);
  assert.equal(isBlockedResponse({ status: 429, text: "" }), true);
  assert.equal(isBlockedResponse({ status: 200, text: "<title>Just a moment...</title>" }), true);
  assert.equal(isBlockedResponse({ status: 200, text: "<h1>Welcome</h1>" }), false);
  assert.equal(isBlockedResponse({ error: "timeout" }), false, "a failure is not a block");
});

// ---------- the fetch adapter (fake fetch, no network) ----------
function fakeFetch(routes, seen = []) {
  return async (url, init) => {
    seen.push({ url, init });
    const r = routes[url];
    if (!r) throw new Error("ENOTFOUND");
    const body = r.body ?? "";
    return { status: r.status ?? 200, headers: new Headers(r.headers ?? {}), body: new Blob([body]).stream() };
  };
}

test("makeFetchGet follows redirects only to the same site, GET only, no cookies, caps bytes", async () => {
  const seen = [];
  const get = makeFetchGet(fakeFetch({
    "https://x.test/": { status: 301, headers: { location: "https://www.x.test/" } },
    "https://www.x.test/": { status: 200, headers: { "content-type": "text/html", "set-cookie": "a=b" }, body: "hello world" },
    "https://x.test/out": { status: 302, headers: { location: "https://evil.test/" } },
    "https://x.test/big": { status: 200, body: "z".repeat(5000) },
    "https://x.test/loop": { status: 302, headers: { location: "/loop" } },
  }, seen), { maxBytes: 1000, timeoutMs: 1000 });
  const a = await get("https://x.test/", { userAgent: "GPTBot/1.0" });
  assert.equal(a.status, 200);
  assert.equal(a.url, "https://www.x.test/");
  assert.equal(a.text, "hello world");
  assert.equal(a.headers["content-type"], "text/html");
  for (const s of seen) {
    assert.equal(s.init.method, "GET");
    assert.equal(s.init.redirect, "manual");
    assert.equal(s.init.credentials, "omit");
    assert.equal(s.init.headers["user-agent"], "GPTBot/1.0");
    assert.equal(s.init.headers.cookie, undefined);
  }
  const b = await get("https://x.test/out", { userAgent: "x" });
  assert.match(b.error, /another site/);
  assert.ok(!seen.some((s) => s.url.startsWith("https://evil.test")));
  const c = await get("https://x.test/big", { userAgent: "x" });
  assert.equal(c.text.length, 1000);
  assert.equal(c.truncated, true);
  assert.match((await get("https://x.test/loop", { userAgent: "x" })).error, /redirect/);
  assert.match((await get("https://nowhere.test/", { userAgent: "x" })).error, /ENOTFOUND/);
});

// ---------- the orchestrator on the file fixture ----------
async function fixtureRun(opts = {}) {
  return checkSite("example-shop.test", { get: makeFixtureGet(FIXTURE), now: NOW, ...opts });
}

test("checkSite on the fixture finds each planted problem", async () => {
  const r = await fixtureRun();
  const robotsBlocked = (token) => r.robots.blocked.filter((b) => b.token === token).map((b) => b.path);
  assert.ok(robotsBlocked("GPTBot").includes("/pricing"));
  assert.ok(robotsBlocked("PerplexityBot").includes("/pricing"));
  assert.deepEqual(robotsBlocked("OAI-SearchBot"), []);
  assert.deepEqual(r.firewall.blocked.map((b) => b.token), ["ClaudeBot"]);
  assert.equal(r.firewall.blocked[0].status, 403);
  assert.ok(r.pages.find((p) => p.url.endsWith("/app")).problems.includes("js-only"));
  assert.ok(r.pages.find((p) => p.url.endsWith("/old-page")).problems.includes("noindex"));
  assert.ok(r.pages.find((p) => p.url.endsWith("/features")).problems.includes("canonical-elsewhere"));
  assert.equal(r.pricing.plainPrices, true);
  assert.ok(r.homepage.jsonLd.includes("Organization"));
  assert.equal(r.homepage.canonical, "https://example-shop.test/");
  assert.equal(r.llms.present, false);
  assert.equal(r.sitemap.stale, true);
  assert.equal(r.sitemap.newest, "2023-03-01");
  assert.ok(r.couldNotCheck.some((c) => c.url.endsWith("/blog/broken")));
  assert.deepEqual(r.subdomains.map((s) => s.host), ["docs.example-shop.test"]);
  assert.ok(r.requests <= LIMITS.maxRequests);
  // pricing comes before the blog, legal pages last
  const order = r.pages.map((p) => new URL(p.url).pathname);
  assert.ok(order.indexOf("/pricing") < order.indexOf("/privacy"));
});

test("--pages caps the sample, and a bad value keeps the default", async () => {
  assert.equal((await fixtureRun({ pages: 2 })).pages.length + (await fixtureRun({ pages: 2 })).couldNotCheck.filter((c) => c.kind === "page").length, 2);
  const def = await fixtureRun({ pages: -4 });
  assert.equal(def.sampleSize, 12);
});

test("the request cap is honoured and its overflow lands in Could not check", async () => {
  const r = await fixtureRun({ maxRequests: 5 });
  assert.equal(r.requests, 5);
  assert.ok(r.couldNotCheck.some((c) => /request limit/.test(c.reason)));
});

test("a homepage that fails as a browser is a could-not-check, not a firewall finding", async () => {
  const get = async () => ({ error: "connection refused" });
  const r = await checkSite("example-shop.test", { get, now: NOW });
  assert.deepEqual(r.firewall.blocked, []);
  assert.ok(r.couldNotCheck.length > 0);
  const md = readinessReport(r);
  assert.match(md, /## Could not check/);
  assert.doesNotMatch(md, /## Blocks AI answers[^\n]*[\s\S]*connection refused[\s\S]*## Could not check/);
});

test("a subdomain is checked only when the homepage links to it", async () => {
  const pages = {
    "https://y.test/": "<a href='https://blog.y.test/'>blog</a><p>" + "word ".repeat(100) + "</p>",
  };
  const asked = [];
  const get = async (url) => { asked.push(url); return pages[url] ? { status: 200, headers: {}, text: pages[url], url } : { status: 404, headers: {}, text: "", url }; };
  const r = await checkSite("y.test", { get, now: NOW });
  assert.deepEqual(r.subdomains.map((s) => s.host), ["blog.y.test"]);
  assert.ok(!asked.some((u) => u.includes("docs.y.test") || u.includes("help.y.test")));
});

test("checkSite refuses a junk domain", async () => {
  await assert.rejects(checkSite("not a domain", { get: async () => ({ error: "x" }) }), /domain/);
});

// ---------- the report ----------
test("readinessReport speaks plainly and keeps the three lists apart", async () => {
  const md = readinessReport(await fixtureRun());
  assert.match(md, /^# Site readiness for AI crawlers: example-shop\.test/);
  const blocks = md.split("## Blocks AI answers (search and assistant bots)")[1].split("\n## ")[0];
  const choice = md.split("## Your choice: AI training bots")[1].split("\n## ")[0];
  const could = md.split("## Could not check")[1].split("\n## ")[0];
  assert.match(blocks, /PerplexityBot/);
  assert.doesNotMatch(blocks, /GPTBot/, "training bots are not in Blocks answers");
  assert.match(choice, /GPTBot/);
  assert.match(md, /ClaudeBot.*403/);
  assert.match(md, /by IP/i);
  assert.equal(md.match(/by IP/gi).length, 1, "the spoofing note is said once");
  assert.match(could, /blog\/broken/);
  assert.doesNotMatch(blocks, /blog\/broken/);
  assert.match(md, /llms\.txt/);
  assert.match(md, /2023-03-01/);
  assert.match(md, /only works with JavaScript|without JavaScript/);
  assert.match(md, /noindex/);
  for (const line of md.split("\n")) assert.ok(!line.startsWith("# ") || line.startsWith("# Site readiness"), "one H1");
});

// ---------- the CLI ----------
test("cli.js readiness runs on the fixture with zero network and exits 0", () => {
  const r = spawnSync(process.execPath, [CLI, "readiness", "example-shop.test", "--fixture", FIXTURE], { cwd: NOWHERE, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /# Site readiness for AI crawlers: example-shop\.test/);
  assert.match(r.stdout, /## Blocks AI answers/);
  assert.match(r.stdout, /## Could not check/);
  const bad = spawnSync(process.execPath, [CLI, "readiness", "--fixture", FIXTURE], { cwd: NOWHERE, encoding: "utf8" });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /domain/);
});

// ---------- review fixes ----------
import { onSite } from "../src/lib/aeo/readiness.js";

const textPage = (extra = "") => `<html><head><title>Shop</title></head><body>${extra}<p>${"plain words about the shop ".repeat(40)}</p></body></html>`;
const section = (md, name) => md.split(`## ${name}`)[1].split("\n## ")[0];

test("onSite allows only the typed host, its www twin and its subdomains: no public-suffix guessing", () => {
  assert.equal(onSite("https://x.vercel.app/a", "x.vercel.app"), true);
  assert.equal(onSite("https://www.x.vercel.app/", "x.vercel.app"), true);
  assert.equal(onSite("https://docs.x.vercel.app/", "x.vercel.app"), true);
  for (const other of ["https://y.vercel.app/", "https://evil.myshopify.com/", "https://y.github.io/", "https://y.netlify.app/", "https://y.pages.dev/"]) {
    assert.equal(onSite(other, "x.vercel.app"), false, other);
  }
  assert.equal(onSite("https://other.co.il/", "shop.co.il"), false);
  assert.equal(onSite("https://other.com.tr/", "shop.com.tr"), false);
  assert.equal(onSite("https://x.com/", "www.x.com"), true, "x.com is the twin of www.x.com");
  assert.equal(onSite("https://www.x.com/", "x.com"), true);
  assert.equal(onSite("https://x.com.evil.test/", "x.com"), false);
  assert.equal(onSite("https://evilx.com/", "x.com"), false);
  assert.equal(onSite("ftp://x.com/", "x.com"), false);
  assert.equal(onSite("not a url", "x.com"), false);
  assert.equal(sameSite("https://y.vercel.app/", "https://x.vercel.app/"), false);
  assert.equal(sameSite("https://other.co.il/", "https://shop.co.il/"), false);
});

test("makeFetchGet refuses a redirect to another tenant on a shared host", async () => {
  const seen = [];
  const get = makeFetchGet(fakeFetch({
    "https://x.vercel.app/": { status: 302, headers: { location: "https://y.vercel.app/" } },
    "https://shop.co.il/": { status: 301, headers: { location: "https://other.co.il/" } },
  }, seen), { timeoutMs: 1000 });
  assert.match((await get("https://x.vercel.app/", { userAgent: "x" })).error, /another site \(y\.vercel\.app\)/);
  assert.match((await get("https://shop.co.il/", { userAgent: "x" })).error, /another site \(other\.co\.il\)/);
  assert.ok(!seen.some((s) => /y\.vercel|other\.co/.test(s.url)));
});

test("makeFetchGet refuses redirects that drop to http or name a port", async () => {
  const seen = [];
  const get = makeFetchGet(fakeFetch({
    "https://x.test/down": { status: 301, headers: { location: "http://x.test/" } },
    "https://x.test/port": { status: 302, headers: { location: "https://x.test:8443/" } },
  }, seen), { timeoutMs: 1000 });
  assert.match((await get("https://x.test/down", { userAgent: "x" })).error, /http/);
  assert.match((await get("https://x.test/port", { userAgent: "x" })).error, /port/);
  assert.equal(seen.length, 2, "neither redirect was followed");
});

test("checkSite refuses Sitemap lines, sitemap-index children and redirects to other tenants, and lists them under Could not check", async () => {
  const asked = [];
  const pages = {
    "https://x.vercel.app/": textPage("<a href='https://docs.y.vercel.app/'>docs</a>"),
    "https://x.vercel.app/robots.txt": "User-agent: *\nAllow: /\nSitemap: https://y.vercel.app/sitemap.xml\n",
    "https://x.vercel.app/sitemap.xml": "<sitemapindex><sitemap><loc>https://z.vercel.app/s.xml</loc></sitemap></sitemapindex>",
  };
  const get = async (url) => { asked.push(url); return pages[url] ? { status: 200, headers: {}, text: pages[url], url } : { status: 404, headers: {}, text: "", url }; };
  const r = await checkSite("x.vercel.app", { get, now: NOW });
  assert.ok(!asked.some((u) => /\/\/(?:y|z|docs\.y)\.vercel\.app/.test(u)), asked.join(" "));
  assert.deepEqual(r.subdomains, []);
  assert.ok(r.couldNotCheck.some((c) => c.url === "https://y.vercel.app/sitemap.xml" && /another site/.test(c.reason)));
  assert.ok(r.couldNotCheck.some((c) => c.url === "https://z.vercel.app/s.xml" && /another site/.test(c.reason)));
  const could = section(readinessReport(r), "Could not check");
  assert.match(could, /y\.vercel\.app\/sitemap\.xml`: .*another site/);
});

test("the request cap counts every redirect hop, and the report prints the true count", async () => {
  const seen = [];
  const routes = {};
  const hosts = ["https://x.test"];
  for (const p of ["/", "/robots.txt", "/llms.txt", "/sitemap.xml", "/pricing"]) {
    routes[`https://x.test${p}`] = { status: 301, headers: { location: `https://x.test/a${p}` } };
    routes[`https://x.test/a${p}`] = { status: 301, headers: { location: `https://x.test/b${p}` } };
    routes[`https://x.test/b${p}`] = { status: 200, headers: { "content-type": "text/html" }, body: textPage() };
  }
  void hosts;
  const get = makeFetchGet(fakeFetch(routes, seen), { timeoutMs: 1000 });
  const r = await checkSite("x.test", { get, now: NOW, maxRequests: 7 });
  assert.ok(seen.length <= 7, `made ${seen.length} fetches`);
  assert.equal(r.requests, seen.length);
  assert.match(readinessReport(r), new RegExp(`\\(${seen.length} requests\\)`));
  assert.ok(r.couldNotCheck.some((c) => /request limit/.test(c.reason)));
  const full = [];
  const r2 = await checkSite("x.test", { get: makeFetchGet(fakeFetch(routes, full), { timeoutMs: 1000 }), now: NOW });
  assert.equal(r2.requests, full.length, "each hop is counted");
  assert.ok(r2.requests > 20);
});

test("isBlockedResponse: a normal page carrying Cloudflare's script or a footer is not a block", () => {
  const normal = textPage(`<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script><footer>DDoS protection by Cloudflare</footer>`);
  assert.equal(isBlockedResponse({ status: 200, text: normal }), false);
  assert.equal(isBlockedResponse({ status: 200, text: "<title>Attention Required! | Cloudflare</title>" }), true);
  assert.equal(isBlockedResponse({ status: 200, text: "<html><head><title>Access denied</title></head><body>Sorry</body></html>" }), true);
  assert.equal(isBlockedResponse({ status: 200, text: `<html><body><div id="cf-chl-widget"></div><script src="/cdn-cgi/challenge-platform/h/b/orchestrate"></script>Checking your browser</body></html>` }), true, "a marker with almost no text is a challenge");
  assert.equal(isBlockedResponse({ status: 503, text: normal }), true);
});

test("when nothing could be fetched, Blocks answers lists no finding and says it is incomplete", async () => {
  const r = await checkSite("example-shop.test", { get: async () => ({ error: "connection refused" }), now: NOW });
  const md = readinessReport(r);
  const blocks = section(md, "Blocks AI answers");
  assert.doesNotMatch(blocks, /^- /m, "no bullets under Blocks answers");
  assert.match(blocks, /incomplete/i);
  assert.match(section(md, "Could not check"), /connection refused/);
});

test("a homepage that turns a browser away with 403 stays under Blocks answers", async () => {
  const get = async (url) => (url === "https://z.test/" ? { status: 403, headers: {}, text: "<title>Forbidden</title>", url } : { status: 404, headers: {}, text: "", url });
  const md = readinessReport(await checkSite("z.test", { get, now: NOW }));
  assert.match(section(md, "Blocks AI answers"), /^- .*homepage.*403/m);
});

test("a linked pricing page that answers 404 or 500 is not reported as found", async () => {
  for (const status of [404, 500]) {
    const pages = { "https://p.test/": textPage("<a href='/pricing'>Pricing</a><a href='/plans'>Plans</a>") };
    const get = async (url) => (pages[url] ? { status: 200, headers: {}, text: pages[url], url } : { status: url.includes("/p") && url !== "https://p.test/" ? status : 404, headers: {}, text: "", url });
    const r = await checkSite("p.test", { get, now: NOW });
    assert.equal(r.pricing.found, false, `status ${status}`);
  }
});

test("cli.js readiness --fixture with no folder or a bad manifest prints one line and exits 1", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "readiness-"));
  fs.writeFileSync(path.join(dir, "manifest.json"), "{ not json");
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "readiness-"));
  for (const args of [["--fixture"], ["--fixture", dir], ["--fixture", empty]]) {
    const r = spawnSync(process.execPath, [CLI, "readiness", "example-shop.test", ...args], { cwd: NOWHERE, encoding: "utf8" });
    assert.equal(r.status, 1, args.join(" "));
    assert.equal(r.stderr.trim().split("\n").length, 1, r.stderr);
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
  const bad = spawnSync(process.execPath, [CLI, "readiness", "example-shop.test", "--fixture", dir], { cwd: NOWHERE, encoding: "utf8" });
  assert.match(bad.stderr, /^Could not read .*manifest\.json: /);
});

// ---------- second review round ----------
// A small in-memory site: `routes` maps url -> { status, text, headers } (or a function of userAgent); anything else is 404.
function siteGet(routes, asked = []) {
  return async (url, { userAgent } = {}) => {
    asked.push({ url, userAgent });
    let r = routes[url];
    if (typeof r === "function") r = r(userAgent);
    if (!r) return { status: 404, headers: {}, text: "", url };
    if (r.error) return { error: r.error };
    return { status: r.status ?? 200, headers: r.headers ?? {}, text: r.text ?? "", url };
  };
}

test("firewall: a bot fetch that is rate limited (429, or 503 with no challenge) goes to Could not check, not Blocks answers", async () => {
  let botFetches = 0;
  const home = (ua) => {
    if (ua === BROWSER_UA) return { status: 200, text: textPage() };
    botFetches++;
    if (botFetches > 3 && botFetches % 2 === 0) return { status: 429, text: "Too many requests" };
    if (botFetches > 3) return { status: 503, text: "<html><body>Service unavailable, try later</body></html>" };
    return { status: 200, text: textPage() };
  };
  const r = await checkSite("rl.test", { get: siteGet({ "https://rl.test/": home, "https://rl.test/robots.txt": { text: "User-agent: *\nAllow: /\n" } }), now: NOW });
  assert.deepEqual(r.firewall.blocked, [], "rate limiting is not a firewall block");
  const md = readinessReport(r);
  assert.doesNotMatch(section(md, "Blocks AI answers"), /firewall turns/);
  assert.doesNotMatch(section(md, "Your choice"), /firewall turns/);
  const could = section(md, "Could not check");
  assert.match(could, /as \S+: answered 429, which may be rate limiting/);
  assert.match(could, /as \S+: answered 503, which may be rate limiting/);
});

test("firewall: 401/403 and a 503 challenge page stay blocks", async () => {
  const home = (ua) => {
    if (ua === BROWSER_UA) return { status: 200, text: textPage() };
    if (/GPTBot/.test(ua)) return { status: 401, text: "" };
    if (/ClaudeBot/.test(ua)) return { status: 403, text: "" };
    if (/PerplexityBot/.test(ua)) return { status: 503, text: "<title>Just a moment...</title>" };
    return { status: 200, text: textPage() };
  };
  const r = await checkSite("fw.test", { get: siteGet({ "https://fw.test/": home }), now: NOW });
  assert.deepEqual(r.firewall.blocked.map((b) => b.token).sort(), ["ClaudeBot", "GPTBot", "PerplexityBot"]);
});

test("llms.txt, the sitemap and the /pricing guess: 5xx/429/401/403 are unknown (Could not check), 404/410/other 4xx are absent", async () => {
  for (const status of [500, 503, 429, 401, 403]) {
    const routes = { "https://u.test/": { text: textPage() }, "https://u.test/robots.txt": { text: "User-agent: *\nAllow: /\n" } };
    for (const p of ["/llms.txt", "/sitemap.xml", "/pricing"]) routes[`https://u.test${p}`] = { status, text: "" };
    const r = await checkSite("u.test", { get: siteGet(routes), now: NOW });
    assert.equal(r.llms, null, `llms ${status}`);
    assert.equal(r.sitemap, null, `sitemap ${status}`);
    assert.ok(r.pricing === null || r.pricing.unknown === true, `pricing ${status}`);
    const md = readinessReport(r);
    const other = section(md, "Other problems found");
    assert.doesNotMatch(other, /no llms\.txt/i, `llms ${status}`);
    assert.doesNotMatch(other, /No sitemap/, `sitemap ${status}`);
    assert.doesNotMatch(other, /No pricing page/, `pricing ${status}`);
    const could = section(md, "Could not check");
    for (const p of ["/llms.txt", "/sitemap.xml", "/pricing"]) assert.match(could, new RegExp(`${p.replace(".", "\\.")}\`: .*${status}`), `${p} ${status}`);
  }
  for (const status of [404, 410, 400]) {
    const routes = { "https://u.test/": { text: textPage() }, "https://u.test/robots.txt": { text: "User-agent: *\nAllow: /\n" } };
    for (const p of ["/llms.txt", "/sitemap.xml", "/pricing"]) routes[`https://u.test${p}`] = { status, text: "" };
    const r = await checkSite("u.test", { get: siteGet(routes), now: NOW });
    assert.equal(r.llms.present, false, `llms ${status}`);
    assert.equal(r.sitemap.found, false, `sitemap ${status}`);
    assert.equal(r.pricing.found, false, `pricing ${status}`);
    assert.ok(!r.pricing.unknown);
    const other = section(readinessReport(r), "Other problems found");
    assert.match(other, /No pricing page/);
    assert.match(other, /No sitemap/);
    assert.match(other, /no llms\.txt/i);
  }
});

test("checkSite refuses non-https and named-port addresses on the first request too, and lists them under Could not check", async () => {
  const asked = [];
  const routes = {
    "https://hp.test/": { text: textPage("<a href='http://hp.test/about'>About</a><a href='https://hp.test/features'>F</a>") },
    "https://hp.test/robots.txt": { text: "User-agent: *\nAllow: /\nSitemap: https://hp.test:8443/sitemap.xml\n" },
    "https://hp.test/features": { text: textPage() },
  };
  const r = await checkSite("hp.test", { get: siteGet(routes, asked), now: NOW });
  assert.ok(!asked.some((a) => a.url.startsWith("http://") || a.url.includes(":8443")), asked.map((a) => a.url).join(" "));
  assert.ok(r.couldNotCheck.some((c) => c.url === "http://hp.test/about" && /http/.test(c.reason)));
  assert.ok(r.couldNotCheck.some((c) => c.url === "https://hp.test:8443/sitemap.xml" && /port 8443/.test(c.reason)));
  const could = section(readinessReport(r), "Could not check");
  assert.match(could, /8443/);
  assert.match(could, /about/);
});

test("makeFetchGet refuses a first request that is plain http or names a port", async () => {
  const seen = [];
  const get = makeFetchGet(fakeFetch({ "http://x.test/": { body: "hi" }, "https://x.test:8443/": { body: "hi" } }, seen), { timeoutMs: 1000 });
  assert.match((await get("http://x.test/", { userAgent: "x" })).error, /http/);
  assert.match((await get("https://x.test:8443/", { userAgent: "x" })).error, /port 8443/);
  assert.equal(seen.length, 0);
});

test("robots.txt: a challenge or blocked answer is could-not-check on the main site and on subdomains; a subdomain 5xx/429 is not allow-all", async () => {
  const challenge = { status: 200, text: "<title>Just a moment...</title>" };
  for (const rb of [challenge, { status: 403, text: "" }, { status: 401, text: "" }]) {
    const r = await checkSite("rb.test", { get: siteGet({ "https://rb.test/": { text: textPage() }, "https://rb.test/robots.txt": rb }), now: NOW });
    assert.equal(r.robots, null, JSON.stringify(rb));
    assert.ok(r.couldNotCheck.some((c) => c.kind === "robots" && c.url === "https://rb.test/robots.txt"), JSON.stringify(rb));
  }
  for (const sr of [{ status: 500, text: "" }, { status: 429, text: "" }, { status: 403, text: "" }, challenge]) {
    const routes = {
      "https://s.test/": { text: textPage("<a href='https://docs.s.test/'>Docs</a>") },
      "https://s.test/robots.txt": { text: "User-agent: *\nAllow: /\n" },
      "https://docs.s.test/robots.txt": sr,
      "https://docs.s.test/": { text: textPage() },
    };
    const r = await checkSite("s.test", { get: siteGet(routes), now: NOW });
    const sub = r.subdomains.find((s) => s.host === "docs.s.test");
    assert.equal(sub.robotsChecked, false, JSON.stringify(sr));
    assert.ok(r.couldNotCheck.some((c) => c.url === "https://docs.s.test/robots.txt"), JSON.stringify(sr));
  }
  const routes = {
    "https://s.test/": { text: textPage("<a href='https://docs.s.test/'>Docs</a>") },
    "https://docs.s.test/": { text: textPage() },
  };
  const r = await checkSite("s.test", { get: siteGet(routes), now: NOW });
  const sub = r.subdomains.find((s) => s.host === "docs.s.test");
  assert.equal(sub.robotsChecked, true, "a 404 robots.txt is checked: no rules");
  assert.ok(!r.couldNotCheck.some((c) => c.url === "https://docs.s.test/robots.txt"));
});

function streamOf(chunks) {
  let i = 0;
  return new ReadableStream({ pull(ctrl) { if (i < chunks.length) ctrl.enqueue(new TextEncoder().encode(chunks[i++])); else ctrl.close(); } });
}

test("makeFetchGet marks truncated when the body stops exactly on the cap with more pending, and not when it ends there", async () => {
  const get = makeFetchGet(async (url) => ({
    status: 200, headers: new Headers(),
    body: url.endsWith("/more") ? streamOf(["a".repeat(500), "b".repeat(500), "c".repeat(10)]) : streamOf(["a".repeat(500), "b".repeat(500)]),
  }), { maxBytes: 1000, timeoutMs: 1000 });
  const more = await get("https://x.test/more", { userAgent: "x" });
  assert.equal(more.text.length, 1000);
  assert.equal(more.truncated, true);
  const exact = await get("https://x.test/exact", { userAgent: "x" });
  assert.equal(exact.text.length, 1000);
  assert.equal(exact.truncated, false);
});

test("checkSite notes an answer that was truncated", async () => {
  const routes = { "https://t.test/": { text: textPage() } };
  const base = siteGet(routes);
  const get = async (url, o) => { const r = await base(url, o); return url === "https://t.test/" && o.userAgent === BROWSER_UA ? { ...r, truncated: true } : r; };
  const r = await checkSite("t.test", { get, now: NOW });
  assert.ok(r.homepage, "a truncated homepage is still read");
  assert.ok(r.couldNotCheck.some((c) => c.url === "https://t.test/" && /only the first 2 MB was read/.test(c.reason)));
  assert.match(section(readinessReport(r), "Could not check"), /only the first 2 MB was read/);
});

// ---------- review fixes, round 3 ----------
const CLEAN_CLAIMS = [/^None\.$/m, /No training bot is blocked/, /^Nothing found/m, /Everything was fetched/, /## What looks fine/];

test("when every fetch fails, the report says so at the top and makes no clean claim", async () => {
  const r = await checkSite("off.test", { get: async () => ({ error: "ENOTFOUND" }), now: NOW });
  assert.equal(r.nothingFetched, true);
  const md = readinessReport(r);
  const top = md.split("\n").filter(Boolean)[1];
  assert.equal(top, "Nothing could be fetched from off.test. Check your connection (and any proxy) and run it again.");
  for (const re of CLEAN_CLAIMS) assert.doesNotMatch(md, re);
  const fine = await checkSite("example-shop.test", { get: makeFixtureGet(FIXTURE), now: NOW });
  assert.equal(fine.nothingFetched, false);
  assert.doesNotMatch(readinessReport(fine), /Nothing could be fetched/);
});

test("a section whose inputs could not be read makes no clean claim", async () => {
  // The homepage fails; robots.txt, llms.txt and the sitemap answer.
  const r = await checkSite("part.test", { get: siteGet({ "https://part.test/": { error: "ECONNRESET" }, "https://part.test/robots.txt": { text: "User-agent: *\nAllow: /\n" } }), now: NOW });
  assert.equal(r.nothingFetched, false);
  const md = readinessReport(r);
  assert.doesNotMatch(section(md, "Other problems found"), /^None\.$/m);
  assert.doesNotMatch(section(md, "Your choice"), /No training bot is blocked in what was checked\.\s*$/);
  assert.match(section(md, "Your choice"), /incomplete|could not/i);
});

test("cli.js readiness exits 2 when nothing could be fetched", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "readiness-off-"));
  const entries = ["/", "/robots.txt", "/llms.txt", "/sitemap.xml"].map((p) => ({ url: `https://off.test${p}`, error: "ENOTFOUND" }));
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ entries }));
  const r = spawnSync(process.execPath, [CLI, "readiness", "off.test", "--fixture", dir], { cwd: NOWHERE, encoding: "utf8" });
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stdout, /Nothing could be fetched from off\.test/);
  assert.match(r.stderr, /checking the homepage/);
});

test("makeFetchGet decodes a windows-1252 page by its Content-Type or its meta charset", async () => {
  const bytes = (s) => new Uint8Array([...s].map((ch) => (ch === "£" ? 0xa3 : ch === "€" ? 0x80 : ch.charCodeAt(0))));
  const body = "<html><head>META</head><body><p>Plans from £12 or €9 a month</p></body></html>";
  const routes = {
    "https://cs.test/header": { ct: "text/html; charset=windows-1252", html: body.replace("META", "") },
    "https://cs.test/meta": { ct: "text/html", html: body.replace("META", '<meta charset="windows-1252">') },
    "https://cs.test/equiv": { ct: "text/html", html: body.replace("META", '<meta http-equiv="Content-Type" content="text/html; charset=iso-8859-1">') },
    "https://cs.test/junk": { ct: "text/html; charset=not-a-charset", html: "<p>plain $5</p>" },
  };
  const get = makeFetchGet(async (url) => {
    const r = routes[url];
    return { status: 200, headers: new Headers({ "content-type": r.ct }), body: new Blob([bytes(r.html)]).stream() };
  }, { timeoutMs: 1000 });
  for (const p of ["header", "meta"]) {
    const a = await get(`https://cs.test/${p}`, { userAgent: "x" });
    assert.match(a.text, /£12/, p);
    assert.match(a.text, /€9/, p);
    assert.equal(hasPlainPrices(visibleText(a.text)), true);
  }
  assert.match((await get("https://cs.test/equiv", { userAgent: "x" })).text, /£12/);
  assert.match((await get("https://cs.test/junk", { userAgent: "x" })).text, /\$5/, "an unknown label falls back to UTF-8");
});

test("a windows-1252 decode that left 0x80-0x9F as control characters (Node 20) is repaired; a correct one is unchanged", () => {
  assert.equal(cp1252Controls("\u00a312 or \u00809 \u0093quoted\u0094 \u0096 it\u0092s"), "£12 or €9 “quoted” – it’s");
  assert.equal(cp1252Controls("£12 or €9 “quoted”"), "£12 or €9 “quoted”");
  assert.equal(cp1252Controls("\u0081\u008d\u008f\u0090\u009d"), "\u0081\u008d\u008f\u0090\u009d", "the five undefined bytes stay");
  const all = cp1252Controls(Array.from({ length: 32 }, (_, i) => String.fromCharCode(0x80 + i)).join(""));
  assert.equal(all[0], "€"); assert.equal(all[31], "Ÿ");
  assert.equal(all.length, 32);
});

test("charset sniffing stays linear on a hostile 1 KB head", async () => {
  const get = makeFetchGet(async () => ({ status: 200, headers: new Headers({ "content-type": "text/html" }), body: new Blob(["<meta " + "charset ".repeat(20000)]).stream() }), { timeoutMs: 1000 });
  const t = Date.now();
  await get("https://cs.test/", { userAgent: "x" });
  assert.ok(Date.now() - t < 500);
});

test("a sampled page or a subdomain homepage that is a challenge page or answers 429/503 goes to Could not check", async () => {
  const challenge = { status: 200, text: "<html><head><title>Just a moment...</title></head><body></body></html>" };
  const links = '<a href="/pricing">p</a><a href="/features">f</a><a href="/blog">b</a><a href="https://docs.ch.test/">d</a><a href="https://help.ch.test/">h</a><a href="https://blog.ch.test/">b</a>';
  const r = await checkSite("ch.test", { get: siteGet({
    "https://ch.test/": { text: textPage(links) },
    "https://ch.test/pricing": challenge,
    "https://ch.test/features": { status: 429, text: "slow down" },
    "https://ch.test/blog": { status: 503, text: "later" },
    "https://docs.ch.test/": challenge,
    "https://help.ch.test/": { status: 429, text: "" },
    "https://blog.ch.test/": { status: 503, text: "" },
  }), now: NOW });
  assert.deepEqual(r.pages, []);
  for (const s of r.subdomains) assert.deepEqual(s.problems, [], s.host);
  const md = readinessReport(r);
  assert.doesNotMatch(section(md, "Other problems found"), /answers (429|503)|almost no text/);
  const could = section(md, "Could not check");
  assert.match(could, /\/pricing`: answered with a challenge page/);
  assert.match(could, /`\/features`: answered 429, which may be rate limiting/);
  assert.match(could, /docs\.ch\.test\/`: answered with a challenge page/);
  assert.match(could, /help\.ch\.test\/`: answered 429, which may be rate limiting/);
  assert.match(could, /blog\.ch\.test\/`: answered 503, which may be rate limiting/);
});

test("sampled-page statuses are worded by status", async () => {
  const links = '<a href="/a">a</a><a href="/b">b</a><a href="/c">c</a>';
  const r = await checkSite("st.test", { get: siteGet({
    "https://st.test/": { text: textPage(links) },
    "https://st.test/a": { status: 401 }, "https://st.test/b": { status: 403 }, "https://st.test/c": { status: 429 },
  }), now: NOW });
  const could = section(readinessReport(r), "Could not check");
  assert.match(could, /`\/a`: answered 401, so it needs a login/);
  assert.match(could, /`\/b`: answered 403, so it was refused \(a permission or firewall rule\)/);
  assert.match(could, /`\/c`: answered 429, which may be rate limiting/);
  assert.doesNotMatch(could, /\/(a|b): .*rate limiting/);
});

test("makeFetchGet words network errors for the owner and keeps the code in brackets", async () => {
  const err = (code, name) => { const e = new TypeError("fetch failed"); if (code) e.cause = { code }; if (name) { e.name = name; e.message = "aborted"; } return e; };
  const cases = [
    [err("ENOTFOUND"), /^the address could not be found \(ENOTFOUND\)$/],
    [err("EAI_AGAIN"), /^the address could not be found \(EAI_AGAIN\)$/],
    [err("ECONNREFUSED"), /^the connection was refused or dropped \(ECONNREFUSED\)$/],
    [err("ECONNRESET"), /^the connection was refused or dropped \(ECONNRESET\)$/],
    [err("ETIMEDOUT"), /^it took too long to answer \(ETIMEDOUT\)$/],
    [err(null, "TimeoutError"), /^it took too long to answer \(TimeoutError\)$/],
    [err(null, "AbortError"), /^it took too long to answer \(AbortError\)$/],
    [err("CERT_HAS_EXPIRED"), /^the site's security certificate was not accepted \(CERT_HAS_EXPIRED\)$/],
    [err("UNABLE_TO_VERIFY_LEAF_SIGNATURE"), /^the site's security certificate was not accepted \(UNABLE_TO_VERIFY_LEAF_SIGNATURE\)$/],
    [err(null), /^the request failed$/],
    [err("EWEIRD"), /^the request failed \(EWEIRD\)$/],
  ];
  for (const [e, re] of cases) {
    const get = makeFetchGet(async () => { throw e; }, { timeoutMs: 1000 });
    assert.match((await get("https://x.test/", { userAgent: "x" })).error, re);
  }
});

test("an overall deadline skips the remaining fetches and says how many", async () => {
  let t = 0;
  const clock = () => t;
  const base = makeFixtureGet(FIXTURE);
  const get = async (url, o) => { t += 30_000; return base(url, o); }; // each fetch takes 30 s of fake time
  const steps = [];
  const r = await checkSite("example-shop.test", { get, now: NOW, clock, onProgress: (w) => steps.push(w) });
  assert.ok(r.requests <= 6, `stopped near 3 minutes (${r.requests} requests)`);
  const c = r.couldNotCheck.find((x) => x.kind === "deadline");
  assert.ok(c, "the deadline is recorded");
  assert.match(c.reason, /^Stopped after 3 minutes; \d+ checks were skipped$/);
  assert.match(section(readinessReport(r), "Could not check"), /^- Stopped after 3 minutes; \d+ checks were skipped\.$/m);
  assert.ok(steps.includes("the homepage") && steps.includes("robots.txt"));
  // A bad deadline keeps the default; a custom one is honoured.
  t = 0;
  const custom = await checkSite("example-shop.test", { get, now: NOW, clock, deadlineMs: 60_000 });
  assert.match(custom.couldNotCheck.find((x) => x.kind === "deadline").reason, /^Stopped after 1 minute; /);
  t = 0;
  const bad = await checkSite("example-shop.test", { get, now: NOW, clock, deadlineMs: -5 });
  assert.match(bad.couldNotCheck.find((x) => x.kind === "deadline").reason, /^Stopped after 3 minutes; /);
  // A throwing progress callback does not stop the check.
  assert.ok((await checkSite("example-shop.test", { get: base, now: NOW, onProgress: () => { throw new Error("x"); } })).homepage);
});

test("readiness refuses unknown options and accepts --fixture=<dir>", async () => {
  const { spawnSync } = await import("node:child_process");
  const run = (...args) => spawnSync(process.execPath, ["src/lib/aeo/cli.js", "readiness", "example-shop.test", ...args], { cwd: new URL("..", import.meta.url).pathname, encoding: "utf8" });
  const typo = run("--fixtures", "test/fixtures/aeo/readiness");
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /Unknown option --fixtures/);
  const eq = run("--fixture=test/fixtures/aeo/readiness");
  assert.equal(eq.status, 0, eq.stderr);
  assert.match(eq.stdout, /Site readiness for AI crawlers/);
});

test("JSON-LD types with control characters or long text are never kept", async () => {
  const { jsonLdTypes } = await import("../src/lib/aeo/readiness.js");
  const html = '<script type="application/ld+json">' + JSON.stringify({ "@graph": [{ "@type": "Organization" }, { "@type": "Bad\u001b]52;c;x\u0007" }, { "@type": "x".repeat(200) }] }) + "</script>";
  assert.deepEqual(jsonLdTypes(html), ["Organization"]);
});

test("a fixture body symlinked outside the folder is refused", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const { makeFixtureGet } = await import("../src/lib/aeo/readiness-fixture.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fx-"));
  const outside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "out-")), "secret.txt");
  fs.writeFileSync(outside, "secret");
  fs.symlinkSync(outside, path.join(dir, "link"));
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify({ entries: [{ url: "https://a.test/", body: "link" }] }));
  const r = await makeFixtureGet(dir)("https://a.test/");
  assert.ok(r.error && /outside/.test(r.error), JSON.stringify(r));
});

// ---------- plain statuses, inline-code paths, headings ----------
const bareReport = (over = {}) => ({
  domain: "t.test", checkedOn: "2026-12-01", requests: 5, nothingFetched: false,
  firewall: { checked: 0, ran: false, blocked: [] }, robots: { found: true, groups: [], sitemaps: [], blocked: [] },
  homepage: { url: "https://t.test/", status: 200, textLength: 900, jsOnly: false, jsonLd: ["Organization"], canonical: null, noindex: false },
  pricing: { url: null, found: false, plainPrices: null }, llms: { present: true }, sitemap: { found: true, newest: "2026-11-30", stale: false, days: 1 },
  pages: [], subdomains: [], couldNotCheck: [], ...over,
});

test("a path with '|' and '*x*' keeps the Pages checked table to three columns, as inline code", () => {
  const md = readinessReport(bareReport({ pages: [{ url: "https://t.test/a?q=|*x*_[y]", status: 200, textLength: 800, problems: ["noindex"], canonical: null, plainPrices: false }] }));
  const row = section(md, "Pages checked").split("\n").find((l) => l.includes("*x*"));
  assert.match(row, /^\| `[^`]*\*x\*[^`]*` \| 800 characters \| marked noindex \|$/);
  assert.equal(row.replace(/\\\|/g, "").split("|").length, 5, "three cells between four pipes");
  assert.match(md, /- `\/a\?q=.*\*x\*.*` is marked noindex/);
});

test("a path containing a backtick gets a longer code fence", () => {
  const md = readinessReport(bareReport({ couldNotCheck: [{ url: "https://t.test/a%60b?k=`x`", reason: "connection refused" }] }));
  assert.match(section(md, "Could not check"), /- (``+) ?\/a.*\1: connection refused\./);
});

test("robots lines print the paths they name as inline code", () => {
  const md = readinessReport(bareReport({ robots: { found: true, groups: [], sitemaps: [], blocked: [{ token: "PerplexityBot", who: "Perplexity", kind: "search", path: "/a|b" }] } }));
  assert.match(md, /from reading `\/a\|b`\./);
});

test("statuses print with plain words", () => {
  const blocked = [403, 404, 401, 429, 500, 301].map((status, i) => ({ token: `Bot${i}`, kind: "search", who: "W", status, challenge: false }));
  const md = readinessReport(bareReport({ firewall: { checked: 6, ran: true, blocked }, pages: [{ url: "https://t.test/x", status: 500, textLength: 0, problems: ["status-500"], canonical: null, plainPrices: false }] }));
  for (const w of ["403, refused", "404, not found", "401, needs a login", "429, too many requests", "500, a server error", "301, a redirect"]) assert.ok(md.includes(w), w);
  assert.match(md, /`\/x` answers 500, a server error to a browser/);
  assert.match(md, /\| answers 500, a server error \|/);
  assert.doesNotMatch(md, /with \d{3}[^,\d]/);
});

test("every ## heading names its subject", () => {
  const md = readinessReport(bareReport());
  assert.match(md, /^## Blocks AI answers \(search and assistant bots\)$/m);
  assert.match(md, /^## Your choice: AI training bots$/m);
  assert.doesNotMatch(md, /^## (Blocks answers|Your choice)$/m);
});
