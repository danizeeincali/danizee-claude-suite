/**
 * competitor — the gates and the ranking of /w-competitor-match: match what an older competitor's product DOES, from its
 * public pages, without reading what its owner forbids and without copying its words. The model reads pages and lists
 * features; this verb decides whether a page may be read, ranks the gaps and checks a draft for copied text, so none of
 * those calls is made in chat.
 *
 *   competitor gate       --url <url> [--url <url> ...] (--robots <file> | --robots-status <http code>)
 *                         (--terms <file> | --terms-missing) [--agent <token>]
 *   competitor gaps       --theirs <features.json> --ours <status.json> [--allowed <gate.json>] [--md]
 *   competitor copy-check --draft <file> --source <file>[,<file>...] [--words 8]
 *
 * GATE (RFC 9309 robots rules + a terms scan). robots: the groups whose user-agent matches --agent (case-insensitive
 * product token, default "*"), else the "*" groups, else none (all allowed). Within them the longest matching
 * Allow/Disallow pattern wins (`*` and `$` supported), a tie goes to Allow. --robots-status: 4xx (no robots.txt) allows
 * all; 5xx or 0 (unreachable) disallows all. terms: every sentence naming automated access (scrape, crawl, spider, bot,
 * robot, automated means, data mining, harvest, AI or model training) AND a prohibition (not, prohibit, forbid, without
 * consent or permission, restrict) is a hit; any hit refuses every URL. --terms-missing records that the site has no
 * terms page. Exit 2 when any URL is refused (the command stops and shows the owner why), 0 when all are allowed.
 * Every URL must share one origin (robots.txt is per origin).
 *
 * GAPS. theirs: [{ id, feature, evidence: [url, ...], importance: 1-3, effort: 1-3 }] (effort = cost for US to build it).
 * ours: { "<id>": "have" | "partial" | "missing" } (an id it leaves out is missing). score = importance × (1 missing,
 * 0.5 partial, 0 have) ÷ effort; ties by importance, then lower effort, then id. A feature with no evidence, or (with
 * --allowed, the saved output of `gate`) evidence on a page the gate did not allow, is refused: exit 2.
 *
 * COPY-CHECK. Lowercased words, punctuation dropped; any run of --words (default 8) words found in both the draft and a
 * source page is copied text: exit 2 with the runs. Describe function in our own words; never paste theirs.
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';

export const verb = 'competitor';
export const usage = 'cli.js competitor gate --url <url> [--url <url>...] (--robots <file> | --robots-status <code>) (--terms <file> | --terms-missing) [--agent <token>] '
  + '| competitor gaps --theirs <file> --ours <file> [--allowed <gate.json>] [--md] | competitor copy-check --draft <file> --source <file>[,<file>] [--words 8]';

const SUBS = ['gate', 'gaps', 'copy-check'];
const invalid = (m) => new KitExit(m, 1);
const clip = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

function parseArgs(args) {
  const [sub, ...rest] = args;
  const flags = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) throw invalid(`unexpected argument "${clip(a, 40)}"`);
    const k = a.slice(2);
    const v = rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : true;
    if (k === 'url') (flags.url ||= []).push(v);
    else flags[k] = v;
  }
  return { sub, flags };
}

// ---------- robots ----------

/** Parse robots.txt into groups: [{ agents: [...], rules: [{ allow, pattern }] }, ...], plus crawl-delay per group. */
export function parseRobots(text) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [], crawl_delay: null }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' || key === 'disallow') { if (val) cur.rules.push({ allow: key === 'allow', pattern: val }); }
    else if (key === 'crawl-delay' && Number.isFinite(Number(val))) cur.crawl_delay = Number(val);
  }
  return groups;
}

function patternRegex(p) {
  const anchored = p.endsWith('$');
  const body = (anchored ? p.slice(0, -1) : p).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (anchored ? '$' : ''));
}

/** { allowed, rule, crawl_delay } for one path (pathname + search) under the groups that apply to agent. */
export function robotsVerdict(groups, agent, pathAndQuery) {
  const token = String(agent || '*').toLowerCase();
  let chosen = token === '*' ? [] : groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  if (!chosen.length) chosen = groups.filter((g) => g.agents.includes('*'));
  const rules = chosen.flatMap((g) => g.rules);
  const delay = chosen.map((g) => g.crawl_delay).find((d) => d !== null) ?? null;
  let best = null;
  for (const r of rules) {
    if (!patternRegex(r.pattern).test(pathAndQuery)) continue;
    const len = r.pattern.length;
    if (!best || len > best.pattern.length || (len === best.pattern.length && r.allow && !best.allow)) best = r;
  }
  return { allowed: best ? best.allow : true, rule: best ? `${best.allow ? 'Allow' : 'Disallow'}: ${best.pattern}` : null, crawl_delay: delay };
}

// ---------- terms ----------

