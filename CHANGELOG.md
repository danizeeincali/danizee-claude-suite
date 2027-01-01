# Changelog

Releases are version tags with a GitHub release; the suite is no longer published to npm
(npm stays at 4.1.0). Versions 4.2.0 to 4.5.0 were set in `package.json` but never published
or tagged, so 4.6.0 is the first release after 4.1.0 and carries all of them.

## Unreleased

### Fixed
- **safe-git under a git wrapper on PATH.** Claude Code's read guard (a `git` script on PATH in untrusted folders)
  opens `GIT_DIR/objects` itself, and safe-git's shadow git dir had none, so safe-git, scrub, graph, impact, callers,
  diff-range and `/bbs` failed there ("can't cd to .../objects"). That was all 189 test failures in a Claude Code
  session. The shadow now has an empty `objects/`.
- **An invalid `settings.json` or `.mcp.json` is never replaced.** One that did not parse was read as empty, so `init`,
  `update`, `uninstall` and `install-user` (on `~/.claude/settings.json`) wrote a fresh file over the owner's and
  printed success. They now stop before any write and name the file; `check` shows why.
- **`update` only updates.** In a folder with no install it ran a full install and printed "updated successfully"; it
  now exits 1 and writes nothing. `uninstall` with nothing installed says so.
- **`uninstall` removes `/autoresearch`** (its command, skill and hook were left behind).
- **kit, aeo, marathon-measure, ci-step and prompt-size run through a linked folder.** Each compared `process.argv[1]`
  with its own real path without resolving links, so run through `/mnt/project-files` or a symlinked checkout it
  printed nothing and exited 0. (The links tool has the same fix in its own file.)
- **`rollout` lists a project reached through a symbolic link** as `skip (symlink)` with its target, instead of
  leaving it out of the plan without a word.

### Added
- **`/w-share-loop` (`/share`): design a project's sharing loop.** Four parts (who shares, what they send, what the
  recipient sees, how the recipient becomes a user), each with a count per step, a rate from the step before, and the
  weakest step named; unmeasured steps are listed to measure first. The new kit verb `share-loop` (init, step, remove,
  check, status, report) refuses personal details and automatic sends, reads an unmeasured step as unknown, never 0,
  and keeps the loop in the project's `share-loop/loop.json`.
- **`/w-recipient-walk` (`/rw`)**: walks the product as the person who receives something from it (a shared link,
  invoice, invite or file) with no account and a phone, through fresh, expired, revoked, used, mistyped, forwarded and
  signed-in-as-someone-else links, on local or test copies only and never messaging a real person. The kit verb
  `recipient-walk` plans the walks, refuses an address that is not local or test, scans each page for other people's
  data, secrets and raw errors, and checks every walk has a verdict and evidence. Ends with `recipient-walk/report.md`.
- **`/w-merge-order` (`/mo`) and kit verb `merge-order`.** One merge order for many open pull requests or branches:
  files they share, pairs that conflict, branches built on another, and the order that leaves the least to fix (a
  simulated merge with one step of look-ahead, `--first`/`--last` pins). `try` merges them in that order in a
  throwaway clone and runs the tests on the combined result and on the base alone, naming only new failures. Never
  merges, pushes or comments.
- **`/w-competitor-match` (`/cm`): match an older competitor's features from its public pages.** The new kit verb
  `competitor` holds the rules: `gate` checks robots.txt (RFC 9309) and the terms page before any other page and stops
  the run when either forbids it, `gaps` ranks what the project lacks by importance ÷ effort and refuses any feature
  without a page the gate allowed, and `copy-check` fails on text copied from their pages. Function only; nothing is
  built, the list goes to `/pt` or `/mt`.
- **`/w-file-import` (`/import`): bring your data in from a file.** Adds an import to a project's app in its own
  stack: pick a CSV, TSV or JSON file, see a preview with every skipped row, duplicate, already-saved row, ignored column,
  formula-like cell and guessed encoding flagged, import only after a confirm, and undo the whole import. The contract is
  a new kit verb, `file-import` (preview, apply, undo, status, fixtures): `fixtures` writes 11 hard files (bad rows,
  duplicates, UTF-8 BOM, UTF-16, Windows-1252, a repeat, a missing column...) with the counts a correct importer reports,
  and its reference engine refuses an import without `--confirm`, a repeated file and a stale preview.
- **Real use first in `/w-marathon`.** Each new feature writes its real-use expectation into the run's
  `expectations.json` at kickoff, before any of its code: the ordered steps, what counts as success, a target with a
  number and a window, and the likely misses, counted per anonymous ID. A stream closes only when each expectation it
  owns names its emitter and test, and both are in its diff. The new kit verb `expectations check` (`--plan` at
  kickoff, `--diff` at the gate) holds this, and the playbook is `real-use-expectations.md`. A run no number can see
  writes `{"none": "<why>"}`. Fixes already did this through fix-the-rule; now features do too.
- **`/w-prove-it` (alias `/prove`): a prove-it build.** One shared core, then a list of very different items that
  each prove one limit of it with one pass number a script measures, in three stages: the core and its first proofs
  (reviewed until the gate, then `/w-chaos-loop`), every other item one at a time (measured, walked, reviewed, closed as
  kept, fixed, dropped or marked for the main app, with a lesson; a core fix reopens every earlier item for a retest),
  then `/w-hill-climb` on machine-measured numbers only, `/w-chaos-loop` across everything and the owner's try, as
  counts. `/bc` after each stage. The order comes from My Mini Avatar's "Build engine and prove 14 games". The new kit
  verb `prove` keeps the ledger and refuses a pass number that is a feeling.
