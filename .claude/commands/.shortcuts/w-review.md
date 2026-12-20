# /w-review

Full Review - one strong review pass over code quality, security, performance and architecture, with specialist helpers only where they pay.

## Usage
```
/w-review [PR number or description]
```

---

## How it runs

Review the finished change once and report findings by severity (high, medium, low). The lead reads the whole diff itself: one strong pass with the full picture catches more than several narrow ones. A specialist helper (a fresh context for a part too big to hold, or a security angle on auth, secrets, input handling or anything that crosses a trust boundary) is available, never required; give each helper the token budget it has and its part of the diff. Ask the user only where the next step needs their choice.

What to cover, in one report: correctness and simplicity (style, patterns, quality), security, performance and architecture, each below under its own heading.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

### ⛔ CHECKPOINT 0: Search

Search memory (`/w-search`) for past reviews of this area first. Read `REPEATS.md` at the project root: a change in this diff that fixes a listed finding by wording alone is a high finding.

### ⛔ CHECKPOINT 1: Code Analysis

**📏 STANDING CHECKS:** every review, inline or by a fresh reviewer, also runs the two standing checks in the Review section of `.claude/helpers/kit/playbooks/fix-the-rule.md`: unbacked confirmation (a "Saved", "Sent" or "Done" with no stored fact behind it) and wide gate (an approval on more than the one step that spends money or reaches someone). Report their findings under those names; a wording-only fix of a `REPEATS.md` finding is high.

Correctness and simplicity: style, patterns, quality. Report each finding with its severity.

**🔎 LENS CHECKS (file-triggered review rules):**
Review rules live as markdown files (built in, plus any in `.claude/kit/lenses/`). Write the change under review to a temp file and ask which rules apply:
The range is built by `diff-range`: everything since the merge base with the upstream branch (the whole history when there is no upstream), plus uncommitted edits and untracked files, paths bare. If the review was started with a base (`push-gate receipt --base <ref>`), pass `--base <ref>` to `diff-range` so both cover the same change.
```bash
D=$(mktemp); node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js lenses --diff "$D"; RC=$?;; 3) echo "no change to review";; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; rm -f "$D"; (exit $RC)
```
Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies". Any other non-zero exit is wrong input or a broken state: report it, never skip the step. Exit 2 means `diff-range` refused the repository (for example an include in its own config): report the refusal as printed. (Wrong input includes not a repository, an unknown base or a git failure.)
Each entry in `fired` has a `name`, the `files` it matched and a `body`: apply the body as an extra check on those files and add its findings to the table below. A non-empty `capped` list means more lenses applied than the cap (4); mention them in the table. If a deterministic check already ran for the same rule, say so with `--covered` (for example `--covered no-floating-promises`) and that lens stands down. The block keeps the exit status after removing the temp file. A non-zero exit from `lenses` itself means wrong input or a broken lens file: report it, do not skip the step.

**🧩 CLUSTER (advisory):** Findings from parallel agents often repeat. Write them as JSON (`[{"id","rule","severity","files":[...]}]`) to `<printed dir>/findings.json`, then group them before the list is shown. Shell variables do not persist between Bash calls: run `mktemp -d` once and read the printed directory, write the file with the Write tool there, and put the literal path in the block (`<printed dir>` is a placeholder: write the printed one in its place; the block refuses to run until you do); remove the directory when done.
```bash
F='<printed dir>/findings.json'; if [ ! -f "$F" ]; then echo "F is still the placeholder or does not exist: put the file you wrote under the directory mktemp -d printed in place of <printed dir>" >&2; (exit 1); elif [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): cluster skipped, advisory"; else node .claude/helpers/kit/cli.js cluster --file "$F"; fi
```
Exit 0: show one entry per cluster (the representative, with its member ids). For each `pending_pairs` entry, judge whether the two clusters are one defect; only when sure, write `[{"a","b","same":true,"p":0.9,"confidence":"high"}]` to a file and rerun with `--answers <file>` (an unjudged pair stays apart). Exit 1: invalid input, say so and keep the unclustered list. If the kit is not installed, say so in one line and keep the list as is. Either way the review goes on.

