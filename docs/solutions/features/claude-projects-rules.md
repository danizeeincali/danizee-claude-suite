# Claude projects rules - standing threads, /mt /pt /bc, pushing, side rounds

Closed 2026-11-30 · Branch `claude/project-thread-mhdqmy` · Code: `src/plugins/projects.js`, `src/templates/projects/`, `test/projects-plugin.test.js` · Guide: `docs/claude-projects.md`
Nothing pushed; the owner's go (`/bcp`) is needed.

## What was built

A `projects` plugin. `danizee-claude-suite init` writes two files into a project's `.claude/rules/`, which Claude Code reads at the start of every session, so every thread in a Claude project hears the same standing workflow.

| File | Whose | Behaviour |
|------|-------|-----------|
| `.claude/rules/claude-projects.md` | The suite's | Rewritten on every install (`init --force` refreshes it). Standing threads (deploy, build, bug list), `/mt` for big builds, `/pt` for small ones, `/bc` after building, push the work branch (merging waits on the owner), stacked-PR merge order, persona side rounds during a fix round, paste-ready `cd` commands, one ranked list of human steps. |
| `.claude/rules/project-threads.md` | The project's | Written once, never overwritten, left in place on uninstall. Every line starts as "Not set yet", which tells Claude to ask the coordinator before starting a thread. |

Also: `docs/claude-projects.md` (guide, the Ezi HQ example, a paste block for the Claude project's own instructions, because the coordinator may not have the repo checked out), wiring in `src/installer.js` (install, status, uninstall, plugin list) and `bin/cli.js` (status line), and tests in `test/projects-plugin.test.js`.

## Decisions

- **Rules files, not CLAUDE.md edits.** `.claude/rules/` is read every session and the suite can own one file there without touching the project's CLAUDE.md.
- **Two files with two owners.** Suite-owned text must stay current, so it is rewritten; project facts (thread names, deploy commands) must survive `--force`, so they live in a file written only if absent. `uninstall` removes only the suite file.
- **One deploy thread.** Auto mode lets deploys through only on the owner's own words, so every deploy runs through a Remote Control thread on the owner's computer, which acts only when the owner names the action there. Other threads merge and tell the coordinator.
- **The standing threads never resolve unless the owner says so**, because the owner keeps coming back to them.
- **Paste block duplicates the rules in short**, deliberately: the coordinator reads project instructions, not the repo.

## Lessons

- In a fresh container `npm test` fails about 10 files (fast-check, better-sqlite3 not found) until `npm ci` is run. Those failures are an empty `node_modules`, not real; run `npm ci` before judging a test run.
- Plugin lists live in more than one place in `installer.js` (install, status defaults, status read, uninstall, the plugin-name list). A new plugin missed in one shows up as a wrong status line, so the test installs, checks status and uninstalls through the installer, not just the plugin.
- A file written only if absent needs its own test for "second install keeps the owner's edits"; `--force` must not change that.

## Follow-ups

- Run `init --force` in the bos repository and fill in its `.claude/rules/project-threads.md` with the real threads (see the Ezi HQ example in the guide). Until then bos threads read "Not set yet" and ask the coordinator.
- Paste the block into the Claude project's instructions for Ezi HQ (owner step; the suite cannot do it).
- RC-D045 keeps the installer wiring honest; RC-D046 checks the bos file is filled in. If threads skim the rules, shorten them.
