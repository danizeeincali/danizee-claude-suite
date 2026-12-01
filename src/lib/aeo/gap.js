// Competitor gap audit: pure, no network, no fs. Works only from rows already collected.

import { rowMeasured, headlines, rankable, rankOptions } from "./guards.js";

export const SOURCE_TYPES = ["own", "competitor", "comparison", "list-or-review", "forum", "video", "docs-or-code", "news", "other"];
const MAX_URL = 2048;
const MAX_SOURCES = 20;

const letters = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const hostIs = (host, domain) => host === domain || host.endsWith(`.${domain}`);
const hostIn = (host, list) => list.some((d) => hostIs(host, d));

function parse(url) {
  if (typeof url !== "string" || url.length === 0 || url.length > MAX_URL) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    return host ? { u, host } : null;
  } catch {
    return null;
  }
}

const TRACKING = /^(utm(_.*)?|ref|ref_src|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|srsltid|igshid|_ga|_gl)$/i;

/** The URL without tracking parameters or fragment (page-identifying parameters kept, sorted), or null when it is not a plain web address or too long once cleaned. */
export function cleanSourceUrl(url) {
  const p = parse(url);
  if (!p) return null;
  const kept = [...p.u.searchParams.entries()].filter(([k]) => !TRACKING.test(k));
  kept.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const qs = new URLSearchParams(kept).toString();
  const out = `${p.u.protocol}//${p.u.host.replace(/^www\./, "").toLowerCase()}${p.u.pathname}${qs ? `?${qs}` : ""}`;
  return out.length > MAX_URL ? null : out;
}

/** The cleaned, deduped URLs of an answer's sources, at most 20. */
export function cleanSourceUrls(urls) {
  const out = [];
  for (const raw of urls || []) {
    const c = cleanSourceUrl(raw);
    if (c && !out.includes(c)) out.push(c);
    if (out.length >= MAX_SOURCES) break;
  }
  return out;
}

const FORUM_HOSTS = ["reddit.com", "quora.com", "news.ycombinator.com", "stackoverflow.com", "stackexchange.com", "discourse.org"];
const VIDEO_HOSTS = ["youtube.com", "youtu.be", "vimeo.com", "tiktok.com", "dailymotion.com"];
const CODE_HOSTS = ["github.com", "gitlab.com", "bitbucket.org", "npmjs.com", "pypi.org", "readthedocs.io", "crates.io", "rubygems.org"];
const LIST_HOSTS = ["g2.com", "capterra.com", "trustpilot.com", "softwareadvice.com", "getapp.com", "sourceforge.net", "alternativeto.net"];
const NEWS_HOSTS = ["techcrunch.com", "forbes.com", "wired.com", "theverge.com", "nytimes.com", "bbc.com", "bbc.co.uk", "cnbc.com", "reuters.com", "businessinsider.com", "entrepreneur.com", "inc.com", "theguardian.com"];
const COMPARE_WORDS = new Set(["vs", "versus", "compare", "compared", "comparison", "alternative", "alternatives"]);
const LIST_WORDS = new Set(["best", "top", "review", "reviews", "reviewed"]);

const hasWord = (tokens, set) => tokens.some((t) => set.has(t));

// Words too common to match inside a longer host label: they match only when the label is exactly the name.
// A product adds its own trade words with "genericNames" in aeo/config.json.
export const GENERIC_NAMES = Object.freeze(["preview", "markup", "method", "excel", "sheets", "files", "shifts", "shift", "invoice", "service", "field", "simple", "google", "apple", "microsoft", "cloud", "online", "studio", "labs", "pro", "app", "apps", "tools", "software"]);
const genericSet = (app) => new Set([...GENERIC_NAMES, ...(Array.isArray(app.genericNames) ? app.genericNames.filter((w) => typeof w === "string").map(letters) : [])]);
const MIN_CONTAINS = 5;

const normDomain = (d) => (typeof d === "string" ? d.trim().toLowerCase().replace(/^www\./, "") : "");

