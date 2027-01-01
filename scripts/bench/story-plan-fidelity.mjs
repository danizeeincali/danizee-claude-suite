/**
 * story-plan emit, frame-0 fidelity benchmark (hill-climb metric, lower is better).
 *   node scripts/bench/story-plan-fidelity.mjs dev|held     → METRIC mismatch=<mean % of pixels off>
 * Each page is screenshotted as-is at 1080x1080, then emitted with a story that changes nothing on it and shot at t=0;
 * a pixel counts as off when its RGB channels differ by more than 24 in sum. Pages get <!doctype html> unless QUIRKS=1.
 */
// METRIC mismatch = mean % of pixels where frame 0 of the emitted story differs from the original page (square frame). Lower is better.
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
const story = { title: 't', format: 'square', credit: 'x', steps: [1,2,3].map(i => ({ id: 's'+i, label: 'l', css: { '.zz-none': { color: '#00'+i+'000' } } })) };
const body = `<h1>Hello story</h1><p>Some text <b>bold</b> and <a href="#">link</a>.</p><ul><li>one</li><li>two</li></ul><button>Go</button>`;
const dev = [
 `<html><body>${body}</body></html>`,
 `<html><head><style>body{margin:0;background:#123;color:#eee;font-family:serif}</style></head><body>${body}</body></html>`,
 `<html><head><style>html{font-size:20px}h1{font-size:2rem}</style></head><body>${body}</body></html>`,
 `<html><head><style>body{display:flex;gap:20px;padding:30px}</style></head><body>${body}</body></html>`,
 `<html><head><style>:root{background:#fafad2}body{margin:40px}</style></head><body>${body}</body></html>`,
 `<html><head><style>*{box-sizing:border-box}body{max-width:600px;margin:0 auto;padding:2em}</style></head><body>${body}</body></html>`,
 `<html><body style="background:linear-gradient(#f00,#00f);color:white">${body}</body></html>`,
 `<html><head><style>h1{margin-top:60px}</style></head><body>${body}</body></html>`,
 `<html><head><style>body{min-height:100vh;display:grid;place-items:center}</style></head><body><div>${body}</div></body></html>`,
 `<html><head><style>.fixed{position:fixed;top:0;right:0;background:#333;color:#fff;padding:10px}</style></head><body><div class=fixed>Fixed bar</div>${body}</body></html>`,
];
const held = [
 `<html><head><style>body{background:#eef;font:16px/1.6 sans-serif}section{height:50vh;background:#cde}</style></head><body><section>${body}</section></body></html>`,
 `<html class=dark><head><style>html{background:#111;color:#ddd}body{margin:16px}</style></head><body>${body}</body></html>`,
 `<html><head><style>body{margin:0}header{position:sticky;top:0;background:#fc0;padding:8px}</style></head><body><header>Head</header>${body}</body></html>`,
 `<html><head><style>body{font-size:1.25rem;letter-spacing:.02em;padding:5vw}</style></head><body>${body}</body></html>`,
 `<html><head><style>body>*{margin:0 0 24px}body{padding-top:10vh}</style></head><body>${body}</body></html>`,
 `<html><head><style>.hero{height:100vh;background:#246;color:#fff;display:flex;align-items:center;justify-content:center}</style></head><body style="margin:0"><div class=hero>${body}</div></body></html>`,
];
const pages = (set === "dev" ? dev : held).map(p => process.env.QUIRKS ? p : "<!doctype html>" + p);
const b = await chromium.launch();
let total = 0; const per = [];
for (const p of pages) {
  const ctx = await b.newContext({ viewport: { width: 1080, height: 1080 } });
  const pg = await ctx.newPage();
  await pg.setContent(p, { waitUntil: 'load' });
  const a = await pg.screenshot({ type: 'png' });
  const html = sp.emit(story, p).html;
  await pg.setContent(html, { waitUntil: 'load' });
  await pg.evaluate(() => document.getAnimations().forEach(x => { x.pause(); x.currentTime = 0; }));
  const c = await pg.locator('#story-frame').screenshot({ type: 'png' });
  const pct = await pg.evaluate(async ([a, c]) => {
    const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
    const [A, C] = await Promise.all([load(a), load(c)]);
    const w = 1080, h = 1080, cv = new OffscreenCanvas(w, h), g = cv.getContext('2d');
    g.drawImage(A, 0, 0); const da = g.getImageData(0, 0, w, h).data; g.clearRect(0,0,w,h); g.drawImage(C, 0, 0); const dc = g.getImageData(0, 0, w, h).data;
    let d = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i]-dc[i]) + Math.abs(da[i+1]-dc[i+1]) + Math.abs(da[i+2]-dc[i+2]) > 24) d++;
    return 100 * d / (w * h);
  }, [a.toString('base64'), c.toString('base64')]);
  per.push(+pct.toFixed(2)); total += pct; await ctx.close();
}
await b.close();
console.error(per.join(' ')); console.log(`METRIC mismatch=${(total / pages.length).toFixed(3)}`);
