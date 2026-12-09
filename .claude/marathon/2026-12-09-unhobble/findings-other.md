# Findings: stream "other"

Prompt size (tokens = bytes/4, `scripts/prompt-size.js`, whole repo): all 159415 -> 144656, build path 115762 -> 109866, rituals left 152 -> 53 (the rest are other streams' commands and the w-ralph-batch "Re-verify after fix" option, which is real functionality).

## Changes

| File | Pattern removed | Why obsolete | Confidence |
|---|---|---|---|
| w-review, w-fix, w-debug, w-hotfix, w-security, w-perf, w-architect, w-multi-repo, w-suite-sync, w-compound, w-background-compound, w-autoresearch, w-end, w-ralph-*, w-bbs (src/plugins/dot-shortcuts.js) | "(MANDATORY - NEVER SKIP)", "(AUTO-PROCEED)", "BLOCKING GATE", "VIOLATION = restart workflow" boosters on headings and first-action blocks | Current models follow a plain step; the boosters only add tokens and anxiety. Heading text kept (minus boosters) because tests and bbs wiring key on "CHECKPOINT N" | high |
| same | REQUIRED OUTPUT boilerplate and Completion Checklists | The report is stated once as a "Report:" line; checklists repeated the steps | high |
| same | Verification-ritual checklists (re-run tests several times, "double-check") | Replaced by "run tests once, a green run is not repeated, stop after three rounds on the same failure" | high |
| w-review, w-bg-review (+ src/plugins/compound-engineering.js review workflow, src/utils/shortcuts.js, WORKFLOW-SHORTCUTS.md) | Fixed roster of specialist reviewer agents | One strong review pass; specialists optional, only for a fresh context or a safety angle. Security scan stays | high |
| w-bg-debug, w-bg-perf, w-bg-security, w-bg-tdd-swarm, w-bg-idea-tdd-swarm (installed files only, no source) | Long phase scripts with fixed agent rosters | Rewritten as goal, numbered steps, optional helpers with the token budget, tests once, commit, never push. Interview gate in idea-tdd-swarm kept | medium (no source file, edited directly) |
| w-perf | Fidelity and frame-capture blocks inline | Moved to src/lib/kit/playbooks/ui-perf.md (copied to .claude/helpers/kit/playbooks/) with a pointer line; test follows the pointer | high |
| src/templates/ralph/PROMPT_build.md, PROMPT_plan.md, AGENTS.md | "Critical Rules" shouting, Remember section, Commit Verification ritual | Plain Rules list is enough | high |
| src/utils/shortcuts.js, WORKFLOW-SHORTCUTS.md | Enforcement section and checkpoint tables | Replaced by "How the workflows run" and "Where it stops" | medium (may conflict with other streams) |
| w-hotreload, hr | none (already clean) | Newly generated: the md files were never installed. Source commits cbe346e (2026-12-04) and eed43c2 (2026-12-05) are newer than the installed state, so the source is the newer | high |
| tests: verification-checkpoint, sweep-foreign-and-logs-command, sweep-commits-command, w-bbs-command, autoresearch-workflow, bbs-ai-design-skills-reach, kit-change-blast-radius-walk, kit-fact-cached-graph-build-with-budget, reach/workflows-bugpatrol | Assertions pinning removed ritual lines or boosters in headings | Updated to the new headings and end anchors; no assertion about behaviour weakened | medium |

## Kept on purpose

- Kit script blocks (redact, scrub, push-gate, safe-git, replay-gate, lenses/impact/graph, claim checks, test-plan, render, reflect): script contracts.
- The owner push gate in w-end and the "never push unless --push (/bcp)" rule in /bc.
- w-ralph-batch batch-run go and the "Re-verify after fix" diagnostics option.
- w-bbs verdict human gate; w-bg-idea-tdd-swarm interview gate.
- Security scan (w-review) and the w-security review.
- /bc Model Policy, context measure, prune line, and the "NEVER abort" error-handling wording (a test pins it).
- CHECKPOINT headings (test and bbs step anchors), without boosters.
- Additive-only rule in w-suite-sync.
- w-persona-test, w-links, w-aeo, w-hotreload, bc/bcp aliases, src/templates/bc/, src/templates/projects/claude-projects.md (already plain; workflow rules intact).
