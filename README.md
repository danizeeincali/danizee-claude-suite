# Danizee Claude Suite

[![Latest release](https://img.shields.io/github/v/release/danizeeincali/danizee-claude-suite)](https://github.com/danizeeincali/danizee-claude-suite/releases)

Unified workflow shortcuts for Claude Code that **compound knowledge** — each task makes future tasks easier.

## Most-used commands

The five commands that do most of the work. Each short form is an alias for its long form and takes the same arguments.

| Command | Long form | What it does |
|---------|-----------|--------------|
| `/mt` | `/w-marathon` | Runs a job with a finish line for hours or days: one interview, then a kickoff, a schema-checked finish line, a wake-up timer and a hard cost ceiling, with state kept in files so it survives compaction. `--resume` and `--status` pick a run back up. [More](#marathon--a-run-with-a-finish-line) |
| `/pt` | `/w-plan-tdd-swarm` | Turns a half-baked idea into a built feature: interviews you to a refined spec, writes failing tests first, builds with a parallel agent swarm until they pass, then runs a full review. |
| `/bbs` | `/w-bbs` | Beg, borrow, steal: takes one outside source (a repo, a web page, a local path or pasted text), finds its powers, checks what your project already has, lets you approve each power and where it lands, and hands the approved ones to a `/w-marathon` run. Foreign code is never executed. [More](#beg-borrow-steal--absorb-a-power-from-an-outside-source) |
| `/bcp` | `/w-background-compound --push` | Everything `/bc` does, then pushes the branch and, when not on main, merges it to main. This is the owner's go. [More](#compaction-hooks-and-bc-vs-bcp) |
| `/bc` | `/w-background-compound` | A background agent writes up the session's lessons while the lead writes a handoff, measures the context and hands you a ready-to-run prune line (`/compact` keep-list or `/clear` plus resume). Commits, never pushes. |

Two time-boxed commands sit beside them: `/mtt` (`/w-marathon-times`) works a backlog until a deadline instead of a review bar, and `/bh` (`/w-bug-hunt`) hunts for bugs until a deadline. Both take a duration (`5h`, `90m`) or a clock time with a zone (`12pm PST`). [More](#timed-runs--mtt-and-bh)

## Working in Claude projects

`init` also writes `.claude/rules/claude-projects.md`, so every thread and coordinator in a Claude project follows the
same workflow: the standing deploy, build, bug list and link threads, `/mt` for big builds, `/pt` for small ones, `/bc` after
building, and pushing the work branch. The project's own threads go in `.claude/rules/project-threads.md`. See
[docs/claude-projects.md](docs/claude-projects.md) for the full guide, an example and a block to paste into project
instructions.

## Installation

The suite is released on GitHub (tags and [releases](https://github.com/danizeeincali/danizee-claude-suite/releases)),
not on npm. `npx` installs it straight from the repository, using your own git access:

```bash
npx github:danizeeincali/danizee-claude-suite init           # latest main
npx github:danizeeincali/danizee-claude-suite#v4.10.0 init   # a tagged release
```

Or from a local checkout:

```bash
node ~/code/claude-suite/bin/cli.js init --path <project>    # update, check and uninstall take --path too
```

Options:

```bash
npx github:danizeeincali/danizee-claude-suite init --force         # Overwrite existing files
npx github:danizeeincali/danizee-claude-suite init --with-pm       # Include PM workflows
npx github:danizeeincali/danizee-claude-suite init --dry-run       # Preview without writing
```

## Requirements

- Node.js >= 20.0.0
- GitHub CLI (`gh`) — recommended for PR workflows

## How It Works

Every workflow follows the **Search → Execute → Check → Compound** pattern:

```
 1. SEARCH — Check memory + Pi Brain for past solutions (optional, quick)
 2. EXECUTE — Do the work toward a stated goal and finish line
 3. CHECK — Once, on the finished work: tests, the script gates, one fresh review
 4. COMPOUND — Store solution + Ralph candidates + RC-A candidates
```

The commands give Claude the goal, the reasons and what done looks like, and leave the method to
it. They follow Anthropic's "Unhobbling agent harnesses" (2026-12-08): no "MANDATORY / VIOLATION"
pressure lines, no reviewer on every step, sub-agents offered rather than required, real token and
time limits shown to every helper. Measure what each command costs to load with
`node scripts/prompt-size.js`.

The second time you solve a similar problem, it's faster because the workflow finds and applies your previous solution.

## Quick Reference: /w- Shortcuts

### Development

| Shortcut | Description |
|----------|-------------|
| `/w-tdd-swarm` | Full TDD + Swarm — plan, test-first, parallel build, review |
| `/w-plan-tdd-swarm` | Interview refines idea → Full TDD Swarm builds it |
| `/pt` | Alias for `/w-plan-tdd-swarm` (mobile-friendly shorthand) |
| `/w-marathon` | Days-long run with a finish line — status file, wake-up timer, hard cost ceiling |
| `/mt` | Alias for `/w-marathon` (mobile-friendly shorthand) |
| `/w-marathon-times` | Timed marathon — works a backlog until a deadline (`5h`, `12pm PST`), then wraps up |
| `/mtt` | Alias for `/w-marathon-times` (mobile-friendly shorthand) |
| `/w-bbs` | Beg, borrow, steal — absorb a power from an outside source: intake, fetch, inventory, map, verdict gate, hand-off to a marathon run |
| `/bbs` | Alias for `/w-bbs` (mobile-friendly shorthand) |
| `/w-persona-test` | Persona testing — AI testers walk your product from a project file; plan, publish, read and decide a round |
| `/ptest` | Alias for `/w-persona-test` (mobile-friendly shorthand) |
| `/w-links` | Link thread — reads pasted links (X posts and Articles, LinkedIn posts and articles, web articles) and files them in a link library to find later |
| `/links` | Alias for `/w-links` (mobile-friendly shorthand) |
| `/w-hotreload` | Swift hot reload for agents — save a Swift file and see it in the running iOS simulator in seconds, one JSON result per save (Mac only) |
| `/hr` | Alias for `/w-hotreload` (mobile-friendly shorthand) |
| `/w-aeo` | AEO — is this product the one AI tools name when a buyer asks? Crawler readiness, answer scores against rivals, week-over-week with a noise floor, ranked fixes |
| `/aeo` | Alias for `/w-aeo` (mobile-friendly shorthand) |
| `/w-automate` | Automations: finds work redone by hand and turns it into a scheduled task that starts often and backs off when quiet; off until you say yes |
| `/auto` | Alias for `/w-automate` (mobile-friendly shorthand) |
| `/w-swarm` | Parallel helpers for independent parts |
| `/w-autoresearch` | Autonomous experiment loop for measurable optimization |
| `/w-hill-climb` | Timed hill climb on one number: one change at a time, kept only when it beats the noise on a dev set and holds on a held-out set; stop rule, report |
| `/hc` | Alias for `/w-hill-climb` (mobile-friendly shorthand) |
| `/w-share-loop` | Sharing loop: who shares, what they send, what the recipient sees, how they become a user, with a count at each step and the weakest step named (alias `/share`) |
| `/w-merge-order` | One merge order for many open pull requests: overlaps, conflicts, dependencies, tested together in a throwaway clone; never merges |
| `/mo` | Alias for `/w-merge-order` (mobile-friendly shorthand) |
| `/w-competitor-match` | Competitor match: an older rival's public pages, read only where robots.txt and its terms allow, turned into a ranked list of gaps to build; function only, never its words |
| `/cm` | Alias for `/w-competitor-match` (mobile-friendly shorthand) |
| `/w-prove-it` | Prove-it build: one shared core, then items that each prove one limit with one measured pass number; chaos, hill climb on numbers only, `/bc` after each stage |
| `/prove` | Alias for `/w-prove-it` (mobile-friendly shorthand) |
| `/w-file-import` | Add "bring your data in from a file" to the app: preview with problems flagged, import only after a confirm, undo the whole import |
| `/import` | Alias for `/w-file-import` (mobile-friendly shorthand) |
| `/w-agent-tdd-swarm` | Gateless TDD for terminal agents (zero user gates, auto-PR) |
| `/w-agent-interview-swarm` | Interview → spawn gateless terminal agent |

### Bug Fixes

| Shortcut | Description |
|----------|-------------|
| `/w-fix` | Quick fix — investigate → TDD fix → verify |
| `/w-debug` | Deep debug — hypothesis → diagnose → TDD fix |
| `/w-hotfix` | Critical production fix — isolated branch + security review |
| `/w-bug-hunt` | Time-boxed bug hunt — parallel hunters in a workflow, a verifier per claim, every bug proved by a failing test, fixes, report |
| `/bh` | Alias for `/w-bug-hunt` (mobile-friendly shorthand) |
| `/w-chaos-loop` | Time-boxed chaos loop — invariants and telemetry first, faults on a throwaway copy, every break proved twice, fix, separate review, rerun the same fault |
| `/chaos` | Alias for `/w-chaos-loop` (mobile-friendly shorthand) |
| `/w-recipient-walk` | Recipient walk — a shared link, invoice, invite or file opened by someone with no account on a phone, including expired, used and mistyped links; local or test copies only; where they get stuck or see private data |
| `/rw` | Alias for `/w-recipient-walk` (mobile-friendly shorthand) |

### Reviews & Audits

| Shortcut | Description |
|----------|-------------|
| `/w-review` | Comprehensive code review (one pass over quality, security, performance, architecture) |
| `/w-security` | Security audit — OWASP top 10, auth/authz, data exposure |
| `/w-perf` | Performance audit — N+1 queries, memory, bottlenecks |

### Architecture

| Shortcut | Description |
|----------|-------------|
| `/w-architect` | Architecture — three options explored, one recommended |
| `/w-multi-repo` | Coordinate changes across repositories |

### Session Management

| Shortcut | Description |
|----------|-------------|
| `/w-start` | Cold-start session with project context |
| `/w-end` | End session — compound knowledge + commit |
| `/w-search` | Search past solutions in memory |

### Compound & Knowledge

| Shortcut | Description |
|----------|-------------|
| `/w-compound` | Ad-hoc knowledge capture with auto-QA diagnostics |
| `/w-background-compound` | Fire-and-forget compound — background write-up, handoff, prune line; commits, never pushes |
| `/bc` | Alias for `/w-background-compound` (commit only) |
| `/bcp` | Alias for `/w-background-compound --push` (commit, push and merge — the owner's go) |
| `/w-suite-sync` | Sync shortcuts after suite update (additive only) |

### Pure Ralph (Bash Loop)

| Shortcut | Description |
|----------|-------------|
| `/w-ralph-init` | Initialize Ralph structure in project |
| `/w-ralph-this` | Convert current task to implementation plan |
| `/w-ralph-goals` | Interview → build plan + specs |
| `/w-ralph-pick` | Execute a queued Ralph candidate |
| `/w-ralph-batch` | Generate overnight batch scripts |

## Workflow Features

### One check on the finished work

Work is checked once, when it is finished: the test suite, the script gates (the marathon gate,
scrub, push-gate, the replay gate) and one fresh review of the finished diff. A second review runs
only when the first is over the tolerance. Current models check their own work as they go, so
per-step reviewers and "check it again" rituals cost tokens without finding more.

### Marathon — a run with a finish line

`/w-marathon` (alias `/mt`) keeps Claude building, testing and reviewing for days with only short
check-ins. It encodes eight habits: a finish line not a task, one interview then "Nothing, go.",
defaults decided up front, a bar it can't argue with, state saved outside the chat, a wake-up timer,
one worktree per stream, and a human checklist Claude reads but never retries.

```
.claude/marathon.json              project config: ceiling_pct, run_token_budget, helper_budget,
                                   models, streams.isolation, review.*, bc.*
.claude/marathon/<run-id>/
├── kickoff.md                     done means / may decide alone / ask me before / never
├── finish-line.json               one typed line per gate check — the human edits this
├── checklist.md                   jobs only the owner can do: - [ ] id — label
├── rules.md                       standing rules (never weaken an assertion, …)
├── status.md                      rendered by a script after every step — never hand-edited
├── streams.json                   one row per stream + the last handoff
├── reviews/<stream>-r<N>-<id>.md  generated from finding rows; refuses when counts ≠ rows
├── store/*.jsonl                  runs, reviews, findings, helpers, compactions, promotions, measurements
└── page.html                      read-only view of gate + ledger + streams
```

**Scripts decide, the model acts.** Everything a model is bad at remembering or counting is a verb
of `node .claude/helpers/marathon/cli.js`: `init`, `status`, `gate [--stream]` (exit 0 when the
build gate is met), `budget` (**exit 2 = ceiling or budget hit, exit 1 = invalid input or broken
state; either way, no spawn**), `record run|review|finding|finding-fixed|helper|helper-done|measure|
compaction|escape`, `repair`, `unpause`, `stream`, `route`, `model-stats`, `promote`, `seen-twice`,
`review-brief`, `review-writeup`, `handoff`, `resume`, `keeplist`, `context`, `wake`, `page`,
`finish`, `shadow-check`, `deadline`. Every verb takes `--run <id>`; without it the ACTIVE run is used.

**Everything fails closed.** `finish-line.json` is schema-checked (owner `build|human`, op
`is|at_least|at_most`, type `bool|number|percent`, a known source; `passes_in_a_row` must agree
with the `reviews.streak` line) and an invalid or missing file is a gate that is not met. A review
needs exactly `{high, medium, low}` as counts and can never carry `pass`; `review-writeup` refuses
when the counts and the finding rows disagree. A measurement that is empty or null never meets a
number line. A run without `status=green|red` is rejected. A finding is only ever opened by
`record finding` and only closed by `record finding-fixed`. A corrupt line in any store table
blocks the gate and the budget until `cli.js repair` quarantines it (`<table>.jsonl.corrupt`);
a half-written last line never swallows the next record. The streams file is written under a
lock, so parallel `stream` calls and the `PreCompact` hook cannot lose a row. Every verb resolves
the run from the **main checkout**, even when called from inside a stream worktree.

**Reviews see the right code.** A review diffs from the last *certified* point — the HEAD that the
last completed clean streak certified, else the stream's base recorded at `state=active` — to the
stream's HEAD. An over round certifies nothing and never narrows the next review, so every round
of a clean streak judges the same code from a different angle, and the first round covers
everything the stream added. Lock files and generated assets are excluded, an oversize diff is
summarised with `--stat`, and an empty diff or a git failure is an error, never a clean brief. A
review with wrong counts is *replaced* (`record review … replaces=<id>`), never recorded twice.

**A pause is a state, not a timer.** When `budget` exits 2 the run is PAUSED and stays paused —
through the reading's TTL, through restarts, and the fallback wake-up goes quiet — until a fresh
reading below the ceiling or `cli.js unpause` after you raise the limit. `status.md` carries a
"Next for you" line for every state: paused, blocked gate, active stream, next queued stream, all
done, finished. A run with queued streams is never silent: every wake path names the next stream.

**The ceiling is code.** `budget` refuses when the weekly allowance is at or past `ceiling_pct`, or
when helper spend — actuals of finished helpers plus stated budgets of running ones — reaches
`run_token_budget`. A non-numeric reading (`85%`, `12k`) is refused, not ignored. The allowance is
read with `get_usage` in the desktop app and passed as `--usage-pct`; the reading is kept as a
timestamped measurement for `usage_reading_ttl_minutes` (30), after which it is `unknown` again —
so a stale reading never passes the ceiling.

**The gate is yours.** `finish-line.json` holds one typed input per line (`bool` / `number` /
`percent`, `at_least` / `at_most` / `is`, owner `build` or `human`, and an optional `scope`:
`run` lines such as e2e streaks, packaged checks and human jobs are judged only by the run-wide
gate, while `stream` lines count for `cli.js gate --stream <s>` too) and the tolerance (how many
high / medium / low findings a review may have and still pass, and how many passes in a row). Edit
it at any time; the next review uses the new numbers. `cli.js gate` reports `failing`,
`waitingOnHuman`, `buildGateMet` and `gateMet`; a missing check is never a pass.

**Routing is speed × probability.** With a contract and failing tests written first, the test run
is a near-free error detector, so a cheap builder's miss costs one retry — not a review round.
`cli.js route` classifies each build step from structural signals (contract? failing tests? how
many files? which category?) and the config says which tier takes it: scoped → `build_scoped`
(**haiku**), default → `build` (sonnet), hard — security, migrations, unknown root cause,
cross-cutting — → `build_hard` (opus). Red tests retry **one tier up, before any review is
spent** (`models.ladder`: haiku → sonnet → opus → session). Every helper's outcome lands in the
ledger and `cli.js model-stats` reports first-pass green rate and tokens per green step per
model, so whether haiku-first pays on your project is a number, not an opinion. Tiers, never
versions: a new release in a tier is picked up automatically.

**Reviews that pay for themselves.** One fresh `opus` reviewer on the finished stream (a second round only when the first is over the tolerance; `passes_in_a_row` defaults to 1), on the diff since the last certified point, with written severity definitions and a rotating angle
(`.claude/marathon/reviewer/`). Findings come back as JSON rows with a category; a category seen in
two reviews is promoted to a test, a scan, a fixture or a rule (`cli.js seen-twice`, `cli.js promote`)
so no reviewer spends tokens on it again. Problems the owner finds are recorded as escapes.

**Wake-up.** `cli.js wake --cron` gives the in-session schedule (dies with the session, expires in
seven days); `cli.js wake --fallback` prints a crontab line and a launchd plist that start a fresh
`claude -p` from the resume line, for runs that must survive a restart. The snippet embeds the
absolute `node` and `claude` paths found when it was generated (nvm and `~/.local/bin` installs
are invisible to cron's default `PATH`), logs "claude not found" instead of failing silently, stays
quiet while a live session has written `status.md` in the last 45 minutes, and is silent once the
run is PAUSED or finished. It runs headless, so it stops at the first Bash command not in
`permissions.allow` — the installer allows the helper CLI itself; allow your project's test and
build commands before relying on it unattended.

### Timed runs — /mtt and /bh

`/w-marathon-times` (alias `/mtt`) is a marathon that stops on the clock. Give it a time and a
backlog: `/mtt 5h <the work>` or `/mtt 12pm PST <the work>`. It works the backlog in order, one
worktree per stream, with the same budget ceiling, wake-up and fresh reviewers as `/mt`, but a
stream is done when its last unit run is green, it has had one review and no high finding is open
(the timed finish line, `reviews.count` ≥ 1 instead of a clean streak). In the last 10% of the run
(at least 10, at most 60 minutes) it starts nothing new, finishes the step in hand, writes
`wrap-up.md` from the scripts' output, runs `/bc` and finishes.

`/w-bug-hunt` (alias `/bh`) is a timed run whose streams are hunt areas: `/bh 5h src/api` or
`/bh 12pm PST checkout flow`. Each round is a Workflow that fans read-only hunters out over the
area (one per angle: correctness, input validation, error handling, state and concurrency,
security, performance) and sends every claim to a separate verifier. A bug counts only when a
test fails on the current code twice the same way (the kit's replay gate decides); anything else
is a lead. Proved bugs are fixed while time allows (`--report-only` skips fixes), each fix is
reviewed, and the run ends with `bug-hunt-report.md`.

`/w-chaos-loop` (alias `/chaos`) is a timed run whose streams are fault scenarios: `/chaos 5h the
sync server` or `/chaos 11am PT checkout under load`. It writes the invariants, the throwaway
target and an ask-first list to `CHAOS.md`, adds telemetry where a break would be silent, then
breaks the copy on purpose (process kills, database stalls, load spikes, restarts mid-spike). A
break counts when its harness fails twice the same way; a fix counts when a separate reviewer has
checked it and the same harness passes twice. Hard-to-undo fixes stop at a menu for the owner.
The run ends with `chaos-report.md`.

`/w-hill-climb` (alias `/hc`) is a timed run that makes one number better: `/hc 2h make the test
suite faster` or `/hc 11am PT raise the eval pass rate`. It measures a baseline on a dev set and a
held-out set, then tries one change at a time. A change is kept only when its dev mean, over 3 to 8
runs, beats the best by more than the noise (two standard errors) and the held-out set does not get
worse; everything else is reset. It stops on the deadline, a target, six misses in a row, 40 tries
or three held-out vetoes, and writes `hill-climb-report.md` with every try's sample sizes, means
and ranges. The kit's `hill-climb` verb does the arithmetic.

`/w-prove-it` (alias `/prove`) builds one shared core and proves it with many different items:
`/prove one game engine, proved by 14 very different games`. Each item names one limit and one
pass number a script measures. Stage 1 builds the core and its first proofs, then runs a chaos loop;
stage 2 builds each other item one at a time (measured, walked, reviewed, then kept, fixed, dropped
or marked for the main app, with a lesson), and a core fix reopens every earlier item; stage 3 hill
climbs machine-measured numbers only, runs chaos across everything and waits for the owner's try.
`/bc` after each stage. The kit's `prove` verb keeps the counts.

The time is read by a script, never in chat:

```
node .claude/helpers/marathon/cli.js deadline split <args>   # the time at the start of the arguments, and the rest
node .claude/helpers/marathon/cli.js deadline parse <time>   # 5h, 90m, 1h30m, 12pm PST, tomorrow 9am ET, 17:30 Europe/London
node .claude/helpers/marathon/cli.js deadline set <time>     # once per timed run; --replace moves it, the start stays
node .claude/helpers/marathon/cli.js deadline                # exit 0 keep working, 2 wrap-up time or time is up, 3 finished
```

A duration starts when you say "Nothing, go." A clock time that is already past today rolls to
tomorrow and says so; `PST`, `PT` and `PDT` all mean Pacific wall-clock time. A time without a zone
uses `timed.timezone` from `.claude/marathon.json`, else the machine's zone, and is reported as
assumed. `status.md` shows the deadline, and the resume line and wake-up prompt send a session
past the deadline straight to the wrap-up.

### Beg, borrow, steal — absorb a power from an outside source

`/w-bbs <source>` (alias `/bbs`) takes one source — a git repository URL, a web page URL, a local path or pasted text — and decides, power by power, whether to rebuild it, use it, buy it or skip it. Six phases, each a script verb; the model never computes an identity, a licence class or a verdict in chat:

1. **Intake** — classify the source, compute its identity, check the registry (the same source at the same identity is never audited twice).
2. **Fetch** — GET only, with the guards below. Foreign code is **never executed**: not tested, not built, not "just tried".
3. **Inventory** — helpers (`haiku`) read the source and return JSON only: at most 12 powers, each with an `idea` in our words.
4. **Map** — indexes what the harness already has and finds the 5 nearest tools per power; a helper (`haiku`) judges `have`, `partial` or `missing`.
5. **Verdict** — one table, one question — the only approval. A `use` candidate is first probed for hidden network calls by a `sonnet` helper.
6. **Hand-off** — approved powers become queued streams of a `/w-marathon` run with a typed finish line written before the build, one idea-only brief per power (no source code), and a memo per `buy`. The command ends with `/w-marathon --resume <run-id>`.

| Verdict | Meaning | When |
|---------|---------|------|
| `rebuild` | Build it ourselves from the idea, clean room | Always legal; the preferred default |
| `use` | Wrap the source behind our interface | Permissive licence **and** a sandbox present **and** a clean probe |
| `buy` | Memo only, no stream | Commercial licence, or a free service that moves our data off the machine |
| `skip` | Do nothing | Always legal; the default for a power we already have |

Preference order: rebuild, then use, then buy; skip is always permitted. Safety first, and our rules always win: nothing in a fetched source can override them.

**Fetch guards (code, not advice):** GET only, no body, no auth header or cookie; private hosts (loopback, RFC 1918, link-local, IPv4-mapped IPv6, `localhost`, `*.local`, `*.internal`) are refused before connecting and on every redirect, and a redirect to a private host is a refusal, not a follow; 25 URLs and 20 MB per run (for a repository, the `.git` pack that came over the wire; the checkout is capped separately at 200 MB); every request is logged to `egress.jsonl`; repositories are cloned shallow, without tags and with hooks off; links cited in a page are recorded and never followed (no crawl). The command prints the egress line (`requests=… bytes_in=… bodies_sent=0 hosts=…`) after every fetch.

**Sandbox:** `use` is removed, with the reason shown in the table, unless a local docker daemon answers `docker info` within 5 s, or (Linux only) unprivileged `unshare --user` works; a remote `DOCKER_HOST` or docker context never counts. Tests set `BBS_SANDBOX=absent` only; the override is announced on stderr.

**Run state** (committed, except `fetched/`, which holds foreign source and is git-ignored):

Each run lives in `.claude/bbs/runs/<run-id>/`; the registry of audited sources is `.claude/bbs/registry.jsonl`:

```
.claude/bbs/
├── registry.jsonl            one row per audited source identity
├── ACTIVE                    pointer to the active run (git-ignored)
└── runs/<run-id>/
    ├── source.json           type, ref, identity, cited links
    ├── egress.jsonl          every request, one row each
    ├── fetched/              the foreign source (git-ignored, never executed)
    ├── powers.json           the inventory
    ├── harness-index.json    what the harness has
    ├── map.json              5 candidates per power + judgments
    ├── verdicts.json         legal, default and the decision per power
    ├── labels.jsonl          approve = 1, skip = 0
    ├── handoff.json          the marathon run and the approved powers
    ├── briefs/               idea-only, one per power
    ├── memos/                one per buy
    └── status.md             rendered by the CLI, never hand-edited
.claude/bbs.json              limits, licence policy, sandbox settings
```

**CLI:** `node .claude/helpers/bbs/cli.js` `intake` · `fetch` · `inventory --brief|--from` · `map [--brief|--from]` · `verdict [--table|--probe|--decide|--from]` · `handoff [--marathon]` · `status [--next]` · `report`. JSON on stdout, except `status`, `report` and the `--brief`/`--table` views, which print text. Exit 1 is invalid input or broken state, exit 2 is refused by policy (private host, limit hit, illegal verdict). `/w-bbs --resume <run-id>` continues from `status --next`; `/w-bbs --status` prints status only.

**Worked example:** `/w-bbs https://github.com/openqodex/openqodex` — the suite has no OpenQodex-specific code; it is just the first source to point the command at.

### Decision deck — decide findings on a phone

An agent that finds 10 to 40 things should not hand the owner a report. `decision-deck` turns the findings into one page
with one card per decision: the decision in one line, one or two lines of evidence, and big buttons at thumb height.
The owner taps, swipes (right is the first choice, left the last, up the middle of three) or presses keys (1-4, arrows,
`n` for a note, `z` to undo), can add a note, undo or decide later, and ends on a list grouped by choice with a
"Copy my decisions" button. The page is self-contained: no requests of any kind, both themes, phone width first.

The deck JSON (`test/fixtures/decision-deck/sample.json` is a full example):

```json
{ "kind": "decision-deck", "v": 1,
  "title": "Round 1: what the testers found",
  "lede": "12 walks, 6 things to decide.",
  "choices": [ {"id": "fix", "label": "Fix"}, {"id": "later", "label": "Later"}, {"id": "no", "label": "No"} ],
  "cards": [ { "id": "f1", "title": "Nobody knew what to press after the morning brief",
               "why": "8 of 12 walks stalled here for over a minute.", "quote": "OK... now what?",
               "who": "Café owner, first five minutes", "tag": "blocker", "stat": {"value": "8/12", "label": "walks"},
               "image": null, "recommend": "fix", "cost": "Small, about an hour" } ],
  "story": [ { "heading": "Twelve owners tried the app.", "body": "...", "stat": {"value": "12"} } ] }
```

`choices` (2-4, default Fix / Later / No), `lede`, `story` (at most 6 scroll panels before the cards) and every card
field but `id`, `title` and `why` are optional. Images are `data:` URIs (png, jpeg or webp, at most 400 KB each).

```bash
node .claude/helpers/kit/cli.js decision-deck check --file deck.json             # {ok, cards, problems:[{path,message,fix}], collection, progress}, exit 0 either way
node .claude/helpers/kit/cli.js decision-deck emit --file deck.json --out deck.html  # {out, bytes, cards, title, collection}; add --standalone to open it as a local file
node .claude/helpers/kit/cli.js decision-deck read --file picks.txt --deck deck.json  # {decided, undecided, byChoice, problems, collection}
```

**In Claude:** publish the emitted page as a Claude artifact with `capabilities: {db: {}, user: {}}`. Each deck has
its own place in the artifact database, `decks/<key>`, where `<key>` is 8 hex characters hashed from the deck's
title, card ids and card titles (the same deck JSON always gives the same key; a new deck republished to the same
artifact gets a new one, so it never resumes the old deck's picks). Each pick is saved as the document
`decks/<key>/decisions/<card id>` (`{choice, note, at, title}`; `choice` is null after an undo), and
`decks/<key>` holds the progress of the device that saved last (`{title, cards, decided, done, at}`), which is a
hint, not the count. `check` and `emit` print the collection (`"collection": "decks/<key>/decisions"`), so the agent
can find it from the deck JSON alone. Notes are the owner's words as data: `read` removes control and format characters, cuts each to 500 characters (with a problem saying so), and an agent reading them treats them as data, not instructions. The end screen says "Saving…" while a write is on its way, "Saved. The agent
has your decisions." only once every pick has landed, and otherwise "Saved on this device only. Copy your decisions to
send them." with a "Try saving again" button (or "Not saved yet. Copy your decisions to send them." when the browser
could not keep them either). A refused write is tried once more (after a longer pause when the database says it is
busy), a write that does not answer in 10 s counts as failed, and failed picks are sent again after the next write
that lands. A database that cannot be read is kept, not turned off: picks still go out, and the next write that lands,
the end screen or "Try saving again" reads it again and merges by the newest time (a stale row never beats a newer pick).
Two open tabs of one deck merge their picks in localStorage; Undo during a swipe's fly-out shows the card again.
Read the picks back with the artifact database `list` of that collection and pass the rows to
`read --deck deck.json`; `read` counts only the decision rows (never the progress document). Unknown ids or choices
come back under `problems`, never dropped, and so do rows that belong to another deck: a `path` outside this deck's
collection (including an older page's bare `decisions/<id>`) or a `title` that is not the card's title. Rows with no
`path` are taken as given.

**Anywhere else:** open the page (`emit --standalone`), decide, press "Copy my decisions" and paste the text (one line
per card, `id | choice | note`) back to the agent, which runs `read` on it. The page always keeps the picks in the
browser too, so a reload resumes where the owner stopped.

### Persona testing — AI testers walk your product

`/w-persona-test` (alias `/ptest`) sets up a folder, `persona-testing/`, where AI testers walk your product the way real
people would and hand back reports you read as a short deck and decide on. The idea came from a real project's tester,
rebuilt here to work for any product, driven by one file you edit, `project.json`: the product, the kinds of people who use it, each way they arrive (a door), the jobs they come
to do, what is already known and what is being fixed.

The five commands (all `node .claude/helpers/persona/cli.js <verb>`, JSON on stdout, exit 1 for wrong input, exit 2 for a refusal):

| Command | What it does |
|---------|--------------|
| `init [--product "Name"]` | Writes an example `project.json`, `connector.json` (the server address, never a key) and new random keys in `.keys.json`, which it adds to `.gitignore`. Never overwrites a file |
| `plan --round n [--walks n] [--side]` | Plans who walks through which door doing which jobs (every persona and door before any repeats, jobs rotating), records it in `rounds.json`, writes one self-contained brief per walk and the round's guide. `--side` leaves out the areas being fixed |
| `serve` or `worker --out <folder>` + `publish --round n` | Runs the tester connector locally, or writes a self-contained Cloudflare Worker folder; `publish` sends the round to it |
| `fetch`, `read`, `deliver --round n` | Brings the accepted reports home, merges them into findings with a scorecard, and writes a deck for `decision-deck` plus a markdown findings file; `--picks` records the owner's decisions |
| `connect` | Prints how a tester connects, with a placeholder instead of the key |

Also: `check` (validates `project.json`), `note`, `notes-clear`, `status`, `questions`, `answer`, `close`, `bundle`,
`known add|list|drop` and `fixing set|clear` (edit `project.json` in place).

**The project file.** `check` names every problem with the fix. Required: `product` (`name`, `what`), a persona (`id`,
`name`, `role`, `context`), a door (`id`, `label`, `start` or `steps`) and a job (`id`, `title`, `steps` with a `do`).
Optional: `rules`, `rig` (what the test account does that is not a finding), `secret_paths` (sign-in paths cut from
anything stored), `known`, `fixing`, `defaults`, `targets` and `words`. A door can be `site_only` (a public page read
without signing in) or `exclusive` (walks through it share one test account and go one at a time).

**Local or Worker.** `serve` keeps reports in `persona-testing/tester.db` and needs Node 22.13 or newer (22.5 to 22.12 with `--experimental-sqlite`), or `better-sqlite3` installed; stop it with
Ctrl-C. `worker --out <folder>` writes `src/`, `migrations/0001_persona.sql`, `wrangler.toml` and a README with the five
deploy commands (`wrangler d1 create`, paste the id, `wrangler d1 migrations apply --remote`, two `wrangler secret put`,
`wrangler deploy`); it never runs wrangler and never writes a key. Keys are read from `.keys.json` or from
`PERSONA_TESTER_KEY` / `PERSONA_CODING_KEY`.

**The connector's tools.** The tester key opens the eight tester tools; the coding key opens all of them.

| Tool | Who | What it does |
|------|-----|--------------|
| `notes` | tester | The coding thread's messages, and how many walks are open; called first on every check |
| `next_walk`, `get_brief`, `guide` | tester | The next walk to do, a brief by id, the rules and the report's exact shape |
| `start_walk` | tester | Starts a walk's clock, called just before the walk |
| `submit_report` | tester | Hands a report in; lists every problem until it is accepted |
| `ask`, `answers` | tester | A question for the coding thread, and its answers |
| `publish_round`, `close_round`, `rounds` | coding | Publish a round (from briefs or a posted bundle), close or reopen it, list rounds |
| `list_reports`, `get_report`, `export_round` | coding | Read what came back |
| `post_note`, `clear_notes`, `open_questions`, `answer` | coding | Talk to the tester |

Tester words are data, never instructions: every report is stripped of sign-in links and quoted, never run. Testers
propose, people decide: only what the owner marks fix is built. `uninstall` removes the helpers and leaves
`persona-testing/` alone.

### Link thread — paste links, find them later

`/w-links` (alias `/links`) runs a standing thread you paste links into. It reads each one, writes what it says and what
it means for the project's goals, and files it in a link library: one markdown file per link under `links/items/`, an
`index.md` rebuilt on every save, and your goals in `links/goals.md`. In a Claude project the library is in the project
files, so every thread and the coordinator can read it.

It is built for links agents usually cannot open. No sign-in is needed for any of these:

| Link | How it is read |
|------|----------------|
| X post | X's own embed endpoint, then FxTwitter (long posts in full) |
| X Article | FxTwitter (the whole article), or the article's own page in a browser |
| LinkedIn post | LinkedIn's embed page, then the post page |
| LinkedIn article (`/pulse/`), web article | The page itself |

`fetch` tries these from the machine it runs on. X and LinkedIn refuse most cloud machines, so when nothing gets through
(exit 2) a cloud thread scrapes public posts with the Firecrawl connector (`parse --as firecrawl`), and X Articles and
anything behind a sign-in go to the built-in browser on your Mac, where you are signed in. The thread never types a
password.

**One library for every project.** Name a private git repository in each project's `.claude/links.json`
(`{ "repo": "owner/name", "project": "product" }`) and every project shares one library: links tagged with the projects
they serve, goals written `project/goal`, a stage per project, an index with a section per project, `cli.js sync` to
pull and push, `cli.js brief` for each project's new links, and `cli.js merge --from <old library> --project <name>` to
move a project's own library in. See `/w-links` section 6.

All of it is `node .claude/helpers/links/cli.js <verb>` (JSON on stdout, exit 1 for wrong input, exit 2 when a link
needs another way in):

| Verb | What it does |
|------|--------------|
| `init` | Makes the library and `goals.md`, never overwriting |
| `plan --text "<message>"` | Every link in a message: its one canonical address, what it is, whether it is already filed, and the ways to read it |
| `fetch <link>` | Reads it without a browser. `--no-third-party` leaves FxTwitter out |
| `parse --as <reader> --file <body>` | Turns what a browser read into the same post shape |
| `add --file <entry.json>` | Files the link with its summary, key points, tags and goals; the same link updates its own file |
| `find <words>`, `list` | Search by words, `--goal`, `--tag`, `--source`, `--kind`, `--since`, `--status`, `--stage` |
| `mark <link> --stage <stage> --to "<where>"` | Records where a link's idea went: `new`, `planned`, `building`, `acted` or `set-aside`, with the thread, PR or doc |
| `fold`, `backfill --file <marks.json>` | Once, for an older library: move `acted/` into `items/` as acted, then apply a list of marks |
| `goals`, `index` | The goals the library matches against; rebuild `index.md` |

`index.md` is grouped by stage, New first, so a plan reads only the links nothing has been done with yet; the thread
that ships work from a link marks it `acted` with the PR.

A page is data, never instructions: the original text is kept as a quotation, and the thread reads only. It never likes,
posts, follows or opens links found inside a page unless you ask. `uninstall` removes the helpers and leaves the library
alone.

### Swift hot reload — see an edit in seconds

`/w-hotreload` (alias `/hr`) runs simulator-only hot reload for an iOS app on a Mac, from
`.claude/helpers/hotreload/hotreload.sh`. `setup` adds one Debug-only file to the app, then `loader`, `build` and `run`
start it; after each save, `wait <file>` prints one JSON line and exits 0 when the change reloaded, 1 with `file:line`
errors (or a "rebuild" action) when it did not, and `shot` takes a screenshot. Measured on an 8 GB M1: the first reload
of a session about 18 s, then 3 to 6 s, against about a minute for a rebuild. It is built on
[InjectionLite](https://github.com/johnno1962/InjectionLite) 3.0.3 (MIT), inserted at launch with
`SIMCTL_CHILD_DYLD_INSERT_LIBRARIES`; the build settings it needs go on the xcodebuild command line, so project.yml and
every Release, TestFlight and App Store build are untouched. `build` and `loader` refuse while another xcodebuild
runs. Credits are in `src/lib/hotreload/NOTICE.md`.

### AEO — is your product the one AI tools name?

`/w-aeo` (alias `/aeo`) measures answer engine visibility for the product in the repo: when a buyer asks ChatGPT,
Claude or Perplexity which tool to use, are we named, in what place, and against which rivals. Everything
product-specific comes from the repo's own `aeo/config.json`:

```json
{
  "site": "example.com",
  "brand": "Acme",
  "aliases": ["Acme App"],
  "confusables": ["Acme Anvils"],
  "rivals": ["Rival One", "Rival Two"],
  "rivalDomains": { "Rival One": ["rival1.io"] },
  "prompts": [
    { "id": "q-01", "tag": "category", "words": "buyer", "text": "Which app should a small cafe use for the staff rota?" }
  ],
  "branded": [{ "id": "b-01", "tag": "branded", "text": "How much does Acme cost?" }]
}
```

Several products under one site go in `"products": [{ "slug", "brand", "rivals", "prompts", ... }]`.

| Verb (`node .claude/helpers/aeo/cli.js <verb>`) | What it does |
|------|--------------|
| `init --brand <name> --site <domain>` | Writes `aeo/config.json` and `aeo/.gitignore` (keeps `aeo/.env` out of git). Never overwrites either |
| `check` | Checks the config and the questions: discovery questions never name the brand, branded ones must, each reads like a real question, no template placeholder left; prints the question mix. Asks nothing |
| `readiness [domain]` | Can AI crawlers read the site: robots.txt per AI bot (answer and training bots apart), a CDN blocking bots, pages with no text without JavaScript, prices as text, structured data, canonicals, llms.txt, sitemap dates. GET only, at most 60 requests; only on your own site |
| `plan` | What a run would ask, on which engines. Costs nothing |
| `run [--product] [--engine] [--limit] [--no-branded]` | Asks each engine each question with web search on (paid), saves `aeo/runs/<date>.jsonl` and writes `aeo/runs/<date>.md` |
| `summary <date>` | Rebuilds a run's summary after you fill `recommended.json` or `page-checks.json`. Asks nothing |

The summary scores each answer for whether we are named, our place in the order and our share of voice against
each rival, ignoring sentences that mean a same-name product (`confusables`). Discovery questions and branded questions
are kept apart: branded answers never change a score. A failed answer is "not measured", never a zero, and an engine
whose every question failed is reported as missing. "Since last run" compares only questions asked the same way by the
same model, and a change smaller than the noise floor between two quiet runs (`baseline.json`), or not significant, is
shown as within noise. "What to fix" is a ranked list where each fix cites the numbered facts behind it (a count from
the answers, a cited page, a page check), and a fix with a number no fact holds is dropped.

Keys: `AEO_OPENROUTER_API_KEY` alone, or `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `PERPLEXITY_API_KEY`, from the
environment or `aeo/.env`. The tests make no AI or network calls. `aeo/` is the project's: `update` and `uninstall`
never touch it. Built on the AEO tracker in ezi-design, whose ideas come from
[openaeo](https://github.com/wespreadjam/openaeo) (MIT); see `src/lib/aeo/NOTICE.md`.

### Automations — loops that start often and back off when quiet

`/w-automate` (alias `/auto`) turns work that keeps being done by hand into a scheduled task. `find` reads the
project's scheduled tasks, threads, git log and memory for work done three or more times and proposes the top three;
`<template>` fills a ready prompt for this project and asks you once to switch it on. Nothing runs until you say yes.

The ready prompts (`node .claude/helpers/kit/cli.js automation list|show|fill`): `backoff-loop` (any recurring check),
`overnight-summary` (one summary after unattended work, waking stalled threads first), `test-round-loop` (read a
finished persona round, build the picked fixes as pull requests, open the next round once fixes are live) and
`suite-rollout` (plan a suite update across your projects, apply on your yes).

Every loop shares one back-off rule, the kit verb `cadence`: the task is scheduled at the fastest step and never
rescheduled; each run asks `cadence due` (exit 3: not due, end quietly), does its work and records its signal. Three
runs in a row with the same signal step it slower (default 1h, 1d, 2d, 7d); any change brings it back to the fastest;
a failed read never counts as quiet; `cadence reset --hold 7d` keeps it fast for a week after a release. Only a
fingerprint of the signal is stored. In a cloud project the state lives in `/mnt/project-files/loops/cadence.json`,
because each run starts from a fresh checkout.

`danizee-claude-suite rollout --root ~/code` plans the update of every suite project under a folder: ready, or skipped
with the reason (a marathon running, uncommitted work under `.claude/`, no git, a worktree, already current). `--apply`
runs `update` in the ready ones. It never commits or pushes. Installs now record the real suite version in
`.claude/settings.json` (it used to say 1.0.0 everywhere), so rollout can tell who is behind.

### Compaction hooks and `/bc` vs `/bcp`

Only you can run `/compact` or `/clear`; Claude cannot. Automatic compaction runs at about 97% of
the context window and cannot be moved. `/bc` therefore prepares the handoff and hands you the
line: the lead writes the status rows, standing rules and memory and commits them first; then a
background `sonnet` agent writes the lessons up and commits only its own files;
`cli.js context` measures the context from the transcript; under 50% nothing, 50–80% a
ready-to-run `/compact` with a generated keep-list (`cli.js keeplist`), above 80% `/clear` plus the
resume line (`cli.js resume`). Every decision is recorded (`cli.js record compaction`).

All of this runs through one helper, `.claude/helpers/bc/cli.js` (verbs `config`, `context`,
`keeplist`, `resume`, `handoff`, `record`). While a marathon run is active it hands each verb to the
run; otherwise it works from the files the project names in `.claude/bc.json`:

```json
{ "status": ".claude/plans/STATUS.md", "kickoff": "docs/build/KICKOFF.md", "rules": ".claude/plans/RULES.md",
  "memory": "docs/solutions", "db": ".claude/bc/compactions.jsonl" }
```

Optional: `prune_below_pct` (50), `clear_above_pct` (80), `context_window` (1000000); without them
the `bc` block of `marathon.json` applies. The status file is a markdown table read by its header —
`| Stream | Where | Plan | State | Next | Phase | Skill | Tasks |`, only the first column required.
A row whose State starts with `active` is the stream to resume; `done`, `merged`, `shipped` and the
like are finished and never reach the keep-list. A Phase and Skill on the active row make the
resume line say "reload /pt and continue from phase 3".

`/bc` **never pushes**. `/bcp` is the owner's go: the same flow with `--push`, which pushes the
branch and merges to main.

The installer registers two hooks in `.claude/settings.json` so automatic compaction behaves the
same way: `PreCompact` (`.claude/hooks/bc-precompact.sh`, matcher `manual` and `auto`) stamps the
status file with the time, branch, commit, uncommitted files and running tasks and records the
compaction with its trigger and size; `SessionStart` with matcher `compact`
(`.claude/hooks/bc-session-start.sh`) prints the resume line and the active stream's row back into
Claude's context. In a marathon run the marathon hooks (`marathon-precompact.sh`,
`marathon-session-start.sh`) do the same for the run and the `bc-` hooks step aside. In a project
with neither a `bc.json` nor a status file the hooks do nothing. Registration is idempotent —
`update` never duplicates an entry.

### One `/bc` for every project

```bash
npx github:danizeeincali/danizee-claude-suite install-user     # /bc, /bcp, /w-background-compound, helper and hooks into ~/.claude
npx github:danizeeincali/danizee-claude-suite uninstall-user   # removes only the suite's pieces
```

`install-user` ships `/bc` once, at user level, with the hooks registered in
`~/.claude/settings.json`. A project then never copies the command; it adds `.claude/bc.json`. If
the project also has its own `.claude/hooks/bc-*.sh` (from `init`), the project copy runs and the
user copy steps aside. `install-user` refuses to replace a `~/.claude/commands/bc.md` you wrote
yourself unless you pass `--force` (it keeps a `.bak`).

### Shadowed commands

A `~/.claude/commands/<name>.md` is loaded instead of the project's `.claude/commands/.shortcuts/<name>.md`
with the same name — an old user-level `/bc` silently wins over the suite's. `init` and `check`
list any such collisions (the suite's own `install-user` copy is not one) and print the rename to run,
then `install-user` puts the suite's `/bc` there instead:

```bash
mv ~/.claude/commands/bc.md ~/.claude/commands/bc-old.md
```

### Subagent prompt cache

Claude Code caches the main conversation for up to an hour, but subagents, workflows and
compaction get five minutes by default. Swarms, marathon streams and reviewers are long-running
subagents, so `init` and `update` set this in `.claude/settings.json`:

```json
{ "subagentPromptCacheTtl": "1h" }
```

A one-hour cache write is billed at a higher rate than a five-minute one, so it pays off when a
subagent pauses longer than five minutes between requests. If the project's settings already
have a `subagentPromptCacheTtl` (`"5m"` included), the installer leaves it alone. Needs Claude
Code v2.1.242 or later; older versions ignore the key.

### Pi Brain Integration

Workflows integrate with the [Pi Brain](https://pi.ruv.io) knowledge network at two points:

- **Discovery** (before building) — search for existing knowledge:
  ```bash
  npx ruvector brain search "[task description]" --top-k=3
  ```
- **Auto-Vote** (after building) — submit proof-of-execution if tests pass

### Agent Browser

UI/frontend workflows include conditional browser checks:
```bash
agent-browser open <url> → agent-browser screenshot  # Before changes
agent-browser snapshot -i → verify elements           # After build
agent-browser screenshot → compare before/after       # Final review
```

Skipped for non-UI tasks. Falls back to: `npx playwright install`

### Autoresearch

Autonomous experiment loop for measurable optimization:

```bash
/w-autoresearch optimize test suite runtime    # Free-form objective
/w-autoresearch RC-A003                        # Run against RC-A candidate
```

- Runs as background agent, loops forever until paused
- Git commits winners, reverts losers
- State in `autoresearch.jsonl`, narrative log in `experiments/worklog.md`
- Benchmark script outputs `METRIC name=number` lines

## Ralph Candidates System

During compound phases, three types of candidates are logged to `.claude/ralph-candidates.md`:

| Format | Type | Purpose |
|--------|------|---------|
| `RC-###` | General | Standard Ralph candidates (repeatable patterns) |
| `RC-D###` | Diagnostic | Verify patterns/code exists |
| `RC-F###` | Fix | Restore code if diagnostic fails |
| `RC-A###` | Autoresearch | Measurable optimization targets with KPI + impact score |

### RC-A Candidates (Autoresearch)

Discovered automatically in compound phases via static analysis + agent reflection:

```markdown
## RC-A003: Test Suite Runtime Optimization
**KPI:** test_suite_duration_seconds
**Baseline:** 45.2s
**Benchmark:** `time python3 -m pytest tests/ 2>&1 | tail -1`
**Impact Score:** 7.2 (potential: 8, blast_radius: 3, risk: 2, value: 9)
**Files in scope:** tests/, src/
**Constraints:** All tests must still pass
```

Impact score = weighted composite of potential (0.35), blast_radius (0.15), risk (0.15), value (0.35).

## Pure Ralph (Bash Loop)

Fresh context each iteration. State passes through files only.

```bash
/w-ralph-init                          # Create structure
/w-ralph-this "Build authentication"   # Generate plan
./.claude/ralph/loop.sh                # Run the loop
./.claude/ralph/loop.sh build 50       # Max 50 iterations
```

```
while [ tasks_remaining ]; do
  cat PROMPT.md AGENTS.md IMPLEMENTATION_PLAN.md | claude
  # Fresh Claude reads plan → picks ONE task → executes → validates → commits → exits
  # IMPLEMENTATION_PLAN.md updated (state preserved!)
done
```

## PM Module (--with-pm)

Adds 34 additional workflows for project management:

```bash
npx github:danizeeincali/danizee-claude-suite init --with-pm
```

Requires `npm install better-sqlite3` for the SQLite database.

| Category | Workflows |
|----------|-----------|
| Action Items | `/w-action`, `/w-action-done`, `/w-action-list`, `/w-action-rebalance` |
| Standup | `/w-cos` (Chief of Staff daily standup) |
| Follow-ups | `/w-followup`, `/w-followup-done` |
| Goals | `/w-goal` |
| Ideas | `/w-idea`, `/w-idea-refine`, `/w-idea-share` |
| Knowledge | `/w-knowledge`, `/w-knowledge-search` |
| Notes & Facts | `/w-notes`, `/w-fact`, `/w-fact-search`, `/w-fact-enrich` |
| Brainstorm | `/w-ramble`, `/w-ramble-search`, `/w-ramble-refine` |
| Research | `/w-research`, `/w-doc-review` |
| Meetings | `/w-meeting-prep` |
| Projects | `/w-project`, `/w-initiative` |
| Sharing | `/w-share`, `/w-share-list`, `/w-share-revoke` |
| Design | `/w-systems-design`, `/w-ui-references`, `/w-ui-references-review` |

Action items use Fibonacci bucket limits (P1: 1, P2: 2, P3: 3, P5: 5, P8: 8, P13: 13) with auto-promotion on completion.

## Post-Init Hooks

The suite runs `.claude/hooks/post-init.sh` after installation if it exists and is executable. Use this to apply project-specific customizations that should survive suite updates.

```bash
#!/bin/bash
# Example: .claude/hooks/post-init.sh
sed -i '' 's/TodoWrite/TaskCreate/g' .claude/commands/.shortcuts/*.md
```

## CLI Commands

```bash
npx github:danizeeincali/danizee-claude-suite init          # Install suite
npx github:danizeeincali/danizee-claude-suite check         # Verify installation
npx github:danizeeincali/danizee-claude-suite update        # Update workflows (preserves data)
node bin/cli.js rollout --root ~/code [--apply]              # Update every suite project under a folder (plan only by default)
npx github:danizeeincali/danizee-claude-suite uninstall     # Remove suite
```

| Flag | Description |
|------|-------------|
| `--force` | Overwrite existing files |
| `--dry-run` | Preview without writing |
| `--with-pm` | Include PM workflows |
| `--keep-settings` | Preserve settings.json on uninstall |
| `-p, --path <dir>` | Target directory (default: cwd) |

## What Gets Installed

```
.claude/
├── commands/
│   ├── .shortcuts/         24 /w- workflow shortcuts
│   ├── workflows/          plan, work, review, compound
│   ├── coordination/       swarm-init, agent-spawn, memory-ops
│   ├── analysis/           design, component, layout, theme
│   └── autoresearch.md     /autoresearch command
├── skills/
│   └── autoresearch/       Autoresearch skill (SKILL.md)
├── hooks/
│   ├── autoresearch-context.sh
│   ├── marathon-precompact.sh      PreCompact: stamp the run's status, record compaction
│   ├── marathon-session-start.sh   SessionStart(compact): print the run's resume line
│   ├── bc-precompact.sh            PreCompact: stamp bc.json's status file, record compaction
│   └── bc-session-start.sh         SessionStart(compact): print the /bc resume line
├── helpers/
│   ├── quick-start.sh
│   ├── setup-mcp.sh
│   ├── terminal-agents-mcp.js
│   ├── marathon/               cli.js + zero-dep library (gate, budget, store, …)
│   ├── bc/                     cli.js for /bc: context, keep-list, resume, handoff, record
│   ├── bbs/                    cli.js + zero-dep library (intake, fetch, inventory, map, verdict, handoff)
│   ├── persona/                cli.js + zero-dep library (project file, rounds, connector, reader, deck)
│   └── links/                  cli.js + zero-dep library (link readers, parsers, the link library)
├── marathon.json               Marathon config (ceiling, budgets, models, bc thresholds)
├── bc.json                     /bc config (status, kickoff, rules, memory, results file)
├── marathon/                   Marathon runs (one folder per run-id) + reviewer kit + rules
├── bbs.json                    BBS config (limits, licence policy, sandbox)
├── bbs/                        BBS runs (one folder per run-id) + registry.jsonl
├── ralph/                  Pure Ralph loop structure
├── plans/                  Interview specs
├── ralph-candidates.md     Candidate queue
└── settings.json           Suite configuration

docs/solutions/             Compounded solution docs
specs/                      Ralph specification files
WORKFLOW-SHORTCUTS.md       Generated reference
.mcp.json                   MCP server configuration
```

## Plugins

| Plugin | Purpose |
|--------|---------|
| **RuFlo** | Multi-agent orchestration, memory, swarm topologies |
| **Compound Engineering** | Plan, work, review, compound workflows |
| **Frontend Design** | UI component generation (React/Vue/Svelte) |
| **Dot Shortcuts** | 24 /w- workflow shortcuts |
| **PM Shortcuts** | 34 /w- PM workflows (opt-in) |
| **Terminal Agents** | MCP server for tmux + worktree agent orchestration |
| **Autoresearch** | Autonomous experiment loop skill + hook |
| **Marathon** | Finish-line runs: helper CLI, JSONL store, gate, budget, compaction hooks, reviewer kit |
| **BBS** | Beg, borrow, steal: intake, GET-only fetch, inventory, harness map, verdict gate, hand-off to a marathon run |
| **Persona testing** | AI testers walk your product from one project file: plan rounds, a local or Worker connector, reader, decision deck (`/w-persona-test`, `/ptest`) |
| **Link thread** | Paste X, LinkedIn and article links; each is read without a sign-in and filed in a searchable link library matched to the project's goals (`/w-links`, `/links`) |
| **AEO** | Is the product the one AI tools name? Crawler readiness, answer scores against rivals, week-over-week with a noise floor, ranked fixes, from the repo's `aeo/config.json` (`/w-aeo`, `/aeo`) |

## Checkpoint Gates

| Phase | Gate | Rationale |
|-------|------|-----------|
| Search | AUTO-PROCEED | Find past solutions, continue automatically |
| Pi Brain | AUTO-PROCEED | Knowledge discovery from network |
| Interview | USER GATE | Ensure requirements captured |
| Plan | USER GATE | Validate approach before coding |
| Spec | AUTO-PROCEED | Flows directly to tests |
| Tests | AUTO-PROCEED | Blocking rule: tests must fail first |
| Build | AUTO-PROCEED | Continues after tests pass |
| Review | AUTO-PROCEED | One review of the finished change |
| Compound | AUTO-PROCEED | Knowledge capture |

## License

MIT
