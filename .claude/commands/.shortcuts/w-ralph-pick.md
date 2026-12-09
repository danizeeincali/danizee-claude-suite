# /w-ralph-pick

Select and execute a Ralph candidate from .claude/ralph-candidates.md.

## Usage
```
/w-ralph-pick
/w-ralph-pick RC-001
/w-ralph-pick --priority P1
```

---

## Rules

- Never execute a candidate without valid completion tests, and never mark one complete until all of them pass.
- Always update the candidate's status in `.claude/ralph-candidates.md`.

---

## How it runs

1. Load `.claude/ralph-candidates.md` and list the ready candidates by priority (P1 to P3). Ask the user which to execute, unless an ID or `--priority` already says.
2. Show the selected candidate (ID, name, priority, source workflow, pattern) and its completion tests. Ask whether the tests are valid, need editing, or another candidate should be chosen.
3. Run each completion test to get a baseline. For TDD-style candidates the tests should fail at first; for candidates over existing code some may already pass. Ask whether to start the loop, revise the tests or cancel.
4. Set the status to `in-progress` and run the Ralph loop on the candidate's spec: up to 50 iterations (or what the candidate says), until all tests pass. Track the iteration number and tests passing (X/Y).
5. Run all completion tests, then the lens check below.

### ⛔ CHECKPOINT 4: Completion Verification

**🔎 Code Analysis (lenses over the change under review):** Run this over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream; no removal check runs in this workflow (lenses only)). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.

1. Lenses: which review rules apply to the changed files.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else D=$(mktemp 2>/dev/null) && [ -n "$D" ] || { echo "mktemp failed: no temp file for the range" >&2; D=; RC=1; }
if [ -n "$D" ]; then node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) echo "no change to review"; RC=0;; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; fi; [ -z "$D" ] || rm -f "$D"; (exit $RC); fi
```

How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list.
Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state: report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.

### ⛔ CHECKPOINT 5: Candidate Updated

Ask whether to mark it complete, keep it in progress or mark it blocked (suggest complete when all tests pass, in progress when any fails), then write the status the user chose: complete sets the completion date and moves the candidate to the Archived section of `.claude/ralph-candidates.md`; in progress logs the progress for the next attempt.

---

## Candidate Statuses
- **draft**: Needs refinement before execution
- **ready**: Can be executed
- **in-progress**: Currently being worked on
- **complete**: All tests pass, archived
- **blocked**: Cannot proceed, needs intervention

## Example
```
/w-ralph-pick
/w-ralph-pick RC-003
/w-ralph-pick --priority P1
```
