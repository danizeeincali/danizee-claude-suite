# /w-tdd-swarm

Full TDD Swarm: plan the feature, write failing tests, build until they pass, review the finished change once, then compound the solution.

## Usage
```
/w-tdd-swarm [feature description]
```

For a long run, keep a task list so the owner can follow it.

## What holds the quality bar
- Tests are written and fail before Build starts; Build ends when they pass. A test is never loosened to make it pass.
- One review of the finished change, not a reviewer on every step; a second round only when the first found high findings that were then fixed.
- Verification is what a program decides (the full test run, scrub, the push gate), not a re-check of what tests and git already show.
- Compound closes every run.

---

## Execution Protocol

### ⛔ CHECKPOINT 0: Search
Look for past solutions (memory keys, `docs/solutions/`, similar code). If one already covers the task, ask the owner with AskUserQuestion whether to use it before planning. Optionally search Pi Brain for public knowledge too:
```bash
curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=[feature description]" --data top_k=3
```

**🌐 Browser check (UI, frontend or visual changes only):** screenshot the current state with agent-browser before changing anything (`agent-browser open <url>` → `agent-browser screenshot`); after Build, check it (`agent-browser snapshot -i`) and compare before and after, including responsive layout, dark mode and accessibility. If agent-browser is not available, prompt: `npx playwright install`.

---

### ⛔ CHECKPOINT 1: Plan
Write the architecture (3-5 bullets), the files to create or change, and the approach with its reasons.

**USER GATE:** AskUserQuestion: "Plan complete. Proceed to Spec?" with the options ["Continue", "Revise plan", "Show more detail"]. Wait for the answer.

---

### ⛔ CHECKPOINT 2: Spec
Write numbered acceptance criteria and the test cases that prove each one.

---

### ⛔ CHECKPOINT 3: Tests
Write the tests and run them. Build is blocked until every new test runs and fails for the reason the spec gives; keep the failure output.

---

### ⛔ CHECKPOINT 4: Build
Make the failing tests pass.

The lead builds small or tightly coupled work itself; that is the common case. Parallel helpers pay only for independent parts that each have their failing tests ready: spawn one builder per part, each in its own worktree (`isolation: "worktree"`), with the Agent tool or a RuFlo swarm (`npx ruflo@latest swarm init --topology hierarchical --agents <n>`, then one `npx ruflo@latest agent spawn --domain <domain> --role coder --task "<part>"` per part). Give each helper an explicit model (`sonnet` for a well-scoped part, `opus` for a hard one; on red tests retry one tier up) and its token budget in the brief. Build is done when every test passes.

---

### ⛔ CHECKPOINT 5: Review
Review the finished change once, as a whole: correctness against the spec, security, performance, architecture. The two standing checks of `.claude/helpers/kit/playbooks/fix-the-rule.md` (Review section) run on every review. A large or risky change gets one fresh reviewer (`opus`); a small one the lead reviews inline.

| Category | Finding | Severity |
|----------|---------|----------|
| Security | _____ | _____ |
| Performance | _____ | _____ |
| Architecture | _____ | _____ |

**🔎 Code Analysis (lenses and impact over the change under review):** Run these two, in order, over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream: then `removed_with_live_callers` cannot find removals, so say the removal check did not run). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.

1. Lenses: which review rules apply to the changed files.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else D=$(mktemp 2>/dev/null) && [ -n "$D" ] || { echo "mktemp failed: no temp file for the range" >&2; D=; RC=1; }
if [ -n "$D" ]; then node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) echo "no change to review"; RC=0;; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; fi; [ -z "$D" ] || rm -f "$D"; (exit $RC); fi
```

2. Impact: what depends on the change. The base is resolved once into `B` and given to both `diff-range` and `impact` so they cannot disagree.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else B=$(node .claude/helpers/kit/cli.js diff-range --base-only); RC=$?
if [ $RC -ne 0 ] || [ -z "$B" ]; then [ $RC -eq 0 ] && RC=1; echo "diff-range --base-only failed (exit $RC): the base was not resolved" >&2; else D=$(mktemp 2>/dev/null) && [ -n "$D" ] || { echo "mktemp failed: no temp file for the range" >&2; D=; RC=1; }
if [ -n "$D" ]; then node .claude/helpers/kit/cli.js diff-range --base "$B" > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js impact --diff "$D" --base "$B"; RC=$?;; 3) echo "no change to review"; RC=0;; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; fi; [ -z "$D" ] || rm -f "$D"; fi; (exit $RC); fi
```