**🕸️ SYMBOL GRAPH AND BLAST RADIUS (calls around the changed files, and what depends on them):**
Build the call graph for the files this change touches. It reads JS/TS source only, scans each file once and caches the facts by content hash (so a second run is quick), scans the changed files first, and stops at a time budget instead of stalling. It never runs the code it reads. Same range as above, written to its own temp file:
```bash
D=$(mktemp); node .claude/helpers/kit/cli.js diff-range > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js graph --diff "$D" --budget-ms 20000 --max-parses 300; RC=$?;; 3) echo "no change to review";; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; rm -f "$D"; (exit $RC)
```
The summary has `partial`, `not_read` (each file with a reason: budget, parse_cap, too_large, unsupported or parse_error) and `changed` (how many of the changed files were read). Add the graph's findings (callers and callees of changed definitions, `--json` gives the full edge list) to the table below, and state `partial` and every `not_read` entry in the review as it is: when `partial` is true the graph is a floor, not the whole picture, so never write that "nothing else calls this" from it. A `possible` edge is a name match, not a proof. Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies". Any other non-zero exit is wrong input or a broken state: report it, never skip the step. Exit 2 means `diff-range` refused the repository (for example an include in its own config): report the refusal as printed.

Then the blast radius: the same range, with its base resolved once into `B` and passed to both `diff-range` and `impact` so they cannot disagree (when the review was started with a base ref, put that ref on the one line: `B=<ref>` in place of the `--base-only` call), maps each changed line to the innermost definition around it and follows who calls, extends or implements it for two hops (certain edges first, production before tests, nearer folders first). With a base it also finds definitions the change removes and flags each one the tree still calls:
```bash
B=$(node .claude/helpers/kit/cli.js diff-range --base-only) || { echo "diff-range --base-only failed: the base was not resolved" >&2; B=; }
if [ -z "$B" ]; then RC=1; else D=$(mktemp); node .claude/helpers/kit/cli.js diff-range --base "$B" > "$D"; RC=$?
case $RC in 0) node .claude/helpers/kit/cli.js impact --diff "$D" --base "$B"; RC=$?;; 3) echo "no change to review";; *) echo "diff-range failed (exit $RC): the change range was not read" >&2;; esac; rm -f "$D"; fi; (exit $RC)
```
List what to check from the result: each symbol in `touched`, then the `impacted` symbols in the order given (each with its hop, `confidence` and `path`), every entry of `removed_with_live_callers` (a removal with a caller left behind is a defect until shown otherwise), and the `risk` level with its `reasons`. State the limits as they are: every row of `cuts` (`at`, `kind`, how many were `omitted`) and any `hubs` (symbols with too many callers to list), `partial` with `not_read`, `unmapped` and `old_not_read`, and the `notes`. Every touched, impacted and removed symbol also has `floor`, `reasons` and `sentences` (the caller floor: same-name calls not tied to one definition, calls through a value or computed member, interface dispatch, unread files, budget cuts): print each symbol's `sentences` as they are and check those call sites by hand. A symbol with `floor: true` and no callers found is not unused and a removed one is not safe to remove; never read zero callers as proof of no use. For one symbol, `node .claude/helpers/kit/cli.js callers --symbol src/file.js:name` prints the same entry (paths are relative to the repository top). When `risk.lower_bound` is true, or `cuts` is not empty, the level is a floor and the list is not everything that depends on the change: never write "nothing else is affected" from it. If `diff-range` itself fails the step prints "diff-range failed" and the verb does not run: report that the change was not mapped, never "no change to map". Exit 3 from `diff-range` means an empty range: report "no change to review", never a failure and never "no lens applies". Any other non-zero exit is wrong input or a broken state: report it, never skip the step. Exit 2 means `diff-range` refused the repository (for example an include in its own config): report the refusal as printed.

### ⛔ CHECKPOINT 2: Security Scan

Injection, auth and authz, data exposure, secrets, input validation. This stays a real security control: say which of these you could not assess, and never report a clean scan for a part you did not read.

### ⛔ CHECKPOINT 3: Performance Check

N+1 queries, memory, bundle size, hot paths, and whether the change fits the architecture around it.

### ⛔ CHECKPOINT 4: Ralph Candidates

Ralph candidate check: when the change shows a pattern that will repeat, add an `RC-NNN` entry (next free id, priority P1 to P3, completion tests a script can check such as a file that exists, a pattern in a file, a passing test or a clean lint) to `.claude/ralph-candidates.md` with status draft.

**🔇 NOISE LEDGER AND TRIAGE (advisory):** Before any candidate is filed, put the findings through the ledger and then the fingerprint triage, as two separate commands. `<printed dir>/findings.json` holds `[{"id","severity","rule","locations":[...],"failures","reproductions"}]` (`severity` high|medium|low only: map critical to high and info to low; retry counts from re-running the check), `<printed dir>/visit.json` holds `{"scopes":[...],"enabled":[rules that ran],"violations":[{"scope","rule","source":"auto"|"agent","element"}]}`, the session id is this review's own (substitute it for `s1` in the block). Shell variables do not persist between Bash calls: run `mktemp -d` once and read the printed directory, write each input file there with the Write tool, and put the literal paths in each block (`<printed dir>` is a placeholder: write the printed one in its place; the block refuses to run until you do); remove the directory when done. If the kit is not installed (`.claude/helpers/kit/cli.js` missing), say so in one line, skip both commands and file candidates as before.

