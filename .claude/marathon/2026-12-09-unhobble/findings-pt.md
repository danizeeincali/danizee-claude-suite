# Findings — stream pt (2026-12-09-unhobble)

Commands: /w-plan-tdd-swarm, /pt, /w-tdd-swarm, /w-swarm, /w-agent-tdd-swarm, /w-agent-interview-swarm.
Source: `src/plugins/dot-shortcuts.js`; installed copies regenerated with `node scripts/sync-commands.js`.

## Size (scripts/prompt-size.js, tokens = bytes / 4)

| Command | Before | After | Rituals before → after |
|---|---|---|---|
| w-plan-tdd-swarm | 28,520 | 9,690 | 10 → 0 |
| w-swarm | 4,232 | 3,316 | 8 → 0 |
| w-agent-tdd-swarm | 3,986 | 3,545 | 6 → 0 |
| w-tdd-swarm | 3,774 | 2,807 | 8 → 0 |
| w-agent-interview-swarm | 1,109 | 715 | 4 → 0 |
| pt | 93 | 72 | 1 → 0 |
| **Total** | **41,714** | **20,145** | **37 → 0** |

The UI kit blocks moved out of /w-plan-tdd-swarm are ~17,500 tokens in `src/lib/kit/playbooks/ui-pt.md`; they load
only when a /pt run is UI, landing page, dashboard or animation work.

## Changes

| File | Pattern | Why it is obsolete | Confidence |
|---|---|---|---|
| w-plan-tdd-swarm, w-tdd-swarm, w-swarm, w-agent-tdd-swarm, w-agent-interview-swarm | "⚠️ MANDATORY FIRST ACTION: TaskCreate/TodoWrite NOW … VIOLATION = restart workflow" | Booster plus task-list steering the model does unprompted (~11% cost, no gain). One line instead: keep a task list on a long run so the owner can follow it. | high |
| same | "## Rules" with NEVER / VIOLATION lines | Boosters. The real rules (tests fail before Build, interview first, compound closes the run, PR only when the push gate allows) kept as plain sentences with their reasons. | high |
| w-plan-tdd-swarm | Headings "(MANDATORY - NEVER SKIP)", "(BLOCKING GATE)" | Shouting. The Tests checkpoint says in one line what blocks (Build, until every new test runs and fails) and why. | high |
| w-plan-tdd-swarm | The UI / landing / animation kit blocks (live snapshot, design brief, slop triage, motion plan, direction, visual direction, landing sections, sacred background, design tokens, story authoring, fidelity expectation and score, frame capture, design kit while building, redline passes, image effects, image gate, story renderer, design review, slop audit, do-not list) | Loaded on every /pt run though they apply only to UI work. Moved unchanged into `src/lib/kit/playbooks/ui-pt.md` (sections Search, Interview, Plan, Spec, Tests, Build, Review), one pointer line per checkpoint. The Build pointer says the image generation gate stays blocking (owner's yes/no first, no image call before `image-gate check` exits 0, queued under /w-marathon). | high |
| w-plan-tdd-swarm | Build "Parallel execution" (RuFlo coder/tester/reviewer) | Mandatory-team pattern (~55% cost). Now the lead builds small or coupled work; builders only for independent parts with failing tests ready, each in a worktree; model routing (sonnet scoped, opus hard, escalation ladder) kept. | high |
| w-plan-tdd-swarm | Review framed per phase, adversarial verification by default | Review once on the finished change: one fresh opus reviewer for a large or risky change, inline for a small one, a second round only after high findings were fixed. A workflow fan-out for a huge surface stays behind the HIL gate. | high |
| w-plan-tdd-swarm, w-tdd-swarm, w-swarm, w-agent-tdd-swarm | "VERIFICATION CHECKPOINT — Cross-Method Validation" (files exist, re-run, git diff matches plan, build compiles, no regressions) plus its REQUIRED OUTPUT form | Verification ritual re-checking what tests and git show (~23% cost). Kept what a program decides: one full test run by the lead (not a helper's report), the build command, and in /pt the claim router and the replay gate (verbatim). Retry/escalate kept as one line. | high |
| w-plan-tdd-swarm | Dynamic Workflows section (6 patterns, best practices, mistakes list, guardrail box) | A tutorial the model mostly knows. Shortened to when it pays (laziness, self-preference, drift; never for a five-minute task), the `opts.model` / budget / worker-verifier / parallel-vs-pipeline facts, the dev-only and untrusted-input rules, and the owner's HIL gate before any workflow spend (kept with its four items). | medium |
| w-plan-tdd-swarm | Model Policy prose | Trimmed; table, escalation ladder and "explicit model on every spawn" kept. Added: a helper's brief carries its token budget (and the deadline and time left on a timed run). | high |
| w-plan-tdd-swarm, w-tdd-swarm, w-swarm | Three copies of the agent-browser check per command | One line: screenshot before, snapshot and compare after, playwright install prompt. | high |
| w-plan-tdd-swarm, w-agent-interview-swarm | Interview category lists and rules | Turned into the goal (a spec the owner would sign) and the ground to cover in one paragraph; one question at a time, verbatim quotes, "What did I forget to ask about?", the printed spec and the approval gate kept. | medium |
| w-plan-tdd-swarm, w-tdd-swarm, w-agent-*, w-swarm | REQUIRED OUTPUT blanks | Boilerplate no script parses. Kept in /w-agent-tdd-swarm Phase 7 (the parent agent and tests read the push line) and in w-swarm's Pi Brain block (pinned equal to w-fix's). | high |
| w-plan-tdd-swarm, w-tdd-swarm, w-swarm | Completion checklists repeating every phase | A short "Done when" (/pt), or only the lines tests pin (w-swarm). | medium |
| w-plan-tdd-swarm, w-tdd-swarm, w-agent-* | Pi Brain checkpoint with REQUIRED OUTPUT | One optional curl line (URL-encoded `-G` form). | high |
| w-plan-tdd-swarm, w-tdd-swarm, w-swarm | Autoresearch candidate check | Formula and entry format kept (author knowledge); the "agent reflection" filler dropped. | medium |
| w-swarm | Decomposition table with coder/tester/reviewer roles, topology and strategy choice | Fixed roster. Now: when a swarm pays (independent parts, a clear done test), the agent count comes from the independent parts, coupled parts stay with the lead; the owner's spawn gate kept, with a "build it without a swarm" option. | high |
| w-swarm, w-tdd-swarm | Search USER GATE on every run | Asked only when a past solution already covers the task. | medium |
| w-agent-tdd-swarm | "ALWAYS create a PR…" | Booster word only; the not-pushed contract kept word for word. | high |
| pt (alias) | "MANDATORY-FIRST-ACTION steps … TaskCreate first action" | Reworded plainly: run none of the skill's steps first. | high |

## Tests changed (ritual wording or location only; no boundary assertion weakened)

- `test/bbs-ai-design-skills-reach.test.js`, `test/bbs-unslop-reach.test.js`: `step()` follows a /pt checkpoint's
  pointer ("the <Section> section of `.claude/helpers/kit/playbooks/ui-pt.md`") into the playbook and runs the step
  from there, so the reach is still proven (command → pointer → playbook → the verb runs). "Without the kit" reads the
  playbook for /pt. Only the plan/pt lines were edited; the marathon rows are untouched.
- `test/reach/workflows-bugpatrol.test.js`: /pt's verification and compound headings (`PT_VER`, `PT_COMPOUND`).
- `test/sweep-foreign-and-logs-command.test.js`: w-swarm anchors (no REQUIRED OUTPUT / RETRY LOGIC); the verbatim
  callers and lenses checks use real anchors now (the old lenses slice would have passed trivially once its anchor
  was gone).
- `test/sweep-commits-command.test.js`: the PR rule regex no longer pins "ALWAYS".
- `.claude/bbs/runs/2026-10-30-unslop/reach-tests.md`: interview heading, and a note on the playbook.

## Kept on purpose

- Every kit block with its exit codes, verbatim: callers, lessons list, test plan, Code Analysis (lenses, graph,
  impact), cluster / noise-ledger / triage, claim router and replay gate (fails closed), scrub and receipt, push-gate
  check, reflection. Script contracts; tests pin their wording.
- The interview (one question at a time, verbatim quotes, the closing question), the printed spec and the Plan gate:
  the owner values a refined spec, and /w-marathon 4.3 skips straight to /pt's Plan gate.
- Tests-first as the protocol's one blocking rule; property-based testing guidance (fast-check), shortened.
- The image generation gate: unchanged in the playbook and named blocking at its pointer.
- The HIL gate before any Dynamic Workflow, the dev-only guardrail and the untrusted-input quarantine.
- The model routing table and escalation ladder (author knowledge, test-pinned).
- w-swarm's redacted Pi Brain block and its checklist lines (secrets contract; pinned equal to w-fix's block).
- /w-agent-tdd-swarm Phase 7 (scrub before commit, receipt, push gate, not-pushed reporting) word for word; one
  "AUTO-PROCEED" mention because terminal-agents.test.js pins it.
