// Compare two runs of the same question set, and measure the run-to-run noise floor. Pure: no network, no fs.

import { rowMeasured, twoProportionTest } from "./guards.js";

export const COMPARE_MIN = 10;
export const NOISY_LABEL = "probably noise or a competitor move";
const MIN_CHANGE = 0.05;
const MAX_URL = 2000;

/** Levels of evidence, weakest to strongest as the tracker sees them. */
export const LEVELS = [
  { key: "cited", label: "Our page retrieved" },
  { key: "named", label: "Named" },
  { key: "recommended", label: "Recommended" },
  { key: "firstPlace", label: "First place" },
  { key: "shareOfVoice", label: "Share of voice" },
];

/** Finite, non-negative minimum, else the default. */
export function compareMin(opts) {
  const v = opts && typeof opts === "object" ? opts.min : undefined;
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : COMPARE_MIN;
}

const isRow = (r) => r && typeof r === "object" && !Array.isArray(r);
const keyOf = (r) => `${r.app}\u0000${r.promptId}\u0000${r.engine}`;
const hasKey = (r) => isRow(r) && typeof r.app === "string" && r.app && r.promptId != null && r.promptId !== "" && typeof r.engine === "string" && r.engine;

/** Per cell (app, prompt id, engine): the latest row. Rows with no app/prompt id/engine are counted as skipped; overwritten repeats as duplicates. */
function cells(rows) {
  const map = new Map();
  let skipped = 0;
  let duplicates = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!hasKey(r)) { skipped++; continue; }
    const prev = map.get(keyOf(r));
    if (prev) {
      // A retry (error row, then a good one) is not a repeat; a later error never replaces an earlier success.
      if (r.error && !prev.error) continue;
      if (!prev.error) duplicates++;
    }
    map.set(keyOf(r), r);
  }
  return { map, skipped, duplicates };
}

const textOf = (r) => (typeof r.prompt === "string" ? r.prompt.trim() : null);
const modelOf = (r) => (r.model == null ? null : String(r.model));
/** A failed answer: an error row, or one with an empty model (track.js writes failures with model ""). */
const failedRow = (r) => Boolean(r.error) || r.model === "";

function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  return JSON.stringify(v === undefined ? null : v);
}

const cellText = (s) => String(s ?? "").replace(/[|\n\r]+/g, " ").trim();
const show = (v) => (v === undefined || v === null ? "not recorded" : cellText(typeof v === "object" ? stable(v) : String(v)));

const metaSettings = (side) => (side && typeof side === "object" && side.settings && typeof side.settings === "object" ? side.settings : null);

/** Distinct settings per engine on one side: Map engine -> Map(stable text -> settings or null). */
function settingsByEngine(rows) {
  const out = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!hasKey(r)) continue;
    const s = r.settings && typeof r.settings === "object" && !Array.isArray(r.settings) ? r.settings : null;
    if (!out.has(r.engine)) out.set(r.engine, new Map());
    out.get(r.engine).set(stable(s), s);
  }
  return out;
}

const diffKeys = (b, a) => [...new Set([...Object.keys(b || {}), ...Object.keys(a || {})])].sort().filter((k) => stable((b || {})[k]) !== stable((a || {})[k]));

/**
 * Settings problems: whole-pair ones from meta (`pair`), and per engine ones (`engines`: Map engine -> reasons).
 * An engine with several distinct settings on one side, or settings that differ between the sides, cannot be compared.
 */
function settingsProblems(before, after, meta) {
  const pair = [];
  const mb = metaSettings(meta && meta.before);
  const ma = metaSettings(meta && meta.after);
  if (mb || ma) {
    for (const k of diffKeys(mb, ma)) pair.push(`The run settings differ: ${cellText(k)} was ${show((mb || {})[k])} and is now ${show((ma || {})[k])}.`);
  }
  const engines = new Map();
  if (mb || ma) return { pair, engines };
  const sb = settingsByEngine(before);
  const sa = settingsByEngine(after);
  for (const engine of [...new Set([...sb.keys(), ...sa.keys()])].sort()) {
    const eb = sb.get(engine);
    const ea = sa.get(engine);
    const reasons = [];
    for (const [name, m] of [["earlier", eb], ["new", ea]]) {
      if (m && m.size > 1) reasons.push(`Several different settings were used within ${cellText(engine)} in the ${name} run, so its answers are not compared.`);
    }
    if (!reasons.length && eb && ea) {
      const b = [...eb.values()][0];
      const a = [...ea.values()][0];
      for (const k of diffKeys(b, a)) reasons.push(`The run settings differ for ${cellText(engine)}: ${cellText(k)} was ${show((b || {})[k])} and is now ${show((a || {})[k])}.`);
    }
    if (reasons.length) engines.set(engine, reasons);
  }
  return { pair, engines };
}

