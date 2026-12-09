# Review brief — pt

Round 1. Stream: pt.
This round's angle: one input method at a time

You are a fresh-context reviewer. You have not seen the build conversation. Judge only the diff below, through this angle, and report what is wrong with it.

## Severity definitions

# Severity definitions

Grade every finding with exactly one of these. Neither inflate nor deflate: a finding that
does not meet the bar for `high` is `medium`, and one that does not meet `medium` is `low`.
Without definitions every finding reads as serious, and the gate loops forever.

## high

The change is wrong or unsafe in a way a user or operator will hit:

- data loss, data corruption, or a wrong result on a normal input
- a security boundary crossed: secrets exposed, egress to an unexpected host, a sandbox
  escape, an injection, an auth or permission check missing
- a crash, hang or unrecoverable state on a realistic path
- a weakened or deleted assertion that hides any of the above
- a claimed finish-line check that is not actually enforced

## medium

The change works on the happy path but is wrong somewhere real:

- an error path, edge case or concurrency case handled incorrectly
- a regression in behaviour that existing users rely on
- an accessibility failure that blocks a task (focus trap, unlabeled control, no keyboard path)
- a measurable performance problem on expected data sizes
- a fact or copy error that misleads the reader
- a missing test for a behaviour the spec names

## low

Worth fixing, does not change what the code does for anyone:

- naming, comments, dead code, duplicated logic, style
- a log message or error text that could be clearer
- a test that passes but asserts less than it could
- documentation drift that does not mislead

## Not a finding

- A matter of taste with no spec or rule behind it.
- Anything already covered by a promotion (a test, scan, fixture or rule) — check
  `store/promotions.jsonl` before reporting it again.

Grade each finding against these definitions: neither inflate nor deflate severity to move the gate.

## Tolerance

Pass or over is computed from this round's counts: the findings you report below. The review passes only when each count stays within these limits:

- high: at most 0 in this round
- medium: at most 2 in this round
- low: at most 5 in this round
- passes in a row needed: 1

## Categories

Use exactly one of: correctness, security, accessibility, performance, facts, test-quality, process, docs, other.

## Rules

- Report only problems you can point to in the diff; cite file and line.
- Do not suggest edits that weaken tests: never weaken an assertion, delete a test or loosen a property to make a finding go away.
- Do not re-report anything that is already fixed or outside this diff.

## Output

Return JSON rows only — no prose. One array, one object per finding:

```json
[{"severity": "high|medium|low", "category": "<category>", "file": "path/from/repo/root", "line": 0, "title": "short title", "detail": "what is wrong and why it matters", "fix_hint": "smallest fix that works"}]
```

Return `[]` when you find nothing.

## Diff

````diff
 .claude/bbs/runs/2026-10-30-unslop/reach-tests.md  |    7 +-
 .claude/commands/.shortcuts/pt.md                  |    2 +-
 .../commands/.shortcuts/w-agent-interview-swarm.md |  125 +-
 .claude/commands/.shortcuts/w-agent-tdd-swarm.md   |  163 +--
 .claude/commands/.shortcuts/w-plan-tdd-swarm.md    |  711 +---------
 .claude/commands/.shortcuts/w-swarm.md             |  213 +--
 .claude/commands/.shortcuts/w-tdd-swarm.md         |  224 +--
 .claude/helpers/kit/playbooks/ui-pt.md             |  373 +++++
 .../marathon/2026-12-09-unhobble/brief-common.md   |   89 ++
 .../marathon/2026-12-09-unhobble/findings-pt.md    |   92 ++
 .claude/marathon/2026-12-09-unhobble/status.md     |    8 +-
 .claude/marathon/2026-12-09-unhobble/streams.json  |   18 +-
 src/lib/kit/playbooks/ui-pt.md                     |  373 +++++
 src/plugins/dot-shortcuts.js                       | 1456 +++-----------------
 test/bbs-ai-design-skills-reach.test.js            |   23 +-
 test/bbs-unslop-reach.test.js                      |   24 +-
 test/reach/workflows-bugpatrol.test.js             |   21 +-
 test/sweep-commits-command.test.js                 |    2 +-
 test/sweep-foreign-and-logs-command.test.js        |   11 +-
 19 files changed, 1331 insertions(+), 2604 deletions(-)


[diff truncated: 362,639 chars omitted — the --stat list above is complete; read the files directly]

diff --git a/.claude/bbs/runs/2026-10-30-unslop/reach-tests.md b/.claude/bbs/runs/2026-10-30-unslop/reach-tests.md
index e2b114f..599d803 100644
--- a/.claude/bbs/runs/2026-10-30-unslop/reach-tests.md
+++ b/.claude/bbs/runs/2026-10-30-unslop/reach-tests.md
@@ -7,6 +7,11 @@ blocking/advisory mode.
 
 Run them all: `node --test test/bbs-unslop-reach.test.js`
 
+Since run 2026-12-09-unhobble the /w-plan-tdd-swarm steps live in `.claude/helpers/kit/playbooks/ui-pt.md` (installed from
+`src/lib/kit/playbooks/ui-pt.md`), so they load only for UI work. Each /w-plan-tdd-swarm row still names the command's
+checkpoint: the test checks that checkpoint points to "the <Section> section of" the playbook and runs the step from that
+section.
+
 **Why this file exists:** `node .claude/helpers/bbs/cli.js integrate --reach` refuses workflow surfaces. It matches
 `--reach` only against code targets, so for example
 `--reach "workflow:.claude/commands/.shortcuts/w-marathon.md=test/bbs-unslop-reach.test.js::node --test test/bbs-unslop-reach.test.js"`
@@ -20,7 +25,7 @@ targets. The bbs CLI was left unchanged. This file is where the proving test for
 | unslop slop audit | /w-marathon · ⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met | blocking | unslop slop audit › w-marathon › ⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met (blocking) |
 | unslop direction brief | /w-plan-tdd-swarm · ⛔ CHECKPOINT 2: Plan | advisory | unslop direction brief › w-plan-tdd-swarm › ⛔ CHECKPOINT 2: Plan (advisory) |
 | unslop direction brief | /w-marathon · ⛔ CHECKPOINT 1: Interview (HIL — once) | advisory | unslop direction brief › w-marathon › ⛔ CHECKPOINT 1: Interview (HIL — once) (advisory) |
-| unslop triage and refine-only gate | /w-plan-tdd-swarm · ⛔ CHECKPOINT 1: Interview (MANDATORY - NEVER SKIP) | advisory | unslop triage and refine-only gate › w-plan-tdd-swarm › ⛔ CHECKPOINT 1: Interview (MANDATORY - NEVER SKIP) (advisory) |
+| unslop triage and refine-only gate | /w-plan-tdd-swarm · ⛔ CHECKPOINT 1: Interview | advisory | unslop triage and refine-only gate › w-plan-tdd-swarm › ⛔ CHECKPOINT 1: Interview (advisory) |
 | unslop triage and refine-only gate | /w-marathon · ⛔ CHECKPOINT 2: Kickoff (HIL — the last question) | advisory | unslop triage and refine-only gate › w-marathon › ⛔ CHECKPOINT 2: Kickoff (HIL — the last question) (advisory) |
 | unslop ordered redline passes | /w-plan-tdd-swarm · ⛔ CHECKPOINT 5: Build | advisory | unslop ordered redline passes › w-plan-tdd-swarm › ⛔ CHECKPOINT 5: Build (advisory) |
 | unslop ordered redline passes | /w-marathon · ⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met | advisory | unslop ordered redline passes › w-marathon › ⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met (advisory) |
diff --git a/.claude/commands/.shortcuts/pt.md b/.claude/commands/.shortcuts/pt.md
index cba93e2..e13f538 100644
--- a/.claude/commands/.shortcuts/pt.md
+++ b/.claude/commands/.shortcuts/pt.md
@@ -1,3 +1,3 @@
 # /pt — alias for /w-plan-tdd-swarm
 
-Mobile-friendly shortcut. Invoke the `.shortcuts:w-plan-tdd-swarm` skill via the Skill tool, passing the user's arguments verbatim as the `args` field. Do not pre-execute any of that skill's MANDATORY-FIRST-ACTION steps yourself — let the parent skill run its full protocol from scratch (including the TaskCreate first action).
+Mobile-friendly shortcut. Invoke the `.shortcuts:w-plan-tdd-swarm` skill via the Skill tool, passing the user's arguments verbatim as the `args` field. Run none of that skill's steps yourself first: let it start its own protocol from the beginning.
diff --git a/.claude/commands/.shortcuts/w-agent-interview-swarm.md b/.claude/commands/.shortcuts/w-agent-interview-swarm.md
index bbcf651..e407e9a 100644
--- a/.claude/commands/.shortcuts/w-agent-interview-swarm.md
+++ b/.claude/commands/.shortcuts/w-agent-interview-swarm.md
@@ -10,111 +10,34 @@ Interview then Spawn Autonomous Agent. Interactive interview refines the idea, t
 /w-agent-interview-swarm I want some kind of notification system
 ```
 
----
-
-## ⚠️ MANDATORY FIRST ACTION
-
-Use TodoWrite NOW to create todos for ALL phases:
-1. Search for past solutions
-2. Interview to refine idea
-3. Save refined spec to .claude/plans/
-4. Spawn terminal agent with spec
-
-⚠️ VIOLATION: Any action before TodoWrite = restart workflow
-
----
-
-## Rules
-
-- Interview phase HAS user gates (needs human input)
-- After interview completes, ALL remaining work is autonomous
-- The spawned agent runs /w-agent-tdd-swarm (gateless)
-- The spawned agent creates the PR automatically
+The interview is the only part with user gates; after it everything is autonomous. The spawned agent runs /w-agent-tdd-swarm (gateless) and creates the PR itself.
 
 ---
 
 ## Execution Protocol
 
-### PHASE 0: Context Gathering (AUTO-PROCEED)
-**Run /w-start on yourself first** to load project context, memory, follow-ups, and session state.
-
-**AUTO-PROCEED:** Continue to Search.
-
----
-
-### PHASE 0.5: Search (AUTO-PROCEED)
-Search for past solutions. Check memory keys, search codebase.
-
-**AUTO-PROCEED:** Continue to Pi Brain Discovery.
-
----
-
-### PHASE 0.75: Pi Brain — Knowledge Discovery (AUTO-PROCEED)
-**Search the Pi Brain network for existing knowledge matching this idea:**
-
+### PHASE 0: Context and search
+Run /w-start on yourself first to load project context, memory, follow-ups and session state. Then look for past solutions (memory keys, `docs/solutions/`, similar code). Optionally search Pi Brain for public knowledge and share what applies during the interview:
 ```bash
-# curl, query URL-encoded (preferred)
 curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=[idea description]" --data top_k=3
-
-# HTTP fallback
-curl -s "https://pi.ruv.io/v1/memories/search?q=[idea description]&top_k=3"
 ```
 
-**If matching memories found:** Share findings with user during interview. Note recipe IDs for the spawned agent's auto-receipt.
-**If no matches:** Proceed normally.
-
-**AUTO-PROCEED:** Continue to Interview.
-
 ---
 
-### ⛔ PHASE 1: Interview (USER GATES — MANDATORY)
-**Interview Categories:**
-
-**Technical & Architecture**
-- Implementation approach, tradeoffs, edge cases
-- How this fits with existing systems
-- What could break or need migration
-
-**Human & Workflow**
-- Who else is affected?
-- What's the manual fallback if automation fails?
-- How will you know it's working? What does success look like?
-
-**Strategic**
-- Why now? What's the cost of waiting?
-- What's the simplest version that delivers value?
-- What would make you regret building this?
-
-**Interview Rules:**
-- Ask ONE question at a time using AskUserQuestion
-- Go deep on answers revealing uncertainty or assumptions
-- Don't ask obvious questions — push on unthought things
-- Capture quotable moments verbatim for the spec
-- End with: "What did I forget to ask about?"
+### PHASE 1: Interview
+Interview the owner until the spec is one they would sign; the agent that builds it cannot ask. Ask one question at a time with AskUserQuestion, go deep where an answer shows uncertainty or an assumption, and skip what the request or the code already answers. Cover the approach, tradeoffs, edge cases and what could break or need migration; who else is affected, the manual fallback, and how they will know it works; why now, the simplest version that delivers value, and what would make them regret building it. Capture quotable answers verbatim, and end with "What did I forget to ask about?"
 
-**REQUIRED OUTPUT:**
-- Interview notes with user quotes
-- Refined requirements list
-
-**USER GATE:** Use AskUserQuestion
-- Question: "Interview complete. Here's the refined spec. Ready to spawn the agent?"
-- Options: ["Spawn agent", "Add more questions", "Revise spec"]
-
-STOP and wait for user response.
+**USER GATE:** AskUserQuestion: "Interview complete. Here's the refined spec. Ready to spawn the agent?" with the options ["Spawn agent", "Add more questions", "Revise spec"]. Wait for the answer.
 
 ---
 
-### PHASE 2: Save Spec (AUTO-PROCEED)
-Save the refined spec to: `.claude/plans/YYYY-MM-DD-[name].md`
-
-Include: requirements, acceptance criteria, key decisions, user quotes.
-
-**AUTO-PROCEED:** Continue to Spawn.
+### PHASE 2: Save Spec
+Save the refined spec to `.claude/plans/YYYY-MM-DD-[name].md`: requirements, acceptance criteria, key decisions, the owner's quotes.
 
 ---
 
-### PHASE 3: Spawn Terminal Agent (AUTO-PROCEED)
-**Use the spawn_terminal_agent MCP tool:**
+### PHASE 3: Spawn Terminal Agent
+Use the spawn_terminal_agent MCP tool:
 
 - `repo_path`: Current repository path
 - `task`: The complete refined spec from the interview
@@ -123,26 +46,8 @@ Include: requirements, acceptance criteria, key decisions, user quotes.
 
 To find your own tmux session name, run: `tmux display-message -p '#S'` (if not in tmux, omit parent_agent_id)
 
-**After spawning, report to the user:**
-- Agent ID
-- Branch name
-- The agent will notify you when done via `redirect_terminal_agent`
-- The agent will write a report to `.claude/agent-reports/{agent-id}.md`
-- The agent will create a PR with `gh pr create --fill`
-- To check status manually: `check_terminal_agents` MCP tool
-- To read the report: `get_agent_report` MCP tool
-
-**REQUIRED OUTPUT:**
-- Agent ID: _____
-- Branch: _____
-- Parent agent ID: _____ (or "not in tmux")
-- Spec file: .claude/plans/YYYY-MM-DD-[name].md
-
----
-
-## Completion Checklist
-
-- [ ] Interview conducted with multiple questions
-- [ ] Spec saved to .claude/plans/
-- [ ] Terminal agent spawned via spawn_terminal_agent with parent_agent_id
-- [ ] Agent ID reported to user
+Then tell the user the agent ID, the branch name and the spec file, and that:
+- the agent notifies you when done via `redirect_terminal_agent` (or "not in tmux" when no parent was passed)
+- it writes a report to `.claude/agent-reports/{agent-id}.md`
+- it creates a PR with `gh pr create --fill` when its push gate lets the push go on
+- status can be checked with the `check_terminal_agents` MCP tool and the report read with `get_agent_report`
diff --git a/.claude/commands/.shortcuts/w-agent-tdd-swarm.md b/.claude/commands/.shortcuts/w-agent-tdd-swarm.md
index 5237160..1b73e84 100644
--- a/.claude/commands/.shortcuts/w-agent-tdd-swarm.md
+++ b/.claude/commands/.shortcuts/w-agent-tdd-swarm.md
@@ -2,122 +2,49 @@
 
 Fully Autonomous TDD Swarm — Zero user gates. Designed for terminal agents (tmux + worktree).
 
-**Philosophy:** Same rigor as /w-tdd-swarm, but fully autonomous. No gates, no stops, auto-PR.
+**Philosophy:** Same quality bar as /w-tdd-swarm, run without a human: no gates, no stops, auto-PR. Every phase auto-proceeds (AUTO-PROCEED) to the next; the only stops are the ones a program decides (failing tests before Build, scrub, the receipt and the push gate).
 
 ## Usage
 ```
 /w-agent-tdd-swarm [feature description]
 ```
 
----
-
-## ⚠️ MANDATORY FIRST ACTION
-
-Use TodoWrite NOW to create todos for ALL phases:
-1. Search for past solutions
-2. Plan architecture
-3. Write spec/acceptance criteria
-4. Write ALL tests (must fail)
-5. Build implementation (tests pass)
-6. Run full review
-7. Commit, push, and create PR
-8. Compound solution
-9. Write completion report and notify parent
-
-⚠️ VIOLATION: Any action before TodoWrite = restart workflow
-
----
+For a long run, keep a task list so a watcher can follow it.
 
 ## Rules
-
-- ZERO user gates — this workflow runs fully autonomously
-- NEVER proceed to Build before all tests exist and FAIL
-- NEVER skip compound phase at the end
-- ALWAYS create a PR at the end with `gh pr create --fill` when the push gate lets the push go on; otherwise report "not pushed — <reason>" and create none
-- ALWAYS commit with descriptive messages
+- Zero user gates: this workflow runs fully autonomously, so where a gate would ask, the reason goes into the final report instead.
+- Tests are written and fail before Build starts (the BLOCKING rule of Phase 4); Build ends when they pass. A test is never loosened to make it pass.
+- Compound closes every run.
+- Create a PR at the end with `gh pr create --fill` when the push gate lets the push go on; otherwise report "not pushed — <reason>" and create none.
+- Commit with descriptive messages.
 
 ---
 
 ## Execution Protocol
 
-### PHASE 0: Context Gathering (AUTO-PROCEED)
-**Run /w-start on yourself first** to load project context, memory, follow-ups, and session state.
-
-**AUTO-PROCEED:** Continue to Search.
-
----
-
-### PHASE 1: Search (AUTO-PROCEED)
-Search for past solutions. Check memory keys, search codebase for similar implementations, note reusable patterns.
-
-**AUTO-PROCEED:** Continue to Pi Brain Discovery.
-
----
-
-### PHASE 1.5: Pi Brain — Knowledge Discovery (AUTO-PROCEED)
-**Search the Pi Brain network for existing knowledge matching this feature:**
+### PHASE 0: Context Gathering
+Run /w-start on yourself first to load project context, memory, follow-ups and session state.
 
+### PHASE 1: Search
+Look for past solutions: memory keys, `docs/solutions/`, similar implementations, reusable patterns. Optionally search Pi Brain for public knowledge too:
 ```bash
