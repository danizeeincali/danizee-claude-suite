# Reviewer calibration for /w-marathon (optional)

Read this only when the owner wants the reviewer prompt graded before a run's first review (`/w-marathon` step 4.5a). It spends one reviewer per fixture, so skip it when the run already has a calibration or the owner does not want the spend.

Make a scratch folder `<cal>`. For each folder under `.claude/helpers/kit/review-fixtures/repos/` spawn one reviewer with the same brief shape as 4.5 (budgeted and recorded as in 4.3) but with that fixture folder as the only code to review; it returns JSON rows only. Save each answer as `<cal>/reviews/<case>.json` in the form `{"case":"<folder name>","completed":true,"findings":[rows]}` (`completed` is false when the reviewer stopped early). Then run:

```bash
node .claude/helpers/kit/cli.js review-score --specs .claude/helpers/kit/review-fixtures/specs --reviews <cal>/reviews --out <cal>/scores
```

It prints `totals` (precision and recall as summed ratios; null means nothing to divide), a verdict per case (hit, near miss, duplicate, accepted, false positive, missed) and saves `<cal>/scores/scores.json`. A copy of the specs is taken on the first run and reused, so editing a spec later never changes an old score. Exit 1 means invalid input: fix it and rerun. Low recall or a failed clean case means the reviewer prompt needs work before it is trusted; write that as a finding row for the stream, never as a pass. The reviewer spawns need the model API; without `--wording`, the `review-score` command itself reads saved files only and makes no network call.

Optional second opinion on wording: add `--wording` to that command (or run `cli.js wording-judge --out <cal>/scores --dry` first). It sends only the findings that matched a planted bug, with the planted truth, to a sealed model run (no tools, settings, MCP servers or saved session), writes the plan (calls) to stderr before the first call (use `--dry` on `wording-judge` to see it without spending), and writes `<cal>/scores/wording.json`. `--wording-cap <n>` limits calls and `--wording-resume` skips cases whose findings were all judged and have not changed since. A usage limit or login wall stops it at once. It is reported beside the scores and never changes them or the exit code.
