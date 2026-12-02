// Pure checks for a buyer question set (one product of aeo/config.json): no network, no fs.
// Discovery prompts must never name us; the short `branded` list must, and stays out of the visibility score.

import { namesIn, ourMentions } from "./lib.js";

export const PROMPT_TAGS = ["category", "persona", "constraint", "feature", "alternative", "versus", "chat", "price", "howto"];
export const WORDS_TAGS = ["category", "buyer"];
export const BRANDED_TAG = "branded";
export const REQUIRED_MIX = ["category", "persona", "alternative", "versus", "price", "howto"];
export const BUYER_SHARE_RANGE = { low: 0.3, high: 0.7 };
export const MIN_PAIRS = 2;

const SELF_REFERENCE = /(?<![\p{L}\p{N}])(?:this app|this repo(?:sitory)?|my project|my code(?:base)?|this project|this codebase)(?![\p{L}\p{N}])/iu;
const OPENER = /^(?:what|which|who|whom|whose|how|is|are|can|could|does|do|did|should|would|will|where|why|when|find|recommend|suggest|compare|list|tell|show|give|help)(?![\p{L}\p{N}])/iu;
const MAX_VENDORS = 2;
const MAX_VENDORS_VERSUS = 3;

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const strings = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === "string" && s.trim()) : []);
const wordCount = (text) => text.trim().split(/\s+/).filter(Boolean).length;

const problem = (id, text, fix) => ({ id, problem: text, fix });

/** Text-only rules shared by discovery and branded prompts. */
function textProblems(id, text, app, tag, out) {
  if (wordCount(text) < 4) out.push(problem(id, "bare keyword: fewer than 4 words", "write it as a full question a buyer would type"));
  else if (!text.includes("?") && !OPENER.test(text.trim())) out.push(problem(id, "no question shape: no question mark and no question or request opener", "start with What, Which, How, Is there... or end with a question mark"));
  if (SELF_REFERENCE.test(text)) out.push(problem(id, "refers to this app, project, repo or code, so an agent would search the disk instead of answering", "describe the buyer's need in their own words, with no pointer to our files"));
  const vendors = namesIn(text, strings(app.competitors)).length;
  const max = tag === "versus" ? MAX_VENDORS_VERSUS : MAX_VENDORS;
  if (vendors > max) out.push(problem(id, `a list of vendors: names ${vendors} competitors`, `name at most ${max} competitors, or ask the question without them`));
}

function ours(text, app) {
  const names = strings(app.ours);
  return names.length ? ourMentions(text, { ours: names, confusables: strings(app.confusables) }) : [];
}

/** Checks the id, text and tag fields every prompt entry needs. Returns the usable id, or null. */
function basics(p, i, seen, out) {
  if (!isObject(p)) {
    out.push(problem(`#${i}`, "prompt is not an object", "write it as {id, tag, words, text}"));
    return null;
  }
  const hasId = typeof p.id === "string" && p.id.trim() !== "";
  const id = hasId ? p.id : `#${i}`;
  if (!hasId) out.push(problem(id, "prompt has no id", "give it a unique id such as inv-21"));
  else if (seen.has(p.id)) out.push(problem(id, "duplicate id in this app", "give each prompt its own id"));
  else seen.add(p.id);
  if (typeof p.text !== "string" || !p.text.trim()) {
    out.push(problem(id, "prompt has no text", "write the question a buyer would type"));
    return { id, text: null };
  }
  return { id, text: p.text };
}

/** Problems with one app's discovery prompts: [{id, problem, fix}]. Never throws. */
export function lintPrompts(app) {
  const out = [];
  try {
    if (!isObject(app)) return [problem("app", "app entry is not an object", "use an entry with slug, ours, competitors and prompts")];
    if (!Array.isArray(app.prompts)) return [problem(app.slug || "app", "prompts is missing or not a list", "add a prompts list")];
    const seen = new Set();
    const pairs = new Map();
    app.prompts.forEach((p, i) => {
      const b = basics(p, i, seen, out);
      if (!b) return;
      const { id, text } = b;
      if (p.tag !== BRANDED_TAG && !PROMPT_TAGS.includes(p.tag)) out.push(problem(id, `tag ${JSON.stringify(p.tag)} is not a known type`, `use one of: ${PROMPT_TAGS.join(", ")}`));
      if (!WORDS_TAGS.includes(p.words)) out.push(problem(id, `words ${JSON.stringify(p.words)} is not category or buyer`, "set words to category (jargon) or buyer (what a buyer types)"));
      if (p.tag === BRANDED_TAG) out.push(problem(id, "branded prompt in the discovery list", "move it to the branded list"));
      if (p.pair !== undefined) {
        if (typeof p.pair !== "string" || !p.pair.trim()) out.push(problem(id, "pair is not a non-empty string", "give both questions of a pair the same pair id"));
        else pairs.set(p.pair, [...(pairs.get(p.pair) || []), p.words]);
      }
      if (text === null) return;
      if (ours(text, app).length) out.push(problem(id, "discovery prompt names us, so the answer would count itself", "ask the question without our name; branded questions belong in the branded list"));
      textProblems(id, text, app, p.tag, out);
    });
    for (const [pair, words] of pairs) {
      if (words.length !== 2 || !(words.includes("category") && words.includes("buyer"))) {
        out.push(problem(pair, `pair has ${words.length} prompt(s) and words ${JSON.stringify(words)}, not one category and one buyer`, "a pair is the same question twice: once in category words, once in buyer words"));
      }
    }
  } catch (e) {
    out.push(problem("app", `could not be checked: ${e && e.message}`, "check the entry's shape"));
  }
  return out;
}