function isCompetitorHost(host, app) {
  if (!app || typeof app !== "object") return false;
  const comps = Array.isArray(app.competitors) ? app.competitors.filter((c) => typeof c === "string") : [];
  const map = app.competitorDomains && typeof app.competitorDomains === "object" && !Array.isArray(app.competitorDomains) ? app.competitorDomains : {};
  for (const [name, list] of Object.entries(map)) {
    if (Array.isArray(list) && list.some((d) => { const n = normDomain(d); return n && hostIs(host, n); })) return true;
  }
  const labels = host.split(".").slice(0, -1).map(letters).filter(Boolean);
  const generic = genericSet(app);
  const mapped = new Set(Object.entries(map).filter(([, l]) => Array.isArray(l) && l.some((d) => normDomain(d))).map(([n]) => n.toLowerCase().trim()));
  for (const name of comps) {
    const full = letters(name);
    if (!full) continue;
    const first = letters(name.split(/[^a-zA-Z0-9]+/).find(Boolean) || "");
    const isMapped = mapped.has(name.toLowerCase().trim());
    // A mapped name's loose first-word match is off; a single-word mapped name matches only an exact label.
    const keys = new Set((isMapped ? (first === full ? [] : [full]) : [full, first]).filter((k) => k.length >= MIN_CONTAINS && !generic.has(k)));
    if (labels.some((l) => l === full || [...keys].some((k) => l.includes(k)))) return true;
  }
  return false;
}

/** What kind of page a cited URL is. Never throws; anything unreadable is "other". */
export function classifySource(url, app, ourDomains) {
  const p = parse(url);
  if (!p) return "other";
  const { host } = p;
  const ours = Array.isArray(ourDomains) ? ourDomains : typeof ourDomains === "string" ? [ourDomains] : [];
  if (ours.some((d) => { const n = normDomain(d); return n && hostIs(host, n); })) return "own";
  if (isCompetitorHost(host, app)) return "competitor";
  const first = host.split(".")[0];
  if (hostIn(host, FORUM_HOSTS) || ["community", "forum", "forums", "discuss"].includes(first)) return "forum";
  if (hostIn(host, VIDEO_HOSTS)) return "video";
  if (hostIn(host, CODE_HOSTS) || ["docs", "developer", "developers", "dev"].includes(first)) return "docs-or-code";
  if (hostIn(host, LIST_HOSTS)) return "list-or-review";
  const tokens = p.u.pathname.toLowerCase().split(/[^a-z0-9]+/);
  if (hasWord(tokens, COMPARE_WORDS)) return "comparison";
  if (hasWord(tokens, LIST_WORDS)) return "list-or-review";
  if (hostIn(host, NEWS_HOSTS) || tokens.includes("news")) return "news";
  return "other";
}

const slugOf = (app) => (app && typeof app === "object" ? app.slug : app);
const appOf = (app) => (app && typeof app === "object" ? app : null);

// Only rows that name this app: a row with no app is never merged into every app.
function discoveryRows(rows, app) {
  const slug = slugOf(app);
  if (slug == null || slug === "") return [];
  return (Array.isArray(rows) ? rows : []).filter(
    (r) => r && typeof r === "object" && r.app != null && String(r.app) === String(slug) && r.branded !== true && rowMeasured(r),
  );
}

const typeRank = (t) => SOURCE_TYPES.indexOf(t);
const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : []);

/** Domains cited most across measured, non-branded rows of one app, with answers, engines and type. */
export function citedSources(rows, app, opts = {}) {
  const measured = discoveryRows(rows, app);
  const ourDomains = opts && opts.ourDomains;
  const byDomain = new Map();
  for (const r of measured) {
    const urlsByDomain = new Map();
    for (const raw of strList(r.sources)) {
      const c = cleanSourceUrl(raw);
      const p = c && parse(c);
      if (p) urlsByDomain.set(p.host, [...(urlsByDomain.get(p.host) || []), c]);
    }
    const seen = new Set();
    for (const d0 of strList(r.domains)) {
      const d = d0.toLowerCase().replace(/^www\./, "");
      if (seen.has(d)) continue;
      seen.add(d);
      if (!byDomain.has(d)) byDomain.set(d, { domain: d, answers: 0, engines: new Set(), types: new Map() });
      const e = byDomain.get(d);
      e.answers++;
      e.engines.add(r.engine);
      const urls = urlsByDomain.get(d) || [`https://${d}/`];
      for (const u of urls) {
        const t = classifySource(u, app, ourDomains);
        e.types.set(t, (e.types.get(t) || 0) + 1);
      }
    }
  }
  const total = measured.length;
  const domains = [...byDomain.values()]
    .map((e) => {
      const type = [...e.types.entries()].sort((a, b) => b[1] - a[1] || typeRank(a[0]) - typeRank(b[0]))[0][0];
      return { domain: e.domain, answers: e.answers, engines: e.engines.size, share: total ? e.answers / total : 0, type };
    })
    .sort((a, b) => b.answers - a.answers || a.domain.localeCompare(b.domain));
  const types = new Map();
  for (const d of domains) {
    const t = types.get(d.type) || { type: d.type, domains: 0, answers: 0 };
    t.domains++;
    t.answers += d.answers;
    types.set(d.type, t);
  }
  const byType = [...types.values()].sort((a, b) => b.answers - a.answers || typeRank(a.type) - typeRank(b.type));
  return { measured: total, domains, byType };
}