- `⛔` in headings: the suite-wide heading convention that tests address, not a booster sentence.
- "all 12 phases" in /pt's task-list line: the description copies in `src/utils/shortcuts.js` and
  `WORKFLOW-SHORTCUTS.md` are pinned to the same number.

## Unsure / for the lead

- /w-marathon says "/pt's Build checkpoint (CHECKPOINT 5)" renders the story video; the renderer now lives in the
  playbook's Build section, which the CHECKPOINT 5 pointer names. Still true, but the mt stream may want to point at
  the playbook directly.
- If the fix stream trims w-fix's Pi Brain CHECKPOINT 0.5, `sweep-foreign-and-logs` requires w-swarm's block to match
  it (noun swapped): the two change together.
- `node scripts/sync-commands.js` also writes `hr.md` and `w-hotreload.md`, which were never installed in this repo
  (drift from before this run); I removed them each time so this stream adds no files outside its commands.

## Test run

`npm test` (this worktree, no node_modules installed): 4680 tests, 4625 pass, 20 fail, 15 cancelled. A clean clone of
the branch's base commit in the same environment: 4627 pass, 18 fail, 15 cancelled. The same failures in both (missing
`fast-check` / `better-sqlite3`: marathon-*, persona-*, db, notes, PM installer, state-lock, bbs helpers line). The
two extra in this run were timing tests in `kit-sacred-background-preservation` and `kit-unslop-live-page-snapshot`
while both suites ran at once; both files pass alone (51/51, 103/103). Every test file this stream touched passes.
