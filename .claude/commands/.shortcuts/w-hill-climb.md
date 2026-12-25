# /w-hill-climb

Hill climb: make one number better, one change at a time, until a deadline or a stop rule. Each change is measured several times on a dev set, kept only when it beats the best so far by more than the noise, and then checked on a held-out set it was never tuned on. Changes that lose, tie or only win on the dev set are thrown away. It runs on the timed marathon (`/w-marathon-times`): the same deadline script, state files, worktree, budget and wake-up, with the climb as its one stream. The arithmetic lives in the kit's `hill-climb` verb, never in chat.

## Usage
```
/w-hill-climb <time> <what to make better>
/w-hill-climb <time> RC-A003                (a candidate from .claude/ralph-candidates.md)
/w-hill-climb --resume [run-id]
/w-hill-climb --status [run-id]
/hc                                         (alias)
```

`<time>` is a duration counted from "Nothing, go." (`2h`, `90m`) or a clock time with a zone (`11am PT`, `17:30 Europe/London`), read by `node .claude/helpers/marathon/cli.js deadline split`, which returns the `time` and the `rest` (the goal). Good goals have a number a script can print: test suite seconds, bundle KB, p95 latency, an eval's pass rate, a persona round's score, tokens per task.

## How it differs from /w-autoresearch

| | `/w-autoresearch` | `/w-hill-climb` |
|---|---|---|
| A change is kept when | the metric is better than the last best, on one run | the dev mean beats the best by more than max(min gain, 2 standard errors), on 3 to 8 runs, **and** the held-out set does not get worse |
| Overfitting | not guarded | a held-out set it never tunes on vetoes; 3 vetoes stop the climb |
| It stops when | never (until interrupted) | the deadline, the target, a plateau (6 misses in a row), 40 tries, or 3 held-out vetoes |
| Ends with | nothing | a report with every try's sample sizes, means and ranges, a fresh review, `/bc` |

A project already set up for `/w-autoresearch` reuses its `autoresearch.sh` as the benchmark: both read `METRIC <name>=<number>` lines.

## The judge

```
K="node .claude/helpers/kit/cli.js hill-climb --state .claude/marathon/<run-id>/hill-climb.json"
$K init --metric <name> --direction max|min [--commit <base sha>] [--goal <text>] [--target <n>]   # opens try 0, the baseline
$K start --change "<one change>" [--simplify]                       # refuses while another try is open
$K sample --set dev|held --metric-file <bench output>               # or --values 1.2,1.3; every number is one benchmark run
$K decide --commit <sha>                                            # baseline | keep | discard | overfit | need-samples (set, how many)
$K abandon --reason "<why>"                                         # the change broke tests or the bench crashed: a miss
$K stop                                                             # exit 2: target, plateau, max-tries or overfit; exit 0 go on
$K status · $K report                                               # JSON · markdown with n, mean and [min–max] per try
```

(Write the flags out in full in each call; `K` above is shorthand.) `decide` answers `need-samples` while a try has too few runs, or is better but inside the noise (then one more dev run at a time, up to the max). `--simplify` marks a change that removes code or a dependency: it is kept when it is not worse. Defaults: `--min-samples 3 --max-samples 8 --z 2 --min-gain 0 --patience 6 --max-tries 40 --max-overfit 3`; set them in the kickoff.

---

## Rules

- **`cli.js deadline --run <run-id>` and `cli.js budget` before every try, and `hill-climb stop` after every decide.** Deadline exit 2 or stop exit 2 → CHECKPOINT 5. Exit 3 → the run is finished, stop. Never start a try after either says stop.
- **One change per try.** A try that bundles two ideas is two tries. The change is the smallest form of the idea.
- **The measurement is not the thing being climbed.** Never edit the benchmark, the eval cases, their expected answers, the held-out set, the metric's parser or the test suite's assertions during a climb. Before every measurement, `git diff --name-only <best commit>` must touch none of the protected paths from the kickoff; if it does, abandon the try. A change that special-cases a benchmark input (a lookup of a known case, a branch on a test name) is not an improvement and the review fails it.
- **The held-out set stays unseen.** The lead and every helper read only the dev cases. The held-out cases are run by the benchmark command alone, and only their numbers are read. Its numbers veto a change; they never choose the next idea.
- **Tests stay green.** The project's test suite runs after each change and before it is measured; red → `abandon`. Never weaken, skip or delete a test.
- **Measure the same way every time.** Same command, same machine, nothing else heavy running; for a timing metric, warm up once first and do not run benchmarks in parallel.
- **Every number comes from a script.** Means, gains, noise, verdicts and the stop come from `hill-climb`; time left from `cli.js deadline`. Never compute them in chat, and never report a single run as a result.
- Never push or merge without the owner's go (`/bc` commits only). Ask once. State lives in `.claude/marathon/<run-id>/`; commit it after every try.

## Model Policy

