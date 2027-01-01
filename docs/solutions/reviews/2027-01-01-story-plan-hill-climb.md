# story-plan hill climb (2027-01-01)

**Why story-plan.** Of the kit verbs, `story-plan` took the most review-fix rounds while it was built (7 `kit: story-plan review rN fixes` commits; next: page-snapshot 6, bg-fill 5). The persona kit had more rounds but is a server, not a command. No recorded run, lesson or REPEATS entry names a later story-plan failure, so the evidence is build-time churn only: moderate, not field failures.

**Metrics** (both in `scripts/bench/`, both print `METRIC` lines for `hill-climb sample --metric-file`):

| Benchmark | Dev | Held-out | Notes |
|---|---|---|---|
| `story-plan-escapes.mjs` (hostile pages run in Chromium) | 0 / 60 | 0 / 50 | also 0 with the CSP backstop stripped; the detector fires on 38/60 and 32/50 raw |
| `story-plan-fidelity.mjs` (frame 0 vs the original page, % pixels off) | 9.03 | 0.00 | one dev page (body gradient, short content) is 90% off; every other page is exact |
| same, pages without a doctype (`QUIRKS=1`) | 0.61 | 0.69 | emit always writes a doctype, so quirks-mode pages shift by the body-margin quirk |

`check` also never threw on 3,000 fast-check mutations of the template.

**Climb.** Baseline on the quirks corpus, then one try: keep quirks mode when the page has no doctype. Dev 0.614 → 0.614, discarded (the emitted page nests the body inside positioned frames, so the quirk does not apply either way). Nothing was kept; the verb is unchanged.

**Open, not fixed.** A body background *image* (gradient) that propagates to the canvas is sized to the root element's box in a browser (content height, so it tiles), while emit's propagation layer sizes it to the whole frame. Only short pages with an image on body show it. A fix needs the root box height at render time (the runtime script could set it), so it was left for a separate change.
