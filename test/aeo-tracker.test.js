import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { normaliseConfig } from "../src/lib/aeo/config.js";
import { namesIn, domainOf, analyse, summarise, summaryMarkdown } from "../src/lib/aeo/lib.js";

const config = normaliseConfig(JSON.parse(fs.readFileSync(new URL("./fixtures/aeo/config.json", import.meta.url), "utf8")));

test("namesIn finds whole names only, ignoring case", () => {
  assert.deepEqual(namesIn("Try jobber or Wave. Waveform is not one.", ["Jobber", "Wave", "Joist"]), ["Jobber", "Wave"]);
  assert.deepEqual(namesIn("Waveform only", ["Wave"]), []);
  assert.deepEqual(namesIn("Use Adobe Fill & Sign (free).", ["Adobe Fill & Sign"]), ["Adobe Fill & Sign"]);
});

test("domainOf drops www and survives junk", () => {
  assert.equal(domainOf("https://www.Reddit.com/r/x"), "reddit.com");
  assert.equal(domainOf("not a url"), "");
});

test("analyse marks a mention and a citation of ours", () => {
  const app = config.apps[0];
  const row = analyse({
    app, prompt: app.prompts[0], engine: "perplexity", model: "sonar", date: "2026-11-23",
    text: "Orbly Invoice and Joist are good picks.",
    sources: [{ url: "https://apps.orbly.example/invoice-by-voice/" }, { url: "https://www.reddit.com/r/x" }],
    ourDomains: config.ourDomains,
  });
  assert.equal(row.named, true);
  assert.equal(row.cited, true);
  assert.deepEqual(row.competitors, ["Joist"]);
  assert.deepEqual(row.domains, ["apps.orbly.example", "reddit.com"]);
});

test("a look-alike domain is not ours", () => {
  const app = config.apps[0];
  const row = analyse({ app, prompt: app.prompts[0], engine: "x", model: "m", date: "d", text: "", sources: [{ url: "https://notorbly.example/" }], ourDomains: ["orbly.example"] });
  assert.equal(row.cited, false);
});

test("summarise counts per app and engine and leaves failures out of the rates", () => {
  const rows = [
    { app: "rota", engine: "claude", named: true, cited: false, competitors: ["Deputy"], domains: ["a.com"] },
    { app: "rota", engine: "claude", named: false, cited: false, competitors: ["Deputy", "Sling"], domains: ["a.com"] },
    { app: "rota", engine: "claude", named: false, cited: false, competitors: [], domains: [], error: "boom" },
  ];
  const [g] = summarise(rows);
  assert.deepEqual([g.asked, g.failed, g.named], [3, 1, 1]);
  assert.deepEqual(g.topCompetitors[0], ["Deputy", 2]);
  assert.match(summaryMarkdown("2026-11-23", rows), /\| rota \| claude \| 3 \| 1 \| 1 \| 0 \|/);
});

test("prompts.json: unique ids, about 20 buyer prompts per app, no competitor that is also ours", () => {
  const ids = config.apps.flatMap((a) => a.prompts.map((p) => p.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const app of config.apps) {
    assert.ok(app.prompts.filter((p) => p.tag !== "chat").length >= 20, app.slug);
    for (const p of app.prompts) assert.equal(namesIn(p.text, app.ours).length, 0, `${p.id} names us, which would count itself`);
    assert.equal(namesIn(app.competitors.join(" | "), app.ours).length, 0);
  }
});

test("OpenRouter stands in when an engine has no key of its own, and its own key wins", async () => {
  const { engineFor, ENGINES, parseOpenRouter } = await import("../src/lib/aeo/engines.js");
  assert.equal(engineFor("claude", {}), null);
  assert.equal(engineFor("claude", { AEO_OPENROUTER_API_KEY: "k" }).key, "AEO_OPENROUTER_API_KEY");
  assert.equal(engineFor("claude", { AEO_OPENROUTER_API_KEY: "k", ANTHROPIC_API_KEY: "a" }), ENGINES.claude);
  const out = parseOpenRouter({
    model: "perplexity/sonar",
    citations: ["https://b.com/"],
    choices: [{ message: { content: "Try Joist.", annotations: [{ type: "url_citation", url_citation: { url: "https://a.com/x", title: "A" } }] } }],
  });
  assert.equal(out.model, "openrouter:perplexity/sonar");
  assert.deepEqual(out.sources.map((s) => s.url), ["https://a.com/x", "https://b.com/"]);
});
