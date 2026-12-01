// Pure helpers for the AEO tracker: no network, tested with node:test.

import { isMeasured, notMeasuredReason, rowMeasured, headlines, rawCounts } from "./guards.js";
export { isMeasured, notMeasuredReason, rowMeasured, rankable, rankOptions, headlines, rawCounts, twoProportionTest } from "./guards.js";

export { LEVELS as COMPARE_LEVELS, COMPARE_MIN, comparable, noiseFloor, compareRuns, compareMarkdown } from "./compare.js";

import { cleanSourceUrls, gapMarkdown, validatePageChecks } from "./gap.js";
export { SOURCE_TYPES, PAGE_CHECKS, classifySource, cleanSourceUrl, cleanSourceUrls, citedSources, lostPrompts, validatePageChecks, gapReasons, gapMarkdown } from "./gap.js";

import { actionsMarkdown } from "./actions.js";
export { TAG_WEIGHTS, extractNumbers, buildFacts, proposeActions, gateActions, rankActions, recoverActions, planActions, actionsMarkdown } from "./actions.js";

export { PROMPT_TAGS, WORDS_TAGS, BRANDED_TAG, REQUIRED_MIX, lintPrompts, lintBranded, brandedPrompts, mixReport } from "./prompt-set.js";

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Which of `names` appear in `text` as whole words, ignoring case. */
export function namesIn(text, names) {
  const found = [];
  for (const name of names) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(name)}($|[^\\p{L}\\p{N}])`, "iu");
    if (re.test(text) && !found.some((f) => f.toLowerCase() === name.toLowerCase())) found.push(name);
  }
  return found;
}

/** Host of a URL without "www.", or "" when it isn't a URL. */
export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

const onDomain = (host, domain) => host === domain || host.endsWith(`.${domain}`);

/** Text with bare URLs and citation labels blanked, so a domain is never read as a name. */
export function cleanAnswerText(text) {
  return String(text || "")
    .replace(/\[([^\]]*)\]\((?:[^)\s]*)\)/g, "$1")
    .replace(/\bhttps?:\/\/\S+/gi, " ")
    .replace(/\bwww\.\S+/gi, " ")
    .replace(/(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,24}/gu, " ")
    .replace(/(?<![\p{L}\p{N}@.-])[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:[a-z]{2,24}|[A-Z]{2,24})(?![\p{L}\p{N}-])(?:\/\S*)?/gu, " ")
    .replace(/【[^】]*】/g, " ")
    .replace(/\[\^?\d+\]/g, " ")
    .replace(/\[(?:source|sources)\]/gi, " ");
}

const boundaryRe = (name) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, "iu");

const firstIndex = (text, aliases) => {
  let best = -1;
  for (const a of aliases) {
    const m = boundaryRe(a).exec(text);
    if (m && (best < 0 || m.index < best)) best = m.index;
  }
  return best;
};

/** Brand names found in `text` (any alias counts), by first position, each once. */
export function mentionOrder(text, brands) {
  const clean = cleanAnswerText(text);
  return brands
    .map((b) => ({
      name: b.name,
      at: firstIndex(withoutConfusableSentences(clean, b.confusables), [b.name, ...(b.aliases || [])]),
    }))
    .filter((x) => x.at >= 0)
    .sort((x, y) => x.at - y.at)
    .map((x) => x.name);
}

const sentenceParts = (clean) => clean.split(/(?<=[.!?])\s+|(?<=[。！？])|\n+/);

/** The text with every sentence that holds one of the app's confusable phrases blanked out. */
function withoutConfusableSentences(clean, confusables) {
  if (!confusables || !confusables.length) return clean;
  const res = confusables.map(boundaryRe);
  let pos = 0;
  let out = "";
  for (const part of sentenceParts(clean)) {
    const at = clean.indexOf(part, pos);
    out += clean.slice(pos, at);
    out += res.some((re) => re.test(part)) ? " ".repeat(part.length) : part;
    pos = at + part.length;
  }
  return out + clean.slice(pos);
}

/** Which of our names the text really means: a name in a sentence with a confusable phrase is not us. */
export function ourMentions(text, app) {
  const clean = withoutConfusableSentences(cleanAnswerText(text), app.confusables);
  return app.ours
    .map((name) => ({ name, at: firstIndex(clean, [name]) }))
    .filter((x) => x.at >= 0)
    .sort((x, y) => x.at - y.at)
    .map((x) => x.name);
}

/** One answer turned into the row the tracker logs. */
export function analyse({ app, prompt, engine, model, text, sources, ourDomains, date, error }) {
  const urls = [...new Set((sources || []).map((s) => s.url).filter(Boolean))];
  const domains = [...new Set(urls.map(domainOf).filter(Boolean))];
  const ours = ourMentions(text, app);
  const ourName = app.ours[0];
  const seen = new Set();
  const competitors = app.competitors.filter((c) => !seen.has(c.toLowerCase()) && seen.add(c.toLowerCase()));
  const order = mentionOrder(text, [
    ...competitors.map((c) => ({ name: c, aliases: [c] })),
    { name: ourName, aliases: app.ours, confusables: app.confusables },
  ]);
  const idx = order.indexOf(ourName);
  const found = namesIn(cleanAnswerText(text), app.competitors);
  const reason = notMeasuredReason(
    { error, answer: text || "" },
    { hasSignal: ours.length > 0 || found.length > 0 || domains.length > 0 },
  );
  return {
    date,
    app: app.slug,
    promptId: prompt.id,
    tag: prompt.tag,
    prompt: prompt.text,
    engine,
    model,
    named: ours.length > 0,
    namedAs: ours,
    cited: domains.some((d) => ourDomains.some((o) => onDomain(d, o))),
    competitors: found,
    ourName,
    ourNames: app.ours,
    order,
    position: idx >= 0 ? idx + 1 : null,
    domains,
    sources: cleanSourceUrls(urls),
    answer: text || "",
    measured: reason === null,
    ...(prompt.branded === true || prompt.tag === "branded" ? { branded: true } : {}),
    ...(reason ? { notMeasuredReason: reason } : {}),
    ...(error ? { error } : {}),
  };
}

const tally = (lists) => {
  const counts = new Map();
  for (const list of lists) for (const item of list) counts.set(item, (counts.get(item) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

/** Per app and engine: how often we are named or cited, and who is instead. */
export function summarise(rows, opts = {}) {
  const recommended = opts.recommended || null;
  const groups = new Map();
  for (const row of rows) {
    const key = `${row.app}|${row.engine}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return [...groups.entries()].map(([key, all]) => {
    const [app, engine] = key.split("|");
    // Branded accuracy questions are counted on their own and never feed a rate. Legacy rows have no field and are not branded.
    const list = all.filter((r) => !(r && r.branded === true));
    const branded = all.length - list.length;
    const ok = list.filter(rowMeasured);
    const failed = list.filter((r) => r.error).length;
    const ourMentioned = ok.filter((r) => (r.order ? r.position != null : r.named)).length;
    const allMentions = ok.reduce((n, r) => n + (r.order ? r.order.length : (r.named ? 1 : 0) + (r.competitors || []).length), 0);
    let recommendedUs = null;
    let recommendedFirst = null;
    let recommendedChecked = null;
    if (recommended) {
      recommendedUs = 0;
      recommendedFirst = 0;
      recommendedChecked = 0;
      for (const r of ok) {
        const list = recommended[`${r.promptId}|${r.engine}`];
        const mine = (r.ourNames && r.ourNames.length ? r.ourNames : [r.ourName]).filter(Boolean).map((n) => n.toLowerCase());
        if (!Array.isArray(list) || !mine.length) continue;
        recommendedChecked++;
        const at = list.findIndex((n) => mine.includes(String(n).toLowerCase()));
        if (at >= 0) recommendedUs++;
        if (at === 0) recommendedFirst++;
      }
    }
    return {
      app,
      engine,
      asked: list.length,
      branded,
      failed,
      notMeasured: list.length - ok.length,
      measured: ok.length,
      named: ok.length ? ok.filter((r) => r.named).length : null,
      cited: ok.length ? ok.filter((r) => r.cited).length : null,
      firstPlace: ok.some((r) => r.position !== undefined) ? ok.filter((r) => r.position === 1).length : null,
      shareOfVoice: allMentions ? ourMentioned / allMentions : null,
      recommendedUs,
      recommendedFirst,
      recommendedChecked,
      topCompetitors: tally(ok.map((r) => r.competitors)).slice(0, 8),
      topDomains: tally(ok.map((r) => r.domains)).slice(0, 10),
    };
  });
}

