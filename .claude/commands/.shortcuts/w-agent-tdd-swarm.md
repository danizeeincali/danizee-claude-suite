# /w-agent-tdd-swarm

Fully Autonomous TDD Swarm — Zero user gates. Designed for terminal agents (tmux + worktree).

**Philosophy:** Same quality bar as /w-tdd-swarm, run without a human: no gates, no stops, auto-PR. Every phase auto-proceeds (AUTO-PROCEED) to the next; the only stops are the ones a program decides (failing tests before Build, scrub, the receipt and the push gate).

## Usage
```
/w-agent-tdd-swarm [feature description]
```

For a long run, keep a task list so a watcher can follow it.

## Rules
- Zero user gates: this workflow runs fully autonomously, so where a gate would ask, the reason goes into the final report instead.
- Tests are written and fail before Build starts (the BLOCKING rule of Phase 4); Build ends when they pass. A test is never loosened to make it pass.
- Compound closes every run.
- Create a PR at the end with `gh pr create --fill` when the push gate lets the push go on; otherwise report "not pushed — <reason>" and create none.
- Commit with descriptive messages.

---

## Execution Protocol

### PHASE 0: Context Gathering
Run /w-start on yourself first to load project context, memory, follow-ups and session state.

### PHASE 1: Search
Look for past solutions: memory keys, `docs/solutions/`, similar implementations, reusable patterns. Optionally search Pi Brain for public knowledge too:
```bash
curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=[feature description]" --data top_k=3
```

### PHASE 2: Plan
Write the architecture (3-5 bullets), the files to create or change, and the approach with its reasons.

### PHASE 3: Spec
Write numbered acceptance criteria and the test cases that prove each one.

### PHASE 4: Tests (BLOCKING — TDD)
Write the tests and run them. Build is blocked until all tests FAIL as expected, for the reason the spec gives; keep the failure output.

### PHASE 5: Build
Make the failing tests pass. Build small or coupled work yourself; spawn parallel helpers only for independent parts that each have their failing tests ready, each in its own worktree, with an explicit model (`sonnet` for a well-scoped part, `opus` for a hard one) and its token budget in the brief.

### PHASE 6: Review
Review the finished change once (correctness against the spec, security, performance, architecture) and fix every critical or high finding before going on.

| Category | Finding | Severity |
|----------|---------|----------|
| Security | _____ | _____ |
| Performance | _____ | _____ |
| Architecture | _____ | _____ |

---

