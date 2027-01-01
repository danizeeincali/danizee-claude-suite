# /w-prove-it

Prove-it build: build one shared core, then prove it with a list of very different items, each testing **one limit** of the core with **one pass number** a script measures. Items are built one at a time; each ends kept, fixed, dropped or marked for the main app, with its number measured and its lesson written. It is the order of work the My Mini Avatar run "Build engine and prove 14 games" used (2026-12-31: one App Clip engine, 14 games, three stages), made reusable. It runs as a `/w-marathon` run (the finish line decides, not a clock), with the kit's `prove` verb keeping each item's counts, and it calls `/w-chaos-loop`, `/w-hill-climb` and `/bc` at the points that run did.

## Usage
```
/w-prove-it <what to build and how it is proved>
/w-prove-it --resume [run-id]
/w-prove-it --status [run-id]
/prove                                          (alias)
```

Fits any shared core whose worth only shows through many different uses: a game engine and its games, a design system and its screens, an API and its clients, a chart library and its charts, an agent harness and its tasks. For a single feature use `/w-marathon`; for one number use `/w-hill-climb`.

## The three stages

| Stage | What is built | Ends with |
|---|---|---|
| **1. Core** | the shared parts, and the first one or two items as its first proofs | fresh reviews until the gate is met; `/w-chaos-loop` on a throwaway copy of the core; `stage-1-handoff.md`; `/bc` |
| **2. Items** | every other item, one at a time, each on the core | per item: its limit measured, walks, a fresh review, a verdict and a lesson; every earlier item retested after a core fix; `stage-2-handoff.md`; `/bc` |
| **3. Prove it all** | nothing new | `/w-hill-climb` on numbers a machine measures; `/w-chaos-loop` across all items; `prove check`; the owner tries it on the real thing, then a few people; `stage-3-handoff.md`; `/bc` |

Each stage is its own branch (and its own pull request once the owner says so), so a stage can be read and merged on its own.

## The ledger

```
P="node .claude/helpers/kit/cli.js prove --state .claude/marathon/<run-id>/prove.json"
$P init --items .claude/marathon/<run-id>/items.json           # checks every item: one limit, one measured pass number, steps, misses
$P expectations --out .claude/marathon/<run-id>/expectations.json   # one real-use expectation per item, beside the core's own
$P next                                                        # retest | continue | start | done
$P start --item <id>                                           # one item open at a time; refused while a retest is pending
$P measure --item <id> --metric-file <script output> --source "<the command>"   # or --value <n|true|false>
$P walks --item <id> --tried <n> --reached <n>                  # simulated players, as counts
$P verdict --item <id> --verdict keep|fix|drop|main-app --lesson-file <file> --tokens <n>
$P core-changed --reason "<the core fix>"                      # every closed, measured item waits for a retest
$P check · $P status · $P report                               # the gate (exit 2 until every item is closed) · JSON · markdown
```

(Write the flags out in full in each call; `P` above is shorthand.) `keep` needs a measurement and walks taken on this attempt and on the core as it is now, the pass number met, and a lesson. `fix` is not final: the item stays open for another attempt, and a kept item after fixes is reported as "fixed". `drop` needs a lesson that says why (a limit that cannot be met is a finding). `main-app` marks a limit this core cannot meet, with its measurement. A pass number that is a feeling ("fun", "fun_score", "feels smooth") is refused at `init`. A retest that misses while another item is open queues that item to be reopened: `prove next` returns to it after the open item's verdict. A `main-app` item's retest only records where it stands.

---

## Rules

