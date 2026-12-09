# /w-bg-tdd-swarm

Background TDD Swarm - Full auto-proceed with no user gates.

**Philosophy:** plan, test, build, review, compound, commit, all autonomous. The one hard order: the tests are written and seen failing before the build.

## Usage
```
/w-bg-tdd-swarm [feature description]
```

---

## How it runs

The goal is a feature with tests that failed first and pass now, one review of the finished change, the lessons stored and a commit. Nothing stops to ask.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

1. Search memory (`/w-search`) for past solutions.
2. Plan the architecture (3 to 5 bullets, the files to create or modify, the approach and why) and write the acceptance criteria and test cases.
3. Write all the tests and run them to see them fail for the right reason. A test that never failed proves nothing, so the build waits for this.
4. Build until they pass. Helpers pay for independent parts, for example one per module with its failing tests ready, or a fresh context for a big read; a small build the lead does itself. Give each helper the token budget it has.
5. Review the finished change once (security, performance, architecture, regressions) and fix what matters.
6. Run the tests and build once on the finished change and read the result. After three rounds on the same failure, log the error and mark the workflow FAILED.
7. Compound: memory key `project/full-tdd-swarm/<feature-name>`, doc `docs/solutions/full-tdd-swarm/<feature-name>.md`; add an `RC-NNN` entry to `.claude/ralph-candidates.md` when the pattern will repeat.
8. Commit all changes with a descriptive message (what was built, workflow `/w-bg-tdd-swarm`, files changed and tests added, co-author attribution) and report the commit hash, files and branch. Never push.

## Compounds
```
Memory: project/full-tdd-swarm/[feature-name]
Doc: docs/solutions/full-tdd-swarm/[feature-name].md
```

## Example
```
/w-bg-tdd-swarm user authentication with JWT tokens
```

Ralph candidate check: a pattern that will repeat becomes an `RC-NNN` entry in `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): something measurable that could be optimized unattended becomes an `RC-A[NNN]` entry there, scored 1 to 10 on potential, blast_radius, risk and value.