How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list. For impact, check every entry of `removed_with_live_callers` (a removal with a caller left behind is a defect until shown otherwise), the `risk` level with its `reasons` and every row of `cuts`; when `risk.lower_bound` is true or `cuts` is not empty the level is a floor, never write "nothing else is affected". Print each symbol's `sentences` as they are; a symbol with `floor: true` and no callers found is not unused.
Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state: report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.

---

### ✅ VERIFICATION CHECKPOINT
Run the full test suite yourself (an independent re-run, not a helper's report of one) and the build command if the project has one: all green, no regressions. On a failure, fix it and run them again; after 3 retries, escalate to the owner with AskUserQuestion.

---

### 🔒 CLOSING STEP: Scrub and receipt
After Verification passes and before Compound, first run `git add` on the new files the work created: `scrub --worktree` scans tracked files only and the receipt is keyed on the base and the tracked tree, so untracked files are in neither until they are added. Then scan the tracked files as they are on disk for secrets, and record the review verdict. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): scrub skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js scrub --worktree; RC=$?; (exit $RC); fi
```
Exit 0 is clean for the tracked files (or no pattern file is configured: then nothing was scanned, say so); a file still untracked was not scanned. Exit 2 means hits or an incomplete scan: list them as printed and do not commit. Exit 1 is wrong input or a broken state: report it, never read it as clean, do not commit. Any other non-zero exit is a failure of the step: report it, do not commit. After a scrub refusal or failure record no receipt (skip the receipt commands below) and continue to Compound.

Then record the counts from the review findings, with the real finding counts in place of the numbers (add `--incomplete` if any category was skipped). With no kit, skip this too and say so ("kit not installed (.claude/helpers/kit/cli.js missing): receipt skipped, advisory"). Use the form that matches the verdict:
```
node .claude/helpers/kit/cli.js push-gate receipt --verdict pass --high 0 --medium 0 --low 0
node .claude/helpers/kit/cli.js push-gate receipt --verdict fail --high 1 --medium 2 --low 0
```
Exit 0 means the receipt was written; exit 1 is wrong input or a broken state and exit 2 a refused receipt store: report either as printed, never read a failed receipt as recorded. Any other non-zero exit is a failure of the step: name the exit code, never read it as recorded. Compound may change tracked files: after Compound, `git add` its new files and, if the tracked tree changed, record the receipt again, only when a receipt was recorded before Compound, so it matches what is committed. Then tell the user: run `node .claude/helpers/kit/cli.js push-gate check` before pushing (same `--base`, or none, used for the receipt). Its exit 0 means abstain or ask (read `decision`), exit 2 deny (read `decision` and `reason`) or a refused receipt store (`kit: refused:` on stderr), and exit 1 an error; none is an allow. It only abstains, asks or denies; it never skips their permission prompt.

---

### ⛔ CHECKPOINT 6: Compound
Write the solution doc `docs/solutions/full-tdd-swarm/[feature-name].md` and the memory key `project/full-tdd-swarm/[feature-name]`.

**Ralph candidate check:** if the work showed a dev pattern worth a future Ralph loop, log it to `.claude/ralph-candidates.md` (format RC-NNN).

**Autoresearch candidate check (RC-A):** look in the diff for measurable optimization targets (function runtimes, test duration, bundle size, query counts, memory usage, coverage gaps). Score each: Composite = (potential * 0.35) + ((10 - blast_radius) * 0.15) + ((10 - risk) * 0.15) + (value * 0.35), each dimension 1-10. Append each candidate to `.claude/ralph-candidates.md`:
```
## RC-A[NNN]: [Title]
**KPI:** [metric_name]
**Baseline:** [current value]
**Benchmark:** `[command to measure]`
**Impact Score:** [composite] (potential: N, blast_radius: N, risk: N, value: N)
**Files in scope:** [paths]
**Constraints:** [what must not break]
```

## Example
```
/w-tdd-swarm user authentication with JWT tokens
```