/** opts.promptIds { app: [ids] } as Map app -> Set of ids; null when not given or malformed. */
function currentIds(meta) {
  const p = meta && typeof meta === "object" ? meta.promptIds : null;
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const out = new Map();
  for (const [app, ids] of Object.entries(p)) if (Array.isArray(ids)) out.set(app, new Set(ids.map(String)));
  return out;
}

const list = (xs, max = 6) => (xs.length > max ? `${xs.slice(0, max).join(", ")} and ${xs.length - max} more` : xs.join(", "));

/**
 * Whether two runs can be compared, and which cells. Only (app, prompt id, engine) cells whose prompt text
 * and model match are compared; the rest are listed in `mismatched` and explained in `reasons`.
 * `meta` may carry `{ before: { settings }, after: { settings } }` (applies to the whole pair); rows may carry `settings` too, compared per engine.
 */
export function comparable(before, after, meta) {
  const b = cells(before);
  const a = cells(after);
  const matched = [];
  const mismatched = [];
  const reasons = [];
  const reworded = [];
  const modelChanges = new Map();
  const laterFailed = new Map();
  const addedPrompts = new Set();
  const removedPrompts = new Set();
  const notAskedNew = new Set();
  const notAskedEarlier = new Set();
  const earlierFailed = new Map();
  const current = currentIds(meta);
  const engines = (m) => new Set([...m.values()].map((r) => r.engine));
  const beforeEngines = engines(b.map);
  const afterEngines = engines(a.map);
  const settings = settingsProblems(before, after, meta);

  for (const [key, rb] of b.map) {
    const ra = a.map.get(key);
    const cell = { app: rb.app, promptId: String(rb.promptId), engine: rb.engine };
    if (ra && settings.engines.has(rb.engine)) {
      mismatched.push({ ...cell, why: "settings differ" });
      continue;
    }
    if (!ra) {
      if (afterEngines.has(rb.engine)) {
        const label = cellText(`${rb.app}/${rb.promptId}`);
        const list = current && current.get(rb.app);
        if (list && !list.has(String(rb.promptId))) { mismatched.push({ ...cell, why: "removed" }); removedPrompts.add(label); }
        else { mismatched.push({ ...cell, why: "not asked in the new run" }); notAskedNew.add(label); }
      }
      continue;
    }
    const seen = laterFailed.get(rb.engine) || { all: 0, failed: 0 };
    seen.all++;
    if (failedRow(ra)) seen.failed++;
    laterFailed.set(rb.engine, seen);
    const was = earlierFailed.get(rb.engine) || { all: 0, failed: 0 };
    was.all++;
    if (failedRow(rb)) was.failed++;
    earlierFailed.set(rb.engine, was);
    const eitherFailed = failedRow(rb) || failedRow(ra);
    // A failed row may carry no prompt text: only two texts that are both there can show a rewording.
    const reword = textOf(rb) !== textOf(ra) && (!eitherFailed || (textOf(rb) !== null && textOf(ra) !== null));
    if (reword) {
      mismatched.push({ ...cell, why: "reworded" });
      reworded.push(cellText(`${rb.app}/${rb.promptId}`));
    } else if (eitherFailed) {
      // Counted later as failed or too short; never read as a model change.
      matched.push({ ...cell, before: rb, after: ra });
    } else if (modelOf(rb) !== modelOf(ra)) {
      mismatched.push({ ...cell, why: "model changed" });
      const m = modelChanges.get(rb.engine) || new Set();
      m.add(`${show(modelOf(rb))} to ${show(modelOf(ra))}`);
      modelChanges.set(rb.engine, m);
    } else matched.push({ ...cell, before: rb, after: ra });
  }
  for (const [key, ra] of a.map) {
    if (!b.map.has(key) && beforeEngines.has(ra.engine)) {
      const label = cellText(`${ra.app}/${ra.promptId}`);
      const list = current && current.get(ra.app);
      if (list && list.has(String(ra.promptId))) { mismatched.push({ app: ra.app, promptId: String(ra.promptId), engine: ra.engine, why: "added" }); addedPrompts.add(label); }
      else { mismatched.push({ app: ra.app, promptId: String(ra.promptId), engine: ra.engine, why: "not asked in the earlier run" }); notAskedEarlier.add(label); }
    }
  }

  const missing = (from, to) => [...from].filter((e) => !to.has(e)).sort();
  const gone = missing(beforeEngines, afterEngines);
  const fresh = missing(afterEngines, beforeEngines);
  if (gone.length) reasons.push(`Engines missing from the new run: ${gone.join(", ")}. Their questions are not compared.`);
  if (fresh.length) reasons.push(`Engines not in the earlier run: ${fresh.join(", ")}. Their questions are not compared.`);
  for (const [engine, seen] of [...laterFailed].sort()) if (seen.all > 0 && seen.failed === seen.all) reasons.push(`All ${cellText(engine)} answers failed in the later run.`);
  for (const [engine, seen] of [...earlierFailed].sort()) if (seen.all > 0 && seen.failed === seen.all) reasons.push(`All ${cellText(engine)} answers failed in the earlier run.`);
  for (const [engine, set] of [...modelChanges].sort()) reasons.push(`The model changed for ${engine} (${[...set].sort().join("; ")}). Those answers are not compared.`);
  if (reworded.length) reasons.push(`Questions reworded: ${list([...new Set(reworded)].sort())}. A reworded question is a different question, so it is not compared.`);
  if (addedPrompts.size) reasons.push(`Questions added: ${list([...addedPrompts].sort())}. They start their own history.`);
  if (removedPrompts.size) reasons.push(`Questions removed: ${list([...removedPrompts].sort())}.`);
  if (notAskedNew.size) reasons.push(`Not asked in the new run: ${list([...notAskedNew].sort())}. They may have been removed, or the run may have been partial.`);
  if (notAskedEarlier.size) reasons.push(`Not asked in the earlier run: ${list([...notAskedEarlier].sort())}. They may have been added, or the earlier run may have been partial. They start their own history.`);
  for (const rs of settings.engines.values()) reasons.push(...rs);
  reasons.push(...settings.pair);
  if (!matched.length) reasons.push("No question was asked the same way in both runs, so nothing is comparable.");

  return {
    ok: matched.length > 0 && settings.pair.length === 0,
    reasons,
    cells: matched.map(({ app, promptId, engine }) => ({ app, promptId, engine })),
    mismatched,
    skipped: b.skipped + a.skipped,
    duplicates: b.duplicates + a.duplicates,
    pairs: matched,
  };
}