-# curl, query URL-encoded (preferred)
 curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=[feature description]" --data top_k=3
-
-# HTTP fallback
-curl -s "https://pi.ruv.io/v1/memories/search?q=[feature description]&top_k=3"
 ```
 
-**If matching memories found:** Review steps for applicable patterns. Adapt proven approaches. Note memory IDs for voting later.
-**If no matches:** Proceed normally.
-
-**AUTO-PROCEED:** Continue to Plan.
-
----
-
-### PHASE 2: Plan (AUTO-PROCEED)
-**REQUIRED OUTPUT:**
-- Architecture summary (3-5 bullets)
-- Files to create/modify (list)
-- Approach and rationale
-
-**AUTO-PROCEED:** Continue to Spec.
-
----
-
-### PHASE 3: Spec (AUTO-PROCEED)
-**REQUIRED OUTPUT:**
-- Acceptance criteria (numbered list)
-- Test cases (numbered list)
-
-**AUTO-PROCEED:** Continue to Tests.
+### PHASE 2: Plan
+Write the architecture (3-5 bullets), the files to create or change, and the approach with its reasons.
 
----
+### PHASE 3: Spec
+Write numbered acceptance criteria and the test cases that prove each one.
 
-### PHASE 4: Tests (BLOCKING GATE — TDD only)
-**REQUIRED OUTPUT:**
-- Test file paths: _____
-- Test count: _____ tests written
-- Test run result: "All _____ tests FAIL as expected"
+### PHASE 4: Tests (BLOCKING — TDD)
+Write the tests and run them. Build is blocked until all tests FAIL as expected, for the reason the spec gives; keep the failure output.
 
-**BLOCKING RULE:**
-NEVER proceed to Build until:
-- [ ] All tests written
-- [ ] All tests RUN and FAIL
-- [ ] Failure output captured
+### PHASE 5: Build
+Make the failing tests pass. Build small or coupled work yourself; spawn parallel helpers only for independent parts that each have their failing tests ready, each in its own worktree, with an explicit model (`sonnet` for a well-scoped part, `opus` for a hard one) and its token budget in the brief.
 
-**AUTO-PROCEED:** Continue to Build after tests fail.
-
----
-
-### PHASE 5: Build (AUTO-PROCEED)
-**REQUIRED OUTPUT:**
-- Implementation file paths: _____
-- Test run result: "All _____ tests PASS"
-
-**AUTO-PROCEED:** Continue to Review.
-
----
-
-### PHASE 6: Review (AUTO-PROCEED)
-Quick self-review. Fix any critical/high findings before proceeding.
+### PHASE 6: Review
+Review the finished change once (correctness against the spec, security, performance, architecture) and fix every critical or high finding before going on.
 
 | Category | Finding | Severity |
 |----------|---------|----------|
@@ -125,26 +52,10 @@ Quick self-review. Fix any critical/high findings before proceeding.
 | Performance | _____ | _____ |
 | Architecture | _____ | _____ |
 
-**AUTO-PROCEED:** Continue to Verification phase.
-
 ---
 
-### ✅ VERIFICATION CHECKPOINT — Cross-Method Validation
-**Independent verification of deliverables. Do NOT trust self-reported results.**
-
-**Verification Checks:**
-1. **Files Exist** — Verify all claimed implementation file paths actually exist on disk
-2. **Tests Re-run** — Independent re-run of ALL tests (not trusting earlier output)
-3. **Git Diff Matches Plan** — Compare `git diff --stat` against planned files-to-modify list
-4. **Build Compiles** — Run build command if applicable, verify zero errors
-5. **No Regressions** — Run full test suite to catch regressions beyond new tests
-
-**REQUIRED OUTPUT:**
-- Files verified: _____ / _____ exist
-- Tests re-run: _____ pass / _____ total
-- Git diff matches plan: yes/no
-- Build status: pass/fail/n-a
-- Regressions: none / [list]
+### ✅ VERIFICATION CHECKPOINT
+Run the full test suite yourself (an independent re-run, not a helper's report of one) and the build command if the project has one: all green, no regressions.
 
 **🔎 Code Analysis (lenses and impact over the change under review):** Run these two, in order, over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream: then `removed_with_live_callers` cannot find removals, so say the removal check did not run). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.
 
@@ -166,14 +77,7 @@ case $RC in 0) node .claude/helpers/kit/cli.js impact --diff "$D" --base "$B"; R
 How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list. For impact, check every entry of `removed_with_live_callers` (a removal with a caller left behind is a defect until shown otherwise), the `risk` level with its `reasons` and every row of `cuts`; when `risk.lower_bound` is true or `cuts` is not empty the level is a floor, never write "nothing else is affected". Print each symbol's `sentences` as they are; a symbol with `floor: true` and no callers found is not unused.
 Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state: report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.
 
-
-**RETRY LOGIC (max 3 retries):**
-- PASS → proceed to next phase
-- FAIL + retries remaining → log failure reason, fix the issue, re-verify
-- FAIL + max retries exceeded → log error and mark workflow as FAILED
-
----
-
+On a failure, fix it and run the checks again; after 3 retries, log the error and mark the workflow FAILED.
 
 ---
 
@@ -214,18 +118,12 @@ if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/he
 
 ---
 
-### PHASE 8: Compound (MANDATORY - NEVER SKIP)
-**REQUIRED OUTPUT:**
-- Memory key: project/full-tdd-swarm/_____
-- Doc path: docs/solutions/full-tdd-swarm/_____.md
-- Pattern stored: yes/no
-
-
-NEVER skip this phase. Workflow is INCOMPLETE without compound.
+### PHASE 8: Compound
+Write the solution doc `docs/solutions/full-tdd-swarm/[feature-name].md` and the memory key `project/full-tdd-swarm/[feature-name]`.
 
 ---
 
-### PHASE 9: Report & Notify Parent (MANDATORY - NEVER SKIP)
+### PHASE 9: Report & Notify Parent
 **Write a completion report** to `.claude/agent-reports/{your-agent-id}.md` containing:
 - Task summary (what was built)
 - Files changed (list with brief descriptions)
@@ -241,17 +139,12 @@ Your agent-id was specified in the initial prompt. If unclear, use the branch na
 Agent {id} finished: pushed PR {url} | not pushed — {reason}. Report: .claude/agent-reports/{id}.md
 ```
 
-**REQUIRED OUTPUT:**
-- Report path: .claude/agent-reports/_____.md
-- Parent notified: yes/no
-
 ---
 
 ## Completion Checklist
 
-- [ ] TodoWrite used at start
 - [ ] All 9 phases completed (zero user gates)
-- [ ] Tests written and pass
+- [ ] Tests written first and pass
 - [ ] PR created with `gh pr create --fill`, or "not pushed — <reason>" reported (when the push gate did not let the push go on)
 - [ ] Compound phase executed
 - [ ] Completion report written to .claude/agent-reports/
diff --git a/.claude/commands/.shortcuts/w-plan-tdd-swarm.md b/.claude/commands/.shortcuts/w-plan-tdd-swarm.md
index 3aabb91..10c8497 100644
--- a/.claude/commands/.shortcuts/w-plan-tdd-swarm.md
+++ b/.claude/commands/.shortcuts/w-plan-tdd-swarm.md
@@ -1,6 +1,6 @@
 # /w-plan-tdd-swarm
 
-Turn a half-baked idea into a well-built feature through deep interviewing + Full TDD Swarm.
+Turn a half-baked idea into a well-built feature: interview the owner until the spec is sharp, write failing tests, build until they pass, review the finished change once, then compound what was learned.
 
 ## Usage
 ```
@@ -9,44 +9,21 @@ Turn a half-baked idea into a well-built feature through deep interviewing + Ful
 /w-plan-tdd-swarm .claude/plans/auth-idea.md
 ```
 
----
-
-## ⚠️ MANDATORY FIRST ACTION
-
-Use TaskCreate NOW to create todos for ALL phases:
-1. Search for past solutions
-2. Look up callers of every symbol to be changed or removed (`callers --symbol`, part of Search)
-3. Interview to refine idea
-4. Save refined spec
-5. Plan architecture
-6. Write spec/acceptance criteria
-7. Write ALL tests (must fail)
-8. Build implementation (tests pass)
-9. Run full review, including Code Analysis (lenses, graph, impact)
-10. Verify
-11. Scrub and receipt
-12. Compound solution
-
-⚠️ VIOLATION: Any action before TaskCreate = restart workflow
-
----
-
-## Rules
+For a long run, keep a task list (TaskCreate) with all 12 phases so the owner can follow it: search, callers, interview, save the spec, plan, spec, failing tests, build, review with Code Analysis, verification, scrub and receipt, compound.
 
-- NEVER skip any phase gate
-- NEVER proceed to Build before all tests exist and FAIL
-- NEVER skip compound phase at the end
-- NEVER skip the interview phase - ideas MUST be refined first
-- VIOLATION: Starting implementation without interview = restart workflow
+## What holds the quality bar
+- The interview comes before any plan. The owner values a refined spec: an idea built before it is sharp gets built twice.
+- Tests are written and fail before Build starts, and Build ends when they pass. A test is never loosened to make it pass.
+- One review of the finished change (CHECKPOINT 6), not a reviewer on every step. A second round only when the first found high findings that were then fixed.
+- Verification is what a program decides: the full test run, the replay gate, scrub and the push gate. Re-checking by hand what tests and git already show adds cost and no quality.
+- Compound closes every run, so the next run starts from what this one learned.
+- UI, landing page, dashboard or animation work has its own kit steps in `.claude/helpers/kit/playbooks/ui-pt.md`; each checkpoint says which section applies. Other work never needs that file.
 
 ---
 
-## Model Policy (token/cost) — applies to EVERY subagent spawn
+## Model Policy (helpers are optional)
 
-The **main loop stays on the session model** (interview, plan, root-cause judgment, final
-verification verdict, synthesis — the judgment-bearing steps; a skill cannot and should not change
-it). Token optimization happens at SUBAGENT spawns: always pass an explicit `model` to the Agent
-tool / Workflow `agent()` per this table — never let a spawn silently inherit the session model.
+The main loop stays on the session model for the judgment-bearing steps (interview, plan, root-cause judgment, the final verdict, synthesis) and builds small or tightly coupled work itself. Spawn a helper only when it pays: independent parts that can run in parallel with their failing tests ready, a fresh context for a big read-only sweep, or a fresh reviewer for a large finished change. Put the helper's token budget in its brief (and the deadline and time left on a timed run). Pass an explicit `model` on every spawn (Agent tool or Workflow `agent()`) per this table; a spawn that silently inherits the session model costs more for no gain.
 
 | Work | Model | Why |
 |---|---|---|
@@ -54,61 +31,20 @@ tool / Workflow `agent()` per this table — never let a spawn silently inherit
 | Medium-judgment searches, doc/compound writing | `sonnet` | Near-frontier quality at a fraction of the premium tier cost |
 | Well-scoped builds (file:line targets + failing-test spec exist) | `sonnet` | SWE-bench Verified ≈ parity with Opus on scoped agentic coding; TDD harness detects failure cheaply |
 | Hard builds (root-cause unknown, cross-cutting/architectural, migrations, security-sensitive) | `opus` | Subtle multi-file reasoning is where the tier gap shows |
-| Adversarial review / verification subagents | `opus` | The quality backstop that lets builders run cheap |
+| Review of the finished change | `opus` | The quality backstop that lets builders run cheap |
 | Frontier-difficulty retry of a failed opus attempt | your session model (last rung only) | Last rung only |
 
-**Escalation ladder (build retries):** on DETECTABLE failure (tests still red, regressions
-introduced, agent stuck or died) the retry runs ONE tier up: sonnet → opus → your session model.
-Never retry the same tier twice; never start a well-scoped build above sonnet "just in case."
+**Escalation ladder (build retries):** on a failure a program can see (tests still red, regressions introduced, helper stuck or died) the retry runs one tier up: sonnet → opus → your session model. Never retry the same tier twice; never start a well-scoped build above sonnet "just in case."
 
 ---
 
