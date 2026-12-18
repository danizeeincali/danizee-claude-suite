// Site readiness for AI crawlers: can the bots that feed AI answers read this site?
// Pure helpers (robots.txt, HTML, sitemap, sampling, the report) plus one async orchestrator, checkSite, that takes an
// injected get(url, { userAgent }) → { status, headers, text, url } | { error }. makeFetchGet wraps a fetch-like function
// with the guards (GET only, no cookies, redirects only onto the typed site, never to http or a port, a byte cap, a timeout). Nothing here touches the network by itself.
// Every scan over fetched text is linear: indexOf loops and regexes without nested quantifiers.

export const LIMITS = Object.freeze({ maxBytes: 2 * 1024 * 1024, maxRequests: 60, pages: 12, maxPages: 50, minText: 200, staleDays: 180, timeoutMs: 15_000, deadlineMs: 3 * 60_000 });

export const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

// kind: "search" (indexes pages for AI search), "user" (fetches a page when a person asks), "training" (collects pages to train models).
// robotsOnly: a robots.txt token with no crawler of its own, so it is checked in robots.txt only, never fetched as.
export const CRAWLERS = Object.freeze([
  { token: "OAI-SearchBot", kind: "search", who: "ChatGPT search", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot" },
  { token: "ChatGPT-User", kind: "user", who: "ChatGPT reading a page for a person", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot" },
  { token: "PerplexityBot", kind: "search", who: "Perplexity search", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)" },
  { token: "Perplexity-User", kind: "user", who: "Perplexity reading a page for a person", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)" },
  { token: "Claude-SearchBot", kind: "search", who: "Claude search", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-SearchBot/1.0; +https://www.anthropic.com)" },
  { token: "Claude-User", kind: "user", who: "Claude reading a page for a person", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +https://www.anthropic.com)" },
  { token: "Googlebot", kind: "search", who: "Google Search and its AI answers", ua: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
  { token: "Bingbot", kind: "search", who: "Bing and Copilot", ua: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)" },
  { token: "GPTBot", kind: "training", who: "OpenAI model training", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.1; +https://openai.com/gptbot" },
  { token: "ClaudeBot", kind: "training", who: "Anthropic model training", ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)" },
  { token: "Google-Extended", kind: "training", who: "Google Gemini training", robotsOnly: true, ua: "Google-Extended (a robots.txt token only)" },
  { token: "CCBot", kind: "training", who: "Common Crawl, used to train many models", ua: "CCBot/2.0 (https://commoncrawl.org/faq/)" },
  { token: "Applebot-Extended", kind: "training", who: "Apple model training", robotsOnly: true, ua: "Applebot-Extended (a robots.txt token only)" },
  { token: "meta-externalagent", kind: "training", who: "Meta model training", ua: "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)" },
]);

const MAX_SCAN = LIMITS.maxBytes;
const intIn = (v, def, min, max) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : def);

// ---------- robots.txt ----------

export function parseRobots(text) {
  const src = String(text ?? "").slice(0, 512 * 1024);
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  let start = 0;
  while (start <= src.length) {
    let end = src.indexOf("\n", start);
    if (end < 0) end = src.length;
    let line = src.slice(start, end);
    start = end + 1;
    const hash = line.indexOf("#");
    if (hash >= 0) line = line.slice(0, hash);
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!lastWasAgent || !current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      if (value) current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      lastWasAgent = false;
      if (!current || !value) continue; // an empty Disallow blocks nothing
      if (current.rules.length < 5000) current.rules.push({ allow: key === "allow", path: value });
    } else if (key === "sitemap") {
      if (value && sitemaps.length < 50) sitemaps.push(value);
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps };
}

// Does a robots path pattern match? `*` is any run of characters, a final `$` anchors the end. Greedy leftmost indexOf: linear, no backtracking.
export function robotsPatternMatches(pattern, path) {
  let pat = String(pattern);
  const anchored = pat.endsWith("$");
  if (anchored) pat = pat.slice(0, -1);
  const parts = pat.split("*");
  if (!path.startsWith(parts[0])) return false;
  if (parts.length === 1) return anchored ? path.length === parts[0].length : true;
  let pos = parts[0].length;
  const last = parts.length - 1;
  for (let i = 1; i < last; i++) {
    if (!parts[i]) continue;
    const at = path.indexOf(parts[i], pos);
    if (at < 0) return false;
    pos = at + parts[i].length;
  }
  const tail = parts[last];
  if (!anchored) return tail === "" || path.indexOf(tail, pos) >= 0;
  return path.length - tail.length >= pos && path.endsWith(tail);
}

// Is `agent` (a product token such as "GPTBot") allowed to fetch `path`? The groups naming the token (case-insensitive) apply,
// else the `*` groups. The longest matching rule wins; Allow wins a tie. No robots file, or no matching rule, means allowed.
export function robotsAllows(robots, agent, path) {
  if (!robots || !Array.isArray(robots.groups)) return true;
  const p = String(path || "/");
  if (p === "/robots.txt") return true;
  const token = String(agent).toLowerCase();
  let groups = robots.groups.filter((g) => g.agents.includes(token));
  if (!groups.length) groups = robots.groups.filter((g) => g.agents.includes("*"));
  let best = null;
  for (const g of groups) {
    for (const r of g.rules) {
      if (!robotsPatternMatches(r.path, p)) continue;
      const len = r.path.length;
      if (!best || len > best.len || (len === best.len && r.allow)) best = { len, allow: r.allow };
    }
  }
  return best ? best.allow : true;
}

// ---------- HTML ----------

const RAW_TAGS = new Set(["script", "style", "template", "svg"]);
const isNameChar = (c) => (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45; // a-z 0-9 -
const isTagStart = (c) => (c >= 97 && c <= 122) || c === 47 || c === 33 || c === 63; // a-z / ! ?

function tagNameAt(lower, i) {
  let j = i;
  while (j < lower.length && j - i < 32 && isNameChar(lower.charCodeAt(j))) j++;
  return lower.slice(i, j);
}

function decodeEntities(s) {
  const map = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };
  return s.replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (_, k) => map[k]);
}

// The text a crawler that does not run JavaScript sees: tags, comments, scripts and styles removed, spaces collapsed.
export function visibleText(html) {
  const s = String(html ?? "").slice(0, MAX_SCAN);
  const lower = s.toLowerCase();
  const out = [];
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf("<", i);
    if (lt < 0) { out.push(s.slice(i)); break; }
    out.push(s.slice(i, lt));
    if (!isTagStart(lower.charCodeAt(lt + 1))) { out.push("<"); i = lt + 1; continue; }
    if (s.startsWith("<!--", lt)) {
      const end = s.indexOf("-->", lt + 4);
      i = end < 0 ? s.length : end + 3;
      continue;
    }
    const gt = s.indexOf(">", lt);
    if (gt < 0) break;
    const name = tagNameAt(lower, lt + 1);
    if (RAW_TAGS.has(name)) {
      const close = lower.indexOf("</" + name, gt + 1);
      if (close < 0) break;
      const closeEnd = s.indexOf(">", close);
      i = closeEnd < 0 ? s.length : closeEnd + 1;
      out.push(" ");
      continue;
    }
    out.push(" ");
    i = gt + 1;
  }
  return decodeEntities(out.join("")).replace(/\s+/g, " ").trim();
}

function parseAttrs(str) {
  const attrs = {};
  let i = 0;
  const n = str.length;
  const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f" || c === "/";
  while (i < n) {
    while (i < n && isSpace(str[i])) i++;
    const ns = i;
    while (i < n && !isSpace(str[i]) && str[i] !== "=" && str[i] !== ">") i++;
    const name = str.slice(ns, i).toLowerCase();
    if (!name) { i++; continue; }
    while (i < n && (str[i] === " " || str[i] === "\t" || str[i] === "\n" || str[i] === "\r")) i++;
    let value = "";
    if (str[i] === "=") {
      i++;
      while (i < n && (str[i] === " " || str[i] === "\t" || str[i] === "\n" || str[i] === "\r")) i++;
      const q = str[i];
      if (q === '"' || q === "'") {
        const end = str.indexOf(q, i + 1);
        value = str.slice(i + 1, end < 0 ? n : end);
        i = end < 0 ? n : end + 1;
      } else {
        const vs = i;
        while (i < n && !isSpace(str[i]) && str[i] !== ">") i++;
        value = str.slice(vs, i);
      }
    }
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return attrs;
}

// Every <name ...> start tag: its attributes and where its content starts.
function findTags(html, name, limit = 2000) {
  const s = String(html ?? "").slice(0, MAX_SCAN);
  const lower = s.toLowerCase();
  const found = [];
  const open = "<" + name;
  let pos = 0;
  while (found.length < limit) {
    const at = lower.indexOf(open, pos);
    if (at < 0) break;
    const next = lower.charCodeAt(at + open.length);
    if (isNameChar(next)) { pos = at + open.length; continue; }
    const gt = s.indexOf(">", at);
    if (gt < 0) break;
    found.push({ attrs: parseAttrs(s.slice(at + open.length, gt)), contentStart: gt + 1, s, lower });
    pos = gt + 1;
  }
  return found;
}

// A schema.org type name: letters first, then a short run of word characters, colon, dot, slash, hash or dash.
// Anything else (control characters, terminal escapes, long text) is never printed.
const SAFE_TYPE = /^[A-Za-z][\w:./#-]{0,80}$/;

function collectTypes(node, out, depth) {
  if (depth > 8 || out.length >= 200 || node === null || typeof node !== "object") return;
  if (Array.isArray(node)) { for (const n of node) collectTypes(n, out, depth + 1); return; }
  const t = node["@type"];
  for (const v of Array.isArray(t) ? t : [t]) if (typeof v === "string" && SAFE_TYPE.test(v) && !out.includes(v)) out.push(v);
  if (node["@graph"]) collectTypes(node["@graph"], out, depth + 1);
}

// The schema.org @types in the page's JSON-LD blocks (bad JSON is skipped).
export function jsonLdTypes(html) {
  const types = [];
  for (const tag of findTags(html, "script", 50)) {
    if (!String(tag.attrs.type ?? "").toLowerCase().includes("ld+json")) continue;
    const end = tag.lower.indexOf("</script", tag.contentStart);
    const body = tag.s.slice(tag.contentStart, end < 0 ? tag.s.length : end).slice(0, 200_000);
    try { collectTypes(JSON.parse(body), types, 0); } catch { /* not JSON: skipped */ }
  }
  return types;
}

function resolve(href, base) {
  try { return new URL(href, base); } catch { return null; }
}

export function canonicalOf(html, base) {
  for (const tag of findTags(html, "link", 200)) {
    const rel = String(tag.attrs.rel ?? "").toLowerCase().split(/\s+/);
    if (!rel.includes("canonical") || !tag.attrs.href) continue;
    const u = resolve(tag.attrs.href.trim(), base);
    return u ? u.href : null;
  }
  return null;
}

export function hasNoindex(html, headers = {}) {
  const h = headers?.["x-robots-tag"];
  const header = (Array.isArray(h) ? h.join(",") : String(h ?? "")).toLowerCase();
  if (header.includes("noindex") || /(^|[\s,:])none($|[\s,])/.test(header)) return true;
  for (const tag of findTags(html, "meta", 500)) {
    const name = String(tag.attrs.name ?? "").toLowerCase();
    if (name !== "robots" && name !== "googlebot") continue;
    const content = String(tag.attrs.content ?? "").toLowerCase();
    if (content.includes("noindex") || content.split(/[\s,]+/).includes("none")) return true;
  }
  return false;
}

// A price a reader can see as text: a currency symbol or code next to digits.
export function hasPlainPrices(text) {
  return /(?:[$€£¥₹]|\b(?:USD|EUR|GBP|AUD|CAD|NZD)) ?\d/.test(String(text ?? "").slice(0, MAX_SCAN));
}

export function pageLinks(html, base) {
  const out = [];
  for (const tag of findTags(html, "a", 2000)) {
    const href = String(tag.attrs.href ?? "").trim();
    if (!href || href.startsWith("#")) continue;
    const u = resolve(href, base);
    if (!u || (u.protocol !== "http:" && u.protocol !== "https:")) continue;
    u.hash = "";
    if (!out.includes(u.href)) out.push(u.href);
    if (out.length >= 500) break;
  }
  return out;
}

// ---------- sitemap ----------

function between(s, lower, open, close, limit) {
  const out = [];
  let pos = 0;
  while (out.length < limit) {
    const a = lower.indexOf(open, pos);
    if (a < 0) break;
    const b = lower.indexOf(close, a + open.length);
    if (b < 0) break;
    out.push(decodeEntities(s.slice(a + open.length, b).trim()));
    pos = b + close.length;
  }
  return out;
}

export function parseSitemap(xml) {
  const s = String(xml ?? "").slice(0, MAX_SCAN);
  const lower = s.toLowerCase();
  return { isIndex: lower.includes("<sitemapindex"), locs: between(s, lower, "<loc>", "</loc>", 5000), lastmods: between(s, lower, "<lastmod>", "</lastmod>", 5000) };
}

// The newest last-modified date, its age in days on `now`, and whether that is none or older than 180 days.
export function sitemapAge(lastmods, now, staleDays = LIMITS.staleDays) {
  let newest = null;
  for (const d of lastmods ?? []) {
    const t = Date.parse(d);
    if (Number.isFinite(t) && (newest === null || t > newest)) newest = t;
  }
  if (newest === null) return { newest: null, days: null, stale: true };
  const days = Math.floor((new Date(now).getTime() - newest) / 86_400_000);
  return { newest: new Date(newest).toISOString().slice(0, 10), days, stale: days > staleDays };
}

// ---------- sampling ----------

const PRIORITY = [
  ["pricing", "plans", "price"],
  ["product", "feature", "solution", "how-it-works"],
  ["compare", "alternative", "vs", "versus"],
  ["blog", "docs", "guide", "help", "learn", "faq", "resources"],
];
const LAST = ["legal", "privacy", "terms", "cookie", "team", "careers", "jobs", "login", "signin", "signup", "register", "cart", "account", "imprint"];
const ASSET = /\.(?:png|jpe?g|gif|webp|svg|ico|pdf|zip|xml|txt|css|js|json|mp4|mp3|woff2?)$/i;

export function pagePriority(pathname) {
  const segs = String(pathname).toLowerCase().split("/").filter(Boolean);
  const hit = (words) => segs.some((seg) => words.some((w) => seg.startsWith(w)));
  for (let i = 0; i < PRIORITY.length; i++) if (hit(PRIORITY[i])) return i;
  return hit(LAST) ? PRIORITY.length + 1 : PRIORITY.length;
}

// Up to n pages on the homepage's host (not the homepage itself), pricing and product first, legal and team last.
export function pickSample(urls, homeUrl, n) {
  const max = intIn(n, LIMITS.pages, 1, LIMITS.maxPages);
  const home = resolve(homeUrl);
  if (!home) return [];
  const seen = new Set();
  const list = [];
  for (const raw of urls ?? []) {
    const u = resolve(String(raw), home);
    if (!u || u.host !== home.host || (u.protocol !== "http:" && u.protocol !== "https:")) continue;
    u.hash = "";
    if (u.pathname === "/" && !u.search) continue;
    if (ASSET.test(u.pathname) || seen.has(u.href)) continue;
    seen.add(u.href);
    list.push({ href: u.href, p: pagePriority(u.pathname), i: list.length });
  }
  list.sort((a, b) => a.p - b.p || a.i - b.i);
  return list.slice(0, max).map((x) => x.href);
}

// ---------- hosts ----------

const SECOND_LEVEL = new Set(["co.uk", "org.uk", "ac.uk", "gov.uk", "me.uk", "com.au", "net.au", "org.au", "co.nz", "org.nz", "co.jp", "com.br", "co.za", "com.mx", "co.in", "com.sg"]);

export function registrableDomain(host) {
  const labels = String(host).toLowerCase().split(".").filter(Boolean);
  const take = labels.length >= 3 && SECOND_LEVEL.has(labels.slice(-2).join(".")) ? 3 : 2;
  return labels.slice(-take).join(".");
}

// registrableDomain is a rough guess (no public-suffix list), so it is never used to decide what may be fetched.
// What may be fetched is decided by onSite: the host the owner typed, its www twin, and subdomains of the typed host
// (of its bare twin when the owner typed www.). On shared hosts (x.vercel.app, x.myshopify.com, shop.co.il) other tenants stay out.
export function onSite(href, typedHost) {
  const u = resolve(href);
  if (!u || !/^https?:$/.test(u.protocol)) return false;
  const host = String(typedHost ?? "").toLowerCase().replace(/\.$/, "");
  if (!host) return false;
  const bare = host.startsWith("www.") ? host.slice(4) : host;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  return h === host || h === bare || h === `www.${bare}` || h.endsWith(`.${bare}`);
}

// Is `a` on the site whose address is `b` (b's host taken as the typed host)?
export function sameSite(a, b) {
  const y = resolve(b);
  return y ? onSite(a, y.hostname) : false;
}

export function normaliseDomain(input) {
  if (typeof input !== "string") return null;
  let s = input.trim().toLowerCase();
  if (!s || s.length > 300) return null;
  if (s.includes("://")) {
    const u = resolve(s);
    if (!u || !/^https?:$/.test(u.protocol) || u.port) return null;
    s = u.hostname;
  } else {
    s = s.split("/")[0];
  }
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/.test(s) ? s : null;
}

// ---------- firewall ----------

// A block is a refusal status or a real interstitial: a challenge <title>, or a challenge marker on a page with almost no text.
// Cloudflare adds /cdn-cgi/challenge-platform/... scripts to ordinary pages, so a marker alone on a full page is not a block.
const CHALLENGE_TITLES = ["just a moment", "attention required", "access denied", "verify you are human", "please wait while we verify", "checking your browser"];
const CHALLENGE_MARKERS = ["cf-challenge", "challenge-platform", "cf-chl-", "px-captcha", "verify you are human", "checking your browser", "ddos protection by"];
const CHALLENGE_TEXT = 300;

function titleOf(head, lowerHead) {
  const at = lowerHead.indexOf("<title");
  if (at < 0) return "";
  const gt = head.indexOf(">", at);
  if (gt < 0) return "";
  const end = lowerHead.indexOf("</title", gt);
  return decodeEntities(head.slice(gt + 1, end < 0 ? Math.min(head.length, gt + 300) : end)).replace(/\s+/g, " ").trim().toLowerCase();
}

export function isBlockedResponse(r) {
  if (!r || r.error) return false;
  if ([401, 403, 429, 503].includes(r.status)) return true;
  return isChallengePage(r);
}

// A challenge interstitial, whatever its status: a challenge <title>, or a challenge marker on a page with almost no text.
export function isChallengePage(r) {
  if (!r || r.error) return false;
  const head = String(r.text ?? "").slice(0, 20_000);
  const lower = head.toLowerCase();
  const title = titleOf(head, lower);
  if (title && CHALLENGE_TITLES.some((t) => title.startsWith(t))) return true;
  if (!CHALLENGE_MARKERS.some((m) => lower.includes(m))) return false;
  return visibleText(String(r.text ?? "")).length < CHALLENGE_TEXT;
}

// ---------- the fetch adapter ----------

// The charset a body is in: the Content-Type's charset, else a <meta charset> or http-equiv in the first 1 KB, else null.
// The sniff reads 1 KB as Latin-1 and uses capped, non-nested patterns, so it is linear.
export function charsetOf(contentType, bytes) {
  const fromHeader = /charset\s*=\s*["']?\s*([a-z0-9_:.-]{1,40})/i.exec(String(contentType ?? "").slice(0, 500));
  if (fromHeader) return fromHeader[1].toLowerCase();
  if (!bytes || typeof bytes.subarray !== "function") return null;
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  const m = /<meta\b[^>]{0,300}?charset\s*=\s*["']?\s*([a-z0-9_:.-]{1,40})/i.exec(head);
  return m ? m[1].toLowerCase() : null;
}

// windows-1252 for the bytes 0x80 to 0x9F. Node 20 decodes that charset (and its labels latin1, iso-8859-1, ascii)
// as true Latin-1, so a euro sign comes out as the control character U+0080; later versions follow the standard.
// The five bytes the charset leaves undefined map to themselves, so applying this to a correct decode changes nothing.
const CP1252_HIGH = "\u20AC\u0081\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u008D\u017D\u008F"
  + "\u0090\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u009D\u017E\u0178";
export const cp1252Controls = (text) => text.replace(/[\u0080-\u009F]/g, (ch) => CP1252_HIGH[ch.charCodeAt(0) - 0x80]);

// Bytes to text in the body's own charset; UTF-8 when it is not named or not known.
export function decodeBody(bytes, contentType) {
  const label = charsetOf(contentType, bytes);
  if (label) {
    try {
      const decoder = new TextDecoder(label, { fatal: false });
      const text = decoder.decode(bytes);
      return decoder.encoding === "windows-1252" ? cp1252Controls(text) : text;
    } catch { /* unknown label: UTF-8 */ }
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

// A network error in the owner's words, with its code kept in brackets.
export function networkErrorWords(e) {
  const name = String(e?.name ?? "");
  const message = String(e?.message ?? e ?? "");
  const code = String(e?.cause?.code ?? e?.code ?? (/^[A-Z][A-Z0-9_]{2,60}$/.test(message) ? message : "")) || null;
  if (name === "TimeoutError" || name === "AbortError") return `it took too long to answer (${name})`;
  if (code) {
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") return `the address could not be found (${code})`;
    if (code === "ECONNREFUSED" || code === "ECONNRESET") return `the connection was refused or dropped (${code})`;
    if (code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT") return `it took too long to answer (${code})`;
    if (code.startsWith("CERT_") || code.startsWith("UNABLE_TO_VERIFY") || code.includes("SELF_SIGNED") || code.startsWith("ERR_TLS_CERT")) return `the site's security certificate was not accepted (${code})`;
    return `the request failed (${code})`;
  }
  if (message === "fetch failed" || !message) return "the request failed";
  return message;
}

async function readCapped(res, maxBytes, contentType) {
  if (!res.body) {
    const all = typeof res.text === "function" ? String(await res.text()) : "";
    return { text: all.slice(0, maxBytes), truncated: all.length > maxBytes };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    if (size >= maxBytes) {
      // Stopped on the cap: past it is truncated; exactly on it, one more read tells whether more was pending.
      truncated = size > maxBytes || !(await reader.read()).done;
      await reader.cancel().catch(() => {});
      break;
    }
  }
  const buf = new Uint8Array(Math.min(size, maxBytes));
  let at = 0;
  for (const c of chunks) {
    const part = c.subarray(0, Math.min(c.byteLength, buf.length - at));
    buf.set(part, at);
    at += part.byteLength;
    if (at >= buf.length) break;
  }
  return { text: decodeBody(buf, contentType), truncated };
}

// Wraps a fetch-like function into get(url, { userAgent, site, maxFetches }): GET only, no cookies or auth, redirects
// followed by hand and only onto the site (onSite of `site`, else of the URL's own host), never down to http or onto a
// named port, a timeout per request, and at most maxBytes of body read. Every answer carries `fetches`: how many requests
// it really made, redirect hops included; it makes at most maxFetches of them (then { error, limited: true }).
export function makeFetchGet(fetchImpl, { timeoutMs = LIMITS.timeoutMs, maxBytes = LIMITS.maxBytes, maxRedirects = 5 } = {}) {
  return async function get(url, { userAgent, site, maxFetches } = {}) {
    const budget = Number.isInteger(maxFetches) && maxFetches >= 0 ? maxFetches : Infinity;
    const first = resolve(url);
    const typed = typeof site === "string" && site ? site : first?.hostname;
    let fetches = 0;
    const done = (out) => ({ ...out, fetches });
    let current = url;
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const u = resolve(current);
      if (!u || !/^https?:$/.test(u.protocol)) return done({ error: "not a web address" });
      const refused = refusedAddress(u);
      if (refused) return done({ error: refused });
      if (fetches >= budget) return done({ error: "skipped", limited: true });
      fetches++;
      let res;
      try {
        res = await fetchImpl(u.href, {
          method: "GET",
          redirect: "manual",
          credentials: "omit",
          headers: { "user-agent": String(userAgent ?? BROWSER_UA), accept: "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5" },
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (e) {
        return done({ error: networkErrorWords(e) });
      }
      const headers = {};
      res.headers?.forEach?.((v, k) => { headers[k.toLowerCase()] = v; });
      if ([301, 302, 303, 307, 308].includes(res.status)) {
        await res.body?.cancel?.().catch?.(() => {});
        const next = headers.location ? resolve(headers.location, u.href) : null;
        if (!next) return done({ error: "a redirect with no address" });
        if (next.protocol === "http:" && u.protocol === "https:") return done({ error: `redirects from https down to plain http (${next.hostname}), which was not followed` });
        if (next.port) return done({ error: `redirects to port ${next.port} on ${next.hostname}, which was not followed` });
        if (!onSite(next.href, typed)) return done({ error: `redirects to another site (${next.hostname})` });
        current = next.href;
        continue;
      }
      try {
        const { text, truncated } = await readCapped(res, maxBytes, headers["content-type"]);
        return done({ status: res.status, headers, text, url: u.href, truncated });
      } catch (e) {
        return done({ error: networkErrorWords(e) });
      }
    }
    return done({ error: `too many redirects (more than ${maxRedirects})` });
  };
}

// ---------- the orchestrator ----------

// Every request, the first included, goes only to https on the default port.
function refusedAddress(u) {
  if (u.protocol !== "https:") return `is plain http, not https, so it was not fetched`;
  if (u.port) return `names port ${u.port} on ${u.hostname}, so it was not fetched`;
  return null;
}
// What a status says about a file that may or may not exist: 2xx found; 404, 410 and other 4xx (but 401, 403, 429) absent;
// anything else (5xx, 429, 401, 403, an odd status) says nothing, so the file is unknown.
const absentStatus = (s) => s >= 400 && s < 500 && ![401, 403, 429].includes(s);

// Why a page that answered could not be read, by its status (or a challenge page whatever the status); null when it can be read.
function unreadableWords(r) {
  if (isChallengePage(r)) return "answered with a challenge page, so it could not be read";
  if (r.status === 401) return "answered 401, so it needs a login";
  if (r.status === 403) return "answered 403, so it was refused (a permission or firewall rule)";
  if (r.status === 429 || r.status === 503) return `answered ${r.status}, which may be rate limiting`;
  return null;
}
const minutesWords = (ms) => (ms % 60_000 === 0 ? `${ms / 60_000} minute${ms === 60_000 ? "" : "s"}` : `${Math.round(ms / 1000)} seconds`);

const SUBDOMAIN_LABELS = ["docs", "blog", "help"];
const ok = (r) => r && !r.error && r.status >= 200 && r.status < 300;
const pathOf = (href) => { const u = resolve(href); return u ? u.pathname + u.search : "/"; };
const sameUrl = (a, b) => {
  const x = resolve(a); const y = resolve(b);
  if (!x || !y) return false;
  const norm = (u) => `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, "") || "/"}${u.search}`;
  return norm(x) === norm(y);
};

export async function checkSite(domain, { get, pages, maxRequests, minText, now, deadlineMs, clock, onProgress } = {}) {
  const host = normaliseDomain(domain);
  if (!host) throw new Error(`"${domain ?? ""}" is not a domain name (give one like example.com)`);
  if (typeof get !== "function") throw new Error("checkSite needs a get function");
  const sampleSize = intIn(pages, LIMITS.pages, 1, LIMITS.maxPages);
  const cap = intIn(maxRequests, LIMITS.maxRequests, 1, 500);
  const textFloor = intIn(minText, LIMITS.minText, 1, 100_000);
  const when = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const deadline = intIn(deadlineMs, LIMITS.deadlineMs, 1000, 60 * 60_000);
  const tick = typeof clock === "function" ? clock : Date.now;
  const startedAt = Number(tick());
  const progress = (what) => { if (typeof onProgress === "function") try { onProgress(what); } catch { /* progress is only a courtesy */ } };

  const cache = new Map();
  const couldNotCheck = [];
  let requests = 0;
  let skipped = 0;
  let late = 0;
  const fail = (url, kind, reason) => {
    if (!couldNotCheck.some((c) => c.url === url && c.reason === reason)) couldNotCheck.push({ url, kind, reason });
  };
  async function fetchOnce(url, userAgent) {
    const key = userAgent + "\n" + url;
    if (cache.has(key)) return cache.get(key);
    if (requests >= cap) { skipped++; return { error: "skipped", limited: true }; }
    if (Number(tick()) - startedAt >= deadline) { late++; return { error: "skipped", limited: true }; }
    if (!onSite(url, host)) {
      const out = { error: `is on another site (${resolve(url)?.hostname ?? url}), so it was not fetched` };
      cache.set(key, out);
      return out;
    }
    const refused = refusedAddress(resolve(url));
    if (refused) {
      const out = { error: refused };
      cache.set(key, out);
      return out;
    }
    let r;
    try { r = await get(url, { userAgent, site: host, maxFetches: cap - requests }); } catch (e) { r = { error: networkErrorWords(e) }; }
    // A get that reports how many requests it made (redirect hops included) is counted by that; any other counts as one.
    const made = Number.isInteger(r?.fetches) && r.fetches >= 0 ? r.fetches : 1;
    requests += Math.min(made, cap - requests);
    if (r?.limited) { skipped++; return { error: "skipped", limited: true }; }
    const body = String(r?.text ?? "");
    const out = !r || r.error || !Number.isInteger(r.status)
      ? { error: String(r?.error ?? "no answer") }
      : { status: r.status, headers: lowerKeys(r.headers), text: body.slice(0, LIMITS.maxBytes), url: typeof r.url === "string" && r.url ? r.url : url };
    if (!out.error && (r.truncated === true || body.length > LIMITS.maxBytes)) {
      fail(url, "truncated", `only the first ${Math.round(LIMITS.maxBytes / (1024 * 1024))} MB was read, so anything after that was not checked`);
    }
    cache.set(key, out);
    return out;
  }
  const note = (r, url, kind, label) => { if (r.error && !r.limited) fail(url, kind, label ? `${label}: ${r.error}` : r.error); };

  const startUrl = `https://${host}/`;
  const result = { domain: host, checkedOn: when.toISOString().slice(0, 10), sampleSize, requests: 0, homepage: null, homepageBlocked: null, firewall: { checked: 0, blocked: [], ran: false }, robots: null, llms: null, sitemap: null, pricing: null, pages: [], subdomains: [], couldNotCheck };

  // 1. The homepage as a browser.
  progress("the homepage");
  const home = await fetchOnce(startUrl, BROWSER_UA);
  note(home, startUrl, "homepage");
  const homeOk = ok(home) && !isBlockedResponse(home);
  if (!home.error && !homeOk) {
    if (isBlockedResponse(home)) result.homepageBlocked = { status: home.status, challenge: home.status < 400 };
    else fail(startUrl, "homepage", `the homepage answered a browser with ${statusWords(home.status)}`);
  }
  const homeUrl = homeOk ? home.url : startUrl;
  const base = new URL(homeUrl).origin;
  let homeLinks = [];
  if (homeOk) {
    const text = visibleText(home.text);
    homeLinks = pageLinks(home.text, homeUrl);
    result.homepage = { url: homeUrl, status: home.status, textLength: text.length, jsOnly: text.length < textFloor, jsonLd: jsonLdTypes(home.text), canonical: canonicalOf(home.text, homeUrl), noindex: hasNoindex(home.text, home.headers) };
  }

  // 2. robots.txt
  const robotsUrl = `${base}/robots.txt`;
  progress("robots.txt");
  const rb = await fetchOnce(robotsUrl, BROWSER_UA);
  note(rb, robotsUrl, "robots");
  let robots = null;
  if (!rb.error && isChallengePage(rb)) fail(robotsUrl, "robots", "robots.txt answered with a challenge page, so its rules could not be read");
  else if (ok(rb)) robots = { found: true, ...parseRobots(rb.text) };
  else if (!rb.error && absentStatus(rb.status)) robots = { found: false, groups: [], sitemaps: [] };
  else if (!rb.error) fail(robotsUrl, "robots", `robots.txt answered ${statusWords(rb.status)}, so crawlers may treat the whole site as off limits for now`);

  // 3. The firewall: the homepage as each crawler, compared with the browser.
  if (homeOk) {
    result.firewall.ran = true;
    progress("the homepage as each crawler");
    for (const c of CRAWLERS) {
      if (c.robotsOnly) continue;
      const r = await fetchOnce(startUrl, c.ua);
      if (r.error) { note(r, startUrl, "crawler", `as ${c.token}`); continue; }
      // 429, or a 503 with no challenge page, is most likely a rate limiter after quick requests, not a firewall rule.
      if (r.status === 429 || (r.status === 503 && !isChallengePage(r))) { fail(startUrl, "crawler", `as ${c.token}: answered ${r.status}, which may be rate limiting`); continue; }
      result.firewall.checked++;
      if (isBlockedResponse(r)) result.firewall.blocked.push({ token: c.token, kind: c.kind, who: c.who, status: r.status, challenge: r.status < 400 });
    }
  }

  // 4. llms.txt
  const llmsUrl = `${base}/llms.txt`;
  progress("llms.txt");
  const lr = await fetchOnce(llmsUrl, BROWSER_UA);
  note(lr, llmsUrl, "llms");
  if (!lr.error && !lr.limited) {
    const type = String(lr.headers["content-type"] ?? "").toLowerCase();
    if (ok(lr) && !isChallengePage(lr)) result.llms = { present: lr.text.trim().length > 0 && !type.includes("html") && !lr.text.trimStart().startsWith("<") };
    else if (absentStatus(lr.status)) result.llms = { present: false };
    else fail(llmsUrl, "llms", `llms.txt answered ${statusWords(lr.status)}${isChallengePage(lr) ? " with a challenge page" : ""}, so whether it exists is not known`);
  }

  // 5. Sitemaps (robots Sitemap lines on this site, else /sitemap.xml), one level of sitemap index.
  const sources = [];
  for (const s of robots?.sitemaps ?? []) {
    if (!onSite(s, host)) { fail(s, "sitemap", `robots.txt names this sitemap, but it is on another site (${resolve(s)?.hostname ?? "not a web address"}), so it was not read`); continue; }
    if (sources.length < 3) sources.push(s);
  }
  if (!sources.length) sources.push(`${base}/sitemap.xml`);
  const locs = [];
  const lastmods = [];
  let anyAnswer = false;
  let anyFound = false;
  let children = 0;
  const queue = [...sources];
  progress("the sitemap");
  const sitemapErrors = [];
  while (queue.length) {
    const url = queue.shift();
    const r = await fetchOnce(url, BROWSER_UA);
    note(r, url, "sitemap");
    sitemapErrors.push(Boolean(r.error && !r.limited));
    if (r.error) continue;
    if (!absentStatus(r.status) && (!ok(r) || isChallengePage(r))) {
      fail(url, "sitemap", `the sitemap answered ${statusWords(r.status)}${isChallengePage(r) ? " with a challenge page" : ""}, so whether it exists is not known`);
      continue;
    }
    anyAnswer = true;
    if (!ok(r)) continue;
    anyFound = true;
    const sm = parseSitemap(r.text);
    lastmods.push(...sm.lastmods);
    if (sm.isIndex) {
      for (const child of sm.locs) {
        if (!onSite(child, host)) { fail(child, "sitemap", `the sitemap index lists this sitemap, but it is on another site (${resolve(child)?.hostname ?? "not a web address"}), so it was not read`); continue; }
        if (children < 3) { children++; queue.push(child); }
      }
    } else {
      locs.push(...sm.locs.slice(0, 5000 - locs.length));
    }
  }
  if (anyAnswer) result.sitemap = { found: anyFound, sources, count: locs.length, ...sitemapAge(lastmods, when) };

  // 6. The sampled pages, pricing first.
  const sample = homeOk ? pickSample([...homeLinks, ...locs], homeUrl, sampleSize) : [];
  if (sample.length) progress(`${sample.length} other page${sample.length === 1 ? "" : "s"}`);
  for (const url of sample) {
    const r = await fetchOnce(url, BROWSER_UA);
    if (r.error) { note(r, url, "page"); continue; }
    const unreadable = unreadableWords(r);
    if (unreadable) { fail(url, "page", unreadable); continue; }
    result.pages.push(analysePage(url, r, textFloor));
  }
  const pricingPage = result.pages.find((p) => p.status < 400 && pagePriority(new URL(p.url).pathname) === 0);
  if (pricingPage) {
    result.pricing = { url: pricingPage.url, found: true, plainPrices: pricingPage.plainPrices };
  } else if (homeOk) {
    const guess = `${base}/pricing`;
    progress("/pricing");
    const r = await fetchOnce(guess, BROWSER_UA);
    note(r, guess, "pricing");
    if (!r.error) {
      if (ok(r) && !isChallengePage(r)) result.pricing = { url: r.url, found: true, plainPrices: hasPlainPrices(visibleText(r.text)) };
      else if (absentStatus(r.status)) result.pricing = { url: null, found: false, plainPrices: null };
      else {
        // Not known: found stays false (nothing was found) but `unknown` keeps the report from calling it missing.
        fail(guess, "pricing", `/pricing answered ${statusWords(r.status)}${isChallengePage(r) ? " with a challenge page" : ""}, so whether a pricing page exists is not known`);
        result.pricing = { url: null, found: false, plainPrices: null, unknown: true };
      }
    }
  }

  // 7. robots.txt for each crawler on the key paths.
  if (robots) {
    const paths = ["/"];
    for (const p of result.pages) if (!paths.includes(pathOf(p.url))) paths.push(pathOf(p.url));
    if (result.pricing?.url && !paths.includes(pathOf(result.pricing.url))) paths.push(pathOf(result.pricing.url));
    result.robots = { found: robots.found, paths, blocked: [] };
    for (const c of CRAWLERS) for (const p of paths) if (!robotsAllows(robots, c.token, p)) result.robots.blocked.push({ token: c.token, kind: c.kind, who: c.who, path: p });
  }

  // 8. docs., blog. and help. subdomains the homepage links to.
  const subs = [];
  const homeHost = new URL(homeUrl).hostname;
  for (const l of homeLinks) {
    const u = resolve(l);
    if (!u || u.hostname === homeHost || !onSite(u.href, host) || u.port) continue;
    if (!SUBDOMAIN_LABELS.includes(u.hostname.split(".")[0]) || subs.some((s) => s.hostname === u.hostname)) continue;
    subs.push(u);
  }
  for (const u of subs.slice(0, 3)) {
    progress(u.hostname);
    const sub = { host: u.hostname, robotsBlocked: [], robotsChecked: false, textLength: null, problems: [] };
    const subRobots = `${u.origin}/robots.txt`;
    const sr = await fetchOnce(subRobots, BROWSER_UA);
    note(sr, subRobots, "robots");
    if (!sr.error && isChallengePage(sr)) fail(subRobots, "robots", "robots.txt answered with a challenge page, so its rules could not be read");
    else if (ok(sr)) {
      sub.robotsChecked = true;
      const rules = parseRobots(sr.text);
      for (const c of CRAWLERS) if (!robotsAllows(rules, c.token, "/")) sub.robotsBlocked.push({ token: c.token, kind: c.kind, who: c.who, path: "/" });
    } else if (!sr.error && absentStatus(sr.status)) sub.robotsChecked = true;
    else if (!sr.error) fail(subRobots, "robots", `robots.txt answered ${statusWords(sr.status)}, so its rules were not checked`);
    const hp = await fetchOnce(`${u.origin}/`, BROWSER_UA);
    note(hp, `${u.origin}/`, "subdomain");
    const hpUnreadable = hp.error ? null : unreadableWords(hp);
    if (hpUnreadable) fail(`${u.origin}/`, "subdomain", hpUnreadable);
    else if (!hp.error) {
      const page = analysePage(`${u.origin}/`, hp, textFloor);
      sub.textLength = page.textLength;
      sub.problems = page.problems;
    }
    result.subdomains.push(sub);
  }

  if (skipped) fail("(several)", "limit", `the request limit of ${cap} was reached, so ${skipped} more fetches were skipped`);
  if (late) fail("(several)", "deadline", `Stopped after ${minutesWords(deadline)}; ${late} check${late === 1 ? " was" : "s were"} skipped`);
  // Nothing could be fetched: the homepage, robots.txt, llms.txt and every sitemap tried all failed in transport.
  const transport = (x) => Boolean(x?.error && !x.limited);
  result.nothingFetched = transport(home) && transport(rb) && transport(lr) && sitemapErrors.length > 0 && sitemapErrors.every(Boolean);
  result.requests = requests;
  return result;
}

function lowerKeys(h) {
  const out = {};
  if (h && typeof h === "object") for (const [k, v] of Object.entries(h)) out[k.toLowerCase()] = v;
  return out;
}

function analysePage(url, r, textFloor) {
  const problems = [];
  const text = visibleText(r.text);
  if (r.status >= 400) problems.push(`status-${r.status}`);
  else {
    if (text.length === 0) problems.push("empty");
    else if (text.length < textFloor) problems.push("js-only");
    if (hasNoindex(r.text, r.headers)) problems.push("noindex");
  }
  const canonical = r.status < 400 ? canonicalOf(r.text, r.url) : null;
  if (canonical && !sameUrl(canonical, r.url)) problems.push("canonical-elsewhere");
  return { url, status: r.status, textLength: text.length, problems, canonical, plainPrices: hasPlainPrices(text) };
}

// ---------- the report ----------

const shortUrl = (href, domain) => {
  const u = resolve(href);
  if (!u) return String(href);
  return u.hostname === domain || u.hostname === `www.${domain}` ? u.pathname + u.search : u.hostname + u.pathname + u.search;
};

// A path or URL as inline code, so markdown characters in it stay literal. A backtick in it makes the fence longer;
// in a table cell a '|' is escaped, which markdown reads back as a plain '|'.
export function codeSpan(text, { table = false } = {}) {
  let t = String(text).replace(/\s+/g, " ");
  if (table) t = t.replace(/\|/g, "\\|");
  const longest = Math.max(0, ...(t.match(/`+/g) ?? []).map((m) => m.length));
  const fence = "`".repeat(longest + 1);
  return longest ? `${fence} ${t} ${fence}` : `${fence}${t}${fence}`;
}
const codeUrl = (href, domain, opts) => codeSpan(shortUrl(href, domain), opts);

// A status number with its plain meaning.
export function statusWords(status) {
  const n = Number(status);
  const named = { 401: "needs a login", 403: "refused", 404: "not found", 410: "gone", 429: "too many requests" }[n];
  if (named) return `${n}, ${named}`;
  if (n >= 500 && n < 600) return `${n}, a server error`;
  if (n >= 300 && n < 400) return `${n}, a redirect`;
  if (n >= 400 && n < 500) return `${n}, a request error`;
  return String(status);
}

function pageProblemWords(p, domain) {
  return p.problems.map((k) => {
    if (k === "js-only") return `has almost no text without JavaScript (${p.textLength} characters), so crawlers that do not run JavaScript see a near-empty page`;
    if (k === "empty") return "shows no text at all without JavaScript";
    if (k === "noindex") return "is marked noindex, so search engines and AI search leave it out";
    if (k === "canonical-elsewhere") return `says its main version is ${codeUrl(p.canonical, domain)}, so crawlers may use that page instead`;
    if (k.startsWith("status-")) return `answers ${statusWords(k.slice(7))} to a browser`;
    return k;
  });
}

const NOTE = { "js-only": "needs JavaScript", empty: "empty without JavaScript", noindex: "marked noindex", "canonical-elsewhere": "points to another page" };
const noteWords = (problems) => problems.map((k) => NOTE[k] ?? (k.startsWith("status-") ? `answers ${statusWords(k.slice(7))}` : k)).join(", ");

const by = (list) => {
  const m = new Map();
  for (const b of list) {
    const key = `${b.token}|${b.who}`;
    if (!m.has(key)) m.set(key, { token: b.token, who: b.who, paths: [] });
    m.get(key).paths.push(b.path);
  }
  return [...m.values()];
};

export function readinessReport(r) {
  const d = r.domain;
  const lines = [`# Site readiness for AI crawlers: ${d}`, ""];
  if (r.nothingFetched) lines.push(`Nothing could be fetched from ${d}. Check your connection (and any proxy) and run it again.`, "");
  const fetched = r.firewall.checked;
  lines.push(`Checked on ${r.checkedOn}: the homepage as a browser${fetched ? ` and as ${fetched} crawlers` : ""}, robots.txt, llms.txt, the sitemap and ${r.pages.length} other page${r.pages.length === 1 ? "" : "s"} (${r.requests} requests). Anything that could not be fetched is listed at the end and is not counted as a problem.`, "");

  const robotsBlocked = r.robots?.blocked ?? [];
  const subBlocked = r.subdomains.flatMap((s) => s.robotsBlocked.map((b) => ({ ...b, path: `${s.host}${b.path}` })));
  const allRobots = [...robotsBlocked, ...subBlocked];
  const answers = (k) => k === "search" || k === "user";

  lines.push("## Blocks AI answers (search and assistant bots)", "", "Search and assistant bots read your pages when someone asks an AI about your business. Anything here keeps you out of those answers, so fix these first.", "");
  const ab = [];
  for (const g of by(allRobots.filter((b) => answers(b.kind)))) ab.push(`- robots.txt stops ${g.token} (${g.who}) from reading ${g.paths.map((x) => codeSpan(x)).join(", ")}.`);
  for (const f of r.firewall.blocked.filter((b) => answers(b.kind))) ab.push(`- Your firewall turns ${f.token} (${f.who}) away${f.challenge ? " with a challenge page" : ` with ${statusWords(f.status)}`} while a browser gets the homepage.`);
  if (r.homepageBlocked) ab.push(`- The homepage turns a browser away${r.homepageBlocked.challenge ? " with a challenge page" : ` with ${statusWords(r.homepageBlocked.status)}`}, so bots are very likely turned away too.`);
  const missed = [];
  if (!r.homepage) missed.push("the homepage could not be read as a browser, so the firewall check did not run");
  if (!r.robots) missed.push("robots.txt could not be read, so its rules were not checked");
  if (ab.length) lines.push(...ab);
  else if (!missed.length) lines.push("Nothing found: the search and assistant bots checked can read the pages checked.");
  if (missed.length) lines.push(...(ab.length ? [""] : []), `This section is incomplete because some checks could not run: ${missed.join("; ")}. See Could not check.`);
  if (r.firewall.ran) lines.push("", "About the firewall check: it borrows each bot's name but comes from an ordinary address. Some CDNs verify real bots by IP address, so a borrowed name can be blocked while the real bot gets in, or let in while the real bot is blocked. Treat a difference as a reason to look at your CDN's bot settings, not as proof.");
  lines.push("");

  lines.push("## Your choice: AI training bots", "", "Training bots collect pages to train future AI models. Blocking them does not take you out of today's answers; it is up to you.", "");
  const tc = [];
  for (const g of by(allRobots.filter((b) => b.kind === "training"))) tc.push(`- robots.txt stops ${g.token} (${g.who}) from reading ${g.paths.map((x) => codeSpan(x)).join(", ")}.`);
  for (const f of r.firewall.blocked.filter((b) => b.kind === "training")) tc.push(`- Your firewall turns ${f.token} (${f.who}) away${f.challenge ? " with a challenge page" : ` with ${statusWords(f.status)}`} while a browser gets the homepage.`);
  const tcMissed = [];
  if (!r.firewall.ran) tcMissed.push("the homepage could not be read, so the firewall check did not run");
  if (!r.robots) tcMissed.push("robots.txt could not be read, so its rules were not checked");
  if (tc.length) lines.push(...tc);
  else if (!tcMissed.length) lines.push("No training bot is blocked in what was checked.");
  if (tcMissed.length) lines.push(...(tc.length ? [""] : []), `This section is incomplete because some checks could not run: ${tcMissed.join("; ")}. See Could not check.`);
  lines.push("");

  lines.push("## Other problems found", "");
  const other = [];
  const fine = [];
  if (r.homepage) {
    if (r.homepage.jsOnly) other.push(`- The homepage has almost no text without JavaScript (${r.homepage.textLength} characters). Most AI crawlers do not run JavaScript, so they see a near-empty page.`);
    if (r.homepage.noindex) other.push("- The homepage is marked noindex, so search engines and AI search leave it out.");
    if (r.homepage.jsonLd.length) fine.push(`- The homepage describes itself in structured data (${r.homepage.jsonLd.join(", ")}).`);
    else other.push("- The homepage has no structured data (JSON-LD). A short Organization or Product block helps AI tools state facts about you correctly.");
    if (r.homepage.canonical) fine.push("- The homepage names its main address (canonical).");
  }
  if (r.pricing && !r.pricing.unknown) {
    if (!r.pricing.found) other.push("- No pricing page was found (looked for links to pricing and for /pricing). AI answers about cost need one.");
    else if (r.pricing.plainPrices) fine.push(`- The pricing page (${codeUrl(r.pricing.url, d)}) shows prices as plain text.`);
    else other.push(`- The pricing page (${codeUrl(r.pricing.url, d)}) shows no prices as plain text (like $9 or £12), so AI tools cannot quote them.`);
  }
  if (r.llms) {
    if (r.llms.present) fine.push("- llms.txt is there.");
    else other.push("- There is no llms.txt. It is optional; a short one tells AI tools what the site is and where the key pages are.");
  }
  if (r.sitemap) {
    if (!r.sitemap.found) other.push("- No sitemap was found. A sitemap with dates helps crawlers find new and changed pages.");
    else if (!r.sitemap.newest) other.push("- The sitemap gives no last-modified dates, so crawlers cannot tell which pages changed.");
    else if (r.sitemap.stale) other.push(`- The sitemap's newest date is ${r.sitemap.newest} (${r.sitemap.days} days ago). Crawlers use these dates to decide what to read again; update them when pages change.`);
    else fine.push(`- The sitemap was updated on ${r.sitemap.newest}.`);
  }
  for (const p of r.pages) for (const w of pageProblemWords(p, d)) other.push(`- ${codeUrl(p.url, d)} ${w}.`);
  for (const s of r.subdomains) for (const w of pageProblemWords({ ...s, url: `https://${s.host}/` }, d)) other.push(`- ${codeSpan(s.host)} ${w}.`);
  // "None." only when every input of this section was read; otherwise say what is not known.
  const unread = [];
  if (!r.homepage) unread.push("the homepage");
  if (!r.llms) unread.push("llms.txt");
  if (!r.sitemap) unread.push("the sitemap");
  if (r.homepage && (!r.pricing || r.pricing.unknown)) unread.push("the pricing page");
  if (other.length) lines.push(...other);
  else if (!unread.length) lines.push("None.");
  if (unread.length) lines.push(...(other.length ? [""] : []), `${other.length ? "This list is incomplete" : "Not known"}: ${unread.length > 1 ? `${unread.slice(0, -1).join(", ")} and ${unread[unread.length - 1]}` : unread[0]} could not be read. See Could not check.`);
  lines.push("");
  if (fine.length) lines.push("## What looks fine", "", ...fine, "");

  if (r.pages.length || r.subdomains.length) {
    lines.push("## Pages checked", "", "| Page | Text without JavaScript | Notes |", "| --- | --- | --- |");
    for (const p of r.pages) lines.push(`| ${codeUrl(p.url, d, { table: true })} | ${p.textLength} characters | ${p.problems.length ? noteWords(p.problems) : "fine"} |`);
    for (const s of r.subdomains) lines.push(`| ${codeSpan(s.host, { table: true })} | ${s.textLength === null ? "–" : `${s.textLength} characters`} | ${s.textLength === null ? "not fetched" : s.problems.length ? noteWords(s.problems) : "fine"} |`);
    lines.push("");
  }

  lines.push("## Could not check", "");
  if (r.couldNotCheck.length) {
    lines.push("These could not be fetched, so nothing is known about them. They are not counted as problems; run the check again later.", "");
    for (const c of r.couldNotCheck) lines.push(c.kind === "deadline" ? `- ${c.reason}.` : `- ${c.url === "(several)" ? "Several pages" : codeUrl(c.url, d)}: ${c.reason}.`);
  } else {
    lines.push("Everything was fetched.");
  }
  lines.push("");
  return lines.join("\n");
}