// ---- per-cell metric values: true/false, or null when the row cannot say ----

const ofBool = (v) => (typeof v === "boolean" ? v : null);
const value = {
  named: (r) => ofBool(r.named),
  cited: (r) => ofBool(r.cited),
  recommended: (r) => ofBool(r.recommended),
  firstPlace: (r) => (r.position === undefined ? null : r.position === 1),
};

/** Mentions in one answer: [ours, all]; null when the row has no order. */
function voice(r) {
  if (!Array.isArray(r.order)) return null;
  const ours = r.position != null ? 1 : 0;
  return [ours, r.order.length];
}

const usable = (r) => rowMeasured(r) && r.branded !== true;

function rateOf(pairs, metric, side) {
  if (metric === "shareOfVoice") {
    let x = 0;
    let n = 0;
    let cellsN = 0;
    for (const p of pairs) {
      const va = voice(p.before);
      const vb = voice(p.after);
      if (!va || !vb) continue;
      const v = voice(p[side]);
      x += v[0];
      n += v[1];
      cellsN++;
    }
    return { x, n, cells: cellsN, rate: n ? x / n : null };
  }
  let x = 0;
  let cellsN = 0;
  for (const p of pairs) {
    const vb = value[metric](p.before);
    const va = value[metric](p.after);
    if (vb === null || va === null) continue;
    if (value[metric](p[side])) x++;
    cellsN++;
  }
  return { x, n: cellsN, cells: cellsN, rate: cellsN ? x / cellsN : null };
}

/** The recommended flag of one row: its own boolean wins, else derived from a `{ "promptId|engine": [names] }` list; null when it cannot be said. */
function recommendedOf(r, lists) {
  if (typeof r.recommended === "boolean") return r.recommended;
  if (!lists || typeof lists !== "object" || Array.isArray(lists)) return null;
  const list = lists[`${r.promptId}|${r.engine}`];
  const mine = (Array.isArray(r.ourNames) && r.ourNames.length ? r.ourNames : [r.ourName]).filter((n) => typeof n === "string" && n).map((n) => n.toLowerCase());
  if (!Array.isArray(list) || !mine.length) return null;
  return list.some((n) => mine.includes(String(n).toLowerCase()));
}