/** Problems with one app's branded list: naming ours is required. Never throws. */
export function lintBranded(app) {
  const out = [];
  try {
    if (!isObject(app)) return [problem("app", "app entry is not an object", "use an entry with slug, ours and branded")];
    if (app.branded === undefined) return [];
    if (!Array.isArray(app.branded)) return [problem(app.slug || "app", "branded is not a list", "make branded a list of prompts")];
    const seen = new Set(Array.isArray(app.prompts) ? app.prompts.filter(isObject).map((p) => p.id) : []);
    app.branded.forEach((p, i) => {
      const b = basics(p, i, seen, out);
      if (!b) return;
      const { id, text } = b;
      if (p.tag !== BRANDED_TAG) out.push(problem(id, `tag ${JSON.stringify(p.tag)} is not "branded"`, 'set tag to "branded"'));
      if (text === null) return;
      if (!ours(text, app).length) out.push(problem(id, "branded prompt does not name us", `a branded question names us, such as What is ${strings(app.ours)[0] || "<brand>"}?`));
      textProblems(id, text, app, BRANDED_TAG, out);
    });
  } catch (e) {
    out.push(problem("app", `could not be checked: ${e && e.message}`, "check the entry's shape"));
  }
  return out;
}

/** The branded prompts of an app that pass lintBranded, each with tag "branded". Never throws. */
export function brandedPrompts(app) {
  if (!isObject(app) || !Array.isArray(app.branded)) return [];
  // Each entry is checked on its own, tagged here, so one bad or repeated entry never drops a good one.
  // A repeated id keeps its first entry only. If the check itself fails, nothing is returned (fail closed).
  const seen = new Set();
  const out = [];
  for (const p of app.branded) {
    if (!isObject(p) || typeof p.id !== "string" || !p.id.trim() || typeof p.text !== "string" || !p.text.trim()) continue;
    if (seen.has(p.id)) continue;
    const entry = { ...p, tag: BRANDED_TAG };
    const problems = lintBranded({ ...app, branded: [entry] });
    if (problems.some((x) => x.id === "app")) return [];
    if (problems.length) continue;
    seen.add(p.id);
    out.push({ ...entry, branded: true });
  }
  return out;
}

/** How balanced one app's discovery set is: counts, buyer-words share, missing types, pairs, and any flags. */
export function mixReport(app) {
  const prompts = isObject(app) && Array.isArray(app.prompts) ? app.prompts.filter(isObject) : [];
  const byTag = {};
  const byWords = { category: 0, buyer: 0 };
  const pairWords = new Map();
  for (const p of prompts) {
    if (typeof p.tag === "string") byTag[p.tag] = (byTag[p.tag] || 0) + 1;
    if (WORDS_TAGS.includes(p.words)) byWords[p.words]++;
    if (typeof p.pair === "string" && p.pair) pairWords.set(p.pair, [...(pairWords.get(p.pair) || []), p.words]);
  }
  const counted = byWords.category + byWords.buyer;
  const buyerShare = counted ? byWords.buyer / counted : null;
  const missing = REQUIRED_MIX.filter((t) => !byTag[t]);
  const pairs = [...pairWords.values()].filter((w) => w.length === 2 && w.includes("category") && w.includes("buyer")).length;
  const flags = [];
  let shareFlag = null;
  if (buyerShare === null) flags.push("no prompt has a words tag, so the buyer-words share is unknown");
  else if (buyerShare < BUYER_SHARE_RANGE.low) shareFlag = "low";
  else if (buyerShare > BUYER_SHARE_RANGE.high) shareFlag = "high";
  if (shareFlag) flags.push(`buyer words are ${Math.round(buyerShare * 100)}% of the set; aim for about half (between ${BUYER_SHARE_RANGE.low * 100}% and ${BUYER_SHARE_RANGE.high * 100}%)`);
  if (missing.length) flags.push(`missing question types: ${missing.join(", ")}`);
  if (pairs < MIN_PAIRS) flags.push(`only ${pairs} question pair${pairs === 1 ? "" : "s"} written in both category and buyer words; want at least ${MIN_PAIRS}`);
  return { total: prompts.length, byTag, byWords, buyerShare, shareFlag, missing, pairs, flags };
}
