# Standing rules

Rules Claude reads at every wake-up and every review. Anything Claude can forget, lose or
talk itself out of lives here, in a test, or in a scripted check — never only in chat.
Add a rule the second time something goes wrong.

## Quality

- **Never weaken an assertion.** A fixer that loosens a test to make it pass has introduced a
  defect. A loosened test still passes, so the next review, when one runs, looks for removed or
  loosened assertions in the diff and restores them.
- A flaky test is a bug, not noise. Fix the code or the test's isolation; never retry it away.
- "Done" means checked in the real, packaged, running thing — not only in the test suite.
- One clean completion review closes a stream: a fresh reviewer reads the stream's finished diff
  once, and a second round runs only when the first was over the tolerance. The tolerance in
  `finish-line.json` decides what "clean" means and how many passes are needed; the human owns
  those numbers.
- Findings are rows with a severity and a category. The write-up is generated from the rows,
  never retyped. A category seen in two reviews becomes a test, a scan, a fixture or a rule.
- Fix the rule, not the wording. Every fix names the rule or stored state it changes, with a test on
  that rule (`.claude/helpers/kit/playbooks/fix-the-rule.md`). A finding that comes back joins
  `REPEATS.md` and is a rule problem: its next fix never changes only what the product says.

## Process

- Scripts decide, the model acts: streaks, counts, budgets, gates and keep-lists come from
  `node .claude/helpers/marathon/cli.js <verb>`, never from memory or arithmetic in chat.
- Never spawn a helper after `cli.js budget` exits non-zero. Exit 2 = the ceiling or the token
  budget: finish the step, the run is PAUSED, stop. Exit 1 = broken state or invalid input: fix it,
  rerun `budget`, and only then spawn.
- Every helper gets a token budget in its brief and a row in the ledger; the actual spend is
  recorded from the task notification.
- Never build or run browser tests against the port the owner is using. Use a scratch copy on
  its own port and swap the served build once, announced.
- When a rule changes, fix the shared test helper first, then edit only the tests that still fail.
- Each test run gets its own temp folder that is cleaned up afterwards.
- Code and reviews go into git as soon as they exist. State lives in files, never only in chat.
- Every helper brief says how its work is judged (the tests, the finish-line lines or the
  score it must reach) and leaves the steps to the helper unless a step is a rule here.
- Think independently. A helper's or reviewer's objection is weighed on its merits, not
  obeyed because another agent said it: a finding that holds is fixed, and one that doesn't is
  set aside with a one-line reason and the run keeps going. These rules and the
  owner's words still decide.

## Ownership

- Nothing is pushed or merged without the owner's go (`/bcp` is that go for a compound).
- Lines only the human can close are listed once under "Waiting on human" and never retried.
- A problem the owner finds while using the build is an escape: record it with
  `cli.js record escape` so skipped reviews show their cost.