function withRecommended(pairs, opts) {
  const rec = opts && typeof opts === "object" && opts.recommended && typeof opts.recommended === "object" ? opts.recommended : null;
  return pairs.map((p) => ({
    ...p,
    before: { ...p.before, recommended: recommendedOf(p.before, rec && rec.before) ?? undefined },
    after: { ...p.after, recommended: recommendedOf(p.after, rec && rec.after) ?? undefined },
  }));
}

const usablePairs = (cmp) => cmp.pairs.filter((p) => usable(p.before) && usable(p.after));

/**
 * The noise floor from two runs of the same set a few days apart with no change shipped:
 * per metric the absolute difference in rate over matched, measured, non-branded cells (null when fewer than `min`),
 * and `churn`, the fraction of those cells whose `named` flipped.
 */
export function noiseFloor(runA, runB, opts = {}) {
  const min = compareMin(opts);
  const cmp = comparable(runA, runB, opts);
  const none = { metrics: Object.fromEntries(LEVELS.map((l) => [l.key, null])), apps: {}, churn: null, matched: 0, min, comparable: cmp.ok };
  if (!cmp.ok) return none;
  const pairs = withRecommended(usablePairs(cmp), opts);
  const out = { ...none, matched: pairs.length, cells: {}, appCells: {} };
  for (const { key } of LEVELS) {
    const a = rateOf(pairs, key, "before");
    const b = rateOf(pairs, key, "after");
    out.cells[key] = a.cells;
    out.metrics[key] = a.cells >= min && a.cells > 0 && a.rate !== null && b.rate !== null ? Math.abs(a.rate - b.rate) : null;
  }
  // Per app: each app's gap, held to the minimum number of cells on its own, because a smaller sample swings more.
  const appNames = [...new Set(pairs.map((p) => p.app))].sort();
  for (const app of appNames) {
    const mine = pairs.filter((p) => p.app === app);
    out.apps[app] = {};
    out.appCells[app] = {};
    for (const { key } of LEVELS) {
      const a = rateOf(mine, key, "before");
      const b = rateOf(mine, key, "after");
      out.appCells[app][key] = a.cells;
      out.apps[app][key] = a.cells >= min && a.cells > 0 && a.rate !== null && b.rate !== null ? Math.abs(a.rate - b.rate) : null;
    }
  }
  const both = pairs.filter((p) => value.named(p.before) !== null && value.named(p.after) !== null);
  if (both.length >= min && both.length > 0) out.churn = both.filter((p) => value.named(p.before) !== value.named(p.after)).length / both.length;
  return out;
}

// ---- shipped tie-in ----

function normUrl(u) {
  if (typeof u !== "string" || !u || u.length > MAX_URL) return null;
  let p;
  try { p = new URL(u.includes("://") ? u : `https://${u}`); } catch { return null; }
  if (!p.hostname || !p.hostname.includes(".")) return null;
  const host = p.hostname.replace(/^www\./, "").toLowerCase();
  const path = p.pathname.replace(/\/+$/, "").toLowerCase();
  return { host, path };
}

/** The same page, or a page below it (whole path segments: /jobs/guide covers /jobs/guide/part-2, not /jobs/guidebook). */
const sameOrUnder = (cited, want) => cited.host === want.host && (want.path === "" || cited.path === want.path || cited.path.startsWith(`${want.path}/`));

const dayOf = (d) => {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(d)) return null;
  const t = Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(t) ? t : null;
};

/** Shipped entries with a string `what`, a urls list and a parseable date; the rest are counted as malformed. */
function cleanShipped(shipped) {
  const ok = [];
  let malformed = 0;
  for (const s of Array.isArray(shipped) ? shipped : []) {
    const day = s && typeof s === "object" ? dayOf(s.date) : null;
    if (!s || typeof s !== "object" || typeof s.what !== "string" || !Array.isArray(s.urls) || day === null) { malformed++; continue; }
    ok.push({ ...s, day });
  }
  return { ok, malformed };
}

