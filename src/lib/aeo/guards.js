// Gates that run before a number reaches a report: pure, no network, no fs.

/**
 * Whether a logged answer is a real measurement. A row with an error is a failure, and a very
 * short answer ("I can't browse right now") says nothing about whether we are named.
 * A short answer is still a result when it names someone or cites a domain: the caller says so with `hasSignal`
 * (it has the cleaned-text matches). A legacy row with no `answer` field at all cannot be proven thin, so it is trusted unless it has an error.
 */
export function notMeasuredReason(row, { minChars = 80, hasSignal = false } = {}) {
  if (!row || typeof row !== "object") return "error";
  if (row.error) return "error";
  if (row.answer === undefined || row.answer === null) return null;
  if (typeof row.answer !== "string") return "thin";
  return row.answer.trim().length < minChars && !hasSignal ? "thin" : null;
}

export function isMeasured(row, opts = {}) {
  return notMeasuredReason(row, opts) === null;
}

/** Uses the row's own `measured` flag when it has one (an error always wins), else judges it on the fly. */
export function rowMeasured(row) {
  if (!row || typeof row !== "object" || row.error) return false;
  if (typeof row.measured === "boolean") return row.measured;
  // Legacy rows carry what the old tracker matched: any name or citation is a signal.
  const hasSignal = Boolean(row.named || row.cited || (row.competitors || []).length || (row.domains || []).length);
  return isMeasured(row, { hasSignal });
}

export const RANK_DEFAULTS = { minAnswers: 10, minCiting: 3, minShare: 0.05, minEngines: 2 };

/** The defaults, with only finite numeric overrides: a missing, NaN, negative or non-number option (or a share above 1) keeps its default. */
export function rankOptions(opts) {
  const o = { ...RANK_DEFAULTS };
  if (opts && typeof opts === "object") for (const k of Object.keys(RANK_DEFAULTS)) if (Number.isFinite(opts[k]) && opts[k] >= 0 && (k !== "minShare" || opts[k] <= 1)) o[k] = opts[k];
  return o;
}

/** Items {name, answers, share, engines} that clear the citing, share and engine minimums. */
export function rankable(items, opts = {}) {
  const o = rankOptions(opts);
  return (items || []).filter(
    (i) => i && i.answers >= o.minCiting && i.share + 1e-12 >= o.minShare && i.engines >= o.minEngines,
  );
}

function countItems(measured, field) {
  const byKey = new Map();
  for (const row of measured) {
    const seen = new Set();
    for (const raw of Array.isArray(row[field]) ? row[field] : []) {
      const key = String(raw).toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (!byKey.has(key)) byKey.set(key, { name: String(raw), answers: 0, engines: new Set() });
      const e = byKey.get(key);
      e.answers++;
      e.engines.add(row.engine);
    }
  }
  const total = measured.length;
  return [...byKey.values()]
    .map((e) => ({ name: e.name, answers: e.answers, share: total ? e.answers / total : 0, engines: e.engines.size }))
    .sort((a, b) => b.answers - a.answers || a.name.localeCompare(b.name));
}

const forApp = (rows, app) => {
  const slug = app && typeof app === "object" ? app.slug : app;
  return (rows || []).filter((r) => r && (slug == null || String(r.app) === String(slug)));
};

/** Raw counts for one app across engines, with no threshold: label it "raw counts, not a ranking". */
export function rawCounts(rows, app) {
  const measured = forApp(rows, app).filter(rowMeasured);
  return { competitors: countItems(measured, "competitors"), domains: countItems(measured, "domains"), measured: measured.length };
}

/** Competitors and cited domains worth headlining for one app: enough measured answers and enough behind each item. */
export function headlines(rows, app, opts = {}) {
  const o = rankOptions(opts);
  const raw = rawCounts(rows, app);
  const tooFew = raw.measured < o.minAnswers;
  return {
    competitors: tooFew ? [] : rankable(raw.competitors, o),
    domains: tooFew ? [] : rankable(raw.domains, o),
    tooFew,
    measured: raw.measured,
    minAnswers: o.minAnswers,
  };
}

// Complementary error function (Numerical Recipes erfc, fractional error below 1.2e-7 everywhere).
function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const coeffs = [0.17087277, -0.82215223, 1.48851587, -1.13520398, 0.27886807, -0.18628806, 0.09678418, 0.37409196, 1.00002368];
  let poly = 0;
  for (const c of coeffs) poly = poly * t + c;
  const r = t * Math.exp(-z * z - 1.26551223 + t * poly);
  return x >= 0 ? r : 2 - r;
}

/** Two-sided z-test (pooled) for two rates x1/n1 and x2/n2. p is null when the test cannot be run. */
export function twoProportionTest(x1, n1, x2, n2) {
  const ok = [x1, n1, x2, n2].every((v) => Number.isFinite(v) && v >= 0) && x1 <= n1 && x2 <= n2;
  if (!ok || n1 === 0 || n2 === 0) return { diff: ok && n1 && n2 ? x1 / n1 - x2 / n2 : null, z: null, p: null };
  const p1 = x1 / n1;
  const p2 = x2 / n2;
  const pooled = (x1 + x2) / (n1 + n2);
  if (pooled === 0 || pooled === 1) return { diff: p1 - p2, z: null, p: null };
  const z = (p1 - p2) / Math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2));
  return { diff: p1 - p2, z, p: Math.min(1, erfc(Math.abs(z) / Math.SQRT2)) };
}
