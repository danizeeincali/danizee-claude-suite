# /w-bg-perf

Background Performance Audit - Full auto-proceed profiling with no user gates.

**Philosophy:** profile, analyze, document, all autonomous.

## Usage
```
/w-bg-perf [target description]
```

---

## How it runs

Profile the target, rank each bottleneck by impact, recommend the fix, store the lessons and commit. Nothing stops to ask. Say which categories you could not assess and why.

Checks: N+1 queries, memory leaks, CPU bottlenecks, I/O, caching opportunities, bundle size. Report category, finding, impact and location, and what you measured to know.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

1. Search memory (`/w-search`) for past optimizations.
2. Profile and analyze; a fresh-context helper pays for a part too big to hold, the lead does a small target itself. Give each helper the token budget it has.
3. Run the project's tests and build once if anything changed and read the result; after three rounds on the same failure, log the error and mark the workflow FAILED.
4. Compound: memory key `project/performance/<target-area>`, doc `docs/solutions/performance/<audit-name>.md`; add an `RC-NNN` entry to `.claude/ralph-candidates.md` when the pattern will repeat, and an `RC-A[NNN]` entry when something measurable could be optimized unattended.
5. Commit all changes with a descriptive message (audit summary, workflow `/w-bg-perf`, co-author attribution) and report the commit hash, files and branch. Never push.

## Compounds
```
Memory: project/performance/[target-area]
Doc: docs/solutions/performance/[audit-name].md
```

## Example
```
/w-bg-perf dashboard loading
```

Ralph candidate check: a pattern that will repeat becomes an `RC-NNN` entry in `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): something measurable that could be optimized unattended becomes an `RC-A[NNN]` entry there, scored 1 to 10 on potential, blast_radius, risk and value.