### ✅ VERIFICATION CHECKPOINT
Run the full test suite yourself (an independent re-run, not a helper's report of one) and the build command if the project has one: all green, no regressions.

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

On a failure, fix it and run the checks again; after 3 retries, log the error and mark the workflow FAILED.

---

### PHASE 7: Commit & PR (AUTO-PROCEED)
**REQUIRED ACTIONS:**
1. Stage all changes: `git add -A`
2. **Scrub before the commit:** `git add` the paths to commit first (and any new file they create): `scrub --worktree` scans tracked files only, so an untracked file is not scanned. Then scan the tracked files as they are on disk for secrets. Before the scrub, check that no tracked file has unstaged changes: run a plain `git diff --quiet` with no path (exit 0 means none). Check the whole index, not only the paths just staged: `git commit` commits everything staged, by anyone, earlier included, so a check limited to the paths just staged misses an earlier staged path whose disk copy differs. The scrub reads each file's content from disk but git commits the index, so the two must agree. Exit 1 means unstaged changes: re-stage the paths `git diff --name-only` lists (`git add`) and check once more before the scrub; any other exit (128 and above) is a git error: report it and do not commit. The block below runs the scrub only when this check exits 0: on exit 1 it prints the message, runs no scrub and exits 1, on 128 and above it runs no scrub and exits with that code, so after the re-stage run the whole block again (never only its scrub line) and commit only when that run exits 0. If the re-check still exits non-zero, report it and do not commit. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
```bash
git diff --quiet; D=$?; if [ $D -eq 1 ]; then echo "unstaged changes: re-stage the paths git diff --name-only lists, then run this block again"; (exit 1); elif [ $D -ne 0 ]; then echo "git error (exit $D): do not commit"; (exit $D); elif [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): scrub skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js scrub --worktree; RC=$?; (exit $RC); fi
```
Exit 0 is clean for the tracked files (or no pattern file is configured: then nothing was scanned, say so); a file still untracked was not scanned. Exit 2 means hits or an incomplete scan: list them as printed and **do not commit**. Exit 1 is wrong input or a broken state: report it, never read it as clean, do not commit. Any other non-zero exit is a failure of the step: report it, do not commit. After any refusal unstage the paths so they cannot ride along in a later commit: `git reset -q -- <those paths>; RC=$?`, and if that exit is non-zero report "unstage failed (exit $RC): still staged: <those paths>" and say the owner must unstage them.
3. Commit with descriptive message, only after the scrub exited 0 (or the kit is not installed). On any refusal stop here: no commit, no push, no PR.
4. Record the review receipt (after the commit, so it matches the committed tree), with the real finding counts from the Verification and Code Analysis output (add `--incomplete` if any category was skipped). With no kit say "kit not installed (.claude/helpers/kit/cli.js missing): receipt skipped, advisory" and continue:
```
node .claude/helpers/kit/cli.js push-gate receipt --verdict pass --high 0 --medium 0 --low 0
node .claude/helpers/kit/cli.js push-gate receipt --verdict fail --high 1 --medium 2 --low 0
```
   Verdict rule: `--verdict fail` when any high finding is open, else `--verdict pass`, always with the real counts. Exit 0 means the receipt was written; exit 1 is wrong input or a broken state and exit 2 a refused receipt store: report either as printed, never read it as recorded. Any other non-zero exit is a failure of the step: name the exit code. A failed receipt (exit 1, 2 or any other non-zero) means **not pushed**: write "not pushed: receipt not recorded (exit N)" into the final output and stop Phase 7 there, skip step 5 and the push; a review ran but its receipt was not written, so never let the gate's "no review recorded" case push it.
5. Run the push gate before the push. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): push-gate check skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js push-gate check; RC=$?; (exit $RC); fi
```
   Read the printed `decision` and `reason`. The gate stays advisory: it only abstains, asks or denies, and it never allows, skips or answers the owner's own permission prompt for the push.
   - Exit 0 with decision `abstain`: the push goes on.
   - Exit 0 with decision `ask` and a `reason` starting "no review recorded for this change": the push goes on, and the summary says "no review recorded for this change, pushed (run /w-review next time)".
   - Exit 0 with any other `ask` (a failed review, another threshold, or "only an earlier review exists, for a different version of this change", which also fires when the repository's store holds a receipt for another version or for another branch or change in the same repository): **not pushed**; only the "no review recorded" ask lets the push go on. Write "not pushed — gate asks: <reason>" (the `reason` as printed) into the final output and stop Phase 7 there: this workflow has no user gate, so the owner reads the line and decides; never answer the ask yourself. The remedy for the "earlier review" ask is to run /w-review (or record a receipt) on the current change and rerun the check.
   - Exit 2 is a deny (read `decision` and `reason`) or a refused receipt store (`kit: refused:` on stderr): **not pushed**; report it as printed.
   - Exit 1 is an error: report it and do not push. Any other non-zero exit is a failure of the step: report it and do not push.
6. Push branch (only when step 5 let it go on): `git push -u origin HEAD`
7. Create PR (only when the push exited 0): `gh pr create --fill`

**REQUIRED OUTPUT:**
- Commit hash: _____
- Push: pushed / not pushed — <reason>
- PR URL: _____ (or none when not pushed)

**AUTO-PROCEED:** Continue to Compound.

---

### PHASE 8: Compound
Write the solution doc `docs/solutions/full-tdd-swarm/[feature-name].md` and the memory key `project/full-tdd-swarm/[feature-name]`.

---

### PHASE 9: Report & Notify Parent
**Write a completion report** to `.claude/agent-reports/{your-agent-id}.md` containing:
- Task summary (what was built)
- Files changed (list with brief descriptions)
- Test results (pass/fail counts)
- Push: pushed / not pushed — <reason> (the reason as printed by the scrub, the receipt or the push gate)
- PR URL (or none when not pushed)
- Any issues encountered or decisions made

Your agent-id was specified in the initial prompt. If unclear, use the branch name.

**If a parent agent was specified in your initial prompt**, use the `redirect_terminal_agent` MCP tool to send:
```
Agent {id} finished: pushed PR {url} | not pushed — {reason}. Report: .claude/agent-reports/{id}.md
```

---

## Completion Checklist

- [ ] All 9 phases completed (zero user gates)
- [ ] Tests written first and pass
- [ ] PR created with `gh pr create --fill`, or "not pushed — <reason>" reported (when the push gate did not let the push go on)
- [ ] Compound phase executed
- [ ] Completion report written to .claude/agent-reports/
- [ ] Parent agent notified (if applicable)