As `/w-marathon` (read its Helpers and Model Policy in `.claude/commands/.shortcuts/w-marathon.md` once at the start). The lead makes the changes. Idea scouts `sonnet` (read-only); the final reviewer `opus`; the report `haiku`. Set `model` on every `agent()` call.

---

## Execution Protocol

If invoked with `--resume` or `--status`, skip to those sections at the bottom.

### ⛔ CHECKPOINT 0: Search

- Lessons: `node .claude/helpers/kit/cli.js reflect lessons list --role hc` (skip with one line when the kit is missing).
- Past climbs (`.claude/marathon/*-hc-*/hill-climb-report.md`): what was tried, what won, what was vetoed. Do not repeat a discarded idea unless something it depended on changed.
- `.claude/ralph-candidates.md` RC-A entries (KPI, baseline, benchmark, scope), `autoresearch.md` and `autoresearch.sh` when present, memory and `docs/solutions/`.

---

### ⛔ CHECKPOINT 1: Interview (HIL — once; offer every default in one pass)

Write the arguments to a file with the Write tool and pass `--text-file <file>` to `cli.js deadline split` (never inside a shell argument); with no time at the start, ask for one and read it with `cli.js deadline parse <time>`. Show `deadline_local`, the minutes and the wrap-up reserve.

