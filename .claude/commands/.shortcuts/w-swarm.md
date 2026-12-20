# /w-swarm

RuFlo Swarm Build - Spawns parallel agents via ruflo for rapid implementation.

## Prerequisites
RuFlo must be installed. If not available, run:
```bash
npx ruflo@latest init
```

## Usage
```
/w-swarm [task description]
```

For a long run, keep a task list so the owner can follow it.

## When a swarm pays
Parallel agents pay when the task splits into parts that are independent (different files or modules, no shared state mid-build) and each part has a clear done test. Tightly coupled work, or a part too small to brief, the lead builds itself: a brief, a spawn and a merge cost more than the work. There are no fixed roles: each helper builds one part, with its tests. Review happens once, on the integrated result.

---

## Execution Protocol

### ⛔ CHECKPOINT 0: Search
Look for related implementation patterns (memory keys, `docs/solutions/`, similar code). If one already solves the task, ask the owner with AskUserQuestion whether to use it before decomposing.

**🌐 Browser check (UI, frontend or visual changes only):** screenshot the current state with agent-browser before changing anything (`agent-browser open <url>` → `agent-browser screenshot`); after integration, check it (`agent-browser snapshot -i`) and compare before and after, including responsive layout, dark mode and accessibility. If agent-browser is not available, prompt: `npx playwright install`.

---

### 🧠 CHECKPOINT 0.5: Pi Brain — Knowledge Discovery
**Search the Pi Brain network for existing knowledge matching this task:**

The search goes to a public service, and a task description can quote a stack trace, a connection string or a token. Write the task description as plain text to a temp file `$D` outside the repository (in the session scratchpad or at a `mktemp` path) with the Write tool, never into a double-quoted shell argument and never `echo "<text>"` or a heredoc (backticks and `$( )` in an error message would run as commands). Then run the block with `D` bound in the same command (`D=<the path you wrote>; <block>`: shell variables do not persist between Bash calls). When `.claude/kit/secrets` exists the text passes through `redact --keep-lines` first, and curl reads the query from the file with `--data-urlencode "q@$Q"`, so nothing of it is pasted into the command or shell-evaluated:

```bash
D=<the path you wrote>
(
  [ -s "$D" ] || { echo "description file missing or empty: search skipped" >&2; exit 1; }
  T=$(git rev-parse --show-toplevel 2>/dev/null); [ -n "$T" ] || T=.
  K="$T/.claude/helpers/kit/cli.js"; S="$T/.claude/kit/secrets"; M="$(git rev-parse --git-common-dir 2>/dev/null)/../.claude/kit/secrets"
  W=$(mktemp -d 2>/dev/null) && [ -n "$W" ] || { echo "mktemp failed: search skipped" >&2; exit 1; }
  trap 'rm -rf -- "$W"' EXIT INT TERM
  Q="$W/q"
  if [ -e "$S" ] || [ -L "$S" ] || [ -e "$M" ] || [ -L "$M" ]; then
    [ -f "$K" ] || { echo "secrets file present but kit missing: not sent (file kept: $D)" >&2; exit 2; }
    node "$K" redact --keep-lines < "$D" > "$W/j"; RC=$?
    [ $RC -eq 0 ] || { echo "redact failed (exit $RC): search not sent" >&2; exit 1; }
    node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));fs.writeFileSync(process.argv[2],j.text);console.error("replaced="+j.replaced)' "$W/j" "$Q" || { echo "redact output unreadable: search not sent" >&2; exit 1; }
  else
    if [ -f "$K" ]; then echo "no .claude/kit/secrets: nothing to redact, description sent as written"; else echo "kit not installed (.claude/helpers/kit/cli.js missing): redact skipped, advisory: no secrets file, description sent as written"; fi
    cp -- "$D" "$Q" || { echo "copy failed: search skipped" >&2; exit 1; }
  fi
  C=$(curl -sS --connect-timeout 10 --max-time 30 -o "$Q.resp" -w '%{http_code}' -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q@$Q" --data top_k=3); RC=$?
  [ $RC -eq 0 ] || { echo "search failed (curl exit $RC): Pi Brain not searched" >&2; exit $RC; }
  case "$C" in 2??) cat "$Q.resp";; *) echo "search failed (HTTP $C): Pi Brain not searched" >&2; cat "$Q.resp" >&2; exit 22;; esac
)
```

Every temp file sits in the private directory `$W` from `mktemp -d`, which the block removes on every path. The curl prints the HTTP status, with a 10 s connect timeout and a 30 s limit on the whole call; no flag here needs a recent curl. Exit 0 means a 2xx status and prints the registry's answer. Exit 1 is a missing or empty description file, mktemp failed, a failed copy, or a `redact` that failed or printed something unreadable ("redact failed (exit N): search not sent": an unreadable secrets file, a dangling symlink or a directory at the secrets path is a broken state, never "nothing to redact"): nothing was sent. Exit 2 is the refusal "secrets file present but kit missing: not sent": a secrets file exists but `.claude/helpers/kit/cli.js` does not, so the raw text is never sent and `$D` is kept for a run after the kit is restored. Exit 22 is curl exit 0 with a status that is not 2xx (a 404, a 502 or 503, a proxy or captive-portal page): it prints "search failed (HTTP <code>): Pi Brain not searched" and the body to stderr, and that body is never the answer. Exit 28 is a timeout, 6 or 7 is no connection, and any other non-zero exit is curl's own: "search failed (curl exit N): Pi Brain not searched". On any non-zero exit report it and record the search as not done, never as "no matches". With no kit and no secrets file the block says so in one line and sends the description as written; the kit is advisory and never blocks a workflow that worked before. When you are done with the search, or give up on it, run `rm -f -- <the path you wrote>` with the literal path.