function citedBy(row, shipped, from, to, direction) {
  const urls = [];
  const hosts = new Set();
  for (const s of Array.isArray(row.sources) ? row.sources : []) { const n = normUrl(typeof s === "string" ? s : s && s.url); if (n) urls.push(n); }
  for (const d of Array.isArray(row.domains) ? row.domains : []) if (typeof d === "string" && d) hosts.add(d.replace(/^www\./, "").toLowerCase());
  const hits = [];
  for (const s of shipped) {
    if (!(s.day > from && s.day <= to)) continue;
    for (const raw of s.urls) {
      const want = normUrl(raw);
      if (!want) continue;
      if (urls.some((c) => sameOrUnder(c, want)) || (want.path === "" && hosts.has(want.host))) { hits.push({ date: s.date, what: s.what, url: String(raw), direction }); break; }
    }
  }
  return hits;
}

/** A gain (not named to named) looks at the after row's sources, a loss at the before row's; only entries dated after the earlier run and on or before the later one. */
function shippedHits(pair, gain, shipped) {
  const from = dayOf(pair.before.date);
  const to = dayOf(pair.after.date);
  if (from === null || to === null) return [];
  return gain ? citedBy(pair.after, shipped, from, to, "gain") : citedBy(pair.before, shipped, from, to, "loss");
}

// ---- the comparison ----

function verdictFor(b, a, floorValue, min, floorCells) {
  if (b.rate === null || a.rate === null || b.cells < min || b.cells === 0) return { verdict: "too few to tell", rule: null };
  const change = a.rate - b.rate;
  const t = twoProportionTest(a.x, a.n, b.x, b.n);
  const significant = t.p !== null && t.p < 0.05;
  if (typeof floorValue === "number" && Number.isFinite(floorValue)) {
    const bar = Math.max(floorValue, MIN_CHANGE);
    // A floor under the minimum change is no real yardstick (a floor of 0 would make one flipped answer count), so the test must agree too.
    // A floor measured on more cells than this pair has is a weaker yardstick here, so the test must agree too.
    const thin = typeof floorCells === "number" && Number.isFinite(floorCells) && b.cells < floorCells;
    const real = Math.abs(change) > bar + 1e-12 && (floorValue >= MIN_CHANGE || significant) && (!thin || significant);
    return { verdict: real ? "likely real" : "within noise", rule: "floor" };
  }
  return { verdict: significant && Math.abs(change) >= MIN_CHANGE - 1e-12 ? "likely real" : "within noise", rule: "test" };
}

/**
 * Before and after for each app and level, with a verdict, plus the questions whose `named` flag flipped.
 * opts: `floor` (a noiseFloor result, or { metrics }), `shipped` [{ date, what, urls[] }], `min`, and the `before`/`after` settings meta.
 */
export function compareRuns(before, after, opts = {}) {
  const o = opts && typeof opts === "object" ? opts : {};
  const min = compareMin(o);
  const cmp = comparable(before, after, o);
  const empty = (x) => !(Array.isArray(x) && x.some(isRow));
  const result = {
    onlyOne: empty(before) || empty(after),
    comparable: { ok: cmp.ok, reasons: cmp.reasons },
    mismatched: cmp.mismatched,
    skipped: cmp.skipped,
    min,
    floorUsed: false,
    testUsed: false,
    duplicates: cmp.duplicates,
    shippedMalformed: 0,
    apps: {},
    flips: [],
    excluded: { errorsOrThin: 0, branded: 0 },
  };
  if (result.onlyOne || !cmp.ok) return result;

  const pooled = (o.floor && (o.floor.metrics || o.floor)) || {};
  const perApp = o.floor && o.floor.apps && typeof o.floor.apps === "object" && !Array.isArray(o.floor.apps) ? o.floor.apps : null;
  const appCells = o.floor && o.floor.appCells && typeof o.floor.appCells === "object" && !Array.isArray(o.floor.appCells) ? o.floor.appCells : {};
  const byApp = new Map();
  const shipList = Array.isArray(o.shipped) ? cleanShipped(o.shipped) : null;
  if (shipList) result.shippedMalformed = shipList.malformed;
  for (const p of withRecommended(cmp.pairs, o)) {
    if (p.before.branded === true || p.after.branded === true) { result.excluded.branded++; continue; }
    if (!usable(p.before) || !usable(p.after)) { result.excluded.errorsOrThin++; continue; }
    if (!byApp.has(p.app)) byApp.set(p.app, []);
    byApp.get(p.app).push(p);
  }
  for (const [app, pairs] of [...byApp].sort((x, y) => x[0].localeCompare(y[0]))) {
    const levels = {};
    for (const { key } of LEVELS) {
      const b = rateOf(pairs, key, "before");
      const a = rateOf(pairs, key, "after");
      const own = perApp ? (Object.hasOwn(perApp, app) && perApp[app] ? perApp[app][key] : null) : pooled[key];
      const ownCells = perApp ? (Object.hasOwn(appCells, app) && appCells[app] ? appCells[app][key] : undefined) : undefined;
      const v = verdictFor(b, a, own, min, ownCells);
      if (v.rule === "floor") result.floorUsed = true;
      if (v.rule === "test") result.testUsed = true;
      levels[key] = {
        before: b.rate,
        after: a.rate,
        change: b.rate === null || a.rate === null ? null : a.rate - b.rate,
        n: b.cells,
        verdict: v.verdict,
        rule: v.rule,
      };
    }
    result.apps[app] = levels;
    for (const p of pairs) {
      const was = value.named(p.before);
      const is = value.named(p.after);
      if (was === null || is === null || was === is) continue;
      const shipped = shipList ? shippedHits(p, is === true, shipList.ok) : [];
      result.flips.push({
        app,
        promptId: p.promptId,
        engine: p.engine,
        prompt: textOf(p.after),
        from: was,
        to: is,
        shipped,
        label: shipList && shipped.length === 0 ? NOISY_LABEL : null,
      });
    }
  }
  return result;
}