The kickoff settles, each with a default (ask only what the request leaves open, with AskUserQuestion; when the owner's go already answers these, list the assumptions instead):

- **Metric and direction:** the number, higher or lower is better, and an optional target.
- **Benchmark:** one command that prints one `METRIC <name>=<number>` line per run (the aggregate over the set it was given, never one line per case), run once per sample (default: `autoresearch.sh` or the RC-A entry's command; otherwise write a small script with the owner's yes). Run it twice now: it must work and its spread is the first look at the noise.
- **Dev and held-out sets:** for a metric over cases (evals, prompts, pages, persona briefs, fixtures), split the cases once, about 70/30, by a stable rule (sorted ids, every third case held out), and write the split to `kickoff.md`; the benchmark takes the set as an argument. For a metric with no cases (bundle size, a single timing), the held-out set is a second workload the change was not aimed at (another entry point, a larger input), or, when none exists, a fresh confirmation run of the same benchmark, and the report says so.
- **Scope and protected paths:** the files a change may touch (default: the code under the goal), and the paths it must never touch (default: the benchmark, the eval and held-out cases, the metric parser, the tests).
- **Guards:** what must not break (default: the full test suite stays green).
- **Stop rule:** min and max samples, patience, max tries, max held-out vetoes (defaults 3, 8, 6, 40, 3), and the min gain worth keeping (default 0: beating the noise is enough).
- **Budget:** run token budget and usage ceiling (defaults 10M and 70%) and idea scouts per round (default 2; 0 means the lead alone).

---

### ⛔ CHECKPOINT 2: Kickoff (HIL — the last question)

1. `node .claude/helpers/marathon/cli.js init hc-<slug> --mode timed --command w-hill-climb` → a timed run.
2. `kickoff.md`: the answers above, and **Done means:** "the deadline or the stop rule; every kept change beat the noise on dev and held on held-out; the suite is green on the best commit".
3. One stream: `cli.js stream climb state=queued plan="<scope>" next="baseline"`. An empty `ideas.md` in the run dir.
4. Print `kickoff.md` and `cli.js status`.

**USER GATE:** AskUserQuestion — "Climb plan written (printed above). The clock starts when you say go. Nothing, go?"
Options: ["Nothing, go.", "Change the time", "Change the metric or sets"]

On "Nothing, go.": `cli.js deadline set` with the duration or, for a clock time, the `absolute` value the parse printed with `--zone <the zone the parse printed>`. Print `deadline_local`, commit the run dir.

---

### ⛔ CHECKPOINT 3: Arm and baseline

1. As `/w-marathon` CHECKPOINT 3 (doctor, `cli.js wake --cron` → CronCreate, the fallback printed). The wake prompt checks the deadline first and names `/w-hill-climb --resume`.
2. Isolate as `/w-marathon` 4.2: worktree `../<repo>-climb` on `marathon/<run-id>/climb`. Every change, commit and reset happens there.
3. `hill-climb init --metric <m> --direction <d> --commit <HEAD sha> --goal "<goal>"` with the kickoff's settings. Run the benchmark on dev and on held-out, `sample` each run's output, and `decide` until it says `baseline`. Record it: `cli.js record run kind=unit status=green stream=climb` after the suite passes.

---

### ⛔ CHECKPOINT 4: Climb loop — until the clock or the stop rule says stop

**4.0 Clock and stop.** `cli.js deadline --run <run-id>` (exit 2 → CHECKPOINT 5), `cli.js budget`, then `hill-climb stop` (exit 2 → CHECKPOINT 5). Size the try to `work_minutes_left`: a change and its runs must fit.

**4.1 Ideas.** Keep `ideas.md` as the backlog: one line per idea, with where it came from and its expected effect. Fill it from the code and profiles of the dev cases, past climbs and lessons, and the dev failures of the best commit. When the backlog is thin and scouts are allowed, spawn up to the kickoff's scouts in parallel, read-only, each with one angle (hot paths, wasted work, caching, prompt or config wording, removing code) and a budget: they return idea rows only and never see the held-out cases. Ideas are cheap; measurement is serial.

**4.2 One change.** Take the idea with the best expected gain for its size. `hill-climb start --change "<idea>"` (`--simplify` when it removes code). Make the smallest change in the worktree. Run the guards (the test suite): red → `hill-climb abandon --reason "<why>"`, `git reset --hard <revert_to>`, back to 4.0. Check the protected paths (Rules). Commit `climb: <idea>` on the climb branch.

**4.3 Measure.** Run the benchmark on dev, `sample --set dev` each run, `decide --commit <sha>`. While it says `need-samples`, run what it names (dev, then held-out once dev passes) and decide again. Never pick which runs to keep: every run goes in.

**4.4 Act on the verdict.**
- `keep` → the commit stays and is the new best. `cli.js stream climb phase=kept next="<next idea>"`, `cli.js record run kind=unit status=green stream=climb`.
- `discard` or `overfit` → `git reset --hard <revert_to>` in the climb worktree only (never on the owner's branch), and mark the idea in `ideas.md` with its verdict and numbers. An `overfit` idea is never retried in another form.
- After every verdict: commit `.claude/marathon/`, and check the stop again at 4.0.

**When the plateau stop is near** (misses in a row close to patience), switch angle rather than trying small variants of a losing idea. A second climb on a new angle is a new run, started from the report's "next".

---

### ⛔ CHECKPOINT 5: Wrap-up

As `/w-marathon-times` CHECKPOINT 5 (start nothing new; stop helpers when time is up; only green work committed). Then:

1. **Review.** One fresh `opus` reviewer over the climb's whole diff (`git diff <base>..<best>`), as `/w-marathon` 4.5 (`cli.js review-brief --stream climb`, `record review`, its findings). It checks especially: a change that special-cases benchmark inputs or reads the held-out cases, a protected path touched, a gain that is only noise in the table, a guard weakened. A high finding → revert that change (`git revert` on the climb branch), re-measure the best on both sets as a new try, and say so.
2. **Report.** `hill-climb report > .claude/marathon/<run-id>/hill-climb-report.md`, then add below it, from `cli.js status` and the review (never from memory): why it stopped (`hill-climb stop` line or the deadline), time and tokens used (`cli.js model-stats`), the review's verdict, the held-out caveat when it was a confirmation run, and the top untried ideas as the next climb: `/hc <time> <goal>, next: <ideas>`.
3. `cli.js gate --stream climb`, `cli.js page`, `/bc`, `cli.js finish`, delete the in-session wake-up, and print: baseline → best on dev and held-out with sample sizes and ranges, tries kept / discarded / vetoed, and the branch holding the best commit.

---

### ⛔ CHECKPOINT 6: Compound

As `/w-marathon` CHECKPOINT 6. Save one lesson per surprise (an idea that won big, an angle that never paid, a noise trap in the benchmark): write the sentence to a file with the Write tool, then `node .claude/helpers/kit/cli.js reflect lessons save --role hc --text-file <file> --session <run-id>` (skip with one line when the kit is missing).

---

## `--resume [run-id]`

`cli.js resume --run <run-id>`. If it says wrap-up time or time is up, go to CHECKPOINT 5. Otherwise read `kickoff.md`, `ideas.md` and `hill-climb status`; for an open try, when the climb worktree's HEAD is its `climb: <idea>` commit and the suite is green, measure on from 4.3; otherwise abandon it (`hill-climb abandon --reason "interrupted"`) and reset to `revert_to`. Re-arm the wake-up only if absent and continue at 4.0. For more time: `cli.js deadline set <new time> --replace`.

## `--status [run-id]`

`cli.js status`, `cli.js deadline` and `hill-climb status` (with `--run <run-id>` and the run's `--state`). Print them. Take no other action.

---

## Completion Checklist

- [ ] Run created with `cli.js init hc-<slug> --mode timed --command w-hill-climb`; the deadline set on "Nothing, go."
- [ ] Dev and held-out sets written in `kickoff.md`; protected paths named; the benchmark ran twice before the baseline
- [ ] Baseline measured on both sets with at least min-samples runs
- [ ] One change per try; tests green and protected paths untouched before each measurement
- [ ] Every verdict from `hill-climb decide`; every losing try reset; `hill-climb stop` and `cli.js deadline` checked after each
- [ ] Fresh review of the whole climb diff; `hill-climb-report.md` with sample sizes and ranges; `/bc`; `cli.js finish`; nothing pushed without `/bcp`

## Example
```
/w-hill-climb 2h make the test suite faster (seconds, lower is better)
/hc 11am PT raise the persona round pass rate
/hc 90m RC-A003
```
