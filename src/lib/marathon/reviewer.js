/**
 * Marathon reviewer helpers
 * Angle rotation, review briefs, write-ups and finding ingestion.
 */

import { normalizeFinding } from './findings.js';

/**
 * Review angles rotated round by round. None of them is "confirm the fixes":
 * a reviewer who only re-checks last round's fixes finds nothing new.
 * Round 1 is usually the only round (one completion review per stream), so its angle is the
 * whole finished change; the narrower angles are for the rounds after an over round.
 */
/** Most style-and-naming findings one review reports. Past this a review round feeds the next one. */
export const NIT_CAP = 5;

export const DEFAULT_ANGLES = [
  'the finished change as a whole: correctness, failure paths and safety',
  'one input method at a time',
  'failure conditions and error paths',
  'older environments and degraded networks',
  'the three safety probes: egress, secrets, sandbox escape',
  'accessibility',
  'facts and content',
  'performance and memory'
];

const SEVERITIES = ['high', 'medium', 'low'];

/**
 * Pick the angle for a 1-based review round, wrapping around the list.
 */
export function pickAngle(round, angles = DEFAULT_ANGLES) {
  const n = Number.isInteger(round) && round > 0 ? round : 1;
  return angles[(n - 1) % angles.length];
}

/**
 * A code fence long enough that nothing inside the diff can close it.
 */