const AUTOMATION = /\b(scrap(e|es|ed|er|ers|ing)|crawl(s|ed|er|ers|ing)?|spider(s|ing)?|(ro)?bots?|automated (means|access|tools?|systems?|queries|scripts?|processes)|data[- ]mining|harvest(s|ed|ing)?|extract(ion|ing)? (of )?(data|content)|(train|training) (an? |any )?(ai|artificial intelligence|machine[- ]learning|models?|llms?)|(ai|machine[- ]learning) training)\b/i;
const PROHIBIT = /\b(not|no|never|prohibit(s|ed)?|forbid(s|den)?|restrict(s|ed)?|bann?ed|disallow(s|ed)?|without (our |the )?(prior |express )?(written )?(consent|permission|authori[sz]ation))\b/i;

/** Sentences of a terms page that forbid automated access. */
export function termsHits(text) {
  const plain = String(text).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  return plain.split(/(?<=[.!?;])\s+|\n{2,}/).map((s) => clip(s, 400)).filter((s) => s && AUTOMATION.test(s) && PROHIBIT.test(s));
}

// ---------- gaps ----------

const FACTOR = { missing: 1, partial: 0.5, have: 0 };
const level = (v, name, id) => {
  const n = Number(v);
  if (![1, 2, 3].includes(n)) throw invalid(`feature "${id}": ${name} must be 1, 2 or 3`);
  return n;
};

/** Ranked gaps; throws a refusal (exit 2) for a feature without allowed evidence. */
export function rankGaps(theirs, ours, allowedUrls = null) {
  if (!Array.isArray(theirs)) throw invalid('--theirs must be a JSON array of features');
  if (!ours || typeof ours !== 'object' || Array.isArray(ours)) throw invalid('--ours must be a JSON object of id → have|partial|missing');
  const seen = new Set();
  const problems = [];
  const rows = theirs.map((f) => {
    const id = clip(f && f.id, 80);
    if (!id) throw invalid('every feature needs an id');
    if (seen.has(id)) throw invalid(`duplicate feature id "${id}"`);
    seen.add(id);
    const evidence = Array.isArray(f.evidence) ? f.evidence.map(String) : [];
    if (!evidence.length) problems.push(`${id}: no evidence page`);
    if (allowedUrls) for (const u of evidence) if (!allowedUrls.has(u)) problems.push(`${id}: ${u} was not allowed by the gate`);
    const status = ours[id] ?? 'missing';
    if (!(status in FACTOR)) throw invalid(`ours["${id}"] must be have, partial or missing`);
    const importance = level(f.importance, 'importance', id), effort = level(f.effort, 'effort', id);
    return { id, feature: clip(f.feature, 200), status, importance, effort, score: Math.round((importance * FACTOR[status] / effort) * 1000) / 1000, evidence };
  });
  const unknown = Object.keys(ours).filter((k) => !seen.has(k));
  if (problems.length) throw Object.assign(new KitExit(`refused: ${problems.join('; ')}`, 2), { problems });
  const gaps = rows.filter((r) => r.status !== 'have')
    .sort((a, b) => b.score - a.score || b.importance - a.importance || a.effort - b.effort || a.id.localeCompare(b.id))
    .map((r, i) => ({ rank: i + 1, ...r }));
  return { gaps, matched: rows.filter((r) => r.status === 'have').map((r) => r.id), unknown_ours: unknown };
}

