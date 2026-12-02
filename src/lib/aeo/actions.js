// Evidence-gated action ranking: pure, no network, no fs, no LLM.
// Facts are written first (figures copied from the collected rows), actions are proposed from facts by fixed rules,
// and an action survives only if every number in it appears in a fact it cites.

import { rowMeasured, headlines } from "./guards.js";
import { PAGE_CHECKS, citedSources, lostPrompts, validatePageChecks, gapReasons } from "./gap.js";

/** How close to a purchase each question tag is. Questions near buying weigh most. */
export const TAG_WEIGHTS = Object.freeze({ price: 3, alternative: 3, versus: 3, constraint: 3, category: 2, persona: 2, howto: 1, feature: 1, chat: 1 });
const DEFAULT_WEIGHT = 1;
const MAX_NUMBERS = 500;
const MAX_FIELD = 200;

// A number is a run of at most 12 digits that does not touch a letter or digit before it (so p03 and F2 are ids, not figures).
// Every repeat is capped and the lookbehind stops a match starting inside a digit run, so the scan is linear.
const NUMBER = /(?<![A-Za-z0-9])\d{1,12}(?:,\d{3}(?!\d)){0,4}(?:\.\d{1,6})?%?/g;

/** The figures in a text, commas removed, deduped, in order. Linear in the text length; at most 500 figures. */
export function extractNumbers(text, limit = MAX_NUMBERS) {
  if (typeof text !== "string") return [];
  const out = [];
  const seen = new Set();
  for (const m of text.matchAll(NUMBER)) {
    const n = m[0].replace(/,/g, "");
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
    if (out.length >= limit) break;
  }
  return out;
}

const slugOf = (app) => (app && typeof app === "object" ? app.slug : app);
const str = (v) => (typeof v === "string" ? v : "");
const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : []);
const pct = (x) => `${Math.round(x * 100)}%`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const clip = (s) => str(s).replace(/\s+/g, " ").trim().slice(0, MAX_FIELD);
const TYPE_WORDS = { competitor: "competitor", comparison: "comparison", "list-or-review": "list or review" };
const BACKING = new Set(Object.keys(TYPE_WORDS));
const LISTING = new Set(["comparison", "list-or-review"]);

const DELIVERABLES = {
  answersFirst: "put the answer in the first paragraph",
  specificBuyer: "say which kind of buyer it is for",
  plainPrices: "put prices and limits in plain text",
  comparisonTable: "add a comparison table",
  saysWhoNotFor: "say who it is not for",
  honestDate: "show an honest date",
  onQuestion: "make the page about exactly this question",
};
const NEEDS = {
  answersFirst: "our one-sentence answer to the question",
  specificBuyer: "who our buyer is",
  plainPrices: "our current price and limits",
  comparisonTable: "the competitor facts to compare, checked by you",
  saysWhoNotFor: "who it is not for",
  honestDate: "the date we last checked it",
};
const DEFAULT_DELIVERABLE = "put the answer in the first paragraph";
const DEFAULT_NEEDS = ["our one-sentence answer to the question"];

function makeFact(id, kind, text, extra) {
  return { id, kind, text, numbers: extractNumbers(text), ...extra };
}