First the ledger:
```bash
P='<printed dir>'; if [ ! -d "$P" ]; then echo "P is still the placeholder or does not exist: put the directory mktemp -d printed in place of <printed dir>" >&2; (exit 1); else node .claude/helpers/kit/cli.js noise-ledger apply --in "$P/findings.json"; fi
```
`noise-ledger` exit 0: file the `filed` items as candidates, mention the one `summary` for the folded rest, list `quarantined` ones (did not reproduce on retry) and ledger-`accepted` ones without filing them; exit 1: invalid input, report it. If `noise-ledger` fails, do not run `triage`: file candidates as before.

Then the triage (only after `noise-ledger` exited 0):
```bash
P='<printed dir>'; if [ ! -d "$P" ]; then echo "P is still the placeholder or does not exist: put the directory mktemp -d printed in place of <printed dir>" >&2; (exit 1); else node .claude/helpers/kit/cli.js triage visit --session s1 --in "$P/visit.json"; fi
```
`triage` exit 0: raise only `raise` and `recurred` entries (a decided one is never raised again; a repeat of a record nobody has decided yet comes back as a `raise` entry with status `pending` or `reopened`, not as `recurred`, which holds only filed records). Mention `closed` ones (no longer seen) only for rows with source `auto`: a record with an `agent` row never closes on absence (it is listed in `skipped`), so `closed` stays empty for agent-sourced rows. Record a decision with `node .claude/helpers/kit/cli.js triage decide <fingerprint> --as filed|dismissed|accepted`; exit 1 invalid input or corrupt state, exit 2 refused (state path is a symbolic link): report it. The review goes on.

### ✅ VERIFICATION CHECKPOINT — tests once, then claim checks

Run the project's tests (and the build, if there is one) once on the finished change and read the result. A green run is not repeated. Fix what fails and run again; after three rounds on the same failure, stop and tell the user what blocks.

**🧭 CLAIM CHECKS (router and budget advisory, replay gate blocking):** When a model or helper session judges a claim (a suppression, a fix, an anomaly), route its answer instead of trusting it:
1. Budget: all claim-checking sub-sessions share one allowance, in a state file that lives only for this review. Shell variables do not persist between Bash calls, so bind the path once and use the literal text everywhere. At the start of this checkpoint run `D=$(mktemp -d) && echo "$D"`, then write the printed directory (for example `/tmp/tmp.AbC123`) literally into every later call as `B=<printed dir>/review-budget.json` (set in that same command, never relied on from an earlier one); remove it at the end of the checkpoint with `D=<printed dir>; [ -n "$D" ] && rm -rf "$D"`, so every review starts clean and no stale file exists. `node .claude/helpers/kit/cli.js shared-budget open --state "$B" --steps 30`, then `shared-budget grant --state "$B" --helper <id> --steps <n>` before each sub-session and `shared-budget spend --state "$B" --helper <id> --steps <n> --outcome ok|failed` after (`shared-budget release --state "$B" --helper <id>` for one that ends without a spend). A grant with `skip: true` is normal (exit 0): do not start that sub-session and say the claim was not checked. Exit 1: broken state, report it and start no more sub-sessions.
2. Router: write the answers as JSON (`[{"id","answer":{"kind","confidence"},"deterministicRegression"}]`) to `$R`, then `node .claude/helpers/kit/cli.js threshold-route --file "$R"`. Exit 0: act on each `route`: raising a concern is free; `suppress`/`auto-fix` happen only when the router says so (high confidence); `ask-human` and `escalate` go to the user; `block` (a program saw a regression) can never be overridden. Exit 1: invalid input, treat every item as `ask-human`.
3. Replay gate: a claim may fail this check only when a program, not a model, decided it and a second identical replay agrees. Write `{"verdicts":[{"id","decided_by":"replay"|"exact-check"|"output-diff"|"model","outcome":"pass"|"fail","runs":[run1,run2]}]}` to `$G`, then `node .claude/helpers/kit/cli.js replay-gate --file "$G"`. **Exit 2 = at least one `blocking` verdict: this check FAILS; list those ids.** Exit 0: nothing may fail the check; `untested` (the replays disagreed) and `comment` (model- or human-judged) verdicts are reported as comments only. **Exit 1 (invalid or unreadable input) or a missing kit: the gate could not run, so the Verification result is FAIL with "replay gate could not run: <reason>"; never PASS.** Fix `$G` and rerun, or ask the user. Only exit 0 with nothing replayed-and-reproducing counts as no block.
If the kit is not installed (`.claude/helpers/kit/cli.js` missing), say so in one line: steps 1 and 2 are skipped (advisory) and the replay gate fails closed (FAIL, "replay gate could not run: kit not installed"). Steps 1 and 2 never stop the review; the replay gate does.

