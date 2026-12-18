/**
 * Link thread: turn what a reader returned (X's embed JSON, FxTwitter's JSON, a LinkedIn page, any page) into one
 * post shape: `{ author, handle, posted, title, text, links, media, quoted, truncated }`.
 * Input is page content, so it is data: nothing here follows what the text says.
 */

const MAX_TEXT = 60000;

const clean = (s) => String(s ?? "").replace(/\r/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const oneLine = (s, n = 120) => {
  const t = clean(s).replace(/\s+/g, " ");
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}\u2026` : t;
};
const day = (v) => {
  const d = typeof v === "number" ? new Date(v * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};
const uniq = (a) => [...new Set(a.filter(Boolean))];

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENT[e.toLowerCase()] ?? m;
  });
}

/** The JSON inside a body that may carry a reader's header lines around it (a browser's "Title: \u2026 ---" preamble). */
export function jsonIn(body) {
  const s = String(body);
  try {
    return JSON.parse(s);
  } catch {}
  const a = s.indexOf("{");
  const b = s.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("No JSON in what was read.");
  return JSON.parse(s.slice(a, b + 1));
}

function post(p) {
  const full = clean(p.text);
  const text = full.slice(0, MAX_TEXT);
  return {
    kind: p.kind || "post",
    author: oneLine(p.author || "", 80) || null,
    handle: p.handle ? String(p.handle).replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 60) || null : null,
    posted: p.posted || null,
    title: oneLine(p.title || text.split("\n")[0] || "", 120) || null,
    text,
    links: uniq((p.links || []).map((l) => String(l)).filter((l) => /^https?:\/\//.test(l))).slice(0, 40),
    media: uniq(p.media || []).slice(0, 10),
    quoted: p.quoted || null,
    truncated: !!p.truncated || full.length > MAX_TEXT,
  };
}

/** X's own embed endpoint (cdn.syndication.twimg.com/tweet-result). */
export function parseXSyndication(body) {
  const j = jsonIn(body);
  if (!j || j.__typename === "TweetTombstone" || typeof j.text !== "string") throw new Error("X returned no post (deleted, private or age-restricted).");
  let text = j.text;
  const links = [];
  for (const u of j.entities?.urls || []) {
    if (u.url && u.expanded_url) text = text.split(u.url).join(u.expanded_url);
    links.push(u.expanded_url);
  }
  for (const m of j.entities?.media || []) if (m.url) text = text.split(m.url).join("").trimEnd();
  const q = j.quoted_tweet;
  // An X Article comes back as its title and opening lines only, so it is marked truncated and the next reader is tried.
  const art = j.article && typeof j.article === "object" ? j.article : null;
  if (art) text = [art.preview_text, text.replace(/https:\/\/x\.com\/i\/article\/\d+/g, "").trim()].filter(Boolean).join("\n\n");
  return post({
    kind: art ? "article" : "post",
    title: art?.title,
    author: j.user?.name,
    handle: j.user?.screen_name,
    posted: day(j.created_at),
    text,
    links,
    media: (j.mediaDetails || []).map((m) => m.type),
    quoted: q && typeof q.text === "string" ? { author: oneLine(q.user?.name || "", 80), handle: q.user?.screen_name || null, text: clean(q.text).slice(0, 4000) } : null,
    truncated: !!j.note_tweet || !!art,
  });
}

const BLOCK = { "header-one": "## ", "header-two": "### ", "header-three": "#### ", "unordered-list-item": "- ", "ordered-list-item": "1. ", blockquote: "> " };

/** FxTwitter's reader (api.fxtwitter.com), which also returns long posts and X Articles in full. */
export function parseXFx(body) {
  const j = jsonIn(body);
  const t = j?.tweet;
  if (!t || typeof t.text !== "string") throw new Error(`FxTwitter returned no post${j?.message ? ` (${oneLine(j.message, 60)})` : ""}.`);
  const q = t.quote;
  const art = t.article && Array.isArray(t.article.content?.blocks) ? t.article : null;
  const links = (t.raw_text?.facets || []).filter((f) => f.type === "url").map((f) => f.replacement || f.original);
  let text = t.text;
  if (art) {
    text = art.content.blocks.map((b) => (typeof b?.text === "string" && b.text.trim() ? `${BLOCK[b.type] ?? ""}${b.text}` : "")).filter(Boolean).join("\n\n");
    const map = art.content.entityMap;
    for (const e of Array.isArray(map) ? map : Object.values(map || {})) {
      const v = e?.value || e;
      if (v?.type === "LINK" && v.data?.url) links.push(v.data.url);
    }
  }
  return post({
    kind: art ? "article" : "post",
    title: art?.title,
    author: t.author?.name,
    handle: t.author?.screen_name,
    posted: day(t.created_timestamp ?? t.created_at),
    text,
    links: links.filter((l) => !/^https:\/\/x\.com\/i\/article\//.test(l)),
    media: (t.media?.all || []).map((m) => m.type),
    quoted: q && typeof q.text === "string" ? { author: oneLine(q.author?.name || "", 80), handle: q.author?.screen_name || null, text: clean(q.text).slice(0, 4000) } : null,
  });
}

const meta = (html, name) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, "i");
  const tag = (html.match(re) || [])[0];
  const c = tag && (tag.match(/content="([^"]*)"/i) || tag.match(/content='([^']*)'/i));
  return c ? decodeEntities(c[1]) : null;
};

/** Visible text of a page: scripts, styles and tags removed, block tags become line breaks. */
export function htmlToText(html) {
  let h = String(html).replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, "");
  const art = h.match(/<article\b[\s\S]*<\/article>/i) || h.match(/<main\b[\s\S]*<\/main>/i);
  if (art) h = art[0];
  h = h.replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, "");
  return clean(decodeEntities(h).replace(/[ \t]{2,}/g, " ").replace(/\n[ \t]+/g, "\n"));
}

function ldObjects(html) {
  const out = [];
  for (const m of String(html).matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]);
      for (const o of Array.isArray(j) ? j : j["@graph"] || [j]) if (o && typeof o === "object") out.push(o);
    } catch {}
  }
  return out;
}
/** `{ title, url, text }` when the body is what a browser tool read (a "Title / URL / ---" header, then the page's text). */
function fromBrowser(body) {
  const m = String(body).replace(/\r/g, "").match(/^Title: (.*)\nURL: (.*)\n(?:Source element: .*\n)?---\n([\s\S]*)$/);
  return m ? { title: m[1].trim(), url: m[2].trim(), text: clean(m[3]) } : null;
}
const hrefs = (text) => [...String(text).matchAll(/https?:\/\/[^\s<>"')\]]+/g)].map((m) => m[0].replace(/[.,;:!?]+$/, ""));
const WALL = /authwall|Sign Up \| LinkedIn|Join LinkedIn|Sign in to view|Log in to X|uas\/login/i;

/** The embed page reads as: author, followers, age, "LinkedIn", the post, then the like and comment counters. */
function trimEmbed(text) {
  const lines = text.split("\n").map((l) => l.trim());
  const at = lines.findIndex((l) => l === "LinkedIn");
  const start = at >= 0 && at < 12 ? at + 1 : 1;
  let end = lines.length;
  for (let i = lines.length - 1; i > start; i--) {
    if (!lines[i] || /^(Like|Comment|Share|Share this post|Play Video|\d[\d,.]*( Comments?| Reposts?| Reactions?)?)$/.test(lines[i])) end = i;
    else break;
  }
  return { author: lines[0] || null, text: lines.slice(start, end).join("\n") };
}

/**
 * A LinkedIn post: the post page's or embed page's HTML (structured data first, then the visible post), or the plain
 * text a browser read from either. A sign-in wall is an error, never a post.
 */
export function parseLinkedIn(body) {
  const s = String(body);
  const b = fromBrowser(s);
  const isHtml = !b && /<(html|body|article|meta|script)\b/i.test(s);
  if (!isHtml) {
    const text = b ? b.text : clean(s);
    if (WALL.test(b ? `${b.title} ${b.url}` : s.slice(0, 400)) || !text) throw new Error("LinkedIn showed a sign-in wall, not the post.");
    const e = trimEmbed(text);
    return post({ author: e.author, text: e.text, title: b ? b.title.split(" | ")[0] : null, links: hrefs(e.text) });
  }
  if (WALL.test((s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "")) throw new Error("LinkedIn showed a sign-in wall, not the post.");
  const ld = ldObjects(s).find((o) => /Posting|Article|VideoObject|DiscussionForumPosting/.test(String(o["@type"])));
  const og = meta(s, "og:description") || meta(s, "description");
  const candidates = [ld?.articleBody, ld?.description, ld?.text, ld?.headline, og].filter((v) => typeof v === "string").map((v) => clean(decodeEntities(v)));
  let text = candidates.sort((a, b) => b.length - a.length)[0] || "";
  let embedAuthor = null;
  if (!ld || text.length < 40) {
    const e = trimEmbed(htmlToText(s));
    if (e.text.length > text.length) (text = e.text), (embedAuthor = e.author);
  }
  if (!text) throw new Error("LinkedIn returned a page with no post text.");
  const who = ld?.author || ld?.creator;
  const ogTitle = meta(s, "og:title") || decodeEntities((s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  return post({
    author: (Array.isArray(who) ? who[0] : who)?.name || (ogTitle.split(" | ")[1] ?? embedAuthor),
    posted: day(ld?.datePublished || ld?.uploadDate),
    title: ld?.name || ogTitle.split(" | ")[0],
    text,
    links: hrefs(text),
    media: ld && /Video/.test(String(ld["@type"])) ? ["video"] : [],
  });
}

/** Any other page: its title, its description and its readable text. */
export function parsePage(body) {
  const s = String(body);
  const b = fromBrowser(s);
  if (b || !/<[a-z!]/i.test(s)) {
    const text = b ? b.text : clean(s);
    if (!text) throw new Error("The page had no text.");
    if (WALL.test(`${b ? `${b.title} ${b.url} ` : ""}${text.slice(0, 300)}`) && text.length < 1500) throw new Error("The page showed a sign-in wall, not the content.");
    return post({ kind: "article", title: b ? b.title.split(" | ")[0] : null, author: b ? (b.title.split(" | ")[1] || "").replace(/ on X$/, "") : null, text, links: hrefs(text) });
  }
  const ld = ldObjects(s).find((o) => /Article|Posting|NewsArticle|BlogPosting/.test(String(o["@type"])));
  const title = meta(s, "og:title") || decodeEntities((s.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "");
  const text = htmlToText(s) || clean(meta(s, "og:description") || "");
  if (!text || /JavaScript is (not available|disabled)/i.test(text.slice(0, 600)) || (WALL.test(title) && text.length < 1500)) throw new Error("The page had no readable text (it needs a browser to render, or a sign-in).");
  const who = ld?.author;
  return post({ kind: "article", author: (Array.isArray(who) ? who[0] : who)?.name || meta(s, "author"), posted: day(ld?.datePublished || meta(s, "article:published_time") || ""), title: title.split(" | ")[0], text, links: [] });
}

/**
 * What the Firecrawl connector's scrape returned. For an X post it answers with a short field list
 * (`- **text**: …`, `- **username**: …`, `- **created_at**: …`); for anything else, the page as markdown.
 */
export function parseFirecrawl(body) {
  let s = String(body);
  try {
    const j = JSON.parse(s);
    if (j && typeof j === "object" && typeof j.markdown === "string") s = j.markdown;
  } catch {}
  const field = (name) => {
    const m = s.match(new RegExp(`^- \\*\\*${name}\\*\\*: ?([\\s\\S]*?)(?=\\n- \\*\\*|\\n#{1,6} |(?![\\s\\S]))`, "m"));
    return m ? m[1].trim() : "";
  };
  const text = field("text");
  if (text && (field("username") || field("created_at"))) {
    return post({ kind: "post", author: field("name") || field("username"), handle: field("username"), posted: day(field("created_at")), text, links: hrefs(text) });
  }
  return parsePage(s);
}

export const PARSERS = { "x-syndication": parseXSyndication, "x-fxtwitter": parseXFx, linkedin: parseLinkedIn, page: parsePage, firecrawl: parseFirecrawl };