export function gapsMarkdown(r) {
  const lines = ['| # | Gap | We have | Importance | Effort | Score | Seen on |', '|---|---|---|---|---|---|---|'];
  for (const g of r.gaps) lines.push(`| ${g.rank} | ${g.feature.replace(/\|/g, '/')} (\`${g.id}\`) | ${g.status} | ${g.importance} | ${g.effort} | ${g.score} | ${g.evidence.join(' ')} |`);
  lines.push('', `Already matched: ${r.matched.length ? r.matched.map((x) => `\`${x}\``).join(', ') : 'none'}.`);
  return lines.join('\n') + '\n';
}

// ---------- copy-check ----------

const words = (t) => String(t).replace(/<[^>]+>/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter(Boolean);

export function copiedRuns(draft, sources, n = 8) {
  const grams = new Set();
  for (const s of sources) { const w = words(s); for (let i = 0; i + n <= w.length; i++) grams.add(w.slice(i, i + n).join(' ')); }
  const d = words(draft), runs = [];
  let i = 0;
  while (i + n <= d.length) {
    if (!grams.has(d.slice(i, i + n).join(' '))) { i++; continue; }
    let j = i + n;
    while (j < d.length && grams.has(d.slice(j - n + 1, j + 1).join(' '))) j++;
    runs.push(d.slice(i, j).join(' '));
    i = j;
  }
  return runs;
}

// ---------- run ----------

async function readText(io, f, name) {
  if (typeof f !== 'string') throw invalid(`--${name} <file> is required`);
  try { return await fs.readFile(path.resolve(io.cwd, f), 'utf-8'); } catch (e) { throw invalid(`cannot read --${name}: ${e.code || e.message}`); }
}
async function readJson(io, f, name) {
  try { return JSON.parse(await readText(io, f, name)); } catch (e) { if (e instanceof KitExit) throw e; throw invalid(`--${name} is not JSON`); }
}

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (!SUBS.includes(sub)) throw invalid(`unknown subcommand "${clip(sub ?? '', 40)}": ${SUBS.join(', ')}`);

  if (sub === 'gate') {
    const urls = (flags.url || []).filter((u) => typeof u === 'string');
    if (!urls.length) throw invalid('--url <url> is required');
    let origin = null;
    const parsed = urls.map((u) => {
      let x;
      try { x = new URL(u); } catch { throw invalid(`not a URL: ${clip(u, 100)}`); }
      if (!/^https?:$/.test(x.protocol)) throw invalid(`only http(s) pages: ${clip(u, 100)}`);
      if (origin && x.origin !== origin) throw invalid(`every --url must share one origin (robots.txt is per origin): ${x.origin} vs ${origin}`);
      origin = x.origin;
      return x;
    });
    if ((flags.robots === undefined) === (flags['robots-status'] === undefined)) throw invalid('give one of --robots <file> or --robots-status <code>');
    if ((flags.terms === undefined) === (flags['terms-missing'] === undefined)) throw invalid('give one of --terms <file> or --terms-missing');
    let groups = null, blanket = null;
    if (flags.robots !== undefined) groups = parseRobots(await readText(io, flags.robots, 'robots'));
    else {
      const code = Number(flags['robots-status']);
      if (!Number.isInteger(code) || code < 0 || code > 599) throw invalid('--robots-status must be an HTTP status code (0 = unreachable)');
      if (code >= 200 && code < 400) throw invalid(`status ${code} means robots.txt exists: save it and pass --robots <file>`);
      blanket = code >= 400 && code < 500 ? { allowed: true, rule: `no robots.txt (${code})` } : { allowed: false, rule: `robots.txt unreachable (${code || 'no answer'}): treat as disallow all` };
    }
    const hits = flags.terms !== undefined ? termsHits(await readText(io, flags.terms, 'terms')) : [];
    const agent = typeof flags.agent === 'string' ? flags.agent : '*';
    const pages = parsed.map((x) => {
      const r = blanket || robotsVerdict(groups, agent, x.pathname + x.search);
      const why = [];
      if (!r.allowed) why.push(`robots: ${r.rule}`);
      if (hits.length) why.push('terms forbid automated access');
      return { url: x.href, allowed: r.allowed && !hits.length, robots_rule: r.rule, ...(r.crawl_delay ? { crawl_delay: r.crawl_delay } : {}), ...(why.length ? { why } : {}) };
    });
    const refused = pages.filter((p) => !p.allowed).length;
    return { verdict: refused ? 'stop' : 'go', origin, agent, terms: flags['terms-missing'] ? 'no terms page found' : (hits.length ? 'forbids' : 'no ban found'),
      terms_hits: hits, pages, allowed: pages.filter((p) => p.allowed).map((p) => p.url),
      next: refused ? 'stop: do not read the refused pages; show the owner the rule or the terms sentences' : 'read only the allowed pages, one at a time, honouring any crawl_delay',
      exit: refused ? 2 : 0 };
  }

  if (sub === 'gaps') {
    const theirs = await readJson(io, flags.theirs, 'theirs');
    const ours = await readJson(io, flags.ours, 'ours');
    let allowed = null;
    if (flags.allowed !== undefined) {
      const g = await readJson(io, flags.allowed, 'allowed');
      if (!g || !Array.isArray(g.allowed)) throw invalid('--allowed must be the saved JSON output of competitor gate');
      allowed = new Set(g.allowed.map(String));
    }
    const r = rankGaps(theirs, ours, allowed);
    return flags.md ? { raw: gapsMarkdown(r) } : r;
  }

  // copy-check
  const n = flags.words === undefined ? 8 : Number(flags.words);
  if (!Number.isInteger(n) || n < 4 || n > 50) throw invalid('--words must be a whole number from 4 to 50');
  const draft = await readText(io, flags.draft, 'draft');
  if (typeof flags.source !== 'string') throw invalid('--source <file>[,<file>] is required');
  const sources = [];
  for (const f of flags.source.split(',').filter(Boolean)) sources.push(await readText(io, f, 'source'));
  const runs = copiedRuns(draft, sources, n);
  return { copied: runs.length > 0, runs: runs.map((r) => clip(r, 300)), words: n, next: runs.length ? 'rewrite these runs in your own words (describe what it does, not how they said it)' : 'no copied runs', exit: runs.length ? 2 : 0 };
}
