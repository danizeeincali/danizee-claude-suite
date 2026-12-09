# /w-suite-sync

Suite Sync from Upstream Source — Parallel fetch + interview-driven additive sync.

**Pi Brain Recipe:** sha256:1bf583f6dcf5282fbc55ae1b70246bb8a25a908d1c003c315e15a027c4625014
**Registry:** https://agent-pi-brain.replit.app

**Philosophy:** Never modify existing files (zero regression risk). Only add new files and features.

## Usage
```
/w-suite-sync
/w-suite-sync --source https://github.com/danizeeincali/danizee-claude-suite
```

---

## Rules

- Additive only: never modify an existing file, so a sync cannot regress what already works. New files only.
- The user picks what to sync, category by category.
- Run the project's tests once after the copy.

---

## Execution

### ⛔ CHECKPOINT 0: Fetch Upstream
**Parallel fetch all content categories from upstream source:**

```bash
# Clone upstream into a fresh private directory (never a fixed /tmp path)
(
  U=$(mktemp -d 2>/dev/null) && [ -n "$U" ] || { echo "mktemp failed: upstream not fetched, sync stopped" >&2; exit 1; }
  git clone --depth 1 https://github.com/danizeeincali/danizee-claude-suite "$U" || { RC=$?; echo "git clone failed (exit $RC): upstream not fetched, sync stopped" >&2; rm -rf -- "$U"; exit $RC; }
  echo "upstream clone: $U"
)
```

Clone top: the path the block prints as `upstream clone: <path>` (call it `$U`). Bind it in every later command (`U=<printed path>; ...`: shell variables do not persist between Bash calls) and use it for every safe-git `--dir`, `ls` and copy below; never read or copy from any other path. Exit 0 printed the path. Exit 1 is mktemp failed; any other non-zero exit is `git clone`'s own (no network, a bad URL, a full disk): the block removes its directory and prints "git clone failed (exit N): upstream not fetched, sync stopped". On a non-zero exit stop this workflow there and report it as printed: nothing is compared or copied, and an earlier or leftover clone is never used in its place. The clone is removed at the end with `rm -rf -- <printed path>` (the literal path, in the copy step, or wherever the workflow stops before it).

```bash
# Inventory by category
U=<printed path>
ls "$U/src/plugins/"     # Workflow commands
ls "$U/src/lib/"         # Library modules
ls "$U/src/templates/"   # Templates
ls "$U/docs/"            # Documentation
```

**🔒 Git reads of the upstream clone (safe-git):** The clone at `$U` is a repository you did not write. Every git read of it goes through `node .claude/helpers/kit/cli.js safe-git --dir <clone top> -- <git args>`, never plain `git -C <path> ...` and never `cd` into it to run git (its config and hooks were not written by you). `<clone top>` is the printed path `$U` itself (the directory the `git clone` above created, not `$U/src`); `--dir` must be the clone top itself, not a subfolder of it, and paths in the git args are relative to it. Only read-only verbs on safe-git's allow-list are accepted (for example rev-parse, log, show, ls-tree, cat-file); any other verb is refused. Read the process exit code, not a field of the output: 0 git ok (it prints `{ stdout, stderr, code, exit }` and `stdout` is the answer), 1 bad input (stdout is empty, the reason is a `kit:` line on stderr: fix the call, retry once), 2 refused (stdout is empty, the reason is a `kit: refused:` line on stderr: do not retry, report it as printed and treat that read as not done), 3 git failed or timed out (when git ran and failed it prints `{ stdout, stderr, code, exit }` with a non-zero `code`: fix a wrong call and retry once; when git timed out, printed over 256 MiB or was killed by a signal it prints nothing on stdout, only a `kit:` line on stderr, and `--timeout <ms>` raises the 60000 ms default). Only exit 0 and a git-ran exit 3 print that JSON; a timeout, overflow or kill prints only a `kit:` stderr line. Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found. If `.claude/helpers/kit/cli.js` is missing, say "kit not installed (.claude/helpers/kit/cli.js missing): safe-git skipped, advisory" in one line and continue without running git on that checkout (read its files directly); the kit is advisory and never blocks a workflow that worked before.
The clone is depth 1 (a single commit), so only HEAD and its tree are readable: asking for history beyond HEAD (`HEAD~1`, `log` ranges, `rev-list` ranges, `diff` against an older commit) is a wrong call. The upstream version is `node .claude/helpers/kit/cli.js safe-git --dir "$U" -- rev-parse HEAD`; a file list is `... safe-git --dir "$U" -- ls-tree -r --name-only HEAD` (with `U=<printed path>` bound in the same command).

---

### ⛔ CHECKPOINT 1: Compare & Detect Gaps
**Analyze upstream inventory against local filesystem:**

For each upstream file, classify as:
- **already-exists**: Local file matches upstream
- **needs-update**: Local file exists but differs (never auto-update)
- **completely-new**: No local equivalent exists

- Coverage: ____% of upstream features present locally
- New items available: N

---

### ⛔ CHECKPOINT 2: Interview — Category Selection
For each category with gaps, ask what to sync: all, specific items (then list them), or skip the category. Wait for the answer.

---

### ⛔ CHECKPOINT 3: Build Additive Changes
Create only new files, from approved upstream content:

- Copy selected new files to local project, from the printed clone path `$U` only
- Adapt imports/paths to local conventions if needed
- Never modify an existing file
- When the copy is done, remove the clone with `rm -rf -- <printed path>`, writing the literal path printed in CHECKPOINT 0 (never a pathless, variable-only or wildcard `rm`)

---

### ⛔ CHECKPOINT 4: Verify No Regressions
Run the existing tests once and these checks:

```bash
npm test
```

- Levenshtein similarity check: new command names vs existing (flag conflicts > 0.8)
- Content pattern validation: new files follow existing conventions
- No broken imports or references

**🔎 Code Analysis (lenses over the change under review):** Run this over the files created by the copy (untracked files are part of the range) and printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream; no removal check runs in this workflow (lenses only)). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.

1. Lenses: which review rules apply to the changed files.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else D=$(mktemp 2>/dev/null) && [ -n "$D" ] || { echo "mktemp failed: no temp file for the range" >&2; D=; RC=1; }
if [ -n "$D" ]; then node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) echo "no change to review"; RC=0;; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; fi; [ -z "$D" ] || rm -f "$D"; (exit $RC); fi
```

How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list.
Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state, including a git call that ran past the 60000 ms default (the message names it; rerun with `diff-range --timeout <ms>`): report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.

If anything failed, ask whether to fix the issues or roll back.

---

### ⛔ CHECKPOINT 6: Compound

Store the memory key `project/sync/[name]` with the items synced and the upstream version.

---

## Example
```
/w-suite-sync
# Fetches latest upstream, shows what's new, you pick what to sync
```