// ---- markdown ----

const pct = (v) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : `${Math.round(v * 100)}%`);
const pts = (v) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.round(Math.abs(v) * 100)} points`);

export function compareMarkdown(result) {
  const head = "## Since last run\n";
  if (!result || typeof result !== "object" || result.onlyOne) return `${head}\nOnly one run so far, so there is nothing to compare yet.\n`;
  const lines = [head];
  const cmp = result.comparable || { ok: false, reasons: [] };
  if (!cmp.ok) {
    lines.push("Nothing is comparable with the last run, so no change is reported.\n");
  }
  if (cmp.reasons && cmp.reasons.length) {
    lines.push("### What differs between the runs", "");
    for (const r of cmp.reasons) lines.push(`- ${cellText(r)}`);
    lines.push("");
  }
  if (cmp.ok) {
    const apps = Object.keys(result.apps || {});
    lines.push("### What moved", "");
    const how = [];
    if (result.floorUsed) how.push("Where there is a noise floor, a change counts as real only when it is larger than the gap seen between two earlier runs with nothing shipped (and at least 5 points).");
    if (result.testUsed) how.push("Where there is no noise floor yet, a change counts as real only when a statistical test agrees and it is at least 5 points.");
    if (how.length) lines.push(how.join(" "), "");
    for (const app of apps) {
      lines.push(`**${cellText(app)}**`, "", "| Level | Before | After | Change | Verdict |", "| --- | --- | --- | --- | --- |");
      for (const { key, label } of LEVELS) {
        const m = result.apps[app][key];
        lines.push(`| ${label} | ${pct(m.before)} | ${pct(m.after)} | ${pts(m.change)} | ${m.verdict} |`);
      }
      lines.push("");
    }
    if (!apps.length) lines.push("No question had a measured answer in both runs.", "");
    lines.push("### Questions that changed", "");
    if (!result.flips.length) lines.push("No question changed between named and not named.", "");
    else {
      for (const f of result.flips.slice(0, 20)) {
        const what = f.to ? "now names us" : "no longer names us";
        const why = f.shipped.length ? ` It ${f.to ? "cites" : "used to cite"} ${f.shipped.map((s) => cellText(s.what) || cellText(s.url)).join(", ")}, which we shipped.` : f.label ? ` ${f.label[0].toUpperCase()}${f.label.slice(1)}.` : "";
        lines.push(`- ${cellText(f.app)}, ${cellText(f.engine)}: "${cellText(f.prompt)}" ${what}.${why}`);
      }
      if (result.flips.length > 20) lines.push(`- And ${result.flips.length - 20} more.`);
      lines.push("");
    }
  }
  const ex = result.excluded || {};
  const left = (ex.errorsOrThin || 0) + (ex.branded || 0);
  if (left > 0) lines.push(`${left} answers left out: ${ex.errorsOrThin || 0} failed or too short, ${ex.branded || 0} branded questions.`, "");
  if (result.duplicates) lines.push(`${result.duplicates} repeated answer(s) for the same question and engine; only the latest of each was used.`, "");
  if (result.shippedMalformed) lines.push(`${result.shippedMalformed} shipped entries had no valid date, name or page list and were skipped.`, "");
  if (result.skipped) lines.push(`${result.skipped} row(s) had no app, question id or engine and were left out.`, "");
  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}