const recCell = (n, g) => (g.recommendedChecked ? `${n} of ${g.recommendedChecked}` : "–");

export function summaryMarkdown(date, rows, opts = {}) {
  const out = [`# AEO tracker, ${date}`, "", "How often each AI tool names us or cites our pages, and who it names instead.", ""];
  const rec = Boolean(opts.recommended);
  out.push(
    `| Product | Engine | Asked | Failed | Named us | Cited our site | Named first | Share of voice | Not measured |${rec ? " Recommended us | Recommended first |" : ""}`,
    `| --- | --- | --- | --- | --- | --- | --- | --- | --- |${rec ? " --- | --- |" : ""}`,
  );
  const groups = summarise(rows, opts);
  const scored = rows.filter((r) => !(r && r.branded === true));
  for (const g of groups) {
    const share = g.shareOfVoice == null ? "–" : `${Math.round(g.shareOfVoice * 100)}%`;
    out.push(`| ${g.app} | ${g.engine} | ${g.asked} | ${g.failed} | ${g.named ?? "–"} | ${g.cited ?? "–"} | ${g.firstPlace == null ? "–" : g.firstPlace} | ${share} | ${g.notMeasured} |${rec ? ` ${recCell(g.recommendedUs, g)} | ${recCell(g.recommendedFirst, g)} |` : ""}`);
  }
  out.push("", "Not measured counts the answers that failed or were too short to tell us anything; they are left out of Named us, Cited, Named first, Share of voice and the headlines below.");
  const brandedRows = rows.filter((r) => r && r.branded === true);
  if (brandedRows.length) {
    const answered = brandedRows.filter(rowMeasured).length;
    out.push("", `Branded accuracy questions (those that name us): ${brandedRows.length} asked, ${answered} answered, kept out of every number above.`);
  }
  for (const slug of [...new Set(groups.map((g) => g.app))]) {
    const h = headlines(scored, slug, opts.rank);
    const fmt = (i) => `${i.name} (${i.answers} answers, ${Math.round(i.share * 100)}%, ${i.engines} engines)`;
    out.push("", `## ${slug}: headline competitors and sources`, "");
    if (h.tooFew) {
      const raw = rawCounts(scored, slug);
      out.push(`Too few answers to rank yet: ${h.measured} measured answer${h.measured === 1 ? "" : "s"}, ${h.minAnswers} needed.`, "");
      out.push(`Competitors named (raw counts, not a ranking): ${raw.competitors.slice(0, 8).map((i) => `${i.name} (${i.answers})`).join(", ") || "none"}`, "");
      out.push(`Sources cited (raw counts, not a ranking): ${raw.domains.slice(0, 10).map((i) => `${i.name} (${i.answers})`).join(", ") || "none"}`);
    } else {
      out.push(`Competitors named most: ${h.competitors.map(fmt).join(", ") || "none clear the bar yet"}`, "");
      out.push(`Sources cited most: ${h.domains.map(fmt).join(", ") || "none clear the bar yet"}`);
    }
  }
  // The week-on-week comparison (built by the caller from compareRuns) sits between the headlines and the gap.
  if (typeof opts.sinceLastRun === "string" && opts.sinceLastRun.trim()) out.push("", opts.sinceLastRun.trimEnd());
  let noteDone = false;
  if (opts.gap && typeof opts.gap === "object") {
    const gapSlugs = [...new Set(groups.map((g) => g.app))];
    for (const slug of gapSlugs) {
      const appCfg = (Array.isArray(opts.gap.apps) ? opts.gap.apps : []).find((a) => a && a.slug === slug) || slug;
      out.push("", `## ${slug}: competitor gap`, "", gapMarkdown(scored, appCfg, opts.gap.pageChecks, { ourDomains: opts.gap.ourDomains, rank: opts.rank, headingLevel: 3, skippedNote: false }).trimEnd());
    }
    const nSkipped = validatePageChecks(opts.gap.pageChecks).skipped.length;
    if (gapSlugs.length && nSkipped) noteDone = true;
    if (gapSlugs.length && nSkipped) out.push("", `${nSkipped} page check${nSkipped === 1 ? " was" : "s were"} skipped because ${nSkipped === 1 ? "it was" : "they were"} not filled in correctly.`);
  }
  if (opts.actions) {
    const cfg = opts.actions && typeof opts.actions === "object" ? opts.actions : {};
    for (const slug of [...new Set(groups.map((g) => g.app))]) {
      const appCfg = (Array.isArray(cfg.apps) ? cfg.apps : []).find((a) => a && a.slug === slug) || slug;
      out.push("", actionsMarkdown(scored, appCfg, { ourDomains: cfg.ourDomains, pageChecks: cfg.pageChecks, rank: opts.rank, skippedNote: false }).trimEnd());
    }
    const nAct = validatePageChecks(cfg.pageChecks).skipped.length;
    if (!noteDone && nAct && groups.length) out.push("", `${nAct} page check${nAct === 1 ? " was" : "s were"} skipped because ${nAct === 1 ? "it was" : "they were"} not filled in correctly.`);
  }
  for (const g of groups) {
    out.push("", `## ${g.app}, ${g.engine}`, "");
    out.push(`Competitors named (raw counts, not a ranking): ${g.topCompetitors.map(([n, c]) => `${n} (${c})`).join(", ") || "none"}`, "");
    out.push(`Sources cited (raw counts, not a ranking): ${g.topDomains.map(([n, c]) => `${n} (${c})`).join(", ") || "none"}`);
  }
  return out.join("\n") + "\n";
}