const sourceRank = (s) => (backing.has(s.type) ? typeRank(s.type) : 100 + typeRank(s.type));
const backing = new Set(["competitor", "comparison", "list-or-review"]);

/** Prompts where a measured answer named a competitor and no measured answer named us. */
export function lostPrompts(rows, app, opts = {}) {
  const ourDomains = opts && opts.ourDomains;
  const byPrompt = new Map();
  for (const r of discoveryRows(rows, app)) {
    if (typeof r.promptId !== "string" || !r.promptId || typeof r.named !== "boolean") continue;
    if (!byPrompt.has(r.promptId)) byPrompt.set(r.promptId, []);
    byPrompt.get(r.promptId).push(r);
  }
  const out = [];
  for (const [promptId, list] of byPrompt) {
    if (list.some((r) => r.named)) continue;
    const losing = list.filter((r) => strList(r.competitors).length > 0);
    if (!losing.length) continue;
    const comp = new Map();
    const src = new Map();
    for (const r of losing) {
      for (const n of new Set(strList(r.competitors).map((c) => c.trim()).filter(Boolean))) {
        const k = n.toLowerCase();
        comp.set(k, { name: comp.get(k)?.name || n, answers: (comp.get(k)?.answers || 0) + 1 });
      }
      const urls = cleanSourceUrls(r.sources);
      const items = urls.length ? urls.map((u) => ({ key: u, url: u, domain: (parse(u) || {}).host || "" })) : strList(r.domains).map((d) => ({ key: d, url: null, domain: d }));
      for (const it of new Map(items.map((i) => [i.key, i])).values()) {
        const e = src.get(it.key) || { url: it.url, domain: it.domain, type: classifySource(it.url || `https://${it.domain}/`, app, ourDomains), answers: 0 };
        e.answers++;
        src.set(it.key, e);
      }
    }
    out.push({
      promptId,
      prompt: String(list.find((r) => typeof r.prompt === "string" && r.prompt)?.prompt || promptId),
      answers: list.length,
      competitors: [...comp.values()].sort((a, b) => b.answers - a.answers || a.name.localeCompare(b.name)),
      sources: [...src.values()].sort(
        (a, b) => sourceRank(a) - sourceRank(b) || b.answers - a.answers || String(a.url || a.domain).localeCompare(String(b.url || b.domain)),
      ),
    });
  }
  return out.sort((a, b) => b.answers - a.answers || a.promptId.localeCompare(b.promptId));
}

export const PAGE_CHECKS = {
  answersFirst: "their first paragraph answers the question and ours does not",
  specificBuyer: "their page speaks to one kind of buyer and ours does not",
  plainPrices: "their prices and limits are in plain text and ours are not",
  comparisonTable: "they have a real comparison table and we do not",
  saysWhoNotFor: "they say who it is not for and we do not",
  honestDate: "their page shows an honest date and ours does not",
  onQuestion: "their page is about exactly this question and ours is not",
};

const tri = (v) => v === true || v === false || v === null;
const isWebUrl = (u) => typeof u === "string" && parse(u) !== null;

/** Hand-filled page checks, validated: { valid, skipped: [{ index, reason }] }. Never throws. */
export function validatePageChecks(input) {
  const valid = [];
  const skipped = [];
  if (input === undefined || input === null) return { valid, skipped };
  const list = Array.isArray(input) ? input : [input];
  const seen = new Set();
  list.forEach((e, index) => {
    const bad = (reason) => skipped.push({ index, reason });
    if (!e || typeof e !== "object" || Array.isArray(e)) return bad("not an object");
    if (typeof e.promptId !== "string" || !e.promptId.trim()) return bad("promptId is missing");
    if (!isWebUrl(e.theirs)) return bad("theirs is not a web address");
    if (!(e.ours === null || isWebUrl(e.ours))) return bad("ours must be a web address or null");
    if (!e.checks || typeof e.checks !== "object" || Array.isArray(e.checks)) return bad("checks is missing");
    const checks = {};
    for (const [k, v] of Object.entries(e.checks)) {
      if (!(k in PAGE_CHECKS)) return bad(`unknown check ${k}`);
      if (!v || typeof v !== "object" || !tri(v.theirs) || !tri(v.ours)) return bad(`check ${k} needs theirs and ours as true, false or null`);
      checks[k] = { theirs: v.theirs, ours: v.ours };
    }
    const promptId = e.promptId.trim();
    if (seen.has(promptId)) return bad("promptId appears twice");
    seen.add(promptId);
    valid.push({ promptId, theirs: e.theirs, ours: e.ours, checks });
  });
  return { valid, skipped };
}

