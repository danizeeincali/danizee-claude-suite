# /w-multi-repo

Multi-Repository - Coordinates changes across repos with dependency awareness.

## Usage
```
/w-multi-repo [task description]
```

---

## How it runs

Change several repositories in the right order. Ask the user only where the next step needs their choice (typically the change order and any rollback risk).

1. Search memory (`/w-search`) for past multi-repo patterns.
2. Map the dependencies between the repos (repo, depends on, depended by), fix the change order, and write a rollback plan before touching anything: order matters, and a change shipped ahead of what it depends on breaks the others.
3. Make the changes repo by repo in that order; run each repo's tests once when its change is done.
4. Run the lens check in each changed repo (below), then compound.

A helper per repo pays when the repos are independent of each other in the plan; otherwise the lead does them in order.

### ⛔ CHECKPOINT 1: Repos Analyzed

**🔒 Git reads of a repository you did not write (safe-git):** A dependency, vendored or upstream checkout, or a repo cloned only to read is not yours to trust; this applies to any repository in this task that you did not write. Every git read of it goes through `node .claude/helpers/kit/cli.js safe-git --dir <clone top> -- <git args>`, never plain `git -C <path> ...` and never `cd` into it to run git (its config and hooks were not written by you). `<clone top>` is the top directory of that checkout (the directory that holds its `.git`); `--dir` must be the clone top itself, not a subfolder of it, and paths in the git args are relative to it. Only read-only verbs on safe-git's allow-list are accepted (for example rev-parse, log, show, ls-tree, cat-file); any other verb is refused. Read the process exit code, not a field of the output: 0 git ok (it prints `{ stdout, stderr, code, exit }` and `stdout` is the answer), 1 bad input (stdout is empty, the reason is a `kit:` line on stderr: fix the call, retry once), 2 refused (stdout is empty, the reason is a `kit: refused:` line on stderr: do not retry, report it as printed and treat that read as not done), 3 git failed or timed out (when git ran and failed it prints `{ stdout, stderr, code, exit }` with a non-zero `code`: fix a wrong call and retry once; when git timed out, printed over 256 MiB or was killed by a signal it prints nothing on stdout, only a `kit:` line on stderr, and `--timeout <ms>` raises the 60000 ms default). Only exit 0 and a git-ran exit 3 print that JSON; a timeout, overflow or kill prints only a `kit:` stderr line. Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found. If `.claude/helpers/kit/cli.js` is missing, say "kit not installed (.claude/helpers/kit/cli.js missing): safe-git skipped, advisory" in one line and continue without running git on that checkout (read its files directly); the kit is advisory and never blocks a workflow that worked before.

### ⛔ CHECKPOINT 3: Sync Complete

**🔎 Code Analysis (lenses over the change under review):** Run this in each repository you changed, from its top (cd there first; a repository without the kit prints the one-line skip), over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream; no removal check runs in this workflow (lenses only)). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.

1. Lenses: which review rules apply to the changed files.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else D=$(mktemp 2>/dev/null) && [ -n "$D" ] || { echo "mktemp failed: no temp file for the range" >&2; D=; RC=1; }
if [ -n "$D" ]; then node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) echo "no change to review"; RC=0;; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; fi; [ -z "$D" ] || rm -f "$D"; (exit $RC); fi
```

How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list.
Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state, including a git call that ran past the 60000 ms default (the message names it; rerun with `diff-range --timeout <ms>`): report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.

---

### ⛔ CHECKPOINT 4: Compound
Store the lessons: memory key and solution doc as under Compounds below.
Ralph candidate check: when the work shows a pattern that will repeat, add an `RC-NNN` entry (next free id, priority P1 to P3, completion tests a script can check) to `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): when the diff shows something measurable that could be optimized unattended (a runtime, test duration, bundle size, query count, coverage), append an `RC-A[NNN]` entry to `.claude/ralph-candidates.md`. Score it 1 to 10 on potential, blast_radius, risk and value; composite = potential*0.35 + (10-blast_radius)*0.15 + (10-risk)*0.15 + value*0.35.
```
## RC-A[NNN]: [Title]
**KPI:** [metric_name]
**Baseline:** [current value]
**Benchmark:** `[command to measure]`
**Impact Score:** [composite] (potential: N, blast_radius: N, risk: N, value: N)
**Files in scope:** [paths]
**Constraints:** [what must not break]
```

---

## Compounds
```
Memory: project/multi-repo/[task-name]
Doc: docs/solutions/multi-repo/[task-name].md
```

## Example
```
/w-multi-repo updating shared auth library across all repos
```