- **Launch checks in `/w-security`.** Four login tests that must not reveal whether an account exists (wrong password
  five times, reset for an unknown email, a sign-in link used twice, sign-up with a taken email), limits on every paid
  call (sign-in or a server-checked bot token, per-user and per-IP rate limits, a size cap), spending caps in code and in
  each paid dashboard (reported as "confirm in dashboard", never passed), and a stop on a leaked secret.
  `/w-bg-security` runs them too. From the link library (Prajwal Tomar's pre-launch checklist).
- **The tester is not the builder in `/w-marathon`.** `review-brief` now names the reviewer model: the `review` model,
  or the new `models.review_alt` (default `sonnet`) when the review model built part of the stream, read from the
  helper ledger (`record helper stream=<s> model=<m>`) and `--built-by` for the lead's own work. A swap, not a second
  reviewer, so it costs nothing extra; when every candidate built part of it the brief says the check is not
  independent. From the link library (Greg Isenberg's agent playbook).

### Fixed
- **The links command printed nothing through a linked folder.** Run by a path that goes through a link (a Claude
  project's shared files are one), `links/cli.js` decided it was not the main script and exited 0 with no output. It
  now compares real paths.

## 4.17.0 — 2026-12-25

### Added
- **Automations that back off when quiet.** `/w-automate` (alias `/auto`) finds work redone by hand and fills a ready
  scheduled-task prompt for it (`backoff-loop`, `overnight-summary`, `test-round-loop`, `suite-rollout`; kit verb
  `automation`), switched on only on the owner's yes. The kit verb `cadence` holds the shared rule: start at the fastest
  step, slow down after three runs with the same signal, back to fastest on any change, a failed read never counts as
  quiet, `reset --hold 7d` after a release.
- **`rollout`.** `danizee-claude-suite rollout --root ~/code` plans a suite update across every project under a folder
  and skips, with the reason, those with a marathon running, uncommitted `.claude/` work, no git, or a worktree;
  `--apply` updates the rest and never commits or pushes.
- **`/w-chaos-loop` (`/chaos`)**: a time-boxed chaos loop on the timed marathon, after the loop Anthropic ran before
  the Claude Docs launch. Streams are fault scenarios. It writes the invariants (each with a check), the throwaway
  target and an ask-first list to `CHAOS.md`, adds telemetry where a break would be silent, runs each fault from a
  harness under `chaos/` against the throwaway copy only, proves a break by two identical failed runs, fixes what is
  easy to undo behind a flag, has a separate reviewer check it and closes it only when the same harness passes twice.
  Hard-to-undo fixes stop at a menu with a recommendation. Ends with `chaos-report.md`. `cli.js init --command`
  accepts `w-chaos-loop`.
- **`/w-hill-climb` (`/hc`): a timed hill climb on one number.** Baseline on a dev set and a held-out set, then one
  change at a time, each measured 3 to 8 times; kept only when the dev mean beats the best by more than the noise
  (max of a minimum gain and two standard errors) and the held-out set does not get worse, which it can veto but never
  steer. Losing changes are reset. It stops on the deadline, a target, a plateau (six misses in a row), 40 tries or
  three held-out vetoes, and ends with a fresh review and `hill-climb-report.md` (sample sizes, means and ranges per
  try). The judge is a new kit verb, `hill-climb` (init, start, sample, decide, abandon, stop, status, report), which
  also reads `METRIC name=value` lines so `/w-autoresearch` benchmarks work as they are. The marathon CLI accepts
  `--command w-hill-climb` for timed runs.
- **Game art and screen checks.** Three kit verbs, rebuilt from ideas approved in five /w-bbs runs. `art-brief` holds
  the art brief and the one sample the owner approved (the approval lapses when the picture changes). `art-lint` checks
  SVG drawings against one style file (colours, line widths, drawing size, nothing that runs or loads) and lays them out
  on a sheet at real size, double, large and zoomed. `game-check` checks records of a real run: every state on phone,
  tablet and desktop, readable text also at 200%, effects back at rest after two quick shots and a new round, assets
  seen in the running game; it also ranks playtest findings. How to use them is in `playbooks/game-art.md`; /pt runs
  them at Plan, Spec, Tests, Review and Script checks, and /mt in its loop for art streams. Work with no art or game
  screens skips them.
- **Checks for how a game feels.** Four more, from three /w-bbs runs, all advisory. `game-check channels` sets every
  event against the senses it must reach and names the silent ones. `game-check motion` finds calm areas that move too
  fast, single-frame jumps and parts that skip, from the shares `game-check script compare` measures in captured frames.
  `game-check cost` compares frame times with and without an effect on the same device. `art-brief effects` turns a wish
  such as "make it sparkle" into effects to try and what to watch for. /pt runs the first three at Review, the last at Plan.

### Fixed
- Installs record the real suite version in `.claude/settings.json` instead of `1.0.0`.

## 4.16.0 — 2026-12-22

### Changed
- **Rules for Opus 5.6.** Following "Getting the most out of Opus 5.6" (claude.dev, 2026-12-21), the projects rules
  (`.claude/rules/claude-projects.md`) gain three sections. *How much to check*: tests for what changed run once and
  the full check once at the end, no benchmarks or re-runs of passing tests unless asked, other work is listed and
  left alone, risky changes get as much checking as they need, and work people will look at gets one fresh-subagent
  critique and one more pass (two rounds at most). *Briefing another agent*: say how the work will be judged, keep
  rules in files rather than relays, and think independently instead of obeying another agent's objection.
  *Model and effort*: start at medium effort, retest effort settings carried over from earlier models, and drop
  old clipped-writing rules. The paste-ready block in `docs/claude-projects.md` carries the same lines.
- **Marathon standing rules**: every helper brief says how its work is judged, and a helper's or reviewer's objection
  is weighed on its merits rather than obeyed.
- **/w-aeo** asks Claude Opus 5.6 by default (`claude-opus-5-6`, OpenRouter `anthropic/claude-opus-5.6`) with the
  `web_search_20260318` tool. Set `AEO_ANTHROPIC_MODEL` or `AEO_OPENROUTER_CLAUDE_MODEL` to keep the old model; the
  log records which model answered.

### Added
- **One link library for every project.** Name a private git repository in a project's `.claude/links.json`
  (`{ "repo": "owner/name", "project": "<name>" }`) and `/w-links` uses that shared library instead of the project's
  own: links carry `projects`, goals are scoped `project/goal` (by `## <project>` headings in goals.md), and each
  project keeps its own stage per link (`stages`), so `index.md` has a section per project. New verbs: `init --shared`,
  `where`, `sync` (clone, commit, pull, push; a refused push goes to a `links/<project>-<time>` branch), `merge --from
  <old library> --project <name> [--dry-run]` (moves a project's library in and never changes it) and `brief` (each
  project's new links, for a morning brief). `--project` on every verb. A library without `library.json` behaves as
  before.
- **Readers by where they run.** Each route says `where` it opens: `network`, `firecrawl` (the Firecrawl connector,
  from the cloud, no account; `parse --as firecrawl`) or `mac` (the built-in browser on the owner's Mac, signed in).
  X Articles, LinkedIn profiles and anything behind a sign-in go to the Mac first. `fetch`'s exit-2 answer lists the
  `firecrawl` and `mac` addresses and says which to try.
- **Fix the rule, not the wording.** Every build and fix command now asks each fix to name the rule or stored state
  it changes, with a test on that rule and an expectation counted per anonymous ID
  (`.claude/helpers/kit/playbooks/fix-the-rule.md`). New kit verb `fix-rule check` reads that record and the diff,
  flags a wording-only diff, and refuses it (exit 2) for a finding on the repeats list.
- **Repeats list.** `REPEATS.md` at the project root (state `.claude/kit/repeats.json`, kit verb `repeats`) lists
  findings that came back after a fix, fed by `triage` (reopened or recurred records), marathon `seen-twice` and the
  new `persona cli.js repeats --round <n>` (findings picked **fix** in an earlier round that came back; `deliver
  --picks` now keeps `picks-r<n>.json`). An entry clears after its rule fix holds for 2 runs. The installer seeds the
  file once and `update` never overwrites it.
- **Two standing review checks.** Every reviewer brief (and /pt, /w-review, /w-tdd-swarm reviews) checks for
  unbacked confirmations ("Saved" with nothing stored behind it) and wide gates (approval on more than the step that
  spends money or reaches someone), with new marathon categories `unbacked-confirmation` and `wide-gate`.
  Commands changed: /w-fix, /pt, /mt (and /mtt through it), /bh, /w-review, /w-persona-test; one line in /w-debug,
  /w-hotfix, /w-tdd-swarm and /w-swarm.

## 4.15.0 — 2026-12-18

### Added
- **Link library stages.** Every saved link carries a `stage` (`new`, `planned`, `building`, `acted`, `set-aside`),
  `went_to` (the thread, PR or doc its idea went to) and `stage_on`. `links/index.md` is grouped by stage, New first,
  with a count per stage, so a plan reads only the new links and cannot pick up done work twice. New verbs:
  `cli.js mark <link> --stage <stage> --to "<where>"`, and `--stage` on `find` and `list`. Same format as the
  libraries Ezi HQ Distribution and Product already use (bos PR #220).
- **One folder for acted-on links.** `cli.js fold` moves an older library's `acted/` folder into `items/` as `acted`
  (never overwriting; clashes are reported), and `cli.js backfill --file <marks.json>` folds and then applies a list of
  `{ link, stage, to }` marks. Until folded, `acted/` is still read and counts as acted.
- `/w-links` and the Claude projects rules say who marks a link: a plan marks `planned`, a building thread `building`,
  and the thread whose PR merges marks it `acted` with the PR.
- **One check script, run on every pull request.** `scripts/check.sh` installs dependencies when they are missing,
  checks the installed command files against their source and runs the tests, runs every check even after a failure,
  and ends with a list of what failed. `.github/workflows/check.yml` runs it on every pull request (one job on
  Node 20, no secrets, no condition). This brings back CI on pull requests, which 4.7.0 removed: sessions now open
  PRs nobody watched being built, so the same check has to run on each one. Requiring the `check` job on `main` is a
  repository setting and is not part of this change.
- **"Done" in the Claude projects rules.** A build thread is done when `scripts/check.sh` (or the project's named
  test command) passed on the finished change and its report shows the output; the coordinator sends back a report
  without it. Files that decide what passes are off limits unless they are the task, and at most three build threads
  run at once, never two in the same files. Cloud threads do not load a repository's hooks or deny rules, so these
  rules and the PR checks are what hold there.
- **Review briefs read `REVIEW.md` and cap nits.** `cli.js review-brief` adds the owner's `REVIEW.md` as merged on the
  default branch (the remote's when there is one), never the copy in the work tree, so a change cannot edit the rules
  it is judged by. Style and naming findings are capped at five per review, a claim about behaviour needs its file
  and line, and a problem that is one case of a pattern is reported as a pattern.

### Changed
- **The suite no longer installs allow rules for `npx` or `git worktree`.** An allow rule runs without auto mode's
  classifier seeing the command: `Bash(npx ruflo:*)` and `Bash(npx claude-flow:*)` ran whatever the registry served
  that day, and `Bash(git worktree:*)` also matched `git worktree remove --force`. `init` now allows only the suite's
  own helper CLIs and the solutions folder. `update` takes the three rules out of a project once, says so, and
  records it in `danizee-suite.retiredAllowRules`; a rule put back by hand after that is left alone. The headless
  wake-up (`cli.js wake --fallback`) still runs in `acceptEdits`, so a run that needs worktrees or ruflo there has to
  allow them itself.

### Fixed
- **`/w-aeo` site readiness on Node 20.** A windows-1252 (or latin1, iso-8859-1) page was decoded with the bytes
  0x80 to 0x9F left as control characters, so a euro sign or a curly quote was lost. Node 20 decodes that charset as
  plain Latin-1; the decode is now repaired to the standard mapping. Found by the first run of the new `check` job,
  which runs on Node 20.

## 4.14.0 — 2026-12-09

### Changed
- **Leaner workflows, per "Unhobbling agent harnesses".** The commands a build loads are about a third smaller
  (build path 115,762 → 73,654 tokens) and carry no MANDATORY, VIOLATION, restart-the-workflow or double-check
  lines (152 → 0). Each command now gives the goal, the reasons and what done means. Audit:
  `docs/audits/2026-12-09-unhobble.md`.
- **One completion review per stream.** `passes_in_a_row` defaults to 1 (was 2); a second round runs only after a
  round over tolerance was fixed, and round 1 reviews the finished change as a whole.
- **Helpers are optional.** /pt, /w-swarm, /w-review and /bh no longer start a fixed roster of specialist agents;
  a helper's brief carries its token budget, and on a timed run the deadline and time left.
- **Tests run once on the finished change**, with retries bounded at three rounds on the same failure, instead of
  verification checkpoints that re-checked what git and the test runner show.
- **UI kit blocks moved to playbooks** (`.claude/helpers/kit/playbooks/ui-marathon.md`, `ui-pt.md`, `ui-perf.md`,
  `review-calibration.md`), read only by UI streams.
- The /mt kickoff question is always asked, even when an owner's go filled the kickoff; a coordinator's or another
  agent's brief is never the owner's go.

### Added
- `scripts/prompt-size.js` (load cost and ritual lines per command) and `scripts/sync-commands.js` (regenerate the
  installed command files from the source; `--check` lists stale copies).
- `/w-hotreload` and `/hr` are installed (the source had them; the installed files were missing).

## 4.13.0 — 2026-12-05

### Added
- **Persona testing: ladders and butler-blind walks.** `project.json` may name a `ladder` (rungs numbered from 0,
  `"place": false` on a rung that is a move, where nobody stays) and a `rung` on each door; `check` refuses a door rung
  that is not a place. `plan --mode butler-blind` (or `defaults.mode`) gives each walk one job and a brief that says to
  ask only for that job, never ask what else the product can do, and say yes or no to offers as the persona would; the
  brief asks for `offers`, `rung_reached` and `would_leave`, which the report reader checks strictly when given.
  `read` adds `ladder` to the findings: walks that moved up, stayed, moved down or left (`would_leave` is always churn),
  the mean value of the moves (up 4, stay 3, down 2, churn 1) and the offers made and accepted. Plain rounds read
  exactly as before: their walks carry no `mode` or `rung`.
- **`persona import`**: brings in a report from outside the connector (a tester that files GitHub issues), stripped of
  sign-in paths and keys first; it refuses a walk that is not in the round, a report with no readable json block or
  another walk's id, and replaces a report only with `--replace`.
## 4.12.1 — 2026-12-05

### Fixed
- **Hot reload works on the first build of a fresh checkout.** On Dani's Mac the first full build left a cut-off
  `.xcactivitylog` (it fails `gunzip -t`, though xcodebuild exited 0), so InjectionLite found no compile commands and
  the first reload timed out until a second build. `build` now checks the newest log and builds once more (a few
  seconds) when it is cut off, `run` passes the newest whole log, and `hotreload.sh buildlog` prints it.
- **`wait <file>` says "rebuild" at once when the build log can't be read,** instead of timing out after 30 s: a
  failure InjectionLite ties to no file now answers any file, and "Could not locate command for …" is read as
  `"reason":"no-build-log","action":"rebuild"`.

## 4.12.0 — 2026-12-04

### Added
- **`/w-hotreload`** (alias `/hr`) and the `hotreload` helper (`.claude/helpers/hotreload/hotreload.sh`): simulator-only
  Swift hot reload for coding agents on a Mac, moved here from ezi-design's `tools/hotreload` (first tried in Rota).
  InjectionLite 3.0.3 (MIT, see `src/lib/hotreload/NOTICE.md`) is built as a separate library and inserted at launch
  with `SIMCTL_CHILD_DYLD_INSERT_LIBRARIES`; the hot reload build is a Debug build into `.hotreload/DerivedData` with its
  settings on the xcodebuild command line, so project.yml and Release builds never change. `setup` adds
  `<App>/Debug/HotReload.swift` (its code inside `#if DEBUG`) and the .gitignore lines; `wait <file>` prints one JSON
  line per save and exits 0 reloaded (with `redrawn`), 1 failed (`file:line` errors, or `"action":"rebuild"` for a
  changed type shape), 2 timeout, 3 not running. `build` and `loader` refuse while any other xcodebuild runs.

## 4.11.0 — 2026-12-01

### Added
- **`/w-aeo`** (alias `/aeo`) and the `aeo` helper (`.claude/helpers/aeo/cli.js`): answer engine visibility for the
  product in any repo, ported from the AEO tracker in ezi-design (ideas from openaeo, MIT; see
  `src/lib/aeo/NOTICE.md`) with everything product-specific moved into the repo's own `aeo/config.json` (brand,
  aliases, same-name products, rivals, buyer questions, site; one brand or several products). `init` writes that file
  and `aeo/.gitignore` once and never overwrites them, and `update` never touches `aeo/`. `readiness` checks whether AI
  crawlers can read the site (robots.txt per AI bot, CDN blocks, JavaScript-only pages, prices as text, structured
  data, canonicals, llms.txt, sitemaps). `run` asks ChatGPT, Claude and Perplexity each question and scores whether we
  are named, our place and share of voice against each rival; discovery questions (`check` refuses one that names the
  brand) are scored apart from branded ones, which never change a score. A failed answer is "not measured", never a
  zero. "Since last run" holds changes to a noise floor, and "What to fix" is a ranked list where each fix cites the
  number or page behind it. `plan` and `summary` cost nothing. The tests make no AI or network calls. openaeo's paid
  hand-off is not included.

### Fixed
- **`update` no longer wipes project-owned files.** It rewrote `.claude/ralph-candidates.md` from the template on every
  run, deleting the RC entries a project had logged. The same trap hit `.claude/ralph/AGENTS.md` (the project's own
  validation commands), `.claude/ralph/IMPLEMENTATION_PLAN.md` (the loop's live task state), `specs/.gitkeep` and the
  `docs/solutions/*/.gitkeep` files: all are now seeded once and left alone after, like marathon's human-owned seeds.
  Suite-owned files (commands, helpers, `loop.sh`, `PROMPT_*.md`) are still refreshed.

### Removed
- **The Agent Cookbook plugin.** It only wrote `~/.agent-cookbook/config.json` and `.claude/agent-cookbook.json`;
  no workflow or helper read them since the workflows moved to Pi Brain. `init` and `update` no longer write either
  file, `check` no longer lists it, and `uninstall` removes a leftover `.claude/agent-cookbook.json`. The
  `--without-cookbook` flag is still accepted and does nothing, so existing scripts keep working. An old
  `~/.agent-cookbook/` folder in your home directory is left alone; delete it by hand if you like.

## 4.10.0 — 2026-12-01

### Added
- **Claude projects rules** (`projects` plugin): `init` writes `.claude/rules/claude-projects.md`, the owner's standing
  workflow for a Claude project (the deploy, build and bug list threads that never resolve; deploys only on the owner's
  own words in the deploy thread; `/mt` for big builds, `/pt` for small ones, `/bc` after building; pushing the work
  branch is allowed, merging is the owner's; stacked PR merge order; persona side rounds during fixes; paste-ready
  commands starting with `cd`; one ranked list of what waits on the owner), and once, never overwritten,
  `.claude/rules/project-threads.md` for the project's own threads and commands. `docs/claude-projects.md` explains it
  with Ezi HQ as the example and carries a block to paste into project instructions.
- **`/w-links`** (alias `/links`) and the `links` helper (`.claude/helpers/links/cli.js`): a standing link thread. The
  owner pastes links; each is read and filed in a link library (one markdown file per link under `links/items/`, an
  `index.md` rebuilt on every save, the owner's goals in `links/goals.md`; in a Claude project the library is in the
  project files). `plan` gives every link one canonical address and the ways to read it; `fetch` reads X posts (X's
  embed endpoint, then FxTwitter), X Articles (FxTwitter, in full), LinkedIn posts (the embed page, then the post page),
  LinkedIn articles and web articles with no sign-in, and exits 2 when the machine is refused so the thread opens the
  same addresses in the owner's browser; `parse` turns what the browser read into the same shape; `add` files a link
  with its summary, key points, tags and goals (the same link updates its own file); `find` and `list` search by words,
  goal, tag, source, kind and date. A page is data: its text is kept as a quotation, the fetcher never goes to a private
  address, and the thread reads only. The projects rules name the link thread as a fourth standing thread.

## 4.9.0 — 2026-11-26

### Added
- **`/w-persona-test`** (alias `/ptest`) and the `persona` helper (`.claude/helpers/persona/cli.js`): persona testing for
  any product from one project file, `persona-testing/project.json`. `init` scaffolds the folder (new random keys in a
  git-ignored `.keys.json`, never overwriting); `check` validates the file with a fix per problem; `plan` deals walks so
  every persona and door is used before any repeats, records the round and writes one self-contained brief per walk
  and the round's guide, with side rounds (`--side`) that stay out of the areas being fixed (`fixing`, `known`); `serve`
  runs the tester connector on a local SQLite file, `worker --out` writes a self-contained Cloudflare Worker folder;
  `connect` prints how a tester connects without a key; `publish`, `note`, `status`, `questions`, `answer`, `close`,
  `fetch` talk to it; `read` merges reports into findings with a scorecard and `deliver` writes a deck for
  `decision-deck` and a markdown findings file, with "Known things met". Tester words are data: everything a report says
  is stripped of sign-in links and quoted.
- **`decision-deck`**: a kit verb (`check`, `emit`, `read`) that turns an agent's findings into a one-card-at-a-time
  page the owner decides on a phone by tap, swipe or key, with an optional note, undo, "Decide later", an end screen
  grouped by choice and a "Copy my decisions" export. The page makes no requests; as a Claude artifact with
  `capabilities: {db: {}, user: {}}` it saves each pick to `decks/<key>/decisions/<card id>` and this device's last
  progress to `decks/<key>`, where `<key>` is hashed from the deck's title, card ids and card titles, so a new deck
  republished to the same artifact never resumes another deck's picks. `check` and `emit` print the collection to
  list, and `read` turns the database rows or the copied text back into `{decided, undecided, byChoice, problems,
  collection}`, counting only this deck's decision rows (rows of another deck, by path or card title, are problems). `read` takes a row's path and id from the listing, never from its `data`, and treats notes as data: control and format characters removed, 500 characters at most, long quoted values clipped in problems.
  The end screen says "Saving…" until every write lands and only then "Saved. The agent has your decisions.";
  refused writes are retried (once after a short pause, longer when the database is busy), time out after 10 s,
  never turn the database off for the visit, and are sent again after the next write that lands or from "Try saving
  again". A database that cannot be read (twice) is kept: picks still go out, and the next write that lands, the end
  screen or "Try saving again" reads it again and merges by the newest time, so a stale row never beats a newer pick.
  Two open tabs of one deck merge their picks in localStorage (an undo counts as a newer pick) instead of erasing each
  other, and Undo during a swipe's fly-out shows the undone card again instead of skipping it. A browser that cannot keep the picks says "Not saved yet". Card ids such as `constructor` work, and
  "Decide later" has the same double-tap guard as the choices.

## 4.8.0 — 2026-11-04

Twelve UI de-slop powers from the `/w-bbs` run on heydamir/unslop (CC BY 4.0, by Damir Sokolovsky),
each rebuilt from the source's idea with no code copied. Each is a kit verb
(`node .claude/helpers/kit/cli.js <verb>`) wired into `/pt` and `/mt`, and the steps run only for UI,
landing page or dashboard work. Write-up: `docs/solutions/features/bbs-unslop-audit.md`.

### Added
- **`slop-audit`**: a checklist of the usual AI-looking UI tells (gradients, glows, emoji labels,
  shouty copy, uneven spacing, template look), each paired with its fix. It is **blocking** in `/pt`
  Review and `/mt` Loop (one `slop_<stream>` measure per pass over every screen).
- **`direction`**: a five-line creative direction (product, character, world, moments, signature)
  taken from the product before any visual change (`/pt` Plan, `/mt` Interview).
- **`slop-triage`**: decides heavy redesign, light polish or refine-only from the audit and has the
  user confirm the direction before editing (`/pt` Interview, `/mt` Kickoff).
- **`redline-passes`**: nine ordered design passes from spacing through motion, each finished across
  the whole screen before the next (`/pt` Build, `/mt` Loop).
- **`design-tokens`**: starting values for spacing, neutrals, accents, type, radii, icons, depth and
  motion timing (`/pt` Spec, `/mt` Loop).
- **`image-effects`**: optional glyph, halftone, dither and duotone treatments for a hero image in the
  page palette (`/pt` Build, `/mt` Loop).
- **`visual-direction`**: chooses what a hero or empty-state visual should be and writes its image
  prompt (`/pt` Plan, `/mt` Loop).
- **`image-gate`**: shows the prompt, model and size and gets approval before any paid image
  generation, leaving an empty slot if declined. **Blocking** in `/pt` Build and `/mt` Loop (in `/mt`
  requests are queued and asked only at the Interview or handoff).
- **`page-snapshot`**: captures a live page as a self-contained snapshot (`/pt` and `/mt` Search). A
  remote URL is captured only with the user's agreement, and remote mode connects without the proxy so
  its private-address check holds.
- **`story-render`**: renders a story page into a square or wide MP4 frame by frame with ffmpeg, with
  a live play mode (`/pt` Build).
- **`story-plan`**: conventions for a short before-and-after story page where each step changes CSS in
  place and redlines measure the slop (`/pt` Spec, `/mt` Loop).
- **`redesign-checklist`**: hard limits on what a redesign may change, plus the closing checklist and
  template-fit test. **Blocking** in `/pt` Review; advisory in the `/mt` Completion Checklist.

### Removed
- A stray `-encoders` file at the repository root, left by a build step.

## 4.7.0 — 2026-10-28

Twelve design and animation powers from the `/w-bbs` run on elayadesign/ai-design-skills (MIT),
each rebuilt from the source's idea with no code copied. Each is a kit verb
(`node .claude/helpers/kit/cli.js <verb>`) wired into existing workflows, and the steps run only
for UI, landing-page or animation tasks.

### Added
- **`design-brief`**: collects a missing design brief in one batch and fills gaps with stated
  assumptions instead of stalling (`/pt` and `/mt` Interview, `/analysis:design`).
- **`landing-sections`**: a fixed landing page section order from the hero through objection
  handling to a repeated final call to action (`/pt` Spec, `/analysis:layout`, `/analysis:design`).
- **`type-scale`**: snaps off-scale font sizes to the nearest smaller Tailwind step with its
  paired line height (`/pt` Build, `/analysis:design`).
- **`word-reveal`**: a tagline whose words brighten in reading order on scroll (`/pt` Build,
  `/mt` Loop).
- **`sample-content`**: rules that keep placeholder copy, names, prices and figures believable
  (`/pt` Review, `/mt` Loop, `/analysis:design`).
- **`motion-plan`**: decides whether an animation is a standalone showcase or a website section
  and maps each section to its motion (`/pt` Plan, `/mt` Interview).
- **`fidelity`**: compares a rendered still with the reference by a blurred PSNR score per
  container before motion is added. It is a **blocking** gate in `/pt` Tests and `/mt` Loop
  (the marathon finish line holds until the latest `fidelity_<stream>` measure passes) and
  advisory in `/w-perf`.
- **`layer-place`**: placement math for exported layer images, including overhang, clipping and
  stroke geometry (`/pt` Build, `/mt` Loop).
- **`bg-fill`**: keeps a photo or texture background exactly as designed (`/pt` Spec and Review).
- **`entrance`**: entrance choreography kinds (`/pt` Build, `/mt` Loop).
- **`keyframes`**: looping in-page stories from one eased keyframe function on a shared clock
  (`/pt` Build, `/mt` Loop).
- **`frame-capture`**: records an animation frame by frame under a stepped fake clock, so output
  is repeatable (`/pt` Tests, `/w-perf`).

### Removed
- The GitHub test workflow (`.github/workflows/test.yml`) and its reach test. Tests run locally
  with `npm test`; only the release workflow remains.

## 4.6.0 — 2026-10-22

The first GitHub release. It also carries 4.2.0 to 4.5.0 below, which were never published.

### Added
- **`/w-marathon-times` (`/mtt`)**: a marathon that stops on the clock instead of a review
  bar. Give it a duration (`5h`, `90m`, `1h30m`) or a clock time with a zone (`12pm PST`,
  `tomorrow 9am ET`); it works a backlog stream by stream until the wrap-up point (the last 10%,
  10 to 60 minutes), then finishes the step in hand, writes `wrap-up.md`, runs `/bc` and finishes.
  A stream is done when its last unit run is green, it has had one review and no high finding
  is open.
- **`/w-bug-hunt` (`/bh`)**: a time-boxed bug hunt on the timed marathon. Each round is a
  Workflow of read-only hunters (one per angle) with a separate verifier per claim; a bug counts
  only when a test fails twice the same way (replay gate), anything else is a lead. Proved bugs
  are fixed while time allows (`--report-only` skips fixes), each area gets one review, and the
  run ends with `bug-hunt-report.md`.
- Marathon CLI: `deadline split|parse|set|check` (exit 2 at the wrap-up point, 3 once finished),
  `init --mode timed --command <w-marathon-times|w-bug-hunt>`, the `reviews.count` finish-line source, a deadline
  line in `status.md`, and resume lines and wake-up prompts that name the run's own command and
  send a session past the deadline to the wrap-up. New `timed` block in `marathon.json`
  (wrap-up reserve, default time zone).
- A release workflow (`.github/workflows/release.yml`): pushing a tag `vX.Y.Z` that matches
  `package.json` creates the GitHub release with this file's section as its notes.

### Changed
- **No more npm releases.** Install and update from GitHub with
  `npx github:danizeeincali/danizee-claude-suite <command>` (append `#vX.Y.Z` for a tagged
  release) or from a local checkout with `node bin/cli.js <command> --path <project>`. The
  README, the CLI's hints, the doctor and the `/bc` docs say so; `package.json` is marked
  `private` so it cannot be published by accident, and `.npmignore` is gone.
- `danizee-claude-suite --version` prints the package version instead of a fixed `1.0.0`.

## 4.5.0 — 2026-10-16 (unpublished)

### Added
- **Most-used commands** at the top of the README: `/mt`, `/pt`, `/bbs`, `/bcp` and `/bc`
  with their long forms and what each does.
- **Review kit** (`node .claude/helpers/kit/cli.js <verb>`): 24 zero-dependency verbs
  rebuilt from two `/w-bbs` runs (OpenQodex and bugpatrol). Among them: `scrub` (tracked-file
  secret gate), `redact` (by value and fingerprint), `safe-git` (read-only git on an untrusted
  repository), `guarded-write`, `graph`, `callers` and `impact` (a cached symbol graph and a
  change's blast radius, reported as a floor when it cannot see everything), `test-plan`,
  `lenses`, `review-score` and the optional sealed `wording-judge`, `push-gate`,
  `replay-gate`, `threshold-route`, `noise-ledger`, `triage`, `cluster`, `reflect`,
  `shared-budget`, `render` (SARIF, JUnit, PR comment), `exit-codes`, `doctor` and
  `diff-range`.
- The kit is wired into `/pt`, `/mt`, `/bc`, `/bcp`, `/w-bbs`, `/w-review`, `/w-bg-review`,
  `/w-fix`, `/w-debug` and 14 more workflows, and into `danizee-claude-suite check`, which
  now runs the doctor preflight (`--profile kit|marathon|bbs|review`).
- **Optional SQLite index** (`kit db init|off|status|rebuild|prune|import-reports`): a
  per-user, rebuildable write-through index of the kit's JSON state, kept outside the project
  in `~/.claude/kit-db/`. The JSON files stay the only source of truth. Uses better-sqlite3
  from the suite package, else `node:sqlite` (Node 22.13+).
- **`/w-bbs` integration**: a power can land on any surface a user meets (UI, API, job,
  model, CLI, feature flag, library or workflow). The verdict records where each power lands
  and the hand-off adds a gated `integration` stream; a target counts as wired only when the
  surface uses the power and a reach test through that surface passes.
- CI uploads JUnit and SARIF test results as artifacts and prints failing tests at the end
  of the job log.

### Changed
- `/w-marathon` scopes the helper allowance per run and stream with a per-review claim
  budget; `/w-review` has a fail-closed replay gate. `npm test` and CI run the reach tests.
- Workflow shortcut copies are regenerated from the generator (`src/plugins/dot-shortcuts.js`),
  so `.claude/commands/.shortcuts/` equals its output.
- `/w-bbs` fetch clones source files only: commit and trees first, then just the blobs of
  code and prose files. Media, fonts, archives, binaries, minified bundles and lockfiles
  stay on the server, so a large repository fits the 20 MB egress cap (a 278 MB repository
  came down as 4.7 MB). HEAD is read through the hardened reader before anything is
  written; the egress row records `files_kept` and `files_skipped`.

## 4.4.0 — 2026-10-10 (unpublished)

### Added
- `init` and `update` set `subagentPromptCacheTtl: "1h"` in `.claude/settings.json`,
  so subagents keep a one-hour prompt cache like the main conversation. A value the
  project already set is kept.
- **`/w-bbs` and `/bbs`**: study another project's harness and decide, power by
  power, what to borrow, build or skip. Verbs for intake, fetch (GET-only with a
  host policy and egress log, hardened shallow clone), inventory, harness map
  (IDF-weighted matching against your own index), verdict (licence classes,
  sandbox gate, probes, decisions registry) and handoff (per-power finish lines,
  idea-only briefs, buy memos, and a bridge into a `/w-marathon` run). Installed
  by the new bbs plugin with an uninstall manifest and an e2e packaged check.
- **`/bc` compaction support without a marathon run**: `.claude/bc.json` names
  a project's status, kickoff, rules, memory and results files. New helper
  `.claude/helpers/bc/cli.js` (config, context, keeplist, resume, handoff,
  record), plus PreCompact and SessionStart(compact) hooks that stamp the status
  file and print the resume line. Both step aside for the marathon hooks during
  a run.
- **`danizee-claude-suite install-user`** ships `/bc`, `/bcp`,
  `/w-background-compound`, the bc helper and its hooks once into `~/.claude`;
  it refuses to replace a user's own `/bc` without `--force`.
- **`/w-marathon` finish-line scope**: a finish-line line can be scoped to the
  run, so it is judged only by the run-wide gate and reported as `run_scoped`
  per stream.

### Changed
- The shadowing check no longer flags the suite's own user-level `/bc` copy.
- `/w-background-compound` calls the bc helper for context, keep-list, resume
  and record.

## 4.3.0 — 2026-10-07 (unpublished)

### Added
- **`/w-marathon` and `/mt`**: finish-line runs that keep Claude working for
  days. One interview, then a kickoff the owner holds, a schema-checked
  `finish-line.json`, an owner checklist and rules. A zero-dependency helper
  (`.claude/helpers/marathon/`) with gate, budget, review, stream, routing,
  resume, keep-list and wake verbs that fail closed.
- **`/bcp`**: the owner's go to push and merge after a `/bc` handoff.
- Haiku-first model routing for scoped builds, escalating one tier on red tests.
- `fast-check` as a dev dependency for property tests.

### Changed
- **`/bc` redesign**: the lead commits the handoff first, the background
  write-up commits only its own paths and never pushes, and context is measured
  from the transcript to choose nothing, a `/compact` keep-list, or `/clear`
  plus a resume line.

## 4.2.0 — 2026-06-10 (unpublished)

### Added
- Per-step model policy in `/w-plan-tdd-swarm` and `/w-background-compound`,
  with an escalation ladder on detectable failure.
- Dynamic workflows (human-gated) and a Checkpoint 2.5 assessment.
- Property-based testing guidance in the tests gate.
- `/pt` and `/bc` aliases.

### Fixed
- Double-escaped backticks in the two touched templates; installed copies are
  now regenerated from the source template and sync-locked by a test.

## 4.1.0 and earlier

See the git history.