/** Numbered facts for one app, every figure copied from its measured, non-branded rows. Never throws. */
export function buildFacts(rows, app, opts = {}) {
  const slug = slugOf(app);
  if (typeof slug !== "string" || !slug) return [];
  const o = opts && typeof opts === "object" ? opts : {};
  const list = Array.isArray(rows) ? rows : [];
  const lost = lostPrompts(list, app, o);
  if (!lost.length) return [];
  const tags = new Map();
  for (const r of list) {
    if (r && typeof r === "object" && r.app != null && String(r.app) === slug && r.branded !== true && rowMeasured(r) && typeof r.tag === "string" && r.tag && typeof r.promptId === "string" && !tags.has(r.promptId)) tags.set(r.promptId, r.tag);
  }
  const facts = [];
  const add = (kind, text, extra) => { const f = makeFact(`F${facts.length + 1}`, kind, text, extra); facts.push(f); return f; };
  const lostBy = new Map();
  for (const l of lost) {
    const top = l.competitors[0];
    if (!top || !top.name) continue;
    const rest = l.competitors.slice(1, 4).map((c) => `${clip(c.name)} (${c.answers} of ${l.answers})`);
    const text = `${slug}/${l.promptId} ("${clip(l.prompt)}"): ${top.answers} of ${l.answers} measured answers (${pct(top.answers / l.answers)}) named ${clip(top.name)} and none named us.${rest.length ? ` Also named: ${rest.join(", ")}.` : ""}`;
    lostBy.set(l.promptId, add("lost", text, { promptId: l.promptId, prompt: clip(l.prompt), tag: tags.get(l.promptId) ?? null, competitors: l.competitors.slice(0, 4).map((c) => clip(c.name)) }));
  }
  // Cited third-party or competitor pages behind the lost questions.
  const cited = citedSources(list, app, o);
  const onLost = new Map();
  for (const l of lost) for (const s of l.sources) if (s.domain && BACKING.has(s.type)) onLost.set(s.domain, [...(onLost.get(s.domain) || []), l.promptId]);
  let nSrc = 0;
  for (const d of cited.domains) {
    if (!onLost.has(d.domain) || !BACKING.has(d.type) || nSrc >= 8) continue;
    nSrc++;
    const text = `${d.domain} (${TYPE_WORDS[d.type]}) was cited in ${count(d.answers, "answer")} across ${count(d.engines, "engine")}, ${pct(d.share)} of the ${cited.measured} measured answers.`;
    add("source", text, { domain: d.domain, sourceType: d.type, answers: d.answers, engines: d.engines, promptIds: [...new Set(onLost.get(d.domain))] });
  }
  // Page checks, only for questions we lose.
  const pcs = new Map(validatePageChecks(o.pageChecks).valid.map((v) => [v.promptId, v]));
  for (const r of gapReasons(lost, o.pageChecks)) {
    const pc = pcs.get(r.promptId);
    if (!pc || (r.status === "not-checked" && !pc.ours)) continue;
    const head = `Page check for ${slug}/${r.promptId}:`;
    const ourPage = pc.ours ? ` Our page: ${pc.ours}.` : "";
    const body = r.status === "not-checked" ? "our page is not checked yet." : r.status === "no-page" ? "we have no page for this question." : r.status === "no-difference" ? "we checked and found no difference on the points we compare." : `${r.reasons.map((k) => PAGE_CHECKS[k]).join("; ")}.`;
    add("page", `${head} ${body}${ourPage}`, { promptId: r.promptId, url: pc.ours, status: r.status, reasons: r.reasons });
  }
  return facts;
}

const uniq = (a) => [...new Set(a)];
const uniqCI = (a) => { const seen = new Set(); return a.filter((x) => { const k = str(x).toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }); };