**If matching memories found:** Review steps for applicable patterns. Adapt proven approaches. Note memory IDs for voting later.
**If no matches:** Proceed normally.

**REQUIRED OUTPUT:**
- Pi Brain memories found: _____ (0+ results)
- Applicable patterns: _____

---

### ⛔ CHECKPOINT 1: Task Decomposition
Split the task into parts and decide which run in parallel.

**🔗 CALLERS (file:line targets for symbols that will be changed or removed):**
For every file:line target this step names (from the Search results and the assignments below) for a symbol that will be changed or removed, ask the kit who calls it, as `callers --symbol <file>:<name>` with the path relative to the repository top:
```bash
node .claude/helpers/kit/cli.js callers --symbol src/file.js:name
```
Carry each symbol's callers, `floor`, `reasons` and `sentences` forward to the later phases, printing the `sentences` as they are. Zero callers with `floor: true` is never "unused": the floor means same-name calls, calls through a value, interface dispatch or unread files may hide callers, so check those by hand. Exit 0 printed the entry but can still leave a symbol out: read `missing` (each with its reason), `partial` and `not_read`; a symbol in `missing` was not answered (typo, renamed or unread file), never "no callers", and `partial: true` makes every answer a floor; exit 1 is wrong input or a broken state: report it, never read it as "no callers"; exit 2 is a refusal: stop that step and report it as printed. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

Then decompose: list each part with its files, its done test, and whether it is independent of the others. Parts that touch the same files or depend on each other's output stay with the lead or are merged into one part. Choose the agent count from the independent parts (often 2-5), not from a roster.

**USER GATE:** AskUserQuestion: "Task decomposed into [N] parts, [M] of them parallel. Spawn the swarm?" with the options ["Continue", "Revise the split", "Build it without a swarm"]. Wait for the answer.

---

### ⛔ CHECKPOINT 2: RuFlo Swarm Initialization & Execution
Initialize the swarm and spawn one agent per independent part:
```bash
npx ruflo@latest swarm init --topology hierarchical --agents [count]
npx ruflo@latest agent spawn --domain [domain] --role coder --task "[part, its files and its done test]"
```
Or spawn parallel Claude Code agents with the Agent tool, each with `isolation: "worktree"`. Give every helper an explicit model (`sonnet` for a well-scoped part, `opus` for a hard one; on red tests retry one tier up) and its token budget in the brief. Watch progress with `npx ruflo@latest swarm status` and collect each agent's results (files changed, test result) when it finishes. Meanwhile the lead builds the coupled parts.

---

### ⛔ CHECKPOINT 3: Integration
Merge the agents' work, resolve conflicts, and run the tests. Then review the integrated change once, as a whole (correctness, security, performance, architecture); a large or risky change gets one fresh reviewer (`opus`).

---

### ✅ VERIFICATION CHECKPOINT
A fix of a finding listed in `REPEATS.md` names its rule and passes the Verification section of `.claude/helpers/kit/playbooks/fix-the-rule.md`.
Run the full test suite yourself (an independent re-run, not an agent's report of one) and the build command if the project has one: all green, no regressions.

**🔎 Code Analysis (lenses over the change under review):** Run this over the range printed by `diff-range` (everything since the merge base with the upstream branch, plus uncommitted edits and untracked files; the whole history when there is no upstream; no removal check runs in this workflow (lenses only)). If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before. Each block starts with a guard for that: with no kit it prints "kit not installed" and ends with status 0, without closing your shell.

1. Lenses: which review rules apply to the changed files.
```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else D=$(mktemp 2>/dev/null) && [ -n "$D" ] || { echo "mktemp failed: no temp file for the range" >&2; D=; RC=1; }
if [ -n "$D" ]; then node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) echo "no change to review"; RC=0;; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; fi; [ -z "$D" ] || rm -f "$D"; (exit $RC); fi
```

How to read the results: each entry in `fired` (lenses) has a `name`, the `files` it matched and a `body` to apply as an extra check on those files: add its findings to the review findings above, and mention a non-empty `capped` list.
Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies"; the block sets its own status to 0 in that case. Exit 1 is wrong input or a broken state, including a git call that ran past the 60000 ms default (the message names it; rerun with `diff-range --timeout <ms>`): report it, never skip the step. Exit 2 is a refusal (the repository, a range over 32 MiB, or the verb itself): report it as printed and stop that step, never retry it. Exit 0 from `diff-range` can still leave files out: it writes a note to stderr for an untracked file over the size cap (`too_large`, named) and for untracked files over the count cap (`max_untracked`, a count only); name each skipped file in the findings, say it was not analysed, and treat every result as a floor. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run; if the temp file cannot be made it prints "mktemp failed": report that the change was not analysed, never "nothing found". Any other non-zero exit (for example 127, or a signal) is a failure of that step: report it, never read it as nothing found.

On a failure, fix it and run the checks again; after 3 retries, escalate to the owner with AskUserQuestion.

---

### ⛔ CHECKPOINT 4: Compound
Write the solution doc `docs/solutions/implementations/[task-name].md` and the memory key `project/implementations/[task-name]`, with the swarm metrics (agents used, topology, time).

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

---

## Completion Checklist
- [ ] Decomposition confirmed by the owner (Checkpoint 1)
- [ ] Pi Brain discovery completed (CHECKPOINT 0.5)
- [ ] Callers (Checkpoint 1) and lenses (Verification) run, or one line said the kit is not installed
- [ ] Integrated result reviewed once and the full suite green
- [ ] Compound written: memory key and solution doc

## Example
```
/w-swarm REST API for user management with CRUD and tests
```