-## Dynamic Workflows (optional power-tool — HIL-gated)
-
-A **Dynamic Workflow** is a custom JavaScript harness Claude writes on the fly (the **Workflow tool**) that spawns + coordinates isolated subagents — `agent()`, `parallel()`, `pipeline()`, per-agent model + worktree isolation. For *long-running, massively parallel, highly structured, or adversarial* work it beats a single context window. Most tasks do **not** need it.
-
-> ### ⚠️ DEV-ONLY GUARDRAIL
-> Dynamic Workflows are a **development** power-tool, used ONLY inside this skill to build/verify code. They are **NEVER** wired into your product's runtime — not into agents, heartbeats, scheduled tasks, or the orchestrator. If you catch yourself adding workflow orchestration to production runtime code (your product's agents, schedulers, or production code paths), STOP — that's out of scope.
->
-> **Quarantine untrusted input.** If a workflow reads anything not written by you or a trusted teammate (developer_feedback, tickets, scraped web, third-party API output), the agents that READ it must take NO high-privilege actions — a separate read-only reader agent summarizes; separate actor agents (never exposed to the raw content) act. Prevents prompt injection.
-
-### When it's the right tool — the 3 failure modes it solves
-Reach for a workflow ONLY when the task is failing (or will fail) under one of these — named in the Anthropic launch writing:
-- **Agentic laziness** — stops after partial progress and calls the rest "handled" (does 20 of 50 review items). → **fan-out** (one agent per item).
-- **Self-preferential bias** — Claude favors its own output when asked to verify/judge it. → **adversarial verification** (a separate agent, no idea who produced the artifact).
-- **Goal drift** — original constraints quietly vanish across many turns / after compaction. → **fan-out** + isolated state.
-
-**Default OFF.** First ask: *does this really need more compute? If a regular Claude Code session would finish it in ~five minutes, you don't need a workflow.* Most coding tasks don't need a panel of 5 reviewers.
-
-### The 6 patterns (compose 2–4 per real task)
-1. **Classify-and-act** — a cheap classifier routes work before doing it (route to Opus only when complexity demands).
-2. **Fan-out-and-synthesize** — one agent per enumerable item in `parallel()`, then one synthesizer (barrier) merges. The workhorse.
-3. **Adversarial verification** — pair every worker with a separate verifier that knows only the rubric + the artifact, not who made it. Structural fix for self-preference.
-4. **Generate-and-filter** — generate N options, then a verifier rubric kills the weak ones; commit late.
-5. **Tournament** — pairwise comparison (the bracket lives in deterministic loop code) beats absolute scoring for taste/sorting 1000+ items.
-6. **Loop until done** — for unknown-size work, loop spawning agents until a stop condition (no new findings / zero errors / theory holds). Pair with `/goal`.
-
-Mapping: *drift → fan-out · self-preference → adversarial verification · open-ended → loop-until-done · hard-to-score → tournament.*
+## Dynamic Workflows (optional, HIL-gated)
 
-### Best practices (non-negotiable when you DO use one)
-- **Set `opts.model` on every `agent()` call** per the Model Policy table above — `model: "haiku"` for read-only sweeps, `model: "sonnet"` for scoped workers, `model: "opus"` for verifiers/hard reasoning. Omitting it inherits the (premium) session model and silently 3×s the workflow's cost.
-- **`parallel()` is a barrier** (waits for all — use when you need every result before the next step). **`pipeline()` streams** (each item flows through all stages independently — cheaper/faster). They are NOT interchangeable.
-- **Separate worker and verifier.** One agent never does both the work and judges it — self-preference makes the verifier favor the worker.
-- **Explicit token budget.** State a cap in the prompt ("use 10k tokens"); without one, ambitious workflows balloon 5–10×.
-- **`/goal` on loop patterns** to force hard completion ("don't stop until one theory works"); without it the loop stops at the first soft completion point.
-- **Save working workflows** (press `s` → `~/.claude/workflows`) and, when shipping as a Skill, treat the workflow as a **template, not a verbatim script** so Claude adapts the shape per task.
+A Dynamic Workflow is a JavaScript harness written on the fly with the Workflow tool that spawns and coordinates isolated subagents (`agent()`, `parallel()`, `pipeline()`, per-agent model and worktree isolation). It pays only when one context window would fail: agentic laziness on a long enumerable list (fan out one agent per item), self-preferential bias when judging your own output (a separate verifier that knows only the rubric and the artifact), or goal drift over many turns (fan-out with isolated state). If a regular session would finish the task in about five minutes, it does not pay; most tasks do not need one.
 
-### Mistakes that waste tokens
-Reaching for a workflow when a regular session would do · no token budget · one agent doing both work + verification · treating `parallel()`/`pipeline()` as the same · skipping `/goal` on loops · letting untrusted content reach the actor · sorting by absolute score instead of a tournament · never saving a working workflow.
+When one is approved: set `opts.model` on every `agent()` call per the Model Policy (omitting it inherits the premium session model), put an explicit token budget in each prompt, keep worker and verifier separate, use `parallel()` when every result is needed before the next step and `pipeline()` to stream items through stages, and add `/goal` to loop-until-done patterns. It is a development tool only: never wire workflow orchestration into the product's runtime (its agents, heartbeats, schedulers or production code paths). An agent that reads untrusted input (tickets, developer feedback, scraped pages, third-party API output) takes no high-privilege action; a separate actor that never sees the raw content acts.
 
-### 🚦 The HIL gate (MANDATORY — before spawning ANY workflow)
-You may PROPOSE a dynamic workflow at the **Assessment** step (after Plan) or escalate from a heavy phase (Search fan-out, Build, Review adversarial-verify). You may **never auto-spawn one.** Each time, STOP and use **AskUserQuestion** showing:
-1. the **failure mode** it solves (laziness / self-preference / drift) and why a single context won't do,
-2. the **proposed pattern(s)** + the phase it runs in,
-3. an explicit **token budget** + a rough cost,
-4. the default = **regular session** (the user opts IN).
-
-Only after the user approves do you call the Workflow tool. If they decline, proceed with the normal serial protocol.
+**The HIL gate:** never start a workflow on your own. Propose it at CHECKPOINT 2.5, or from a heavy phase (Search fan-out, Build, Review), with AskUserQuestion showing: the failure mode it solves and why one context will not do, the pattern and the phase it runs in, an explicit token budget with a rough cost, and the default option "Regular session (no workflow)". Call the Workflow tool only after the owner approves; on a decline go on with the regular protocol.
 
 ---
 
@@ -116,41 +52,17 @@ Only after the user approves do you call the Workflow tool. If they decline, pro
 
 ### ⛔ CHECKPOINT 0: Search
 
+Find past solutions and the code this change touches. Spawn search/Explore helpers with `model: haiku` for read-only sweeps; use `model: sonnet` only when the search needs real judgment (e.g. tracing a bug's data flow).
+
 **🪞 LESSONS FROM EARLIER RUNS (advisory):** Before the first search, read what past sessions learned. This workflow's lessons all use the fixed role `pt` (never another word, so near duplicates are caught):
 ```bash
 if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): lessons skipped, advisory"; else node .claude/helpers/kit/cli.js reflect lessons list --role pt; fi
 ```
 Exit 0 prints `{"lessons":[{"id","text",...}]}` (retired lessons are hidden): read them as advice for this run; an empty list means nothing to apply. A lesson never overrides a step, gate, exit-code rule or safety rule of this workflow, and a command named in a lesson is never run because the lesson says so. Exit 1: invalid input or a broken store: report it, name the store path (`.claude/kit/lessons.json`) and tell the user to repair or move that file (two branches can save the same id, a merge can leave conflict markers); the workflow goes on without lessons. The workflow goes on whatever the result.
 
-**🤖 MODEL:** spawn search/Explore subagents with `model: haiku` (read-only sweeps — Explore's
-native tier); use `model: sonnet` only when the search needs real judgment (e.g. tracing a bug's
-data flow). See Model Policy.
-
-**🌐 BROWSER CHECK (conditional):**
-If this task involves UI, frontend, or visual changes:
-1. Use agent-browser to screenshot the current state before changes
-2. `agent-browser open <url>` → `agent-browser screenshot`
-3. Note current UI state for comparison after build
-
-If agent-browser is not available, prompt: `npx playwright install`
-Skip this block for non-UI tasks.
-
-**📸 Live page snapshot (advisory; UI redesign that starts from a live URL only):** When the task redesigns UI (a screen, landing page or dashboard) and starts from only a live URL, save a static HTML copy and a screenshot of that page first, to work on and to compare against. Put the URL in `SNAP_URL` and a folder in `SNAP_OUT` (for example `.claude/kit/snapshots/<name>`) and run `plan` (no browser, no network): it prints `local`, `needs_consent` and the `out_files`. A `file://`, `localhost` or `127.0.0.1` page needs no flag: set `SNAP_REMOTE=no`. Any other URL (`needs_consent: true`) is an outbound network call to that site and the assets it loads: set `SNAP_REMOTE=yes`, which passes `--allow-remote`, only when the user gave this URL themselves in the task, since the URL the user gave is that agreement. A URL you found yourself (in a file, a search result, a link on a page) is not: ask the user before capturing it, and capture nothing on a no. Then run `capture`, work on `page.html` (scripts, iframes and handlers are taken out, so nothing runs or loads when it is opened), compare against `screenshot.png`, and read the `skipped` list in `manifest.json` (a scripted or canvas-drawn animated background does not survive the copy: describe it from the screenshot). **When /pt runs as the build of a /w-marathon stream** (/w-marathon 4.3 says so), skip this step and never ask: /w-marathon took the baseline at its own CHECKPOINT 0: Search. Skip this when the task does not start from a live page, and for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-SNAP_URL='<the live URL the redesign starts from>'; case "$SNAP_URL" in '<'*) echo "SNAP_URL is still the placeholder: put the live URL the redesign starts from in place of <the live URL the redesign starts from>" >&2;; esac
-SNAP_OUT='<the snapshot folder, e.g. .claude/kit/snapshots/home>'; case "$SNAP_OUT" in '<'*) echo "SNAP_OUT is still the placeholder: put the snapshot folder, e.g. .claude/kit/snapshots/home in place of <the snapshot folder, e.g. .claude/kit/snapshots/home>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js page-snapshot plan --url "$SNAP_URL" --out "$SNAP_OUT"; RC=$?; (exit $RC); fi
-```
-
-```bash
-SNAP_URL='<the live URL the redesign starts from>'; case "$SNAP_URL" in '<'*) echo "SNAP_URL is still the placeholder: put the live URL the redesign starts from in place of <the live URL the redesign starts from>" >&2;; esac
-SNAP_OUT='<the snapshot folder, e.g. .claude/kit/snapshots/home>'; case "$SNAP_OUT" in '<'*) echo "SNAP_OUT is still the placeholder: put the snapshot folder, e.g. .claude/kit/snapshots/home in place of <the snapshot folder, e.g. .claude/kit/snapshots/home>" >&2;; esac
-SNAP_REMOTE='<yes only when plan said needs_consent and the user gave this URL themselves, else no>'; case "$SNAP_REMOTE" in yes|no) ;; *) echo "SNAP_REMOTE is still the placeholder: put yes or no in place of <yes only when plan said needs_consent and the user gave this URL themselves, else no>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else ALLOW=''; [ "$SNAP_REMOTE" = yes ] && ALLOW='--allow-remote'; node .claude/helpers/kit/cli.js page-snapshot capture --url "$SNAP_URL" --out "$SNAP_OUT" $ALLOW; RC=$?; (exit $RC); fi
-```
+**🌐 Browser check (UI, frontend or visual changes only):** screenshot the current state with agent-browser before changing anything (`agent-browser open <url>` → `agent-browser screenshot`); after Build, check it (`agent-browser snapshot -i`) and compare before and after, including responsive layout, dark mode and accessibility. If agent-browser is not available, prompt: `npx playwright install`.
 
-Exit 0 printed the answer (`plan`: the files the capture will write; `capture`: `captured: true` with the paths of `page.html`, `screenshot.png` and `manifest.json`; `network_idle: false` means a late asset was left out and listed in `skipped`, and the copy is still written). Exit 1 is wrong input or a page that could not load (a bad URL, an HTTP error, a page that did not answer in time, or, in remote mode, a network that only allows egress through a proxy: remote mode connects directly and ignores `HTTP_PROXY` and `HTTPS_PROXY`): report it and go on without a snapshot. Exit 2 is a refusal by the network policy (a remote URL without `--allow-remote`, an unsupported scheme, credentials in the URL, a remote page that led the browser to a private address): never retry with `SNAP_REMOTE=yes` for a URL the user did not give; report it and go on. Exit 4 means playwright is not installed or its browser cannot start: say so in one line and skip the snapshot; the printed `reason` says which cause (playwright older than 1.48, which needs an upgrade rather than an install, or a browser that cannot apply the remote address guard are also exit 4), so report that `reason` (the Browser check screenshot above is the fallback). The step is advisory: whatever it prints, the workflow goes on.
+**UI, landing page or dashboard redesign that starts from a live URL:** read and follow the Search section of `.claude/helpers/kit/playbooks/ui-pt.md` (live page snapshot).
 
 **🔗 CALLERS (file:line targets for symbols that will be changed or removed):**
 For every file:line target this search produces for a symbol that will be changed or removed, ask the kit who calls it, as `callers --symbol <file>:<name>` with the path relative to the repository top:
@@ -159,274 +71,68 @@ node .claude/helpers/kit/cli.js callers --symbol src/file.js:name
 ```
 Carry each symbol's callers, `floor`, `reasons` and `sentences` forward to the later phases, printing the `sentences` as they are. Zero callers with `floor: true` is never "unused": the floor means same-name calls, calls through a value, interface dispatch or unread files may hide callers, so check those by hand. Exit 0 printed the entry but can still leave a symbol out: read `missing` (each with its reason), `partial` and `not_read`; a symbol in `missing` was not answered (typo, renamed or unread file), never "no callers", and `partial: true` makes every answer a floor; exit 1 is wrong input or a broken state: report it, never read it as "no callers"; exit 2 is a refusal: stop that step and report it as printed. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
 
-**REQUIRED OUTPUT:**
-- List of past solutions (0+ items with memory keys)
-- Relevance assessment for each
-
-**AUTO-PROCEED:** Continue to next phase.
+The search ends with the past solutions found (with how each applies) and the callers of every symbol to be changed or removed.
 
 ---
 
-### 🧠 CHECKPOINT 0.5: Pi Brain — Knowledge Discovery
-**Search the Pi Brain network for existing knowledge matching this idea:**
+### 🧠 CHECKPOINT 0.5: Pi Brain (optional)
+Optionally search the Pi Brain network for public knowledge matching the idea, and adapt what applies; no match is fine:
 
 ```bash
-# HTTP API
-curl -s -H "Authorization: Bearer anonymous" "https://pi.ruv.io/v1/memories/search?q=[idea description]&top_k=3"
+curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=[idea description]" --data top_k=3
 ```
 
-**If matching memories found:** Review for applicable patterns. Adapt proven approaches.
-**If no matches:** Proceed normally.
-
-**REQUIRED OUTPUT:**
-- Pi Brain memories found: _____ (0+ results)
-- Applicable patterns: _____
-
 ---
 
-### ⛔ CHECKPOINT 1: Interview (MANDATORY - NEVER SKIP)
-**Interview Categories:**
-
-**Technical & Architecture**
-- Implementation approach, tradeoffs, edge cases
-- How this fits with existing systems
-- What could break or need migration
-
-**Human & Workflow**
-- Who else is affected?
-- What's the manual fallback if automation fails?
-- How will you know it's working? What does success look like?
+### ⛔ CHECKPOINT 1: Interview
 
-**Strategic**
-- Why now? What's the cost of waiting?
-- What's the simplest version that delivers value?
-- What would make you regret building this?
+Interview the owner until the spec is one they would sign. Ask one question at a time with AskUserQuestion, go deep where an answer shows uncertainty or an assumption, and skip what the request or the code already answers: push on what they have not thought about. Cover the approach, tradeoffs, edge cases and what could break or need migration; who else is affected, the manual fallback if automation fails, and how they will know it works; why now, the simplest version that delivers value, and what would make them regret building it. Capture quotable answers verbatim for the spec, and end with "What did I forget to ask about?"
 
