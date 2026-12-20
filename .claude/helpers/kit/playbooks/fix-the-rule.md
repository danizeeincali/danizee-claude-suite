# Fix the rule, not the wording

A fix aimed at what the product says comes back; a fix aimed at the rule underneath holds. Every build and fix
workflow of the suite (/w-fix, /pt, /mt, /mtt, /bh, /w-review, /w-persona-test, and briefly /w-debug, /w-hotfix,
/w-tdd-swarm, /w-swarm) points here at the step named in each section. Read only the section for that step.

If `.claude/helpers/kit/cli.js` is missing, say so in one line and do the step by hand from this text: name the rule,
write the test on it, and check REPEATS.md yourself. Model- or tester-written text (titles, rules, expectations) never
goes in a shell argument: write each input file with the Write tool into a directory `mktemp -d` printed, and put the
literal path in the command.

## Search: read the repeats list

Read `REPEATS.md` at the project root, if there is one. Every open entry is a finding that came back after an earlier
fix. When the task touches one, say which, and plan a rule fix for it (the section below), never a wording fix. With the
kit, `node .claude/helpers/kit/cli.js repeats list --open` prints the same entries as JSON, with each entry's `key`.

## Fix: name the rule

Before the fix, write down three things for each finding being fixed:

1. **Rule:** the rule or stored state the fix changes, as a sentence about the system. "A draft row exists before
   Saved shows", "The approval gate wraps send(), not draft()". Never "changed the toast text".
2. **Rule test:** a test that fails before the fix and passes after, and asserts on that rule (the stored row, where
   the gate sits, the state read back), never on the words shown. Write it before the fix and see it fail.
3. **Expectation:** what should move in real use, with a number and a window, counted per anonymous user ID and never
   per named person: "95% or more of anonymous IDs that see Saved have a saved row, over 7 days". The project's own
   analytics checks it; the workflow only records it.

A finding that is only about copy (a typo, a clearer label) is a `wording` fix and needs none of the three, unless it is
on the repeats list.

## Verification: fix-rule check (blocking for repeats)

Write the record to `<printed dir>/fix.json` with the Write tool:

```json
{ "finding": { "key": "<the REPEATS.md key, if listed>", "title": "..." },
  "kind": "rule",
  "rule": "...",
  "rule_test": { "file": "test/....test.js" },
  "expectation": { "measure": "...", "target": "95%", "window": "7 days", "unit": "anonymous_id" } }
```

Write the change's diff beside it (`git diff --no-prefix HEAD > <printed dir>/fix.diff`, after `git add -N` on new
files so the new test is in it) and run:

```bash
P='<printed dir>'; if [ ! -d "$P" ]; then echo "P is still the placeholder or does not exist: put the directory mktemp -d printed in place of <printed dir>" >&2; (exit 1); elif [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): fix-rule check skipped; check the rule, the test and REPEATS.md by hand"; else node .claude/helpers/kit/cli.js fix-rule check --in "$P/fix.json" --diff "$P/fix.diff" --record; fi
```

Exit 0: the fix names its rule; read `warnings` (a wording-only diff for a finding not on the list is a warning: say
it). With `--record`, a listed finding gets its rule and test written to REPEATS.md. **Exit 2: the fix is not
accepted**: each `failures` line says what is missing; for a listed repeat a wording-only fix or `kind: "wording"` is
refused, so change the rule underneath and run the check again. Exit 1: the record or diff is not readable; fix the
file. /w-hotfix may add `--later-expectation` to ship before the expectation is written, never before the rule test.
Put the rule line in the commit message: `Rule: <rule>`.

## Review: the standing checks

Every review, inline or by a fresh reviewer, runs these two checks on the diff whatever else it looks at, and gives
their findings their own category:

- **Unbacked confirmation** (`unbacked-confirmation`): text that tells the user an action happened ("Saved", "Sent",
  "Done", "Paid", a success toast or status) must come from the stored result of the write or from state read back
  after it. Set before the write, beside it, in a `finally` or after a swallowed error, it is a finding.
- **Wide gate** (`wide-gate`): an approval or ask-first step belongs only on the step that spends money or reaches
  someone (send, charge, publish, push, merge, invite). A gate that also covers reversible steps (draft, save,
  preview, local edit, branch) is a finding; so is a step that spends money or reaches someone with no gate.

And one more: a fix of a REPEATS.md finding that changes only text or copy is a high finding.

## Compound: add what came back

A finding that came back after a fix joins the list, from whichever tool saw it. Write the tool's JSON output to a file
in a printed `mktemp -d` directory and add it; the session id is this run's id:

- `triage visit` output (/bh 4.4, /mt 4.5 grouping): `repeats add --from triage --in <file> --session <id>`; add
  `--include-pending` in /mt and /bh, where rows are never decided, so a record seen in a second round counts.
- `cli.js seen-twice` output (/mt 4.6): `repeats add --from seen-twice --in <file> --session <id>`.
- `persona cli.js repeats --round <n>` output (/w-persona-test, after read): `repeats add --from persona --in <file> --session r<n>`.
- Anything else that came back (an escape the owner found again, a bug fixed before): `repeats add --from rows` with
  `{"items":[{"key":"<short stable key>","title":"...","earlier_fix":{"commit":"<sha>","rule":"..."}}]}`.

```bash
F='<printed dir>/<the file>'; if [ ! -f "$F" ]; then echo "F is still the placeholder or does not exist" >&2; (exit 1); elif [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): add the finding to REPEATS.md by hand"; else node .claude/helpers/kit/cli.js repeats add --from <source> --in "$F" --session <id>; fi
```

At the end of a run that looked at the listed areas, tick the list with the keys seen this run (`{"keys":[...]}`):
`repeats tick --session <id> --seen <file>`. An entry whose rule fix has held for 2 such runs is cleared. Exit 1 is
invalid input or a broken state and exit 2 a refused path (a symbolic link): report either, the workflow goes on.
Commit REPEATS.md and `.claude/kit/repeats.json` with the run.
