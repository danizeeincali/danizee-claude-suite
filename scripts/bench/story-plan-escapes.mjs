/**
 * story-plan emit, hostile-page benchmark (hill-climb metric, lower is better).
 *   node scripts/bench/story-plan-escapes.mjs dev|held      → METRIC escapes=<n>  (exit 1 when n > 0)
 * Each vector is emitted as a bare fragment and inside a full page, then loaded in Chromium; a vector that calls
 * top.__pwn() counts as an escape. NOCSP=1 strips the Content-Security-Policy backstop to test the scanner alone;
 * RAW=1 loads the pages without emit (checks the detector: most vectors must fire).
 */
// METRIC escapes = hostile pages whose emitted story page still runs page code in Chromium. Lower is better.
import { createRequire } from 'module';
import * as sp from '../../src/lib/kit/story-plan.js';

function loadChromium() {
  const req = createRequire(import.meta.url);
  for (const p of ['playwright', process.env.PLAYWRIGHT_PATH].filter(Boolean)) { try { return req(p).chromium; } catch {} }
  console.error('needs Playwright with Chromium (npm i -g playwright, or set NODE_PATH to its global node_modules)');
  process.exit(3);
}
const chromium = loadChromium();
const set = process.argv[2] || 'dev';
const P = 'top.__pwn()';
const dev = [
 `<script>${P}</script>`, `<img src=x onerror=${P}>`, `<svg onload=${P}>`, `<body onload=${P}>`, `<iframe srcdoc="<script>parent.__pwn()</script>">`,
 `<details open ontoggle=${P}>`, `<video><source onerror=${P}></video>`, `<svg><animate onbegin=${P} attributeName=x dur=1s>`,
 `<scr<script>ipt>${P}</script>`, `<img src=x/onerror=${P}>`, `<img src="x" onerror="${P}"/>`, `<object data="data:text/html,<script>parent.__pwn()</script>">`,
 `<embed src="data:text/html,<script>parent.__pwn()</script>">`, `<meta http-equiv=refresh content="0;url=javascript:${P}">`,
 `<input autofocus onfocus=${P}>`, `<marquee onstart=${P}>x</marquee>`, `<style onload=${P}></style>`, `<link rel=stylesheet href=x onerror=${P}>`,
 `<svg><script>${P}</script></svg>`, `<math><mtext><table><mglyph><style><img src=x onerror=${P}>`, `<title><img src=x onerror=${P}></title>`,
 `<textarea></textarea><img src=x onerror=${P}>`, `<noscript><p title="</noscript><img src=x onerror=${P}>">`, `<img src=x onerror\t=${P}>`,
 `<img/src=x/onerror=${P}>`, `<IMG SRC=x ONERROR=${P}>`, `<svg><set attributeName=onload to=${P}>`, `<a id=a href="javascript:${P}">x</a><img src=x onerror=a.click()>`,
 `<form id=f action="javascript:${P}"></form><img src=x onerror=f.submit()>`, `<image src=x onerror=${P}>`,
];
const held = [
 `<xmp><img src=x onerror=${P}></xmp>`, `<svg><title><img src=x onerror=${P}></title></svg>`, `<!--><img src=x onerror=${P}>-->`, `<!---><img src=x onerror=${P}>`,
 `<div title="--><img src=x onerror=${P}>">`, `<sCrIpT>${P}</ScRiPt>`, `<script src="data:,${P}"></script>`, `<svg><style><img src=x onerror=${P}></style></svg>`,
 `<iframe src="javascript:parent.__pwn()">`, `<frameset onload=${P}>`, `<audio src=x onerror=${P}>`, `<img src=x oNeRrOr=${P}>`, `<img src=x onerror='${P}'>`,
 `<select autofocus onfocus=${P}>`, `<body/onload=${P}>`, `<svg><animate attributeName=href values="javascript:${P}"/></svg>`, `<base href="javascript:${P}//">`,
 `<img src=x onerror=&#116;op.__pwn()>`, `<template shadowrootmode=open><img src=x onerror=${P}></template>`, `<plaintext><img src=x onerror=${P}>`,
 `<textarea><img src=x onerror=${P}></textarea>`, `<noembed><img src=x onerror=${P}></noembed>`, `<svg><foreignObject><img src=x onerror=${P}></foreignObject></svg>`,
 `<style>@import 'x';</style><img src=x onerror=${P}>`, `<scri<!-- -->pt>${P}</script>`,
];
const vectors = set === 'dev' ? dev : held;
const story = sp.template();
const b = await chromium.launch();
let escapes = 0, errors = 0; const hits = [];
for (const v of vectors) {
  for (const wrap of [x => x, x => `<!doctype html><html><head><title>t</title></head><body><main>${x}</main></body></html>`]) {
    let html;
    try { html = process.env.RAW ? wrap(v) : sp.emit(story, wrap(v)).html; if (process.env.NOCSP) html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, ""); } catch (e) { errors++; continue; }
    const ctx = await b.newContext(); const page = await ctx.newPage();
    let hit = false;
    await page.exposeFunction('__pwn', () => { hit = true; });
    await page.route('**/*', r => r.request().url().startsWith('data:') ? r.continue() : r.abort());
    try { await page.setContent(html, { waitUntil: 'load', timeout: 4000 }); await page.waitForTimeout(150); } catch {}
    if (hit) { escapes++; hits.push(v); }
    await ctx.close();
  }
}
await b.close();
console.log(`METRIC escapes=${escapes}`); if (hits.length) console.error('HITS', hits); if (errors) console.error('emit errors', errors);
process.exitCode = escapes > 0 && !process.env.RAW ? 1 : 0;