- **Real use first.** Each item's and each core part's real-use expectation is in `expectations.json` before its code, as `/w-marathon` says (`.claude/helpers/kit/playbooks/real-use-expectations.md`). People are reported as counts ("3 of 4"), never a rate from a handful.
- **One item at a time, one limit each.** An item that tests two limits is two items. Its pass number is a number a script prints, never a feeling: fun is judged by people in stage 3, not by `/w-hill-climb`.
- **Scripts decide, the model acts.** Item verdicts, retests and the item gate come from `prove`; streaks, reviews and budgets from `node .claude/helpers/marathon/cli.js`. Never count in chat.
- **A core change reopens every earlier item.** After any fix to the shared core, `prove core-changed`, then measure each item `prove next` names before the next item starts. An item that no longer meets its number is reopened, never waved through.
- **Never weaken a test or a pass number.** Changing a pass number or an item's rules is the owner's call; ask.
- **Simulated players are not demand.** Walks show where a person would get stuck; they are reported as counts and never as people who want it.
- **Token total after each item**, from `cli.js budget` and the helper ledger, with the verdict (`--tokens`).
- **Never push or merge without the owner's go** (`/bc` commits only; `/bcp` is the go). Never change an item folder another thread is working in; ask that thread first.
- Every other rule of `/w-marathon` holds (budget, helpers, reviews, fix the rule, ask once). Read its Rules, Helpers and Model Policy in `.claude/commands/.shortcuts/w-marathon.md` once at the start.

---

## Execution Protocol

If invoked with `--resume` or `--status`, skip to those sections at the bottom.

### ⛔ CHECKPOINT 0: Search

As `/w-marathon` CHECKPOINT 0, plus: past prove runs (`.claude/marathon/*/prove.json` and their `tables.md`, `stage-*-handoff.md`), their lessons in `docs/solutions/`, `CHAOS.md` when present, and `node .claude/helpers/kit/cli.js reflect lessons list --role prove` (skip with one line when the kit is missing).

---

### ⛔ CHECKPOINT 1: Interview (HIL — once)

As `/w-marathon` CHECKPOINT 1 (done means, may decide, ask me before, never, bar, human jobs, real use, budget, wake-up), plus:

- **The core:** what is shared, in one line, and its own limits with numbers (load time, size, memory, the same result from the same seed): these become `measure:<id>` lines of `finish-line.json`.
- **The items:** a table, one row each: id, title, what it is, **the one limit it tests**, **the pass number** (metric, at_most / at_least / is, value, and the words), the real-use steps, success, likely misses, and what must never happen. Make them as different from each other as the core allows; two items on one limit are refused.
- **First proofs:** the one or two items built inside stage 1 to show the core works end to end.
- **Measure scripts:** one command per pass number that prints `METRIC <metric>=<value>`; where one does not exist yet, writing it is part of that item.
- **Walks:** how simulated players try each item (a scripted player that plays badly in every way, persona walks with `/w-persona-test`, or both) and how many walks count.
- **The human check:** who tries it first on the real thing, then who else, and what is reported (counts).

Draft the items and pass numbers yourself and offer them; the numbers are guesses until the owner keeps them. When the owner's go already answers these, list your assumptions instead of asking.

---

### ⛔ CHECKPOINT 2: Kickoff (HIL — the last question)

1. `node .claude/helpers/marathon/cli.js init <slug> --isolation folder --command w-prove-it` → `.claude/marathon/<run-id>/`. Folder isolation: every stream builds in the main checkout on the stage's branch, so the ledger, the run dir and the code move together; activate each stream with `--no-isolation`.
2. `kickoff.md`, in this order:
   - **Outcome, benefit, feature, implementation** — four lines: what a person gets, why it matters, what is built, how.
   - **Done means** — the core built and reviewed until clean; each item kept, fixed, dropped or marked for the main app, with its pass number measured and its lesson written; every expectation naming its emitter and test; `/w-chaos-loop` passed after the core and again across all items; `/w-hill-climb` run on machine-measured numbers only; the owner's try reported, as counts.
   - **You may decide on your own**, **Ask me before**, **Never**, **Budget**, **Models** — as `/w-marathon`.