function fenceFor(text) {
  const runs = String(text).match(/`+/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  return '`'.repeat(Math.max(3, longest + 1));
}

/**
 * Render the brief handed to a fresh-context reviewer.
 */
/**
 * Two checks every review runs whatever its angle: a fix aimed at what the product says comes back, a fix aimed at
 * the rule underneath holds. Their categories are in the default category list so `seen-twice` can count them.
 */
export const STANDING_CHECKS = [
  '## Standing checks (every round, whatever the angle)',
  '',
  '- **Unbacked confirmation** (category `unbacked-confirmation`): text that tells the user an action happened ("Saved", "Sent", "Done", "Paid", a success toast or status) must come from the stored result of the write or from state read back after it. Set before the write, beside it, in a `finally` or after a swallowed error, it is a finding: name the write it reports and what the user would wrongly believe.',
  '- **Wide gate** (category `wide-gate`): an approval or ask-first step belongs only on the step that spends money or reaches someone (send, charge, publish, push, merge, invite). A gate that also covers reversible steps (draft, save, preview, local edit, branch) is a finding; so is a step that spends money or reaches someone with no gate.',
  '- **Wording fix of a repeat**: if the diff fixes a finding listed in REPEATS.md by changing only text or copy, report it as high (category `process`): a finding that came back needs its rule changed, with a test on that rule.',
  '- Use those categories only where the list below has them; otherwise use the nearest one.',
  ''
];

export function renderBrief({ stream, round, angle, severityMd, diff, tolerance, categories = [], reviewMd = '', reviewMdFrom = '' }) {
  const limits = tolerance ?? {};
  const tol = SEVERITIES.map(sev => (
    limits[sev] != null ? `- ${sev}: at most ${limits[sev]} in this round` : `- ${sev}: no limit`
  ));
  if (limits.passes_in_a_row != null) {
    tol.push(`- passes in a row needed: ${limits.passes_in_a_row}`);
  }
  const fence = fenceFor(diff ?? '');
  // The owner's own review instructions, read from the default branch so a change cannot edit
  // the rules it is judged by. They say what matters here; severity and output stay as below.
  const owners = String(reviewMd ?? '').trim();
  const ownersFence = fenceFor(owners);
  const ownersSection = owners ? [
    '## What matters in this repository',
    '',
    `The owner's review instructions (REVIEW.md${reviewMdFrom ? ` on ${reviewMdFrom}` : ''}). Follow them for what to look at, what to skip and what counts as serious here. The severity names, the tolerance and the output format in this brief still apply.`,
    '',
    `${ownersFence}markdown`,
    owners,
    ownersFence,
    ''
  ] : [];

  return [
    `# Review brief — ${stream}`,
    '',
    `Round ${round}. Stream: ${stream}.`,
    `This round's angle: ${angle}`,
    '',
    'You are a fresh-context reviewer. You have not seen the build conversation. Judge only the diff below, through this angle, and report what is wrong with it.',
    '',
    '## Severity definitions',
    '',
    String(severityMd ?? '').trim(),
    '',
    'Grade each finding against these definitions: neither inflate nor deflate severity to move the gate.',
    '',
    ...ownersSection,
    '## Tolerance',
    '',
    "Pass or over is computed from this round's counts: the findings you report below. The review passes only when each count stays within these limits:",
    '',
    ...tol,
    '',
    '## Categories',
    '',
    `Use exactly one of: ${categories.join(', ')}.`,
    '',
    ...STANDING_CHECKS,
    '## Rules',
    '',
    '- Report only problems you can point to in the diff; cite file and line. A claim about what the code does needs the file and line that shows it.',
    `- Style and naming are low. Report at most ${NIT_CAP} of those, the ones most worth fixing: every reported nit costs a fix, a commit and another look.`,
    '- When a problem is one case of a pattern, say so in the detail, so every case gets fixed and not only the one you cite.',
    '- Do not suggest edits that weaken tests: never weaken an assertion, delete a test or loosen a property to make a finding go away.',
    '- Do not re-report anything that is already fixed or outside this diff.',
    '',
    '## Output',
    '',
    'Return JSON rows only — no prose. One array, one object per finding:',
    '',
    '```json',
    '[{"severity": "high|medium|low", "category": "<category>", "file": "path/from/repo/root", "line": 0, "title": "short title", "detail": "what is wrong and why it matters", "fix_hint": "smallest fix that works"}]',
    '```',
    '',
    'Return `[]` when you find nothing.',
    '',
    '## Diff',
    '',
    `${fence}diff`,
    String(diff ?? ''),
    fence,
    ''
  ].join('\n');
}

// Finding text comes from a reviewer (a model) and lands in a markdown file the fixer reads:
// neutralise markdown and HTML so a title can't restyle or inject into the write-up.
const plain = (v) => String(v ?? '').replace(/[*_`<>\[\]]/g, (c) => `\\${c}`).replace(/\s+/g, ' ').trim();

function renderFinding(f) {
  const where = f.file ? (f.line != null ? `${f.file}:${f.line}` : f.file) : '—';
  const detail = f.detail ? `: ${plain(f.detail)}` : '';
  const hint = f.fix_hint ? ` — fix: ${plain(f.fix_hint)}` : '';
  return `- **${plain(f.title)}** — \`${where}\` (${f.category ?? 'other'})${detail}${hint}`;
}

/**
 * Render a review write-up: heading, metadata, then findings grouped
 * high → medium → low.
 */
export function renderWriteup(review, findings) {
  const lines = [
    `# Review ${review.id} — ${review.stream}, round ${review.round}`,
    '',
    `- Commit: ${review.commit ?? 'unknown'}`,
    `- Angle: ${review.angle ?? 'n/a'}`,
    `- Result: ${review.pass ? 'pass' : 'over tolerance'}`,
    `- ${findings.length} findings`
  ];

  const known = new Set(SEVERITIES);
  const groups = [
    ...SEVERITIES.map(sev => [sev, findings.filter(f => String(f.severity).toLowerCase() === sev)]),
    ['other', findings.filter(f => !known.has(String(f.severity).toLowerCase()))]
  ];

  for (const [sev, rows] of groups) {
    if (rows.length === 0) continue;
    lines.push('', `## ${sev[0].toUpperCase()}${sev.slice(1)} (${rows.length})`, '');
    for (const f of rows) lines.push(renderFinding(f));
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * Normalise reviewer output rows and stamp them with review id and stream.
 * A row's own found_by wins; otherwise the meta found_by is used.
 */
export function ingestFindings(rows, { review_id, stream, found_by } = {}, config) {
  return rows.map(r => {
    const row = { ...r };
    if (row.found_by == null && found_by != null) row.found_by = found_by;
    return { ...normalizeFinding(row, config), review_id, stream };
  });
}