### ⛔ CHECKPOINT 5: Compound

Store the lessons: memory key `project/reviews/<pr-topic>` and `docs/solutions/reviews/<pr-number>.md`.

**📄 RENDER REPORTS (advisory):** Render the findings for CI and the PR. `<printed dir>/findings.json` holds `{"findings":[{"message","severity":"blocking"|"advisory"|"note","file","line","disposition"}]}`. Findings quote the session's code and messages, so nothing is posted or kept before it has passed through `redact --keep-lines`, and the outputs go to a private `mktemp` directory, never to `reports/` at the repository root (it is not git-ignored). First run `mktemp -d` and read the printed directory; use it literally as `W` in the next command (shell variables do not persist between Bash calls):
```bash
W=<printed dir>; F="$W/findings.json"
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): render skipped, advisory"; else
  for X in sarif:review.sarif junit:review.junit.xml comment:review-comment.md; do
    A=; [ "${X%%:*}" = comment ] && A="--key review"
    node .claude/helpers/kit/cli.js render "${X%%:*}" --file "$F" $A --out "$W/raw" || { echo "render ${X%%:*} failed: nothing posted" >&2; exit 1; }
    node .claude/helpers/kit/cli.js redact --keep-lines < "$W/raw" > "$W/j"; RC=$?
    [ $RC -eq 0 ] || { echo "redact failed (exit $RC): do not post ${X%%:*}" >&2; exit 1; }
    node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));fs.writeFileSync(process.argv[2],j.text);console.error("replaced="+j.replaced)' "$W/j" "$W/${X#*:}" || { echo "redact output unreadable: do not post ${X%%:*}" >&2; exit 1; }
  done; rm -f -- "$W/raw" "$W/j"; echo "written: $W/review.sarif $W/review.junit.xml $W/review-comment.md"
fi
```
Exit 0: the three redacted files are in `$W`; post `$W/review-comment.md` yourself (the verb never posts), editing the earlier comment that starts with its `<!-- kit-render:review -->` marker instead of adding a new one, then `rm -rf -- <that directory>` with the literal path (keep the SARIF and JUnit files there only as long as CI needs them). If `render` or `redact` exits non-zero (1: invalid input, an unreadable secrets file or a broken state), do not post the comment and do not keep the outputs: report it. If the kit is not installed, say so in one line and skip. The workflow goes on.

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

## Closing step: record the push receipt
Record the review's counts so the advisory push gate can recognise this exact change. Use the form that matches the verdict, with the real finding counts in place of the numbers (add `--incomplete` if any category was skipped, and `--threshold high`, `--threshold medium` or `--threshold low` if the user wants the push check to deny at that level):
```
node .claude/helpers/kit/cli.js push-gate receipt --verdict pass --high 0 --medium 0 --low 0
node .claude/helpers/kit/cli.js push-gate receipt --verdict fail --high 1 --medium 2 --low 0
```
Then tell the user: run `node .claude/helpers/kit/cli.js push-gate check` before pushing, with the same `--threshold` level and the same `--base` (or none) used for the receipt. It only abstains, asks or denies; it never skips their permission prompt. Reviewing uncommitted edits and then committing them unchanged still matches. If the repository has `.claude/kit/scrub-patterns` or `.claude/kit/scrub-patterns.local`, the check also scrubs against them the files of HEAD and every blob in the commits being pushed (`<base>..HEAD`, the same base; the commits no remote-tracking ref has when there is none, or all of HEAD's history when the repository has no remote-tracking refs; a git call that times out is a deny too: raise it with `--timeout <ms>`), so a secret that was committed and removed again is found (`node .claude/helpers/kit/cli.js scrub` lists the HEAD hits, `scrub --history <base>` the pushed range), and denies on any hit, on an incomplete scan, or when the scrub cannot run, whatever the receipt says.

## Compounds
```
Memory: project/reviews/[pr-topic]
Doc: docs/solutions/reviews/[pr-number].md
```

## Example
```
/w-review PR 47
```
