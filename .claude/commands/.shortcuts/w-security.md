# /w-security

Security Audit - OWASP top 10, auth/authz, data exposure analysis.

## Usage
```
/w-security [target description]
```

---

## How it runs

Audit the target for the OWASP top ten and the checks below, rank what is found by severity, and give a recommended fix for each. Ask the user only where the next step needs their choice. Tell the user which categories you could not assess and why.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing), focusing on auth flows and how input is shown.

Search memory (`/w-search`) for past security findings first. Security findings never go to the public Pi Brain (pi.ruv.io).

## Checks
SQL injection, XSS, CSRF, authentication bypass, secrets exposure, input validation, authorization flaws. Report a table of category, finding, severity and location.

### Launch checks: logins, paid calls and spending
Run these on any app with sign-in or a paid service behind it. When one does not apply, say so ("no sign-in", "no paid calls") so the gap shows instead of passing quietly.

1. **Four login tests.** Run each on a local or test copy, never production, and record what the screen, the response body, the status code and the response time say:
   - a wrong password five times in a row: the account locks or slows down, and the message matches the one for an unknown email;
   - a password reset for an email with no account: same message and status as for a real account;
   - the verification or sign-in link used twice: the second use is refused;
   - sign-up with an email that already has an account: the reply does not say so (the "you already have an account" note goes by email instead).
   Any test that shows whether an account exists is a finding (user enumeration: medium, high when the app holds health, money or children's data). When nothing can be run, read the handlers and say the tests were read, not run.
2. **Paid calls.** List every route, job or form that calls a paid service (AI models, email, SMS, maps, search, scraping, payments). Each needs sign-in or a bot check verified on the server, a rate limit per user and per IP, and a size cap (tokens, recipients, pages). A paid call anyone can trigger with no limit is high. Login, reset and sign-up need rate limits too, and CORS allows only the app's own domains.
3. **Spending limits.** In the code: a daily or monthly cap per user or account on paid calls, and a clear stop when it is reached, not a retry loop. Outside the code: list each paid dashboard and ask the user to confirm a hard spending cap and an alert there. Dashboards are out of sight, so report them as "confirm in dashboard", never as passed.
4. **A secret in frontend code, a bundle or git history:** stop, tell the user which key to rotate and where, before anything else. Never print the key.

Put these in the findings table as categories login, paid calls and spending, and end the report with what these checks did not cover: they are a first pass, not a penetration test.

### ⛔ CHECKPOINT 2: Analysis Done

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

### ✅ VERIFICATION CHECKPOINT — tests once

Run the project's tests (and the build, if there is one) once on the finished change and read the result. A green run is not repeated. Fix what fails and run again; after three rounds on the same failure, stop and tell the user what blocks.

### 🔒 CLOSING STEP: Scrub and receipt
After the tests pass and before Compound, first run `git add` on the new files the work created: `scrub --worktree` scans tracked files only and the receipt is keyed on the base and the tracked tree, so untracked files are in neither until they are added. Then scan the tracked files as they are on disk for secrets, and record the review verdict. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.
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

### ⛔ CHECKPOINT 3: Compound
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
Memory: project/security/[target-area]
Doc: docs/solutions/security/[audit-name].md
```

## Example
```
/w-security authentication module
```