/** Actions from facts by fixed rules. No text is taken from answers; only fact fields and fixed phrases. */
export function proposeActions(facts) {
  const fs = Array.isArray(facts) ? facts.filter((f) => f && typeof f === "object" && typeof f.id === "string") : [];
  const out = [];
  const next = () => `A${out.length + 1}`;
  const lostFacts = fs.filter((f) => f.kind === "lost");
  const sources = fs.filter((f) => f.kind === "source");
  for (const lf of lostFacts) {
    const page = fs.find((f) => f.kind === "page" && f.promptId === lf.promptId);
    const srcs = sources.filter((s) => strList(s.promptIds).includes(lf.promptId));
    const reasons = page ? strList(page.reasons) : [];
    let deliverable = DEFAULT_DELIVERABLE;
    if (reasons.length) deliverable = reasons.map((k) => DELIVERABLE_OF(k)).filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1") || DEFAULT_DELIVERABLE;
    else if (page && page.status === "no-difference") deliverable = "review the page again, since our checks found no difference on the points we compare";
    const needs = uniq(reasons.map((k) => NEEDS[k]).filter(Boolean));
    out.push({
      id: next(),
      kind: "page",
      title: `Write or fix the page that answers "${str(lf.prompt)}"`,
      target: page && page.url ? (page.status === "not-checked" ? `${page.url} (not checked yet)` : page.url) : page ? "a new page" : "a new page (no page check yet)",
      deliverable,
      winners: strList(lf.competitors),
      why: srcs.length ? `Those answers cite ${srcs.map((s) => `${s.domain} (${TYPE_WORDS[s.sourceType] || "page"})`).join(" and ")}.` : "No cited page is known for those answers.",
      needs: needs.length ? needs : [...DEFAULT_NEEDS],
      cites: [lf.id, ...(page ? [page.id] : []), ...srcs.map((s) => s.id)],
      tags: [lf.tag ?? null],
      sources: srcs.map((s) => s.domain),
      promptIds: [lf.promptId],
    });
  }
  for (const s of sources.filter((x) => LISTING.has(x.sourceType))) {
    const ids = strList(s.promptIds);
    const lfs = lostFacts.filter((l) => ids.includes(l.promptId));
    if (!lfs.length) continue;
    out.push({
      id: next(),
      kind: "listing",
      title: `Get listed on ${s.domain}`,
      target: s.domain,
      deliverable: "ask the site to add us, or claim our listing there",
      winners: uniqCI(lfs.flatMap((l) => strList(l.competitors))).slice(0, 5),
      why: `That site is cited in ${count(s.answers, "answer")} across ${count(s.engines, "engine")}, on questions where we are never named.`,
      needs: ["our one-line description", "our current price and limits", "the link to our page"],
      cites: [s.id, ...lfs.map((l) => l.id)],
      tags: lfs.map((l) => l.tag ?? null),
      sources: [s.domain],
      promptIds: lfs.map((l) => l.promptId),
    });
  }
  return out;
}
function DELIVERABLE_OF(k) { return Object.hasOwn(DELIVERABLES, k) ? DELIVERABLES[k] : null; }

const actionText = (a) => [a.title, a.target, a.deliverable, ...strList(a.winners), a.why, ...strList(a.needs)].map(str).join(" ");

/** Splits actions into kept and dropped. An action needs cited, known facts and no number outside them. */
export function gateActions(actions, facts) {
  const byId = new Map((Array.isArray(facts) ? facts : []).filter((f) => f && typeof f.id === "string").map((f) => [f.id, f]));
  const kept = [];
  const dropped = [];
  for (const a of Array.isArray(actions) ? actions : []) {
    const drop = (reason) => dropped.push({ action: a && typeof a === "object" ? a : null, reason });
    if (!a || typeof a !== "object" || Array.isArray(a)) { drop("It is not an action."); continue; }
    const cites = Array.isArray(a.cites) ? a.cites.filter((c) => typeof c === "string") : [];
    if (!cites.length) { drop("It cites no fact."); continue; }
    const unknown = cites.find((c) => !byId.has(c));
    if (unknown) { drop(`It cites ${unknown}, which does not exist.`); continue; }
    const allowed = new Set(cites.flatMap((c) => (Array.isArray(byId.get(c).numbers) ? byId.get(c).numbers.map(String) : [])));
    const found = extractNumbers(actionText(a), MAX_NUMBERS + 1);
    if (found.length > MAX_NUMBERS) { drop(`It has too many numbers to check (more than ${MAX_NUMBERS}).`); continue; }
    const bad = found.find((n) => !allowed.has(n));
    if (bad) { drop(`It uses the number ${bad}, which no cited fact contains.`); continue; }
    kept.push(a);
  }
  return { kept, dropped };
}