3. `items.json` in the run dir with the Write tool; `prove init --items …`. Exit 2 → fix each `failures` line.
4. Write the core's own expectations into `expectations.json`, then `prove expectations --out .claude/marathon/<run-id>/expectations.json` adds one per item and runs the plan check; run `node .claude/helpers/kit/cli.js expectations check --plan --in .claude/marathon/<run-id>/expectations.json` too.
5. `finish-line.json`: the `/w-marathon` defaults, one `measure:<id>` line per core limit, a `measure:prove_done` line (`type` bool, `op` is, `value` true, owner build: "every item closed, no retest pending"), and a `checklist:try` line owned by the human. `checklist.md`: `- [ ] try — Try it on the real thing, then decide on a few people and merging`.
6. `prove report > .claude/marathon/<run-id>/tables.md` (the item table the owner reads).
7. Streams, in order: `core` (plan: the shared parts and the first proofs), one `item-<id>` per other item, then `stage-3`. `cli.js stream <name> state=queued plan=<path> next="<first step>"`.
8. Print `kickoff.md`, `tables.md`, `finish-line.json`, `checklist.md` and `cli.js status`.

**USER GATE:** AskUserQuestion — "Kickoff written (printed above). Nothing, go?"
Options: ["Nothing, go.", "Change the items or pass numbers", "Change the finish line"]
Where no question tool exists (a project thread), ask it as a decision card or a message and wait. On "Nothing, go.": commit the run dir.

---

### ⛔ CHECKPOINT 3: Arm

As `/w-marathon` CHECKPOINT 3 (doctor, wake-up, fallback). The wake prompt names `/w-prove-it --resume`.

---

### ⛔ CHECKPOINT 4: Stage 1 — the core

