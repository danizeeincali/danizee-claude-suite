// A file-backed get for the site readiness check: no network. The folder holds manifest.json:
// { "entries": [ { "url", "ua"?, "status"?, "headers"?, "body"? (a file in the folder), "error"? } ] }.
// An entry with "ua" answers only when the user agent contains that text and wins over one without; an unlisted URL answers 404.
import fs from "node:fs";
import path from "node:path";

export function makeFixtureGet(dir) {
  const root = path.resolve(dir);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const entries = Array.isArray(manifest?.entries) ? manifest.entries.filter((e) => e && typeof e.url === "string") : [];
  return async function get(url, { userAgent = "" } = {}) {
    const forUrl = entries.filter((e) => e.url === url);
    const hit = forUrl.find((e) => typeof e.ua === "string" && e.ua && String(userAgent).includes(e.ua)) ?? forUrl.find((e) => !e.ua);
    if (!hit) return { status: 404, headers: {}, text: "", url };
    if (hit.error) return { error: String(hit.error) };
    let text = "";
    if (hit.body) {
      const file = path.resolve(root, String(hit.body));
      let real;
      try { real = fs.realpathSync(file); } catch { return { error: "fixture body is missing" }; }
      // realpath on both sides, so a symlink inside the folder cannot point outside it.
      if (!real.startsWith(fs.realpathSync(root) + path.sep)) return { error: "fixture body is outside the fixture folder" };
      text = fs.readFileSync(real, "utf8");
    }
    return { status: Number.isInteger(hit.status) ? hit.status : 200, headers: hit.headers && typeof hit.headers === "object" ? hit.headers : {}, text, url };
  };
}