function weightMap(tw) {
  const w = new Map(Object.entries(TAG_WEIGHTS));
  if (tw && typeof tw === "object" && !Array.isArray(tw)) for (const [k, v] of Object.entries(tw)) if (typeof v === "number" && Number.isFinite(v) && v >= 0) w.set(k, v);
  return w;
}
const idCompare = (a, b) => {
  const x = str(a);
  const y = str(b);
  return x.length - y.length || (x < y ? -1 : x > y ? 1 : 0);
};

/** Ranks actions by the questions they could move (weighted by closeness to buying) plus the sources they address. */
export function rankActions(kept, opts = {}) {
  const w = weightMap(opts && opts.tagWeights);
  const scored = (Array.isArray(kept) ? kept : []).filter((a) => a && typeof a === "object").map((a) => {
    const tags = Array.isArray(a.tags) ? a.tags : [];
    const sources = new Set(strList(a.sources));
    return { ...a, score: tags.reduce((s, t) => s + (typeof t === "string" && w.has(t) ? w.get(t) : DEFAULT_WEIGHT), 0) + sources.size };
  });
  scored.sort((a, b) => b.score - a.score || idCompare(a.id, b.id));
  const high = scored.length ? Math.max(1, Math.ceil(scored.length / 3)) : 0;
  return scored.map((a, i) => ({ ...a, impact: i < high ? "high" : "normal" }));
}

/** Second pass: lost-question and competitor-source facts no kept action cites get one fallback action each, gated again. */
export function recoverActions(facts, kept) {
  const fs = Array.isArray(facts) ? facts.filter((f) => f && typeof f === "object" && typeof f.id === "string") : [];
  const ks = Array.isArray(kept) ? kept.filter((a) => a && typeof a === "object") : [];
  const used = new Set(ks.flatMap((a) => (Array.isArray(a.cites) ? a.cites : [])));
  let n = Math.max(0, ...ks.map((a) => Number((/^A(\d+)$/.exec(str(a.id)) || [])[1]) || 0));
  const next = () => `A${++n}`;
  const cand = [];
  for (const f of fs) {
    if (used.has(f.id)) continue;
    if (f.kind === "lost") {
      cand.push({ id: next(), kind: "page", fallback: true, title: `Write or fix the page that answers "${str(f.prompt)}"`, target: "a new page (no page check yet)", deliverable: DEFAULT_DELIVERABLE, winners: strList(f.competitors), why: "No cited page is known for those answers.", needs: [...DEFAULT_NEEDS], cites: [f.id], tags: [f.tag ?? null], sources: [], promptIds: [str(f.promptId)] });
    } else if (f.kind === "source" && f.sourceType === "competitor") {
      cand.push({ id: next(), kind: "compare", fallback: true, title: `Compare our pages with what ${str(f.domain)} says`, target: str(f.domain), deliverable: "read the cited pages and note what they say that ours does not", winners: [], why: `That site is cited in ${count(f.answers, "answer")} across ${count(f.engines, "engine")}.`, needs: [...DEFAULT_NEEDS], cites: [f.id], tags: [], sources: [str(f.domain)], promptIds: strList(f.promptIds) });
    }
  }
  const { kept: recovered, dropped } = gateActions(cand, fs);
  return { recovered, dropped };
}

export const WON_MESSAGE = "We are named in every answered question, so there is nothing to fix this week.";
/** First-pass drops that still count as left out: a dropped page action whose lost fact got a recovered action does not. */
export function stillDropped(dropped, recovered) {
  const ids = new Set((Array.isArray(recovered) ? recovered : []).flatMap((a) => (a && Array.isArray(a.cites) ? a.cites : [])));
  return (Array.isArray(dropped) ? dropped : []).filter((d) => !(d && d.action && d.action.kind === "page" && Array.isArray(d.action.cites) && d.action.cites.some((c) => ids.has(c))));
}

const NO_COMPETITOR_MESSAGE = "We are missing from some answers, but no competitor was named there, so there is nothing to rank yet.";
export const TOO_FEW_MESSAGE = "Too few answers to plan fixes yet.";

