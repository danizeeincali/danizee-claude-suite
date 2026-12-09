# /w-bg-review

Background Review - Full auto-proceed code review with no user gates.

**Philosophy:** read the finished change once, report what matters by severity, store the lessons and commit. Nothing stops to ask.

## Usage
```
/w-bg-review [PR number or description]
```

---

## How it runs

One strong review pass by the lead over the whole diff covers code quality, security, performance and architecture; the security part stays a real security control (injection, auth and authz, data exposure, secrets, input validation: say which you could not assess). A specialist helper pays only for a part too big to hold in one context or for a security angle on a trust boundary; it is never required. Give each helper the token budget it has and its part of the diff.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

1. Search memory (`/w-search`) for past reviews of the area.
2. Review the diff; report findings as category, finding, severity and location.
3. Cluster duplicate findings (below), then add Ralph candidates for patterns that will repeat: an `RC-NNN` entry (next free id, priority P1 to P3, completion tests a script can check, status draft) in `.claude/ralph-candidates.md`.
4. Run the project's tests and build once on the finished change and read the result. Fix what fails; after three rounds on the same failure, log the error and mark the workflow FAILED.
5. Compound: memory key `project/reviews/<pr-topic>`, doc `docs/solutions/reviews/<pr-number>.md`; if the diff shows something measurable that could be optimized unattended, append an `RC-A[NNN]` entry (KPI, baseline, benchmark command, impact score) to `.claude/ralph-candidates.md`.
6. Commit all changes with a descriptive message (review summary, workflow `/w-bg-review`, co-author attribution) and report the commit hash, files and branch. Never push.

### Phase 4: Ralph Candidates

**🧩 CLUSTER (advisory):** The passes (or helpers) may report the same finding twice. Write them as JSON (`[{"id","rule","severity","files":[...]}]`) to `<printed dir>/findings.json`, then group them before candidates are listed. Shell variables do not persist between Bash calls: run `mktemp -d` once and read the printed directory, write the file with the Write tool there, and put the literal path in the block (`<printed dir>` is a placeholder: write the printed one in its place; the block refuses to run until you do); remove the directory when done.
```bash
F='<printed dir>/findings.json'; if [ ! -f "$F" ]; then echo "F is still the placeholder or does not exist: put the file you wrote under the directory mktemp -d printed in place of <printed dir>" >&2; (exit 1); elif [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): cluster skipped, advisory"; else node .claude/helpers/kit/cli.js cluster --file "$F"; fi
```
Exit 0: show one entry per cluster (the representative, with its member ids). For each `pending_pairs` entry, judge whether the two clusters are one defect; only when sure, write `[{"a","b","same":true,"p":0.9,"confidence":"high"}]` to a file and rerun with `--answers <file>` (an unjudged pair stays apart). Exit 1: invalid input, say so and keep the unclustered list. If the kit is not installed, say so in one line and keep the list as is. Either way the review goes on (no gates).

## Compounds
```
Memory: project/reviews/[pr-topic]
Doc: docs/solutions/reviews/[pr-number].md
```

Ralph candidate check: a pattern that will repeat becomes an `RC-NNN` entry in `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): something measurable that could be optimized unattended becomes an `RC-A[NNN]` entry there, scored 1 to 10 on potential, blast_radius, risk and value.

## Example
```
/w-bg-review PR 47
```