/** One plain line per lost prompt naming why we lose, or saying it is not checked yet. */
export function gapReasons(lost, pageChecks) {
  const { valid } = validatePageChecks(pageChecks);
  const byId = new Map(valid.map((v) => [v.promptId, v]));
  return (Array.isArray(lost) ? lost : []).filter((l) => l && l.promptId).map((l) => {
    const label = l.prompt || l.promptId;
    const pc = byId.get(l.promptId);
    const done = (status, reasons, text) => ({ promptId: l.promptId, prompt: label, status, reasons, line: `${label}: ${text}` });
    if (!pc) return done("not-checked", [], "Not checked yet.");
    if (pc.ours === null) return done("no-page", [], "We have no page for this question.");
    const entries = Object.entries(pc.checks);
    if (!entries.some(([, v]) => v.theirs !== null && v.ours !== null)) return done("not-checked", [], "Not checked yet.");
    const reasons = Object.keys(PAGE_CHECKS).filter((k) => pc.checks[k] && pc.checks[k].theirs === true && pc.checks[k].ours === false);
    if (!reasons.length) return done("no-difference", [], "We checked and found no difference on the points we compare.");
    return done("reasons", reasons, `${reasons.map((k) => PAGE_CHECKS[k]).join("; ")}.`);
  });
}

const pct = (x) => `${Math.round(x * 100)}%`;
const TYPE_WORDS = { own: "our page", competitor: "competitor", comparison: "comparison", "list-or-review": "list or review", forum: "forum", video: "video", "docs-or-code": "docs or code", news: "news", other: "other" };

/** A short section for the weekly summary. */
export function gapMarkdown(rows, app, pageChecks, opts = {}) {
  const o = opts && typeof opts === "object" ? opts : {};
  const cited = citedSources(rows, app, o);
  const slug = slugOf(app);
  const H = "#".repeat(Number.isInteger(o.headingLevel) && o.headingLevel >= 1 && o.headingLevel <= 6 ? o.headingLevel : 2);
  const out = [`${H} Where answers get their facts`, ""];
  if (!cited.measured) out.push("No measured answers yet, so there is nothing to count.");
  else {
    const h = headlines(discoveryRows(rows, app), slug, o.rank);
    const ranked = h.tooFew ? [] : rankable(cited.domains, rankOptions(o.rank));
    const shown = (h.tooFew ? cited.domains : ranked).slice(0, 8);
    out.push(h.tooFew
      ? `Too few answers to rank yet (${cited.measured} measured, ${h.minAnswers} needed), so these are raw counts, not a ranking.`
      : `The pages AI tools cite most, out of ${cited.measured} measured answers.`, "");
    if (shown.length) {
      out.push("| Site | Kind of page | Answers | Tools |", "| --- | --- | --- | --- |");
      for (const d of shown) out.push(`| ${d.domain} | ${TYPE_WORDS[d.type]} | ${d.answers}${h.tooFew ? "" : ` (${pct(d.share)})`} | ${d.engines} |`);
    } else out.push("No site is cited often enough to name yet.");
  }
  const lost = lostPrompts(rows, app, o);
  const reasons = gapReasons(lost, pageChecks);
  const { skipped } = validatePageChecks(pageChecks);
  out.push("", `${H} Questions we lose`, "");
  if (!lost.length) out.push("No lost questions: wherever a competitor was named, we were named too, or there are no measured answers yet.");
  else {
    out.push("Questions where a competitor was named and we never were.", "");
    lost.forEach((l, i) => {
      const who = l.competitors.map((c) => c.name).join(", ");
      const from = l.sources.slice(0, 2).map((s) => `${s.url || s.domain} (${TYPE_WORDS[s.type]})`).join(", ");
      out.push(`- ${reasons[i].line} Named instead: ${who}.${from ? ` Cited: ${from}.` : ""}`);
    });
  }
  if (skipped.length && o.skippedNote !== false) out.push("", `${skipped.length} page check${skipped.length === 1 ? " was" : "s were"} skipped because ${skipped.length === 1 ? "it was" : "they were"} not filled in correctly.`);
  return out.join("\n") + "\n";
}
