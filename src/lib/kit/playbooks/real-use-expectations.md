# Real-use expectations: written before the code

A new feature says how real use will show that it works, before any of its code is written. Fixes already do this
(`fix-the-rule.md`, the Expectation line). This playbook does the same for features, so the feature ships telling the
steps the project's analytics counts, rather than having tracking added later.

## Kickoff: write them

For each feature or chapter in the run, write one expectation (or more) into `.claude/marathon/<run-id>/expectations.json`
with the Write tool:

- **id**: a stable id the project's analytics will use (`team.add`).
- **steps**: the ordered steps a real person takes, from where it starts to the checked end.
- **success**: what counts as getting there, in one sentence ("the teammate does one thing within 48 hours").
- **target**: a number, plus a **window** ("70%" over "7 days"). A property that must always hold is an expectation
  too, with target "100%" or "0 …".
- **unit**: always `anonymous_id`. It is counted per anonymous ID, never per named person, and never with an email,
  phone number or handle.
- **misses**: why someone might not get there. These are the reasons the project's analytics should be able to tell
  apart.
- **emitter** and **test**: the file that tells each step, and the test that proves it does. These may wait until the
  build, but the build gate refuses to finish without them.

A run that no real-use number can see (a tooling update, a refactor with no behaviour change) writes
`{ "none": "<why, in a sentence>" }`, the same way a Prediction says "None:".

When the project already has a real-use contract (for example a list of expectation ids, the walks' copy and a daily
loop), map each expectation onto it in the first build step, before the feature code. The targets go to the project's
loop as its predictions.

Check at kickoff:

```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): expectations check skipped, check the file by hand"; else node .claude/helpers/kit/cli.js expectations check --plan --in .claude/marathon/<run-id>/expectations.json; fi
```

## Build gate: prove them

Before a stream closes, every expectation it owns names its emitter and test, and both are in the stream's diff:

```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): expectations check skipped, check the file by hand"; else node .claude/helpers/kit/cli.js expectations check --in .claude/marathon/<run-id>/expectations.json --diff <stream diff file>; fi
```

Exit 0: pass, and read the `warnings`. **Exit 2: an unmet build gate.** Each line in `failures` says what is missing, so
add the emitter, the test or the missing field, then run the check again. Exit 1 means the file or the diff can't be read.

## Be honest about small numbers

The analytics can judge a target only once enough anonymous IDs have reached the newer build. Write the sample it needs
beside the target when the project's loop has one (for example "judged once 5 businesses are on the build"). Until then,
the run's walks or tests judge the feature, and real use is reported beside them, never as a rate read off one or two users.