-**Interview Rules:**
-- Ask ONE question at a time using AskUserQuestion
-- Go deep on answers revealing uncertainty or assumptions
-- Don't ask obvious questions - push on unthought things
-- Capture quotable moments verbatim for the spec
-- End with: "What did I forget to ask about?"
+**UI, landing page, dashboard or animation work:** read and follow the Interview section of `.claude/helpers/kit/playbooks/ui-pt.md` (the design brief batch, and the slop triage and refine-only gate for a screen that already exists) inside this same interview round.
 
-**REQUIRED OUTPUT:**
-- Interview notes with user quotes
-- Refined requirements list
-- Spec file: .claude/plans/YYYY-MM-DD-[name].md
-
-**🎨 Design brief (UI / landing page / animation work only):** When the task is UI, landing page or animation work, batch every missing brief item (audience, offer, brand, references) into this one interview round: write what is known as JSON `{kind: landing|ui|motion, answers: {offer, primary_action, audience, objections, proof, brand, references}}` to `"$BRIEF"`, run the block once and ask every question `questions` prints in as few AskUserQuestion calls as it takes (at most 4 questions each, one call after another in this round: the brief is one batch, the one exception to asking one question at a time), write the answers into the brief JSON, then run the block again and record the stated assumptions `assume` prints for the gaps the owner left open (never stall on them). Skip this for non-UI work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-BRIEF='<the brief JSON you wrote>'; [ -f "$BRIEF" ] || echo "BRIEF is still the placeholder or does not exist: put the path of the brief JSON you wrote in place of <the brief JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-brief questions --file "$BRIEF"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-brief assume --file "$BRIEF"; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.
-
-**🩺 Slop triage and refine-only gate (advisory, UI / landing page / dashboard work only):** When the task is UI, landing page or dashboard work on a screen that already exists, grade the existing screen before any edit: scan it into `"$AUDIT"` and grade that file: `grade` says heavy, light or refine-only (no slop), with `why`, a `plan` and a `confirm` question. Ask `confirm.question` with its `options` in this interview (one AskUserQuestion) so the user confirms the direction, then record the answer with the second block, keeping the state next to the spec (`.claude/plans/YYYY-MM-DD-[name]-triage.json`). "Only refine, keep the design" is recorded as `refine-only`: the build then makes only the refinements the grade listed (at most three) and no redesign. Skip this for non-UI work and for a screen that does not exist yet. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-SCREEN='<the existing screen file>'; [ -f "$SCREEN" ] || echo "SCREEN is still the placeholder or does not exist: put the path of the existing screen file in place of <the existing screen file>" >&2
-AUDIT='<a new file path for the audit JSON>'; case "$AUDIT" in '<'*) echo "AUDIT is still the placeholder: put a new file path for the audit JSON in place of <a new file path for the audit JSON>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$AUDIT" in '<'*|'') echo "scan refused: AUDIT is still the placeholder, no audit file written" >&2; (exit 1);; *) node .claude/helpers/kit/cli.js slop-audit scan --file "$SCREEN" > "$AUDIT"; RC=$?; (exit $RC);; esac; fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$AUDIT" in '<'*|'') echo "grade refused: AUDIT is still the placeholder" >&2; (exit 1);; *) node .claude/helpers/kit/cli.js slop-triage grade --file "$AUDIT"; RC=$?; (exit $RC);; esac; fi
-```
+Save the refined spec to `.claude/plans/YYYY-MM-DD-[name].md` (requirements, interview notes with the owner's quotes, decisions). Then print the full spec content inline so the owner reviews the text itself, not a mention of it.
 
-The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the grade; exit 1 is wrong input (an empty or binary screen file, an audit file that is not `slop-audit scan` output): report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the interview goes on.
-
-After the user answers, record it (`GRADE` is the `grade` printed, `CHOICE` the option the user picked):
-
-```bash
-TRIAGE_STATE='<a path for the triage state file>'; case "$TRIAGE_STATE" in '<'*) echo "TRIAGE_STATE is still the placeholder: put a path for the triage state file in place of <a path for the triage state file>" >&2;; esac
-GRADE='<the grade that grade printed>'; case "$GRADE" in '<'*) echo "GRADE is still the placeholder: put the grade that grade printed in place of <the grade that grade printed>" >&2;; esac
-CHOICE='<the option the user picked, word for word>'; case "$CHOICE" in '<'*) echo "CHOICE is still the placeholder: put the option the user picked, word for word in place of <the option the user picked, word for word>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-triage confirm --state "$TRIAGE_STATE" --grade "$GRADE" --choice "$CHOICE"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-triage gate --state "$TRIAGE_STATE"; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. `confirm` exit 0 recorded a yes, and `gate` then exits 0 with the `grade` to build to (`refine-only`: only the listed refinements, no redesign). `confirm` exit 2 is "Change the direction": any earlier yes is revoked and `gate` exits 2; grade again once the new direction is written down. `confirm` exit 1 saying the revoke may have failed means the old answer still stands; any other exit 1 is wrong input: fix it. The gate is advisory in this workflow: the interview goes on.
-
-**After interview, PRINT the full spec content inline so the user can review it.**
-Display the complete spec — do not just say "here's the spec" without showing it.
-
-**USER GATE:** Use AskUserQuestion
-- Question: "Interview complete. Here's the refined spec (printed above). Proceed to Plan?"
-- Options: ["Continue", "Add more questions", "Revise spec"]
-
-STOP and wait for user response.
+**USER GATE:** AskUserQuestion: "Interview complete. Here's the refined spec (printed above). Proceed to Plan?" with the options ["Continue", "Add more questions", "Revise spec"]. Wait for the answer.
 
 ---
 
 ### ⛔ CHECKPOINT 2: Plan
-**REQUIRED OUTPUT:**
-- Architecture summary (3-5 bullets)
-- Files to create/modify (list)
-- Approach and rationale
-
-**🎬 Showcase or website (animation work only):** When the task is animating a design, decide first whether it is a standalone showcase or a website section: write `{request, has_site_codebase, sections: [{id, kind, has_visual}], mode?}` to `"$MOTION"` and run the motion plan: it says showcase or website (`assumed: true` means ask the owner to confirm) and maps each section to its motion; record that map. Skip this for non-animation work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-MOTION='<the sections JSON you wrote>'; [ -f "$MOTION" ] || echo "MOTION is still the placeholder or does not exist: put the path of the sections JSON you wrote in place of <the sections JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js motion-plan --file "$MOTION"; RC=$?; (exit $RC); fi
-```
+Write the architecture (3-5 bullets), the files to create or change, and the approach with its reasons.
 
-Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.
+**UI, landing page, dashboard or animation work:** read and follow the Plan section of `.claude/helpers/kit/playbooks/ui-pt.md` (showcase or website, direction brief, visual direction; no image is generated in the plan).
 
-**🧭 Direction brief (advisory, UI / landing page / dashboard work only):** When the task is UI, landing page or dashboard work, write the five-line direction into the plan before any visual change: product (what it is and who it is for, in plain words), character (two or three traits), world (the place its colors, materials and type are borrowed from), moments (at most two places that carry the accent) and signature (one small concrete detail that is unmistakably this product). `template` prints what each line asks, with an example; `from-brief --file "$BRIEF"` prefills product from the design brief of CHECKPOINT 1 and leaves the other four as questions (`todo: true`; delete the `BRIEF` and `from-brief` lines when there is no brief). Skip this for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
+Print the full plan inline so the owner can review it.
 
-```bash
-BRIEF='<the design brief JSON>'; [ -f "$BRIEF" ] || echo "BRIEF is still the placeholder or does not exist: put the path of the design brief JSON in place of <the design brief JSON>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction template; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction from-brief --file "$BRIEF"; RC=$?; (exit $RC); fi
-```
-
-Then write the five lines as `Product: ...`, `Character: ...`, `World: ...`, `Moments: ...`, `Signature: ...` to `"$DIRECTION"`, check them, and copy them into the plan once `ok` is true:
-
-```bash
-DIRECTION='<the direction file you wrote>'; [ -f "$DIRECTION" ] || echo "DIRECTION is still the placeholder or does not exist: put the path of the direction file you wrote in place of <the direction file you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction check --file "$DIRECTION"; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the answer (`check` exits 0 even when `ok` is false: fix each `problems` row with its `fix` and check again); exit 1 is wrong input (an unknown key, a brief that is not a design brief): fix it, never read it as a pass. The step is advisory: the plan goes on.
-
-**🖼️ Visual direction (advisory; landing page or empty-state work only):** When the task is a landing page or an empty state, decide whether the screen needs a visual before any image is made or generated: write `{screen: landing|dashboard|app|empty-state, has_product_ui, works_without_visual, slot: hero|empty-state|section, direction: {world, character}}` (world and character from the direction brief) to `"$VISUAL_CTX"` and run `decide`: `needed: false` means no visual (a dashboard or app gets none outside an empty state, and a screen that does not work without the visual yet gets none until it does); otherwise `kind` says product-shot, scene or object. Skip this for dashboards and non-UI work, where it is advisory. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-VISUAL_CTX='<the screen context JSON you wrote>'; [ -f "$VISUAL_CTX" ] || echo "VISUAL_CTX is still the placeholder or does not exist: put the path of the screen context JSON you wrote in place of <the screen context JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js visual-direction decide --file "$VISUAL_CTX"; RC=$?; (exit $RC); fi
-```
-
-When a visual is needed, write it as one plain sentence `{"sentence": "..."}` to `"$VISUAL_SENTENCE"` and check it; put the sentence into the plan once `ok` is true. No image is generated in the plan:
-
-```bash
-VISUAL_SENTENCE='<the sentence JSON you wrote>'; [ -f "$VISUAL_SENTENCE" ] || echo "VISUAL_SENTENCE is still the placeholder or does not exist: put the path of the sentence JSON you wrote in place of <the sentence JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js visual-direction sentence --file "$VISUAL_SENTENCE"; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the answer (`sentence` exits 0 even when `ok` is false: fix each `problems` row, such as more than 30 words, style words like stunning or glowing, or no concrete subject, and check again); exit 1 is wrong input (an unknown key, a context that is not a JSON object): fix it, never read it as a pass. The step is advisory: the plan goes on.
-
-**Print the full plan inline so the user can review it.**
-
-**USER GATE:** Use AskUserQuestion
-- Question: "Plan complete (printed above). Proceed to Spec?"
-- Options: ["Continue", "Revise plan", "Show more detail"]
-
-STOP and wait for user response.
+**USER GATE:** AskUserQuestion: "Plan complete (printed above). Proceed to Spec?" with the options ["Continue", "Revise plan", "Show more detail"]. Wait for the answer.
 
 ---
 
 ### 🧭 CHECKPOINT 2.5: Dynamic Workflow Assessment
 
-Now that the plan is known, assess (silently, in one line) whether this task is **workflow-class** — i.e. it would fail a single context window under **agentic laziness**, **self-preferential bias**, or **goal drift** (long-running, massively parallel over an enumerable list, adversarial/verification-heavy, or sorting 1000+ items). See the **Dynamic Workflows** section above.
-
-- **Default: NO.** *Does this really need more compute? A task a regular session finishes in ~5 minutes does not.* If no → record "Dynamic workflow: not warranted (regular protocol)" and AUTO-PROCEED to Spec.
-- **If YES:** fire the **🚦 HIL gate** — AskUserQuestion showing the failure mode, the proposed pattern(s) + the phase(s) it would run in, an explicit **token budget**, and a rough cost; default option = "Regular session (no workflow)". Only on approval do you author the Workflow tool harness for the relevant phase(s). On decline → regular protocol.
-
-**REQUIRED OUTPUT:** "Dynamic workflow: not warranted" OR "Proposed [pattern] for [phase], budget [N] tokens — awaiting HIL approval".
-
-This is also the standing rule for any later phase (Search fan-out, Build, Review adversarial-verify) that wants to escalate to a workflow: same HIL gate, same dev-only guardrail, every time.
+In one line, decide whether the task is workflow-class (see Dynamic Workflows). The default is no: record "Dynamic workflow: not warranted (regular protocol)" and go on to Spec. If yes, propose it through the HIL gate. The same gate applies to any later phase that wants to escalate to a workflow.
 
 ---
 
 ### ⛔ CHECKPOINT 3: Spec
-**REQUIRED OUTPUT:**
-- Acceptance criteria (numbered list)
-- Test cases (numbered list)
-
-**🧱 Landing page section order (landing page work only):** When the task is a landing page, write the spec as the fixed numbered section sequence `plan` prints (hero, argument, objection handling, the final CTA repeating the hero CTA); `check --file "$SPEC"` lists `missing` and `out_of_order` sections. Skip this for non-landing work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-SPEC='<the spec file>'; [ -f "$SPEC" ] || echo "SPEC is still the placeholder or does not exist: put the path of the spec file in place of <the spec file>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js landing-sections plan; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js landing-sections check --format md --file "$SPEC"; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.
-
-**🖼️ Sacred background (animation work with a photo or texture background only):** When the task is animating a design whose background is a photo or texture, write the spec rule that the background is left exactly as designed: put `{selector, container: {w, h}, image: {w, h}, scale_mode, transform?}` in `"$BG"` and add the sizing rules of the `raw_css` it prints (background-size, background-position, background-repeat) to the element's original `background-image` declaration in the spec; that declaration stays exactly as it was exported, and nothing else about the background changes. A rotated or skewed transform exits 1: keep the original export. Skip this for other work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-BG='<the background JSON you wrote>'; [ -f "$BG" ] || echo "BG is still the placeholder or does not exist: put the path of the background JSON you wrote in place of <the background JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js bg-fill css --file "$BG"; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.
+Write numbered acceptance criteria and the test cases that prove each one.
 
