# /w-bg-debug

Background Debug - Full auto-proceed investigation and fix with no user gates.

**Philosophy:** investigate, diagnose, fix, test, compound, all autonomous. Two orders matter: the root cause is confirmed before any fix, and the regression tests are seen failing before the fix is built.

## Usage
```
/w-bg-debug [issue description]
```

---

## How it runs

The goal is a confirmed root cause, a regression test that failed because of it, a fix that makes it pass, the lessons stored and a commit. Nothing stops to ask.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

1. Search memory (`/w-search`) for related debugging sessions. Optional: search the Pi Brain (`curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=<issue description, no secrets or stack traces>" --data top_k=3`).
2. Analyze: hypotheses in priority order with the evidence for each; test them with the tools that fit (logs, a debugger, a minimal reproduction, git bisect).
3. Diagnose: confirm the root cause with evidence and name the files and lines. Do not fix on a guess.
4. Plan the fix, write the regression tests and run them to see them fail for the right reason.
5. Build the fix until they pass. A helper per part of a fix that spans independent files pays (the Agent tool with `isolation: "worktree"`, or optionally a ruflo swarm: `npx ruflo@latest swarm init --topology hierarchical --agents 3`); a small fix the lead does itself. Give each helper the token budget it has.
6. Review the finished change once (security, performance, regressions), then run the tests and build once and read the result. After three rounds on the same failure, log the error and mark the workflow FAILED.
7. Compound: memory key `project/debugging/<issue-category>`, doc `docs/solutions/debugging/<issue-name>.md` (root cause, regression tests, fix approach); add an `RC-NNN` entry to `.claude/ralph-candidates.md` when the pattern will repeat.
8. Commit all changes with a descriptive message (the issue and root cause, workflow `/w-bg-debug`, co-author attribution) and report the commit hash, files and branch. Never push.

## Compounds
```
Memory: project/debugging/[issue-category]
Doc: docs/solutions/debugging/[issue-name].md
```

## Example
```
/w-bg-debug intermittent API timeouts in production
```

Ralph candidate check: a pattern that will repeat becomes an `RC-NNN` entry in `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): something measurable that could be optimized unattended becomes an `RC-A[NNN]` entry there, scored 1 to 10 on potential, blast_radius, risk and value.