1. Branch `prove/<run-id>/stage-1` in the main checkout; `cli.js stream core state=active --no-isolation`. Build the `core` stream as `/w-marathon` CHECKPOINT 4 in folder mode (budget, build with contracts and failing tests first, record runs, one fresh completion review through `cli.js review-brief --stream core`, promote, fix) until `cli.js gate --stream core` is met. Each expectation of the core names its emitter and test before the stream closes.
2. Build the first proofs through the item loop (CHECKPOINT 5, steps 2 to 7) on this branch.
3. **Chaos on the core:** run `/w-chaos-loop <time> <the core>` (time from the kickoff's budget; default 2h) against a throwaway copy, with the core's limits as invariants in `CHAOS.md`. Each fix it makes to the core → `prove core-changed --reason "<fix>"`, then retest what `prove next` names.
4. **Handoff:** write `stage-1-handoff.md` (done, lessons doc, preview link if any, next, what waits on the owner), `cli.js page`, `/bc`. Say the branch is ready for a pull request on the owner's go.

---

### ⛔ CHECKPOINT 5: Stage 2 — one item at a time

Branch `prove/<run-id>/stage-2` from stage 1. Loop until `prove next` says `done`:

1. **Next.** `cli.js budget` (any non-zero exit → stop as `/w-marathon` says), then `prove next`. `retest` → run that item's measure script and `prove measure`; a reopened item continues at step 3. `continue` → step 3 for the open item. `start` → step 2.
2. **Start.** `prove start --item <id>`, `cli.js stream item-<id> state=active --no-isolation`.
3. **Build** the item on the core, in its own folder, with its own tests (contract and failing tests first). A change the core needs is a core fix: make it in the core with its own test, then `prove core-changed`, retest what `prove next` names, and measure and walk this item again (its earlier number and walks no longer count).
4. **Measure.** Run the item's measure script; `prove measure --item <id> --metric-file <output> --source "<command>"`; `cli.js record run kind=unit status=green stream=item-<id>`.
5. **Walks.** Run the simulated players (including one that plays badly in every way) and `prove walks --item <id> --tried <n> --reached <n>`. A walk that finds a way to break a rule is a bug, fixed with a test.
6. **Review.** One fresh completion review of the item's diff, as `/w-marathon` 4.5 (`cli.js review-brief --stream item-<id>`, record, fix round, `cli.js gate --stream item-<id>`).
7. **Verdict.** Write the lesson (one entry: the limit, what came out, what the next item should use) to a file and append it to `docs/solutions/features/<run-id>-items.md`. Then `prove verdict --item <id> --verdict keep|fix|drop|main-app --lesson-file <file> --tokens <n>`. `fix` → back to step 3. Print the item's verdict, its measured number against its pass number, and the run's token total. Commit `.claude/marathon/` and the item.

After the last item: `stage-2-handoff.md`, `cli.js page`, `/bc`, and the same pull request note as stage 1.

---

### ⛔ CHECKPOINT 6: Stage 3 — prove it all

Branch `prove/<run-id>/stage-3` from stage 2; stream `stage-3`.

1. **Hill climb, on numbers only.** For each number a machine measures and the owner wants better (load time, frame work, download size, memory, from the items' pass numbers or the core's `measure:` lines), one `/w-hill-climb <time> <number>` run. Never on fun, feel or anything a person judges. A kept change to the core → `prove core-changed` and retest every item.
2. **Chaos across everything:** `/w-chaos-loop <time> all items` on a throwaway copy, with every item's "never" as an invariant. Core fixes → `prove core-changed`, retest.
3. **The gates.** `prove check` (exit 2 → do what each failure names), then `cli.js record measure key=prove_done value=true` (only after exit 0; `value=false` otherwise), `node .claude/helpers/kit/cli.js expectations check --in .claude/marathon/<run-id>/expectations.json` (the build gate: every emitter and test named), `cli.js gate`. One fresh review of the stage's diff as `/w-marathon` 4.5.
4. **The human.** The `try` line in `checklist.md` waits for the owner: they try it on the real thing, then decide on a few people. Report what each did and said as counts, against each item's expectation. Never report simulated players as people.
5. `prove report > .claude/marathon/<run-id>/prove-report.md`, `stage-3-handoff.md`, `cli.js page`, `/bc`, `cli.js finish` once the owner's line is ticked.

---

### ⛔ CHECKPOINT 7: Compound

As `/w-marathon` CHECKPOINT 6. One lesson per surprise (a limit that was easier or harder than guessed, a core fix that broke earlier items, a walk that found what tests missed): write it to a file, then `node .claude/helpers/kit/cli.js reflect lessons save --role prove --text-file <file> --session <run-id>` (skip with one line when the kit is missing).

---

## `--resume [run-id]`

`cli.js resume --run <run-id>`, then `prove status`. Continue in the stage whose streams are not done: a pending retest first, then the open item, then `prove next`. Re-arm the wake-up only if absent.

## `--status [run-id]`

`cli.js status` and `prove status` (with `--run <run-id>` and the run's `--state`). Print them. Take no other action.

---

## Completion Checklist

- [ ] `kickoff.md` opens with outcome, benefit, feature, implementation; `items.json` passed `prove init`; `expectations.json` passed the plan check before any code
- [ ] Stage 1: core reviewed until its gate is met; first proofs through the item loop; `/w-chaos-loop` on a throwaway copy; handoff; `/bc`
- [ ] Stage 2: one item at a time; each measured by a script, walked, reviewed, closed with a verdict and a lesson; every core fix followed by retests; token total after each
- [ ] Stage 3: `/w-hill-climb` on machine-measured numbers only; `/w-chaos-loop` across all items; `prove check` exit 0; expectations build gate; the owner's try reported as counts
- [ ] `/bc` after each stage; nothing pushed or merged without `/bcp` or the owner's go

## Example
```
/w-prove-it one game engine in the App Clip, proved by 14 very different games
/prove a chart library, proved by bar, line, map and shared-link charts
/prove an agent harness, proved by 8 tasks that each push one limit (long context, tool errors, parallel calls)
```