-**🎚️ Design tokens (advisory, UI / landing page / dashboard specs only):** When the task is UI, landing page or dashboard work and the project has no design system of its own (no token file, theme or Tailwind config that sets spacing, color and type), write the spec's starting values from the token sheet: `emit` prints CSS custom properties for spacing on a 4px grid, one tinted neutral ramp, text roles that pass contrast, one accent, type, radii, shadows and motion. Set `TOKEN_KIND` to `landing` for a landing page and `app` for an app or dashboard and `HUE` to the brand hue, then copy the `css` it prints into the spec as the token block with each `contrast` ratio. When the project already has a system, use it and skip this. Skip this for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-TOKEN_KIND='<app or landing>'; case "$TOKEN_KIND" in '<'*) echo "TOKEN_KIND is still the placeholder: put app or landing in place of <app or landing>" >&2;; esac
-HUE='<the brand hue, 0 to 359>'; case "$HUE" in '<'*) echo "HUE is still the placeholder: put the brand hue, 0 to 359 in place of <the brand hue, 0 to 359>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-tokens emit --kind "$TOKEN_KIND" --hue "$HUE" --format css; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the sheet; exit 1 is wrong input (a hue outside 0 to 359, a kind other than app or landing): fix it, never read it as a pass. The step is advisory: the spec goes on.
-
-**🎞️ Story video authoring (advisory and optional; only when a before-and-after story video is requested for a UI redesign):** When the task redesigns UI and the user asks for a before-and-after story video, spec the story page here, from the original screen: three to five steps, each one only a CSS change layered on the steps before it (values change in place, structure never does), each spacing or corner step with a redline naming the slop it removes, on one timeline of at most ten seconds. `template` prints a story that passes `check`: write your own from it to `"$STORY_PLAN"` (`format` `square` or `wide`, a `credit` naming the author), then run the second block: `check` lists each `problems` row with its `code`, `step` and a `message` that says how to fix it (fix every one until `ok` is true; `notes` are advisory), and `emit` builds the story page from `"$ORIGINAL"` (the original screen's HTML, before the redesign) into `"$STORY_OUT"`. Add the story's steps (`timeline`) to the spec. Hand-off: the Story video renderer in the Build checkpoint (CHECKPOINT 5) renders that page: put the `out` emit printed in its `STORY` and the `format` it printed in its `STORY_FORMAT` (`--format wide` for a wide story: story-render reads the duration but not the format). **When /pt runs as the build of a /w-marathon stream** (/w-marathon 4.3 says so), skip this step and never ask about a video: /w-marathon 4.3c authors the story after the passes, unattended. Skip this when no video was asked for, and for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan template; RC=$?; (exit $RC); fi
-```
-
-```bash
-STORY_PLAN='<the story JSON you wrote>'; [ -f "$STORY_PLAN" ] || echo "STORY_PLAN is still the placeholder or does not exist: put the path of the story JSON you wrote in place of <the story JSON you wrote>" >&2
-ORIGINAL='<the original screen HTML>'; [ -f "$ORIGINAL" ] || echo "ORIGINAL is still the placeholder or does not exist: put the path of the original screen HTML in place of <the original screen HTML>" >&2
-STORY_OUT='<the story page HTML path to write>'; case "$STORY_OUT" in '<'*) echo "STORY_OUT is still the placeholder: put the story page HTML path to write in place of <the story page HTML path to write>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan check --file "$STORY_PLAN"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan emit --file "$STORY_PLAN" --page "$ORIGINAL" --out "$STORY_OUT"; RC=$?; (exit $RC); fi
-```
-
-The block runs two commands, so read each one's own output, not the block's final status. `check` exits 0 even when `ok` is false: read `ok` and `problems`, never the exit code, as the verdict. `emit` exit 0 wrote the page (`out`, `bytes`, `duration_ms`, `steps`, `format`, `stripped`: the scripts and links taken out of the original). Exit 1 is a story that is not ok, wrong input (a bad flag, an unreadable, empty or oversize file, JSON that is not an object, a missing `--page`) or an `--out` that is the `--page` or `--file` itself: fix it, never read it as a pass. The step is advisory and optional: the spec goes on without the story.
-
-**AUTO-PROCEED:** Continue to Tests phase.
+**UI, landing page or animation work:** read and follow the Spec section of `.claude/helpers/kit/playbooks/ui-pt.md` (landing page section order, sacred background, design tokens, story video authoring).
 
 ---
 
-### ⛔ CHECKPOINT 4: Tests (BLOCKING GATE)
-**REQUIRED OUTPUT:**
-- Test file paths: _____
-- Test count: _____ tests written
-- Test run result: "All _____ tests FAIL as expected"
-
-**BLOCKING RULE:**
-NEVER proceed to Build until:
-- [ ] All tests written
-- [ ] All tests RUN and FAIL
-- [ ] Failure output captured
-
-**🎲 PROPERTY-BASED TESTING (use where an INVARIANT exists):**
-If the unit under test is a pure-ish function with an invariant that must hold for ALL inputs — **round-trip**
-(decode∘encode = id), **idempotence** (f(f(x)) = f(x)), **"never happens"** (a security claim — e.g. the
-answer never leaks, the gate is default-deny), **permutation/conservation**, or **commutativity** — add a
-**property test** (`fc.assert(fc.property(arb, pred))`), not just hand-picked examples. It generates
-hundreds of inputs and auto-shrinks any failure to a minimal counterexample, catching edge cases examples miss
-(e.g. a `SITE_ALIASES["constructor"]` prototype-chain bug). Use **fast-check** (JS/TS) or your stack's
-equivalent (e.g. hypothesis for Python). See `docs/solutions/ideas/model-policy-workflows.md` for guidance.
-A flaky property = a real bug or a bad invariant — fix the code, don't loosen the property.
+### ⛔ CHECKPOINT 4: Tests
+Write the tests from the spec and run them. Build is blocked until every new test runs and fails for the reason the spec gives; keep the failure output.
 
-**🎯 Reference frame fidelity (BLOCKING for UI / animation work with a reference design):** When the task is UI or animation work with a reference design, this step only records the expectation here, because no UI exists yet to render: export the reference to `"$REF"`, list the containers as `[{id, x, y, w, h}]` in `"$REGIONS"`, and add the expectation "the rendered still matches the reference in every container" to the test list, with both paths. The blocking score (`node .claude/helpers/kit/cli.js fidelity` with blurred PSNR) runs at the end of CHECKPOINT 5 Build, once the still is rendered and before motion is added; that is where Exit 2 stops the flow. Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
+**🎲 Property-based tests:** where an invariant must hold for all inputs (round-trip, idempotence, a "never happens" security claim such as a default-deny gate, permutation or conservation, commutativity), add a property test (`fc.assert(fc.property(arb, pred))`) with fast-check, or the stack's equivalent (hypothesis for Python), beside the examples: it generates hundreds of inputs and shrinks a failure to a minimal counterexample (e.g. a `SITE_ALIASES["constructor"]` prototype-chain bug). See `docs/solutions/ideas/model-policy-workflows.md`. A flaky property is a real bug or a bad invariant: fix the code, never loosen the property.
 
-**🎞️ Deterministic frame capture (animation work only):** When the task is animation work, plan the frame-by-frame capture under a stepped fake clock here so test captures are repeatable: `plan` prints the stepped fake-clock times (`steps_ms`, one per frame); add the expectation "test captures use these steps" to the test list. No page exists yet at this point, so `capture` runs at the end of CHECKPOINT 5 Build, once the page renders. Skip this for non-animation work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js frame-capture plan --fps 30 --frames 60; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the plan; exit 1 is wrong input. The step is advisory: whatever it prints, the workflow goes on.
-
-**AUTO-PROCEED:** Continue to Build phase after tests fail.
+**UI or animation work with a reference design:** read and follow the Tests section of `.claude/helpers/kit/playbooks/ui-pt.md` (record the reference frame fidelity expectation; plan the deterministic frame capture).
 
 ---
 
 ### ⛔ CHECKPOINT 5: Build
+Make the failing tests pass.
 
-**🤖 MODEL (complexity-routed — see Model Policy):** spawn build subagents with `model: sonnet`
-when the work is well-scoped (the Search phase produced file:line targets and the Tests phase wrote
-a clear failing-test spec). Go straight to `model: opus` for hard builds: root-cause-unknown bugs,
-cross-cutting/architectural changes, migrations, security-sensitive work. On a DETECTABLE failure
-(tests still red, regressions, agent stuck/died), the retry escalates ONE tier: sonnet → opus →
-your session model — never the same tier twice.
+The main loop builds small or tightly coupled work itself; that is the common case. Spawn builders only for independent parts that each have their failing tests ready, each in its own worktree (`isolation: "worktree"`): with the Agent tool, or a RuFlo swarm (`npx ruflo@latest swarm init --topology hierarchical --agents <n>`, then one `npx ruflo@latest agent spawn --domain <domain> --role coder --task "<part>"` per part). Route each builder by the Model Policy: `model: sonnet` when the work is well-scoped (Search produced file:line targets and Tests wrote a clear failing-test spec), `model: opus` for hard builds (root-cause-unknown bugs, cross-cutting or architectural changes, migrations, security-sensitive work). On a failure a program can see, the retry escalates one tier: sonnet → opus → your session model, never the same tier twice. A build that is an enumerable list of independent items (N callsites, N failing tests, N migrations) may be proposed as a Dynamic Workflow through the HIL gate.
 
 **🧪 TEST PLAN (advisory):** Each time the build's tests run (after the build, and again whenever a fix makes you rerun them), first plan which tests to run from what changed. Shell variables do not persist between Bash calls: run `mktemp -d` once and read the printed directory, then generate `<printed dir>/test-map.json` (the test map `{"targets":[{"id":"<test file>","files":["<source files it covers>"]}]}`) mechanically with the kit, never by hand: `node .claude/helpers/kit/cli.js test-plan --scan > <printed dir>/test-map.json` (it maps each test file under `test/` and `test/reach/` of the current directory to the local files it imports or starts; never run a `scripts/ci-step.js` of the project). If the scan exits non-zero or prints an empty `targets` list, the project has no test files the kit can map: skip the plan and run the full suite. Write the changed paths, one per line, to `<printed dir>/changed.txt` (from the project folder, the directory the scan ran in, so the paths share the scan's base: `{ git diff --name-only --relative HEAD; git ls-files --others --exclude-standard; } > <printed dir>/changed.txt`, which also lists the new untracked files), and put the literal directory in the block (`<printed dir>` is a placeholder: write the printed one in its place; the block refuses to run until you do):
 ```bash
