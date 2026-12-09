# Findings — stream "marathon" (/w-marathon, /w-marathon-times, /w-bug-hunt, /mt, /mtt, /bh)

Saved by the lead from the builder's report (the builder could not write report files).

| Command | Before tokens (rituals) | After |
|---|---|---|
| w-marathon | 29,971 (4) | 14,963 (0) |
| w-marathon-times | 3,685 (4) | 3,682 (0) |
| w-bug-hunt | 4,451 (4) | 4,443 (0) |
| mt / mtt / bh | 102 / 108 / 110 (1 each) | 83 / 90 / 91 (0) |

New on-demand files: kit/playbooks/ui-marathon.md (~14K tokens, UI streams only),
kit/playbooks/review-calibration.md (~550 tokens, only when calibration is wanted).

## Changes
| File | Pattern | Why it is obsolete | Confidence |
|---|---|---|---|
| w-marathon, w-marathon-times, w-bug-hunt | MANDATORY FIRST ACTION / VIOLATION = restart block | Booster plus forced step; one plain task-list line remains | high |
| same | "Workflow INCOMPLETE" + "TaskCreate used" checklist box | Booster; pinned the ritual, not an outcome | high |
| same | REQUIRED OUTPUT / AUTO-PROCEED lines | No script parses them | high |
| same | "(MANDATORY — per stream)", all-caps NEVER | Booster volume; rules kept as plain sentences | high |
| mt, mtt, bh | alias text naming MANDATORY-FIRST-ACTION | Pointed at the removed ritual | high |
| w-marathon Rules; rules.md | "A separate fresh-context reviewer checks every fix" | Reviewer per step; fix tests, the suite and the next review check it | high |
| w-marathon 4.5; finish-line.example.json; cli.js init | Two clean reviews in a row | One completion review per stream; second round only after an over round (passes_in_a_row 2→1) | high |
| w-marathon 4.5 | Round-1 angle was the narrow UI angle | Widened by a brief line; lead then fixed the angle list in reviewer.js so round 1 reviews the whole change | high |
| w-marathon Model Policy | Builder org chart | Helpers optional with when one pays; cli.js route kept for spawned helpers | high |
| w-marathon CHECKPOINT 1 | Fixed nine-question interview | What the kickoff must settle; a run started from an owner's go fills it and lists assumptions | high |
| /mt, /mtt, /bh USER GATE | Always ask "Nothing, go?" | Skipped when the owner's go already covered the kickoff (printed with assumptions) — flagged for Dani | medium |
| w-marathon CHECKPOINT 0 | Search checkpoint with haiku sweep | One optional line | high |
| w-marathon UI parts | 15 UI kit blocks (~14K tokens) on every run | Moved to ui-marathon.md; pointers say image gate, slop audit and fidelity block | high |
| ui-marathon.md | 17 copies of the kit preamble | Said once at the top | high |
| w-marathon 4.5a | Calibration procedure inline | Moved to review-calibration.md | high |
| w-marathon 4.7 | Always a sonnet fixer | Lead may fix small findings itself | high |
| w-marathon-times | Helpers saw only a token budget | Briefs state deadline, minutes left, wrap-up time and token budget | high |
| w-bug-hunt 4.3 | One opus verifier per claimed bug | One check per round over the batch; the failing repro test via replay-gate stays the proof | high |
| w-bug-hunt | Fixed hunter roster | Angles are a menu; the lead may hunt alone | high |

## Kept on purpose
- Every cli.js verb, flag and exit-code contract (budget, shared-budget, deadline, gate, record,
  review-brief, review-writeup, seen-twice/promote, route, model-stats, wake, resume, status, finish, repair).
- Fragile blocks verbatim: the 4.2 scrub-pattern copy, the streams.json base reader, lenses/impact,
  receipts, the 4.8 scrub, the CHECKPOINT 6 receipt + push-gate check, the doctor.
- Owner gates: no push/merge without the go; /bc → receipt → push-gate → /bcp order; doctor blocks
  the arm; waitingOnHuman never retried; image gate blocks; remote snapshot consent never assumed;
  the /bh Workflow opt-in budget.
- The 4.7 fix checks (test-plan, threshold-route, replay-gate): script gates, kept; threshold-route
  partly re-checks what the green run shows — flagged for the owner.
- Cluster/triage of reviewer rows; the 4.3a integration stream; ⛔ CHECKPOINT headings (test anchors);
  routing table, ladder, budget defaults, wake-up.
