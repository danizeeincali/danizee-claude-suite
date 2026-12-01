/**
 * Link thread: what a pasted link is, its one canonical form, and the ways to read it without signing in.
 * Nothing here touches the network.
 */

const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|igshid|mc_cid|mc_eid|ref_src|ref_url|trk|trackingId|lipi|rcm|s|t|si)$/;
const X_HOSTS = new Set(["x.com", "twitter.com", "mobile.twitter.com", "mobile.x.com", "m.twitter.com", "fxtwitter.com", "vxtwitter.com", "fixupx.com"]);

/** Every http(s) link in a pasted message, in order, without trailing punctuation or duplicates. */
export function extractUrls(text) {
  const out = [];
  for (const m of String(text).matchAll(/https?:\/\/[^\s<>"'`\])]+/g)) {
    const u = m[0].replace(/[.,;:!?]+$/, "");
    if (!out.includes(u)) out.push(u);
  }
  return out;
}

/** The token X's own embed endpoint expects for a post id. */
export function syndicationToken(id) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

/**
 * `{ url, source, id, handle, urn, host }` for a link, or `{ problem }` when it is not an http(s) link.
 * `url` is the canonical form the library is keyed by: one post has one url however it was shared.
 */
export function classify(raw) {
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch {
    return { problem: `Not a link: ${String(raw).slice(0, 80)}` };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { problem: `Only http and https links are read: ${u.protocol}` };
  const host = u.hostname.toLowerCase().replace(/^www\./, "");

  if (X_HOSTS.has(host)) {
    // /<user>/status/<id> is a post; /<user>/article/<id> is an X Article and carries the id of the post it hangs on.
    const m = u.pathname.match(/^\/(?:([A-Za-z0-9_]{1,15})|i(?:\/web)?)\/(status(?:es)?|article)\/(\d{1,25})/);
    if (m && !(m[2] === "article" && (!m[1] || m[1] === "i"))) {
      const handle = m[1] && m[1] !== "i" ? m[1] : null;
      return { url: `https://x.com/${handle || "i"}/status/${m[3]}`, source: "x", kind: m[2] === "article" ? "article" : "post", id: m[3], handle, host: "x.com" };
    }
    // /i/article/<id> names the article itself, not a post: only the page can be read.
    return { url: `https://x.com${u.pathname.replace(/\/$/, "")}`, source: "x", kind: /\/article\//.test(u.pathname) ? "article" : "page", id: null, handle: null, host: "x.com" };
  }

  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    const path = decodeURIComponent(u.pathname).replace(/\/$/, "");
    const m = path.match(/(activity|share|ugcPost)[-:](\d{10,25})/);
    const handle = (path.match(/^\/posts\/([^_/]+)_/) || [])[1] || null;
    if (m) {
      const urn = `urn:li:${m[1]}:${m[2]}`;
      return { url: `https://www.linkedin.com/feed/update/${urn}`, source: "linkedin", kind: "post", id: m[2], handle, urn, page: `https://www.linkedin.com${u.pathname.replace(/\/$/, "")}`, host: "linkedin.com" };
    }
    // /pulse/<slug> is a LinkedIn article (newsletters too); it reads as an ordinary page without an account.
    return { url: `https://www.linkedin.com${u.pathname.replace(/\/$/, "")}`, source: "linkedin", kind: path.startsWith("/pulse/") ? "article" : "page", id: null, handle: null, urn: null, host: "linkedin.com" };
  }

  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k) && !(host.includes("youtube") && k === "t")) u.searchParams.delete(k);
  u.hash = "";
  u.protocol = "https:";
  const q = u.searchParams.toString();
  return { url: `https://${host}${u.pathname.replace(/\/$/, "") || ""}${q ? `?${q}` : ""}`, source: "web", kind: "article", id: null, handle: null, host };
}

/**
 * The ways to read a link without an account, best first. Each is one address and the parser for what comes back.
 * `thirdParty` marks a reader that is not run by the site itself.
 */
export function routes(c, { thirdParty = true } = {}) {
  if (c.source === "x" && c.id) {
    const r = [{ name: "x-syndication", url: `https://cdn.syndication.twimg.com/tweet-result?id=${c.id}&token=${syndicationToken(c.id)}&lang=en`, parse: "x-syndication", thirdParty: false }];
    if (thirdParty) r.push({ name: "x-fxtwitter", url: `https://api.fxtwitter.com/${c.handle || "i"}/status/${c.id}`, parse: "x-fxtwitter", thirdParty: true });
    if (c.kind === "article") r.reverse(); // only the third-party reader returns an article in full
    r.push({ name: "x-page", url: c.kind === "article" && c.handle ? `https://x.com/${c.handle}/article/${c.id}` : c.url, parse: "page", thirdParty: false, browserOnly: true });
    return r;
  }
  if (c.source === "linkedin" && c.urn) {
    return [
      { name: "linkedin-embed", url: `https://www.linkedin.com/embed/feed/update/${c.urn}`, parse: "linkedin", thirdParty: false },
      { name: "linkedin-page", url: c.page || c.url, parse: "linkedin", thirdParty: false },
    ];
  }
  if (c.source === "x") return [{ name: "x-page", url: c.url, parse: "page", thirdParty: false, browserOnly: true }];
  return [{ name: "page", url: c.url, parse: "page", thirdParty: false }];
}

/** True for an address the fetcher must never be pointed at: this computer or a private network. */
export function isPrivateHost(hostname) {
  const h = String(hostname).toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") && !h.includes(":")) return true;
  if (/^(127|10|0)\.\d+\.\d+\.\d+$/.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === "::1" || h === "::" || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe80:/.test(h) || h.startsWith("::ffff:")) return true;
  return false;
}
