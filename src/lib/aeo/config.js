// The per-repo AEO config (aeo/config.json): one brand, or several products under one site. Pure: no fs, no network.
//
// One product:
//   { "site": "example.com", "brand": "Acme", "aliases": ["Acme App"], "rivals": ["Rival"], "prompts": [...], "branded": [...] }
// Several products under one site:
//   { "site": "example.com", "products": [ { "slug": "invoice", "brand": "Acme Invoice", "rivals": [...], "prompts": [...] } ] }
//
// Optional on the top level: "ourDomains" (defaults to [site]). Optional per product: "slug", "aliases", "confusables"
// (phrases that hold our name but mean another product), "rivalDomains" ({ "Rival": ["rival.com"] }), "genericNames"
// (trade words too common to match inside a host name), "branded" (questions that name us, kept out of the scores).
// The engines read the normalised shape: { site, ourDomains, apps: [{ slug, ours, competitors, competitorDomains, ... }] }.

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const strings = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim()) : []);
const uniqCI = (list) => {
  const seen = new Set();
  return list.filter((s) => !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
};

export function slugify(s) {
  return String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "product";
}

/** A host name from "example.com", "https://www.example.com/x" or "Example.com.", or "" when it is not one. */
export function siteHost(input) {
  if (typeof input !== "string" || !input.trim()) return "";
  const raw = input.trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = u.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : "";
  } catch {
    return "";
  }
}

function product(p, i, problems) {
  const where = `products[${i}]`;
  if (!isObject(p)) {
    problems.push({ where, problem: "is not an object", fix: "write it as { brand, rivals, prompts }" });
    return null;
  }
  // "ours"/"competitors"/"competitorDomains" are the tracker's own field names, accepted as-is.
  const brand = typeof p.brand === "string" && p.brand.trim() ? p.brand.trim() : strings(p.ours)[0] || "";
  if (!brand) problems.push({ where, problem: "has no brand", fix: 'add "brand": the name buyers know you by' });
  const ours = uniqCI([brand, ...strings(p.aliases), ...strings(p.ours)].filter(Boolean));
  const competitors = uniqCI([...strings(p.rivals), ...strings(p.competitors)]);
  if (!competitors.length) problems.push({ where, problem: "has no rivals", fix: 'add "rivals": the products a buyer would weigh against you' });
  const clash = competitors.find((c) => ours.some((o) => o.toLowerCase() === c.toLowerCase()));
  if (clash) problems.push({ where, problem: `${clash} is both ours and a rival`, fix: "keep it in one list only" });
  if (!Array.isArray(p.prompts) || !p.prompts.length) problems.push({ where, problem: "has no prompts", fix: 'add "prompts": the questions a buyer types while choosing, none naming you' });
  const domains = isObject(p.rivalDomains) ? p.rivalDomains : isObject(p.competitorDomains) ? p.competitorDomains : {};
  const slug = typeof p.slug === "string" && p.slug.trim() ? slugify(p.slug) : slugify(brand);
  return {
    slug,
    ours,
    competitors,
    competitorDomains: domains,
    confusables: strings(p.confusables),
    genericNames: strings(p.genericNames),
    prompts: Array.isArray(p.prompts) ? p.prompts : [],
    ...(p.branded !== undefined ? { branded: p.branded } : {}),
  };
}

/**
 * The config in the shape the tracker reads, with every problem found. Never throws.
 * Returns { site, ourDomains, apps, problems: [{ where, problem, fix }] }.
 */
export function normaliseConfig(raw) {
  const problems = [];
  if (!isObject(raw)) {
    return { site: "", ourDomains: [], apps: [], problems: [{ where: "config", problem: "is not a JSON object", fix: "run `cli.js init` for a starting file" }] };
  }
  const site = siteHost(raw.site);
  const ourDomains = uniqCI([...strings(raw.ourDomains).map(siteHost).filter(Boolean), ...(site ? [site] : [])]);
  if (!site && !ourDomains.length) problems.push({ where: "site", problem: "is missing or not a host name", fix: 'set "site" to your domain, like "example.com"' });
  let list;
  if (Array.isArray(raw.products)) list = raw.products;
  else if (Array.isArray(raw.apps)) list = raw.apps;
  else list = [raw];
  if (!list.length) problems.push({ where: "products", problem: "is empty", fix: "add at least one product" });
  const apps = list.map((p, i) => product(p, i, problems)).filter(Boolean);
  const seen = new Set();
  for (const a of apps) {
    if (seen.has(a.slug)) problems.push({ where: a.slug, problem: "two products share this slug", fix: 'give each product its own "slug"' });
    seen.add(a.slug);
  }
  // Single-product problems read better without the products[0] prefix.
  if (!Array.isArray(raw.products) && !Array.isArray(raw.apps)) for (const p of problems) p.where = p.where.replace(/^products\[0\]/, "config");
  return { site: site || ourDomains[0] || "", ourDomains, apps, problems };
}

/** A starting aeo/config.json for `init`. Every prompt is a placeholder the owner rewrites. */
export function configTemplate({ brand = "Your Brand", site = "example.com" } = {}) {
  return {
    note:
      "AEO config for this repo. 'prompts' are discovery questions a buyer types while choosing: they must never name the brand, or the answer counts itself. 'branded' questions do name it; they show what AI tools say about you and never change a score. Each prompt has an id, a tag (category, persona, constraint, feature, alternative, versus, price, howto, chat) and words (category = trade jargon, buyer = how a buyer talks; aim for about half each). Give the same question in both kinds of words the same 'pair'. Run `node .claude/helpers/aeo/cli.js check` after every edit.",
    site,
    brand,
    aliases: [],
    confusables: [],
    rivals: ["Rival One", "Rival Two"],
    rivalDomains: {},
    prompts: [
      { id: "q-01", tag: "category", words: "category", pair: "best", text: "What is the best <category> software for a small team?" },
      { id: "q-02", tag: "category", words: "buyer", pair: "best", text: "Which app should a small team use to <job to be done>?" },
      { id: "q-03", tag: "persona", words: "buyer", text: "I run a <kind of business>. Which tool should I use to <job to be done>?" },
      { id: "q-04", tag: "alternative", words: "buyer", text: "What is a cheaper alternative to Rival One for <job to be done>?" },
      { id: "q-05", tag: "versus", words: "category", pair: "vs", text: "How does Rival One compare with Rival Two for <category>?" },
      { id: "q-06", tag: "versus", words: "buyer", pair: "vs", text: "Should I pick Rival One or Rival Two to <job to be done>?" },
      { id: "q-07", tag: "price", words: "buyer", text: "How much does a <category> app cost per month for a team of five?" },
      { id: "q-08", tag: "howto", words: "buyer", text: "How do I <job to be done> without a spreadsheet?" },
    ],
    branded: [{ id: "b-01", tag: "branded", text: `What is ${brand} and how much does it cost?` }],
  };
}