/** The whole plan for one app: status, message, facts, ranked actions, and what was dropped. */
export function planActions(rows, app, opts = {}) {
  const o = opts && typeof opts === "object" ? opts : {};
  const slug = slugOf(app);
  const base = { app: typeof slug === "string" && slug ? slug : null, facts: [], actions: [], dropped: [], measured: 0 };
  if (!base.app) return { ...base, status: "too-few", message: TOO_FEW_MESSAGE };
  const scored = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === "object" && r.branded !== true);
  const h = headlines(scored, slug, o.rank);
  base.measured = h.measured;
  if (h.tooFew) return { ...base, status: "too-few", message: TOO_FEW_MESSAGE };
  const lost = lostPrompts(rows, app, o);
  if (!lost.length) {
    const named = new Map();
    for (const r of scored) {
      if (r.app == null || String(r.app) !== slug || !rowMeasured(r) || typeof r.promptId !== "string" || !r.promptId || typeof r.named !== "boolean") continue;
      named.set(r.promptId, named.get(r.promptId) || r.named);
    }
    if (!named.size) return { ...base, status: "no-questions", message: "No answer carries a question id yet, so there is nothing to plan." };
    if ([...named.values()].every(Boolean)) return { ...base, status: "won", message: WON_MESSAGE };
    return { ...base, status: "no-competitor", message: NO_COMPETITOR_MESSAGE };
  }
  const facts = buildFacts(rows, app, o);
  if (!facts.length) return { ...base, status: "no-competitor", message: NO_COMPETITOR_MESSAGE };
  const { kept, dropped } = gateActions(proposeActions(facts), facts);
  const rec = recoverActions(facts, kept);
  const actions = rankActions([...kept, ...rec.recovered], o);
  const all = [...stillDropped(dropped, rec.recovered), ...rec.dropped];
  if (!actions.length) return { ...base, status: "none-kept", message: "No fix could be tied to the facts, so none is shown.", facts, dropped: all };
  return { ...base, status: "actions", message: "", facts, actions, dropped: all };
}

/** "## <app>: what to fix" with numbered facts, then ranked actions that cite them. Plain words; "–" for unknown. */
export function actionsMarkdown(rows, app, opts = {}) {
  const o = opts && typeof opts === "object" ? opts : {};
  const p = planActions(rows, app, opts);
  const out = [`## ${p.app || "–"}: what to fix`, ""];
  const nSkipped = validatePageChecks(o.pageChecks).skipped.length;
  if (p.status !== "actions") {
    out.push(p.message || "–");
    return out.join("\n") + "\n";
  }
  const dash = (v) => (v && v.length ? v : "–");
  out.push("### Facts", "", ...p.facts.map((f) => `- ${f.id}: ${f.text}`), "", "### Actions", "");
  p.actions.forEach((a, i) => {
    out.push(`${i + 1}. **${a.title}**${a.impact === "high" ? " (High impact)" : ""}`);
    out.push(`   - Page to change: ${dash(a.target)}`);
    out.push(`   - What to do: ${dash(a.deliverable)}`);
    out.push(`   - Who wins now: ${dash(strList(a.winners).join(", "))}`);
    out.push(`   - Why: ${dash(a.why)}`);
    out.push(`   - We need from you: ${dash(strList(a.needs).join("; "))}`);
    out.push(`   - Based on: [${a.cites.join(", ")}]`);
  });
  if (p.dropped.length) out.push("", `${count(p.dropped.length, "idea was", "ideas were")} left out because ${p.dropped.length === 1 ? "it" : "they"} did not match the facts.`);
  if (nSkipped && o.skippedNote !== false) out.push("", `${nSkipped} page check${nSkipped === 1 ? " was" : "s were"} skipped because ${nSkipped === 1 ? "it was" : "they were"} not filled in correctly.`);
  return out.join("\n") + "\n";
}