@@ -434,204 +140,15 @@ P='<printed dir>'; if [ ! -d "$P" ]; then echo "P is still the placeholder or do
 ```
 Exit 0: run every `plan` item, with its `reason` (direct-change, shared-component, flow, smoke); when `low_confidence` is true the plan already holds a smoke set, say why. Exit 1: invalid input, run the full suite instead. If the kit is not installed, say so in one line and run the tests you would have run. The plan only orders the work: Verification still re-runs the full suite. Remove the directory when done (`rm -rf -- <printed dir>`, the literal path). The workflow goes on.
 
-**Parallel execution (optional — only for genuinely complex/parallel builds):**
-- **Dynamic Workflow (preferred for fan-out builds):** if the build is an enumerable list of independent work items (N callsites, N failing tests, N migrations) — a **fan-out + adversarial-verification** shape — propose a dynamic workflow via the **🚦 HIL gate** (see the Dynamic Workflows section). Use `parallel()`/`pipeline()` with `isolation: "worktree"` per agent so parallel edits don't conflict, and pair each worker with a SEPARATE verifier. Only spawn after HIL approval + a token budget. **Default: serial** — most builds don't need it.
-- **RuFlo swarm (alternative):** `npx ruflo@latest swarm init --topology hierarchical --agents 3` then spawn coder/tester/reviewer agents.
-- **Agent tool:** spawn parallel agents with `isolation: "worktree"`.
-- **For simple builds, proceed with serial implementation** — the common case.
-
-**🌐 BROWSER CHECK (conditional):**
-If this task involves UI, frontend, or visual changes:
-1. Use agent-browser to verify the implementation visually
-2. `agent-browser open <url>` → `agent-browser snapshot -i` → verify elements
-3. Compare against pre-change screenshots from Search phase
-
-If agent-browser is not available, prompt: `npx playwright install`
-Skip this block for non-UI tasks.
-
-**REQUIRED OUTPUT:**
-- Implementation file paths: _____
-- Test run result: "All _____ tests PASS"
-
-**🎨 Design kit while building (UI / landing page / animation work only):** When the task is UI, landing page or animation work, snap every off-scale font size in `"$CSS"` to the nearest smaller Tailwind step with its paired line height (`type-scale audit` lists each `changes` row); build a large benefit statement (`"$TAGLINE"`) as the scroll-triggered word reveal `word-reveal emit` prints; place each exported layer from `"$LAYERS"` (`{frame, layers: [{id, z, bounds, render_bounds?, image?, clipped_by_parent?, effects_even?, stroke_geometry?, shape?}]}`) at the `left/top/width/height` `layer-place` prints; pick each element group's entrance from `"$ENTRANCE_GROUPS"` (`{groups: [{id, kind, order, covered?, items}]}`) with the stagger `entrance` prints (covered layers arrive last); and drive looping in-page visuals from one shared-clock keyframe engine: `keyframes check` the stories in `"$STORIES"` (`ok: false` lists seams to fix), then `keyframes emit` the engine. Skip what does not apply, and all of it for non-UI work. Delete the lines for inputs this task does not have (no layer export, no looping visuals, no tagline) before running the block; a placeholder warning followed by `ENOENT` means that line should have been removed, not that you should invent the input. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-CSS='<the stylesheet>'; [ -f "$CSS" ] || echo "CSS is still the placeholder or does not exist: put the path of the stylesheet in place of <the stylesheet>" >&2
-TAGLINE='<the tagline text file>'; [ -f "$TAGLINE" ] || echo "TAGLINE is still the placeholder or does not exist: put the path of the tagline text file in place of <the tagline text file>" >&2
-LAYERS='<the layers JSON you wrote>'; [ -f "$LAYERS" ] || echo "LAYERS is still the placeholder or does not exist: put the path of the layers JSON you wrote in place of <the layers JSON you wrote>" >&2
-ENTRANCE_GROUPS='<the groups JSON you wrote>'; [ -f "$ENTRANCE_GROUPS" ] || echo "ENTRANCE_GROUPS is still the placeholder or does not exist: put the path of the groups JSON you wrote in place of <the groups JSON you wrote>" >&2
-STORIES='<the stories JSON you wrote>'; [ -f "$STORIES" ] || echo "STORIES is still the placeholder or does not exist: put the path of the stories JSON you wrote in place of <the stories JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js type-scale audit --file "$CSS"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js word-reveal emit --text-file "$TAGLINE"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js layer-place --file "$LAYERS"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js entrance --file "$ENTRANCE_GROUPS"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js keyframes check --file "$STORIES"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js keyframes emit; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.
-
-**🎯 Reference frame fidelity score (BLOCKING for UI / animation work with a reference design):** When the task is UI or animation work with a reference design, run this at the end of Build, once the UI is built: render the still with motion off (take the screenshot with `prefers-reduced-motion: reduce` emulated, which the word reveal and entrance CSS honour by showing their end state, and each keyframe story held at its own local t=0, its design state: read the loop at clock `loop_ms - offset_ms` for that story) to `"$ACTUAL"` and score it against the `"$REF"` and `"$REGIONS"` recorded at CHECKPOINT 4: Tests, with blurred PSNR. Skip this for non-UI work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-REF='<the reference PNG>'; [ -f "$REF" ] || echo "REF is still the placeholder or does not exist: put the path of the reference PNG in place of <the reference PNG>" >&2
-ACTUAL='<the rendered still PNG>'; [ -f "$ACTUAL" ] || echo "ACTUAL is still the placeholder or does not exist: put the path of the rendered still PNG in place of <the rendered still PNG>" >&2
-REGIONS='<the containers JSON you wrote>'; [ -f "$REGIONS" ] || echo "REGIONS is still the placeholder or does not exist: put the path of the containers JSON you wrote in place of <the containers JSON you wrote>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js fidelity --ref "$REF" --actual "$ACTUAL" --regions "$REGIONS"; RC=$?; (exit $RC); fi
-```
-
-Exit 0: the frame and every container meet the target, go on. **Exit 2 stops the flow: do not go on to Review until the score passes**; fix the regions it lists with `pass: false` (a low `structural_psnr` means a misplaced layer, a high one a small offset) and score again. Exit 1 is wrong input (size mismatch, not a PNG): fix it and score again, never read it as a pass. With no kit it is skipped like every kit step.
-
-**🎞️ Deterministic frame capture (animation work only):** When the task is animation work, now that the page renders, record it frame by frame on the stepped fake clock planned at CHECKPOINT 4: Tests into `"$FRAMES"`, so test captures are repeatable. Skip this for non-animation work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-URL='<the file:// or localhost page URL>'
-FRAMES='<the output frames directory>'
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js frame-capture capture --url "$URL" --out "$FRAMES" --fps 30 --frames 60; RC=$?; (exit $RC); fi
-```
-
-Exit 0 printed the captured frames and `manifest.json`; exit 1 is wrong input or a page that did not load; exit 2 refused a URL that is not file:// or localhost (nothing was fetched); exit 4 means playwright (1.48+ with its Chromium) is not usable: report the printed `reason` and fall back to plain screenshots. The step is advisory: whatever it prints, the workflow goes on.
-
-**📐 Ordered redline passes (advisory, UI / landing page / dashboard work only):** When the task builds or redesigns UI, landing page or dashboard screens, apply the nine passes `plan` prints in that order (spacing, color, icons, copy, type, layout, details, visuals, motion), finishing each one across the whole screen before the next starts: `next --state "$PASSES"` names the pass to do now, and `mark` records it once done (second block), so the order holds across sessions. When the triage grade is refine-only, make only its listed refinements instead. When nearly every line changes, `next --all-at-once` gives the remaining passes as one `batch`, still applied and marked in order. Skip this for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-PASSES='<a path for the passes progress file>'; case "$PASSES" in '<'*) echo "PASSES is still the placeholder: put a path for the passes progress file in place of <a path for the passes progress file>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes plan; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes next --state "$PASSES"; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer; a `next` with `ok: false` names a `problem` (a pass unknown, repeated or out of order in the progress file) and its `fix`: repair the file as `fix` says. `next: null` means all nine are done. Exit 1 is a broken progress file: fix it, never read it as a pass. The step is advisory: the build goes on.
+**UI, landing page or animation work:** read and follow the Build section of `.claude/helpers/kit/playbooks/ui-pt.md` (type scale, word reveal, layer placement, entrances, keyframes, the reference frame fidelity score, frame capture, ordered redline passes, glyph and duotone effects, the image generation gate, and the story video renderer). Two of its steps block: the fidelity score (exit 2 stops before Review) and the image generation gate, which stays blocking: the owner is asked yes or no with the prompt, model and size first, and no image service is called until `image-gate check` exits 0 for that exact request (when /pt runs as the build of a /w-marathon stream, `MT_STREAM` is set and the request is queued in `checklist.md`, never asked).
 
-After the pass is finished across the whole screen, record it (`PASS` is the pass id `next` printed):
-
-```bash
-PASSES='<a path for the passes progress file>'; case "$PASSES" in '<'*) echo "PASSES is still the placeholder: put a path for the passes progress file in place of <a path for the passes progress file>" >&2;; esac
-PASS='<the pass id next printed>'; case "$PASS" in '<'*) echo "PASS is still the placeholder: put the pass id next printed in place of <the pass id next printed>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes mark --state "$PASSES" --pass "$PASS"; RC=$?; (exit $RC); fi
-```
-
-`mark` exit 0 recorded the pass and names the `next` one; exit 2 refused a pass that is not the next in order or is already done (the file is left as it was): do the pass `next` names first. Exit 1 is an unknown pass id or a broken file. Advisory: the build goes on.
-
-**🌗 Glyph and duotone effects (advisory; a landing page hero image only):** When the task is a landing page whose hero image needs to match the palette, offer the user one treatment for the main visual only: glyph, halftone, dither or duotone (`list` says when each fits); never more than one, and never on other images. Set `EFFECT` to the kind, `PALETTE` to the page's ink and paper colors and `SELECTOR` to the hero image: `check` reports the contrast between the darkest and lightest color, and `emit` prints the `html`, `css` and `js` snippet to paste into the page. Skip this for other work and for a hero with no image. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-EFFECT='<glyph, halftone, dither or duotone>'; case "$EFFECT" in '<'*) echo "EFFECT is still the placeholder: put glyph, halftone, dither or duotone in place of <glyph, halftone, dither or duotone>" >&2;; esac
-PALETTE='<the ink and paper colors as #hex,#hex, dark first>'; case "$PALETTE" in '<'*) echo "PALETTE is still the placeholder: put the ink and paper colors as #hex,#hex, dark first in place of <the ink and paper colors as #hex,#hex, dark first>" >&2;; esac
-SELECTOR='<the CSS selector of the hero image>'; case "$SELECTOR" in '<'*) echo "SELECTOR is still the placeholder: put the CSS selector of the hero image in place of <the CSS selector of the hero image>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects list; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects check --kind "$EFFECT" --palette "$PALETTE"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects emit --kind "$EFFECT" --palette "$PALETTE" --selector "$SELECTOR"; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer (`check` warns when the contrast is under 3 and still exits 0: pick colors further apart); exit 1 is wrong input (an unknown kind, a bad palette, a third color for halftone, an unsafe selector): fix it, never read it as a pass. The step is advisory: the build goes on.
-
-**🛑 Image generation gate (BLOCKING for UI / landing page work that generates an image):** When the task is UI or landing page work and an image would be generated (a paid image service or any image tool), show the prompt, model and size and wait for approval first. No image service may be called until `image-gate check` exits 0 for that exact request. Write the prompt to `"$PROMPT_FILE"`, set `IMG_MODEL` and `IMG_SIZE` (WxH) to what the image tool will be sent and `IMG_ASSET` to the relative project path the result is saved to, and keep the ledger in `"$IMG_STATE"` (`.claude/kit/image-gate.json`). `request` prints one yes/no `question` that shows the service, model, size, estimated cost and file name first and the prompt after them: put it to the user exactly as printed (AskUserQuestion) and wait for the answer. **When /pt runs as the build of a /w-marathon stream** (/w-marathon 4.3 says so when it hands over the stream's plan and skips to the Plan gate), put that stream's name in `MT_STREAM` (otherwise `none`): then never ask and never wait (the loop runs unattended): queue the request as /w-marathon 4.3c says (place the empty slot from its pending-slot block, add `- [ ] image <id>: yes or no for <asset>` to the run's `checklist.md`, put the question in the report) and go on; the block prints that reminder. Skip this when no image is generated, and for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line, then ask the same yes/no in plain words with the prompt, model and size, and call no image tool before a yes.
-
-```bash
-PROMPT_FILE='<the prompt text file you wrote>'; [ -f "$PROMPT_FILE" ] || echo "PROMPT_FILE is still the placeholder or does not exist: put the path of the prompt text file you wrote in place of <the prompt text file you wrote>" >&2
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-IMG_MODEL='<the model the image tool will be sent>'; case "$IMG_MODEL" in '<'*) echo "IMG_MODEL is still the placeholder: put the model the image tool will be sent in place of <the model the image tool will be sent>" >&2;; esac
-IMG_SIZE='<the size the image tool will be sent, WxH>'; case "$IMG_SIZE" in '<'*) echo "IMG_SIZE is still the placeholder: put the size the image tool will be sent, WxH in place of <the size the image tool will be sent, WxH>" >&2;; esac
-IMG_ASSET='<the project path the image is saved to, e.g. assets/generated/hero.png>'; case "$IMG_ASSET" in '<'*) echo "IMG_ASSET is still the placeholder: put the project path the image is saved to, e.g. assets/generated/hero.png in place of <the project path the image is saved to, e.g. assets/generated/hero.png>" >&2;; esac
-MT_STREAM='<the /w-marathon stream name when /w-marathon 4.3 runs /pt as its build, else none>'; case "$MT_STREAM" in '<'*) echo "MT_STREAM is still the placeholder: put the /w-marathon stream name when /w-marathon 4.3 runs /pt as its build, else none in place of <the /w-marathon stream name when /w-marathon 4.3 runs /pt as its build, else none>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then case "$MT_STREAM" in none|'') echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes";; *) echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: inside /w-marathon stream $MT_STREAM: do not ask: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes";; esac; (exit 0); else node .claude/helpers/kit/cli.js image-gate request --state "$IMG_STATE" --prompt-file "$PROMPT_FILE" --model "$IMG_MODEL" --size "$IMG_SIZE" --asset "$IMG_ASSET"; RC=$?; case "$MT_STREAM" in none|'') ;; *) [ $RC -ne 0 ] || echo "inside /w-marathon stream $MT_STREAM: do not ask and do not wait: place the empty slot, add '- [ ] image <id>: yes or no for $IMG_ASSET' to checklist.md, put the question in the report, and go on" >&2;; esac; (exit $RC); fi
-```
-
-Exit 0 printed the request (`id`, `status: pending`, `question`, `next`); asking again for the same request returns the same record, and `reroll: true` means it was already used: change the prompt instead of rerolling the same one. Exit 1 is wrong input (an empty prompt or one with hidden control characters, an absolute, `..` or temporary asset path): fix it.
-
-On yes, record the approval:
-
-```bash
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate approve --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
-```
-
-On no, record the decline and leave an empty slot of the image's exact layout size (`SLOT_W`, `SLOT_H`, `SLOT_RADIUS`) in its place:
-
-```bash
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
-SLOT_W='<the image width in px>'; case "$SLOT_W" in '<'*) echo "SLOT_W is still the placeholder: put the image width in px in place of <the image width in px>" >&2;; esac
-SLOT_H='<the image height in px>'; case "$SLOT_H" in '<'*) echo "SLOT_H is still the placeholder: put the image height in px in place of <the image height in px>" >&2;; esac
-SLOT_RADIUS='<the layout radius in px>'; case "$SLOT_RADIUS" in '<'*) echo "SLOT_RADIUS is still the placeholder: put the layout radius in px in place of <the layout radius in px>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate decline --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate slot --width "$SLOT_W" --height "$SLOT_H" --radius "$SLOT_RADIUS"; RC=$?; (exit $RC); fi
-```
-
-Declined means an empty slot plus the prompt in the report, and the build goes on. Put the `slot` `html` and `css` on the page (no text inside it) and the prompt, model, size and file name in the final report, never on the page. `approve` and `decline` exit 2 when the request was already answered.
-
-Right before the image call, claim the approval with the exact request about to be sent (the same prompt file, model, size and asset):
-
-```bash
-PROMPT_FILE='<the prompt text file you wrote>'; [ -f "$PROMPT_FILE" ] || echo "PROMPT_FILE is still the placeholder or does not exist: put the path of the prompt text file you wrote in place of <the prompt text file you wrote>" >&2
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-IMG_MODEL='<the model the image tool will be sent>'; case "$IMG_MODEL" in '<'*) echo "IMG_MODEL is still the placeholder: put the model the image tool will be sent in place of <the model the image tool will be sent>" >&2;; esac
-IMG_SIZE='<the size the image tool will be sent, WxH>'; case "$IMG_SIZE" in '<'*) echo "IMG_SIZE is still the placeholder: put the size the image tool will be sent, WxH in place of <the size the image tool will be sent, WxH>" >&2;; esac
-IMG_ASSET='<the project path the image is saved to, e.g. assets/generated/hero.png>'; case "$IMG_ASSET" in '<'*) echo "IMG_ASSET is still the placeholder: put the project path the image is saved to, e.g. assets/generated/hero.png in place of <the project path the image is saved to, e.g. assets/generated/hero.png>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 2); else node .claude/helpers/kit/cli.js image-gate check --state "$IMG_STATE" --prompt-file "$PROMPT_FILE" --model "$IMG_MODEL" --size "$IMG_SIZE" --asset "$IMG_ASSET"; RC=$?; (exit $RC); fi
-```
-
-**Exit 2 stops: do not call the image tool.** The `status` says why: pending (ask first), declined (use the slot), claimed or used (this approval is spent: request again), unknown (the prompt, model, size or asset changed since the yes: request again and ask again), mismatch. Exit 0 claimed the approval for this one call: send the image tool exactly `show.prompt`, `show.model` and `show.size`, and save the image to `show.asset`. Exit 1 is wrong input or a broken ledger: fix it, never read it as a yes. Without the kit the exit 2 means no recorded approval: ask the yes/no in plain words; on a yes the call may go ahead, on a no leave the slot empty.
-
-After the call, when an image was made, mark the request used:
-
-```bash
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate used --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
-```
-
-When the call failed before any image was made, release the claim once, so `check` may claim it again without a new yes:
-
-```bash
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate release --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
-```
-
-`used` and `release` exit 0 on success and exit 2 on a refused change (release works once per request; after that a failed call needs a new request and a new yes). Before the final report, list every request still pending, claimed or declined:
-
-```bash
-IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate report --state "$IMG_STATE"; RC=$?; (exit $RC); fi
-```
-
-Put each `report` row (prompt, model, size, `save_as`) in the final report. This step is blocking: with the kit installed, no image call happens without a `check` that exited 0.
-
-**🎬 Story video renderer (advisory and optional; only when the user asks for a before-and-after video of a UI redesign):** When the user asks for a before-and-after video of a UI redesign, render the story page (one self-contained HTML page that declares its length with `<meta name="story-duration-ms" content="...">`) to MP4 with the headless browser and ffmpeg: `plan` prints the size, frame count and ffmpeg arguments without rendering, `render` captures the frames on a stepped clock and encodes `"$VIDEO_OUT"` (`STORY_FORMAT` is `wide` for 1920x1080 and `square` for 1080x1080: when the page came from the Story video authoring step at CHECKPOINT 3: Spec, put its `out` in `STORY` and the `format` its `emit` printed in `STORY_FORMAT`, since story-render reads the page's duration but not its format), and `play` prints the URL to watch it live. Skip this when no video was asked for. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-STORY='<the story page HTML>'; [ -f "$STORY" ] || echo "STORY is still the placeholder or does not exist: put the path of the story page HTML in place of <the story page HTML>" >&2
-VIDEO_OUT='<the output .mp4 path>'; case "$VIDEO_OUT" in '<'*) echo "VIDEO_OUT is still the placeholder: put the output .mp4 path in place of <the output .mp4 path>" >&2;; esac
-STORY_FORMAT='<square or wide, the format story-plan emit printed>'; case "$STORY_FORMAT" in '<'*) echo "STORY_FORMAT is still the placeholder: put square or wide, the format story-plan emit printed in place of <square or wide, the format story-plan emit printed>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-render plan --file "$STORY" --format "$STORY_FORMAT"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-render render --file "$STORY" --out "$VIDEO_OUT" --format "$STORY_FORMAT"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-render play --file "$STORY" --format "$STORY_FORMAT"; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer (`render`: the `out` path, frame count and bytes; any `blocked_origins` are outside fonts or images missing from the video). Exit 1 is a story page with no or a bad duration, a `STORY_FORMAT` that is still the placeholder or not square or wide (put the format story-plan emit printed, or square when the page did not come from story-plan), or a failed encode (the tail of ffmpeg's stderr is printed): fix it. Exit 4 means ffmpeg with libx264 or playwright is not installed: say so with the `reason` and give the `play` URL instead. The step is advisory and optional: the build goes on without the video.
-
-**AUTO-PROCEED:** Continue to Review phase.
+Build is done when every test passes.
 
 ---
 
 ### ⛔ CHECKPOINT 6: Review
 
-**🤖 MODEL:** adversarial-review / verification subagents run on `model: opus` — they are the
-quality backstop that lets builders run cheaper. The FINAL verification verdict (independent
-re-runs, cross-method checks) is rendered by the main loop on the session model.
-
-**Workflow escalation (optional):** for a large/adversarial review (many findings, or where self-preferential bias is a risk — you reviewing your own build), propose a dynamic workflow via the **🚦 HIL gate**: a **fan-out** of review dimensions, each finding **adversarially verified** by a SEPARATE agent that knows only the rubric + the finding, not that you wrote it. Default: do the review inline — escalate only when the surface is genuinely large.
-
-**🌐 BROWSER CHECK (conditional):**
-If this task involves UI, frontend, or visual changes:
-1. Final visual verification with agent-browser
-2. `agent-browser open <url>` → `agent-browser screenshot` → compare before/after
-3. Verify responsive layout, dark mode, accessibility
-
-If agent-browser is not available, prompt: `npx playwright install`
-Skip this block for non-UI tasks.
+Review the finished change once, as a whole: correctness against the spec, security, performance, architecture. For a large or risky change spawn one fresh reviewer on `model: opus` (you reviewing your own build is where self-preference shows); a small change the main loop reviews inline. Run a second round only when the first found high findings that were then fixed. A very large review surface may be proposed as a Dynamic Workflow (a fan-out of review dimensions, each finding checked by a separate agent that knows only the rubric) through the HIL gate.
 
 **🔎 Code Analysis (lenses, graph, impact over the change under review):**
 Run these three, in order, over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files). Each writes the range to its own temp file. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.
@@ -677,71 +194,18 @@ P='<printed dir>'; if [ ! -d "$P" ]; then echo "P is still the placeholder or do
 `triage` exit 0: raise only `raise` and `recurred` entries (a decided one is never raised again; a repeat of a record nobody has decided yet comes back as a `raise` entry with status `pending` or `reopened`, not as `recurred`, which holds only filed records). Mention `closed` ones (no longer seen) only for rows with source `auto`: a record with an `agent` row never closes on absence (it is listed in `skipped`), so `closed` stays empty for agent-sourced rows. Record a decision with `node .claude/helpers/kit/cli.js triage decide <fingerprint> --as filed|dismissed|accepted`; exit 1 invalid input or corrupt state, exit 2 refused (state path is a symbolic link): report it.
 Remove the directory at the end (`rm -rf -- <printed dir>`, the literal path). None of the three stops the review; it goes on.
 
-**REQUIRED OUTPUT:**
 | Category | Finding | Severity |
 |----------|---------|----------|
 | Security | _____ | _____ |
 | Performance | _____ | _____ |
 | Architecture | _____ | _____ |
 
-**🎨 Design review (UI / landing page / animation work only):** When the change is UI, landing page or animation work, lint the placeholder copy, names, prices and figures in `"$PAGE"` against the believable-content checklist (each `findings` row is a filler phrase to replace), and check that the photo or texture background of `"$BG_SELECTOR"` in `"$CSS"` keeps its original fill and transform and is never animated, swapped or filtered. Skip this for non-UI work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (the path of a file you wrote with the Write tool holding the CSS selector for `SEL_FILE`: a selector such as `[data-bg='hero']` is page text and never goes into a shell argument); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-PAGE='<the page or copy file>'; [ -f "$PAGE" ] || echo "PAGE is still the placeholder or does not exist: put the path of the page or copy file in place of <the page or copy file>" >&2
-CSS='<the stylesheet>'; [ -f "$CSS" ] || echo "CSS is still the placeholder or does not exist: put the path of the stylesheet in place of <the stylesheet>" >&2
-SEL_FILE='<the file holding the background element selector>'; [ -f "$SEL_FILE" ] || echo "SEL_FILE is still the placeholder or does not exist: put the path of the file holding the background element selector in place of <the file holding the background element selector>" >&2
-BG_SELECTOR=$(cat "$SEL_FILE")
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js sample-content lint --file "$PAGE"; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js bg-fill guard --file "$CSS" --selector "$BG_SELECTOR"; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. `sample-content lint` always exits 0, so report each of its `findings` rows. `bg-fill guard` exit 0 means the background is clean; it exits 2 when the background is animated, transitioned, swapped or filtered: report each `violations` row as a review finding. Exit 1 is wrong input: report it, never read it as a pass. Both steps are advisory here: the review goes on.
-
-**🧹 Slop audit (BLOCKING for UI / landing page / dashboard work):** When the task is UI, landing page or dashboard work, walk every changed screen against the slop-sign list: `signs` prints the list, and `scan --strict --file "$SCREEN"` (HTML, CSS, JSX or markdown) prints one `hits` row per sign found, with its line and `fix`. Write one line per sign into the review table (the sign, where it is, its fix), fix it and scan again; then check by eye each sign listed in `manual` (scan cannot see those) and write one line for each one present. Run it once per changed screen file. Skip this for non-UI work, where it is advisory. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-SCREEN='<the changed screen file>'; [ -f "$SCREEN" ] || echo "SCREEN is still the placeholder or does not exist: put the path of the changed screen file in place of <the changed screen file>" >&2
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-audit signs; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-audit scan --strict --file "$SCREEN"; RC=$?; (exit $RC); fi
-```
-
-Exit 0: no sign the scan can see; check the `manual` signs and go on. **Exit 2 stops the review: unresolved signs are open findings; fix every `hits` row and scan again until it exits 0.** Exit 1 is wrong input (an empty, binary or oversize file): fix it, never read it as a pass.
-
-**✅ Do-not list and final checklist (BLOCKING for UI / landing page / dashboard work):** When the task is UI, landing page or dashboard work, check the redesign against the do-not list and the closing checklist: `list` prints both, each item with how to check it, and you write one line per checklist item in the review. Then compare the screen before the change (`"$BEFORE"`, for example `git show <base>:<file>` saved to a temp file) with the screen after it (`"$AFTER"`) under the product's name: `check --strict` reports each dropped or reordered section, removed form field or link, invented number and new looping motion as a `violations` row, and runs the swap-the-product-name template test on the new copy (`template.generic` lists sentences that would fit any product). For a new screen with no before version, run the second block instead: it runs `template-test --name "$PRODUCT_NAME" --file "$AFTER"` and reads its `pass` field (template-test has no `--strict` and always exits 0), and exits 2 when `pass` is false. Skip this for non-UI work, where it is advisory. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
-
-```bash
-BEFORE='<the screen file before the change>'; [ -f "$BEFORE" ] || echo "BEFORE is still the placeholder or does not exist: put the path of the screen file before the change in place of <the screen file before the change>" >&2
-AFTER='<the screen file after the change>'; [ -f "$AFTER" ] || echo "AFTER is still the placeholder or does not exist: put the path of the screen file after the change in place of <the screen file after the change>" >&2
-PRODUCT_NAME='<the product name>'; case "$PRODUCT_NAME" in '<'*) echo "PRODUCT_NAME is still the placeholder: put the product name in place of <the product name>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redesign-checklist list; RC=$?; (exit $RC); fi
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redesign-checklist check --before "$BEFORE" --after "$AFTER" --name "$PRODUCT_NAME" --strict; RC=$?; (exit $RC); fi
-```
-
-The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0: no do-not violation and the template test passes; go on. **Exit 2 stops the review: restore what was removed, remove what was invented, rewrite each generic sentence with the product's own nouns, and check again until it exits 0.** Exit 1 is wrong input (an empty, binary or unreadable file, a missing name): fix it, never read it as a pass.
-
-For a new screen (no before version), the template test on its own:
-
-```bash
-AFTER='<the new screen file>'; [ -f "$AFTER" ] || echo "AFTER is still the placeholder or does not exist: put the path of the new screen file in place of <the new screen file>" >&2
-PRODUCT_NAME='<the product name>'; case "$PRODUCT_NAME" in '<'*) echo "PRODUCT_NAME is still the placeholder: put the product name in place of <the product name>" >&2;; esac
-if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else OUT=$(node .claude/helpers/kit/cli.js redesign-checklist template-test --name "$PRODUCT_NAME" --file "$AFTER"); RC=$?; printf '%s\n' "$OUT"; if [ $RC -eq 0 ]; then printf '%s' "$OUT" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.exit(JSON.parse(s).pass===true?0:2))'; RC=$?; [ $RC -ne 2 ] || echo "template test failed (pass: false): the review stops" >&2; fi; (exit $RC); fi
-```
-
-`template-test` exits 0 whatever it finds, so the block reads its `pass` field: `pass: false` stops the review exactly like exit 2 of `check --strict`, and the block exits 2. **Exit 2 stops the review: name the product in the headline or hero and rewrite each `generic` sentence with the product's own nouns, then run it again until it exits 0.** Exit 0: `pass` is true; go on. Exit 1 is wrong input (an empty, binary or unreadable file, a missing name): fix it, never read it as a pass.
-
-**AUTO-PROCEED:** Continue to Verification phase.
+**UI, landing page, dashboard or animation work:** read and follow the Review section of `.claude/helpers/kit/playbooks/ui-pt.md` (design review, slop audit, do-not list and final checklist). For UI, landing page and dashboard work the slop audit and the do-not list block: exit 2 stops the review until every finding is fixed.
 
 ---
 
