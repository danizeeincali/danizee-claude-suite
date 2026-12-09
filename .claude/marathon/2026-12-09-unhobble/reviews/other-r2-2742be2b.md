# Review 2742be2b-722f-40ba-993c-c056c1c57858 — other, round 2

- Commit: da755f0
- Angle: one input method at a time
- Result: pass
- 6 findings

## Medium (1)

- **w-hotfix: a security fix after the single test run is never re-tested** — `src/plugins/dot-shortcuts.js:2208` (correctness): Step 5 fixes a high finding after step 4 ran the tests once; scrub and receipt then record untested code. Step 4 points at a missing heading. — fix: Run tests and build once more after a security fix; fix the heading pointer

## Low (5)

- **Ordering assertions for w-fix are conditional and never run** — `test/sweep-foreign-and-logs-command.test.js:158` (test-quality): if (ro\>=0)/(rl\>=0) skip for w-fix, which lacks both markers — fix: Anchor w-fix order on headings it still has
- **w-fix auto-fix gate refers to a removed re-run** — `src/plugins/dot-shortcuts.js:2024` (docs): the re-run above no longer exists — fix: Say the test run above
- **User docs still describe rosters the commands dropped** — `src/utils/shortcuts.js:185` (docs): w-architect hive-mind, w-review five reviewers, w-debug BLOCKED in the guide — fix: Update the generator entries and regenerate
- **w-ralph-pick archives before asking the user** — `src/plugins/dot-shortcuts.js:5722` (correctness): status written before the question — fix: Ask first, then write the chosen status
- **w-perf points at a playbook missing without the kit** — `src/plugins/dot-shortcuts.js:2614` (docs): no skip line when the playbook is absent — fix: Add a one-line skip when the file is missing