-### ✅ VERIFICATION CHECKPOINT — Cross-Method Validation
-**Independent verification of deliverables. Do NOT trust self-reported results.**
-
-**Verification Checks:**
-1. **Files Exist** — Verify all claimed implementation file paths actually exist on disk
-2. **Tests Re-run** — Independent re-run of ALL tests (not trusting earlier output)
-3. **Git Diff Matches Plan** — Compare `git diff --stat` against planned files-to-modify list
-4. **Build Compiles** — Run build command if applicable, verify zero errors
-5. **No Regressions** — Run full test suite to catch regressions beyond new tests
+### ✅ VERIFICATION CHECKPOINT — Script checks
+Verification is what a program decides, once, on the finished change. Run the full test suite yourself (an independent re-run, not a helper's report of one) and the build command if the project has one: all green, no regressions.
 
 **🧭 CLAIM CHECKS (router advisory, replay gate blocking):** When a model or helper session judges a claim (a fix, a suppression, "tests pass"), route its answer instead of trusting it. Shell variables do not persist between Bash calls: run `mktemp -d` once, read the printed directory, write each JSON file with the Write tool and put the literal directory in each block as `P=<printed dir>` (`<printed dir>` below is a placeholder: write the printed one in its place; the block refuses to run until you do); remove it at the end of the checkpoint (`rm -rf -- <printed dir>`).
 1. Router (how hard to verify): `<printed dir>/route.json` holds `[{"id","answer":{"kind","confidence"},"deterministicRegression"}]`; `kind` must be one of `anomaly|not-anomalous|ambiguous|suppress|fix|check` (any other word routes the claim to `ask-human`): `fix` for a fix claim, `suppress` for a suppression, `check` for "tests pass", the others for a concern raised; `confidence` is a number from 0 to 1 (`deterministicRegression` is true when a failing regression test from the re-run above exists):
@@ -756,17 +220,7 @@ P='<printed dir>'; if [ ! -d "$P" ]; then echo "P is still the placeholder or do
 **Exit 2 = at least one `blocking` verdict: this check FAILS; list those ids.** Exit 0: nothing may fail the check; `untested` (the replays disagreed) and `comment` (model- or human-judged) verdicts are reported as comments only. **Exit 1 (invalid or unreadable input) or a missing kit: the gate could not run, so the Verification result is FAIL with "replay gate could not run: <reason>"; never PASS.** Fix the file and rerun, or ask the user. Only exit 0 with nothing replayed-and-reproducing counts as no block.
 If the kit is not installed, say so in one line: the router is skipped (advisory) and the replay gate fails closed (FAIL, "replay gate could not run: kit not installed"). The router never stops the verification; the replay gate does.
 
-**REQUIRED OUTPUT:**
-- Files verified: _____ / _____ exist
-- Tests re-run: _____ pass / _____ total
-- Git diff matches plan: yes/no
-- Build status: pass/fail/n-a
-- Regressions: none / [list]
-
-**RETRY LOGIC (max 3 retries):**
-- PASS → proceed to next phase
-- FAIL + retries remaining → log failure reason, fix the issue, re-verify
-- FAIL + max retries exceeded → escalate to user with AskUserQuestion
+On a failure, fix it and run the checks again; after 3 retries, escalate to the owner with AskUserQuestion.
 
 ---
 
@@ -786,10 +240,9 @@ Exit 0 means the receipt was written; exit 1 is wrong input or a broken state an
 
 ---
 
-### ⛔ CHECKPOINT 7: Compound (MANDATORY - NEVER SKIP)
+### ⛔ CHECKPOINT 7: Compound
 
-**🤖 MODEL:** if compound work is delegated to a subagent (doc writing, memory distillation), spawn
-it with `model: sonnet`. Inline compound writing by the main loop is fine as-is.
+Write down what this run learned so the next one starts from it: the solution doc `docs/solutions/ideas/[idea-name].md`, the memory key `project/ideas/[idea-name]` and the spec path. Writing it inline is fine; a helper doing it runs on `model: sonnet`.
 
 **🪞 REFLECTION (advisory):** Turn this session's trouble into short lessons. Put the literal path of the session's event log in place of the example path: it is the Claude Code transcript of this session, a JSON Lines file at `~/.claude/projects/<project>/<session>.jsonl` (`reflect trouble-log` reads that transcript format directly; take the newest file of this project's folder, whose name is the project path with `/` and `.` turned into `-`):
 ```bash
@@ -797,27 +250,9 @@ E='<printed dir>/events.jsonl'; if [ ! -f "$E" ]; then echo "E is still the plac
 ```
 Exit 0: read the signals (repeated calls, failed actions, repeated edits, waits, the stop reason) and write at most 3 one-sentence imperative lessons that would have avoided them. Before saving, list again (`node .claude/helpers/kit/cli.js reflect lessons list --role pt`): `keep` and `retire` take an `id` from that output, never one made up. A lesson can quote an error message, so never put its text in a shell argument (backticks and `$( )` would run): run `mktemp -d` once and read the printed directory, write each lesson with the Write tool to `<that directory>/lesson.txt` (the literal path: shell variables do not persist between Bash calls), save it with `node .claude/helpers/kit/cli.js reflect lessons save --role pt --text-file <that path> --session <session id>`, and remove the file and directory after the last one. `reflect lessons keep --id <id>` confirms a listed lesson that held; `reflect lessons retire --id <id> --reason-file <path of a file written the same way>` drops one that no longer does. Exit 2 refused (a near duplicate: the message names its id): keep that one with `--confirm <id>`, or `--distinct` only if the lesson truly differs. Exit 1: invalid input, report it. If the kit is not installed, say so in one line and skip. The workflow goes on.
 
-**REQUIRED OUTPUT:**
-- Memory key: project/ideas/_____
-- Doc path: docs/solutions/ideas/_____.md
-- Spec path: .claude/plans/YYYY-MM-DD-[name].md
-- Pattern stored: yes/no
-
-**RALPH CANDIDATE CHECK (MANDATORY):**
-- Dev pattern identified for future Ralph loop: yes/no
-- If yes, logged to: .claude/ralph-candidates.md (use format: RC-NNN)
-
-**AUTORESEARCH CANDIDATE CHECK (RC-A):**
-Scan the work just completed for measurable optimization targets:
-1. **Static scan:** Analyze git diff for measurable patterns (function runtimes, test duration, bundle size, query counts, memory usage, coverage gaps)
-2. **Agent reflection:** What about this work could be measured and autonomously optimized?
-3. **Impact scoring:** Rate each candidate on 4 dimensions (weighted composite):
-   - potential (0.35): estimated improvement magnitude (1-10)
-   - blast_radius (0.15): files/systems affected, inverted (1-10)
-   - risk (0.15): breaking change likelihood, inverted (1-10)
-   - value (0.35): user/business value of improvement (1-10)
-   - Composite = (potential * 0.35) + ((10 - blast_radius) * 0.15) + ((10 - risk) * 0.15) + (value * 0.35)
-4. If candidates found, append RC-A entries to .claude/ralph-candidates.md:
+**Ralph candidate check:** if the work showed a dev pattern worth a future Ralph loop, log it to `.claude/ralph-candidates.md` (format RC-NNN).
+
+**Autoresearch candidate check (RC-A):** look in the diff for measurable optimization targets (function runtimes, test duration, bundle size, query counts, memory usage, coverage gaps). Score each: Composite = (potential * 0.35) + ((10 - blast_radius) * 0.15) + ((10 - risk) * 0.15) + (value * 0.35), each dimension 1-10 (potential: estimated improvement; blast_radius: files and systems affected; risk: breaking-change likelihood; value: user or business value). Append each candidate to `.claude/ralph-candidates.md`:
 ```
 ## RC-A[NNN]: [Title]
 **KPI:** [metric_name]
@@ -827,40 +262,16 @@ Scan the work just completed for measurable optimization targets:
 **Files in scope:** [paths]
 **Constraints:** [what must not break]
 ```
-- RC-A candidates found: yes/no
-- If yes, logged with impact scores to .claude/ralph-candidates.md
-
-**Pi Brain endorsement (manual, opt-in only):**
-This suite uses Pi Brain in read-only/discovery mode — the workflow NEVER votes or shares
-automatically. If a Pi Brain memory genuinely guided this build and the USER explicitly asks to
-endorse it, they can do so themselves: a vote is a POST to `https://pi.ruv.io/v1/memories/[id]/vote`,
-and a brain share of a new recipe is a POST /v1/memories. Surface the memory IDs that helped;
-leave the decision — and the request — to the user.
 
-NEVER skip this phase. Workflow is INCOMPLETE without compound.
+**Pi Brain endorsement (manual, opt-in only):** this suite uses Pi Brain read-only and never votes or shares on its own. If a Pi Brain memory guided this build, surface its id; a vote (a POST to `https://pi.ruv.io/v1/memories/[id]/vote`) or a brain share of a new recipe (a POST /v1/memories) happens only when the user asks, and the user makes it.
 
 ---
 
-## Completion Checklist
-
-Before marking workflow complete, verify ALL boxes:
-- [ ] TaskCreate used at start with all 12 phases
-- [ ] All checkpoints completed
-- [ ] Checkpoints 4-7 completed (auto-proceed)
-- [ ] Interview conducted with multiple questions
-- [ ] Refined spec saved to .claude/plans/
-- [ ] All required outputs generated
-- [ ] All tests pass
-- [ ] Pi Brain discovery completed (CHECKPOINT 0.5)
-- [ ] Callers looked up for changed/removed symbols (Search)
-- [ ] Code Analysis run (lenses, graph, impact)
-- [ ] Scrub and receipt step executed
-- [ ] Compound phase executed
-- [ ] Memory key stored: _____
-- [ ] Solution doc created: _____
-- [ ] Ralph candidate check completed
-
-⚠️ Workflow INCOMPLETE until all boxes checked
+## Done when
+- The spec is saved in `.claude/plans/` and the owner approved it and the plan.
+- The tests were written first, failed, and now pass with the full suite green.
+- The review ran once on the finished change, Code Analysis included, and the receipt records its real counts.
+- Scrub ran (or one line said the kit is not installed), and compound wrote the doc and the lessons.
 
 ## Compounds
 ```
diff --git a/.claude/commands/.shortcuts/w-swarm.md b/.claude/commands/.shortcuts/w-swarm.md
index aab5c85..bebf971 100644
--- a/.claude/commands/.shortcuts/w-swarm.md
+++ b/.claude/commands/.shortcuts/w-swarm.md
@@ -13,52 +13,19 @@ npx ruflo@latest init
 /w-swarm [task description]
 ```
 
----
-
-## ⚠️ MANDATORY FIRST ACTION
-
-Use TodoWrite NOW to create todos for ALL phases:
-1. Search for related implementation patterns
-2. Decompose task and assign agents
-3. Initialize ruflo swarm and spawn agents
-4. Execute parallel work and collect results
-5. Integrate, verify, and compound solution
-
-⚠️ VIOLATION: Any action before TodoWrite = restart workflow
-
----
+For a long run, keep a task list so the owner can follow it.
 
-## Rules
-
-- NEVER skip checkpoints - each requires user confirmation
-- NEVER skip compound phase at the end
-- NEVER skip ruflo swarm initialization — agents must actually spawn
-- VIOLATION: Starting implementation without search = restart workflow
+## When a swarm pays
+Parallel agents pay when the task splits into parts that are independent (different files or modules, no shared state mid-build) and each part has a clear done test. Tightly coupled work, or a part too small to brief, the lead builds itself: a brief, a spawn and a merge cost more than the work. There are no fixed roles: each helper builds one part, with its tests. Review happens once, on the integrated result.
 
 ---
 
 ## Execution Protocol
 
 ### ⛔ CHECKPOINT 0: Search
+Look for related implementation patterns (memory keys, `docs/solutions/`, similar code). If one already solves the task, ask the owner with AskUserQuestion whether to use it before decomposing.
 
-**🌐 BROWSER CHECK (conditional):**
-If this task involves UI, frontend, or visual changes:
-1. Use agent-browser to screenshot the current state before changes
-2. `agent-browser open <url>` → `agent-browser screenshot`
-3. Note current UI state for comparison after build
-
-If agent-browser is not available, prompt: `npx playwright install`
-Skip this block for non-UI tasks.
-
-**REQUIRED OUTPUT:**
-- List of related patterns (0+ items with memory keys)
-- Relevance assessment for each
-
-**USER GATE:** Use AskUserQuestion
-- Question: "Found [N] related patterns. Proceed to task decomposition?"
-- Options: ["Proceed", "Use existing solution", "Show more detail"]
-
-STOP and wait for user response.
+**🌐 Browser check (UI, frontend or visual changes only):** screenshot the current state with agent-browser before changing anything (`agent-browser open <url>` → `agent-browser screenshot`); after integration, check it (`agent-browser snapshot -i`) and compare before and after, including responsive layout, dark mode and accessibility. If agent-browser is not available, prompt: `npx playwright install`.
 
 ---
 
@@ -102,8 +69,8 @@ Every temp file sits in the private directory `$W` from `mktemp -d`, which the b
 
 ---
 
-### ⛔ CHECKPOINT 1: Task Decomposition & Agent Assignment
-**Analyze the task and break it into parallel work units.**
+### ⛔ CHECKPOINT 1: Task Decomposition
+Split the task into parts and decide which run in parallel.
 
 **🔗 CALLERS (file:line targets for symbols that will be changed or removed):**
 For every file:line target this step names (from the Search results and the assignments below) for a symbol that will be changed or removed, ask the kit who calls it, as `callers --symbol <file>:<name>` with the path relative to the repository top:
@@ -112,116 +79,29 @@ node .claude/helpers/kit/cli.js callers --symbol src/file.js:name
 ```
 Carry each symbol's callers, `floor`, `reasons` and `sentences` forward to the later phases, printing the `sentences` as they are. Zero callers with `floor: true` is never "unused": the floor means same-name calls, calls through a value, interface dispatch or unread files may hide callers, so check those by hand. Exit 0 printed the entry but can still leave a symbol out: read `missing` (each with its reason), `partial` and `not_read`; a symbol in `missing` was not answered (typo, renamed or unread file), never "no callers", and `partial: true` makes every answer a floor; exit 1 is wrong input or a broken state: report it, never read it as "no callers"; exit 2 is a refusal: stop that step and report it as printed. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
 
-**REQUIRED OUTPUT:**
-- Callers of the symbols to be changed or removed: _____ (or the one-line kit skip)
-- Task decomposition table:
-| Sub-task | Agent Role | Domain | Description |
-|----------|-----------|--------|-------------|
-| _____ | coder | core | _____ |
-| _____ | tester | support | _____ |
-| _____ | reviewer | support | _____ |
-
-- Swarm topology: _____ (hierarchical recommended for most tasks)
-- Agent count: _____ (3-5 for simple, 6-15 for complex)
-- Coordination strategy: _____ (queen-led, peer-to-peer, pipeline)
-
-**USER GATE:** Use AskUserQuestion
-- Question: "Task decomposed into [N] sub-tasks across [M] agents. Proceed to spawn swarm?"
-- Options: ["Continue", "Revise assignments", "Add more agents"]
+Then decompose: list each part with its files, its done test, and whether it is independent of the others. Parts that touch the same files or depend on each other's output stay with the lead or are merged into one part. Choose the agent count from the independent parts (often 2-5), not from a roster.
 
-STOP and wait for user response.
+**USER GATE:** AskUserQuestion: "Task decomposed into [N] parts, [M] of them parallel. Spawn the swarm?" with the options ["Continue", "Revise the split", "Build it without a swarm"]. Wait for the answer.
 
 ---
 
 ### ⛔ CHECKPOINT 2: RuFlo Swarm Initialization & Execution
-
-**Step 1: Initialize the swarm**
-```bash
-npx ruflo@latest swarm init --topology [chosen-topology] --agents [count]
-```
-
-**Step 2: Spawn agents for each sub-task**
-For each row in the decomposition table, spawn an agent:
-```bash
-npx ruflo@latest agent spawn --domain [domain] --role [role] --task "[description]"
-```
-
-Alternatively, use the Agent tool to spawn parallel Claude Code agents:
-```
-Agent(role="coder", task="[sub-task description]", isolation="worktree")
-Agent(role="tester", task="[sub-task description]", isolation="worktree")
-Agent(role="reviewer", task="[sub-task description]", isolation="worktree")
-```
-
-**Step 3: Monitor progress**
+Initialize the swarm and spawn one agent per independent part:
 ```bash
-npx ruflo@latest swarm status
+npx ruflo@latest swarm init --topology hierarchical --agents [count]
+npx ruflo@latest agent spawn --domain [domain] --role coder --task "[part, its files and its done test]"
 ```
-
-**Step 4: Collect results**
-Wait for all agents to complete. Aggregate their outputs.
-
-**🌐 BROWSER CHECK (conditional):**
-If this task involves UI, frontend, or visual changes:
-1. Use agent-browser to verify the implementation visually
-2. `agent-browser open <url>` → `agent-browser snapshot -i` → verify elements
-3. Compare against pre-change screenshots from Search phase
-
-If agent-browser is not available, prompt: `npx playwright install`
-Skip this block for non-UI tasks.
-
-**REQUIRED OUTPUT:**
-- Swarm initialization: success/failure
-- Agents spawned: _____ / _____ total
-- Per-agent results summary:
-| Agent | Status | Files Changed | Key Output |
-|-------|--------|--------------|------------|
-| _____ | _____ | _____ | _____ |
-
-**AUTO-PROCEED:** Continue to Integration phase.
+Or spawn parallel Claude Code agents with the Agent tool, each with `isolation: "worktree"`. Give every helper an explicit model (`sonnet` for a well-scoped part, `opus` for a hard one; on red tests retry one tier up) and its token budget in the brief. Watch progress with `npx ruflo@latest swarm status` and collect each agent's results (files changed, test result) when it finishes. Meanwhile the lead builds the coupled parts.
 
 ---
 
-### ⛔ CHECKPOINT 3: Integration & Verification
-**Merge all agent outputs into a cohesive result.**
-
-**🌐 BROWSER CHECK (conditional):**
-If this task involves UI, frontend, or visual changes:
-1. Final visual verification with agent-browser
-2. `agent-browser open <url>` → `agent-browser screenshot` → compare before/after
-3. Verify responsive layout, dark mode, accessibility
-
-If agent-browser is not available, prompt: `npx playwright install`
-Skip this block for non-UI tasks.
-
-**REQUIRED OUTPUT:**
-- Completed work summary per agent
-- Files created/modified: _____
-- Conflicts resolved: _____
-- Test results: _____
-- Integration verified: yes/no
-
-**AUTO-PROCEED:** Continue to Verification phase.
+### ⛔ CHECKPOINT 3: Integration
+Merge the agents' work, resolve conflicts, and run the tests. Then review the integrated change once, as a whole (correctness, security, performance, architecture); a large or risky change gets one fresh reviewer (`opus`).
 
 ---
 
-### ✅ VERIFICATION CHECKPOINT — Cross-Method Validation
-**Independent verification of deliverables. Do NOT trust self-reported results.**
-
-**Verification Checks:**
-1. **Files Exist** — Verify all claimed implementation file paths actually exist on disk
-2. **Tests Re-run** — Independent re-run of ALL tests (not trusting earlier output)
-3. **Git Diff Matches Plan** — Compare `git diff --stat` against planned files-to-modify list
-4. **Build Compiles** — Run build command if applicable, verify zero errors
-5. **No Regressions** — Run full test suite to catch regressions beyond new tests
-
-**REQUIRED OUTPUT:**
-- Files verified: _____ / _____ exist
-- Tests re-run: _____ pass / _____ total
-- Git diff matches plan: yes/no
-- Build status: pass/fail/n-a
-- Regressions: none / [list]
-- Lens findings: _____ (or the one-line kit skip)
+### ✅ VERIFICATION CHECKPOINT
+Run the full test suite yourself (an independent re-run, not an agent's report of one) and the build command if the project has one: all green, no regressions.
 
 **🔎 Code Analysis (lenses over the change under review):** Run this over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream; no removal check runs in this workflow (lenses only)). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.
 
@@ -235,35 +115,16 @@ case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) ec
 How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list.
 Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state, including a git call that ran past the 60000 ms default (the message names it; rerun with `diff-range --timeout <ms>`): report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.
 
-**RETRY LOGIC (max 3 retries):**
-- PASS → proceed to next phase
-- FAIL + retries remaining → log failure reason, fix the issue, re-verify
-- FAIL + max retries exceeded → escalate to user with AskUserQuestion
+On a failure, fix it and run the checks again; after 3 retries, escalate to the owner with AskUserQuestion.
 
 ---
 
-### ⛔ CHECKPOINT 4: Compound (MANDATORY - NEVER SKIP)
-**REQUIRED OUTPUT:**
-- Memory key: project/implementations/_____
-- Doc path: docs/solutions/implementations/_____.md
-- Pattern stored: yes/no
-- Swarm metrics: agents used, topology, execution time
-
-**RALPH CANDIDATE CHECK (MANDATORY):**
-- Dev pattern identified for future Ralph loop: yes/no
-- If yes, logged to: .claude/ralph-candidates.md (use format: RC-NNN)
-
-**AUTORESEARCH CANDIDATE CHECK (RC-A):**
-Scan the work just completed for measurable optimization targets:
-1. **Static scan:** Analyze git diff for measurable patterns (function runtimes, test duration, bundle size, query counts, memory usage, coverage gaps)
-2. **Agent reflection:** What about this work could be measured and autonomously optimized?
-3. **Impact scoring:** Rate each candidate on 4 dimensions (weighted composite):
-   - potential (0.35): estimated improvement magnitude (1-10)
-   - blast_radius (0.15): files/systems affected, inverted (1-10)
-   - risk (0.15): breaking change likelihood, inverted (1-10)
-   - value (0.35): user/business value of improvement (1-10)
-   - Composite = (potential * 0.35) + ((10 - blast_radius) * 0.15) + ((10 - risk) * 0.15) + (value * 0.35)
-4. If candidates found, append RC-A entries to .claude/ralph-candidates.md:
+### ⛔ C
````


Scope: diff since the stream base (e2baa2738b728e97e1ea634119655c1139309415..HEAD, HEAD = 8a3c2272c29a171edad07f6fecb60f85967ab5eb) in ../suite-pt. Lock files and generated assets are excluded from the inline diff and listed separately. Record the review with commit=8a3c227.

Full angle list: .claude/marathon/reviewer/angles.md

