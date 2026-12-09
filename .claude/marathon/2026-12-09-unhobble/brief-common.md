# Common brief — 2026-12-09-unhobble (read once)

## Why
The suite's commands are prompts that every build thread loads (Dani runs many marathons, /pt
builds and bug hunts a week for the Ezi HQ project). Anthropic's "Unhobbling agent harnesses"
(2026-12-08) measured that patterns written for older models now add cost with no quality gain on
current models (Opus 5.5, Fable 5.x):
- verification rituals ("double-check", "look it up again"): ~23% more cost, no gain
- a reviewer checking every step or tool call: ~89% more cost, no accuracy gain; check the finished
  work once instead
- mandatory delegation to a specialist sub-agent: ~55% more cost; one agent with skills often beats a
  fixed team; make sub-agents available, never required
- boosters (IMPORTANT, MUST, CRITICAL, "VIOLATION = restart", "be extra careful"): ~11% more cost
- reasoning scaffolds ("think step by step", brainstorm tags): unnecessary, may even get declined
- fixed step scripts for open-ended work: give the goal, the reasons and what done looks like
- undersized or hidden budgets make the model stop early: show the real limits
Goal: future builds cost less **without losing quality**.

## The deletion rule (from the claude-api prompt-audit guide)
For each instruction ask: could the model already know this?
- KEEP what only the author knows: the project's facts, the why behind a rule, the quality bar,
  script contracts (verbs, flags, exit codes and what each exit means), exact commands for fragile
  steps (git worktrees, scrub, push-gate, secrets), state-file locations, the owner's gates.
- CUT steering the model does unprompted (planning, thoroughness, "read carefully", "use the task
  list"), restated defaults, ritual checks of work that tests already check, all-caps pressure.
- Cruft is not length. Never cut a contract or a reason to save characters.

## Never cut or loosen (boundary rules — keep them, at normal volume)
- No push to main, no merge, without the owner's go (/bcp is the go). Work branches may be pushed.
- Deploys only from the deploy thread with the owner's own words.
- Secrets: keychain only, scrub, redact, push-gate, never in logs.
- Never weaken a test assertion. Never retry a waitingOnHuman line. Budget exit 2 = stop spawning.
- Approval gates the owner set (image generation yes/no, HIL gates before big spends, design
  confirmations) stay; you may shorten their wording.
- Safety/security reviewers and scans stay where they run.
Write these as plain sentences: "Never push to main without the owner's go." is fine; drop the
emoji alarms, "⚠️ VIOLATION", "MANDATORY - NEVER SKIP", "non-negotiable".

## Concrete changes wanted in every command you own
1. Remove the "⚠️ MANDATORY FIRST ACTION: Use TaskCreate NOW ... VIOLATION = restart workflow"
   blocks. If a task list helps the human follow a long run, one plain line ("For a long run, keep a
   task list so the owner can follow it") is enough. Also remove "(MANDATORY - NEVER SKIP)",
   "BLOCKING GATE" shouting where the gate is a test run (say what blocks and why in one line).
2. Sub-agents optional: replace "spawn N agents: architect, coder, tester, reviewer..." org charts
   with when a helper pays (independent parallel parts, a scoped build with failing tests ready, a
   fresh context for a big read) and say the lead may do small work itself. Keep model routing
   (`cli.js route`) for helpers that are spawned.
3. Review once on the finished work: one fresh reviewer per stream/build on the finished diff, a
   second round only when the first was over the tolerance. Drop reviewers on every step, verifiers
   on every claim, and "a separate reviewer checks every fix" (the fix's tests and the next review
   check it). Default tolerance passes_in_a_row = 1.
4. Drop verification rituals ("verify again", cross-method validation checklists that re-check what
   tests and git already show). Keep checks that run a test, a script gate, scrub or push-gate.
5. Replace fixed step choreography for open-ended work with goal + reasons + done criteria; keep
   ordered steps only where order matters (worktree before build, scrub before push, tests before
   close, the kit's state machines).
6. Show real limits in helper briefs: the token budget, and on timed runs the deadline and time left.
7. Remove "REQUIRED OUTPUT" boilerplate unless a script parses it.
8. Pi Brain / memory search at the start: keep as one optional line, not a checkpoint.

## UI kit blocks
The design/unslop kit blocks (design brief, direction, slop finish line, live link, snapshot,
fidelity, design tokens, redline passes, visual direction, image effects, image gate, slop audit,
story video, redesign checklist, UI triage) only apply to UI / landing page / animation streams but
load on every run. Move them, unchanged in substance, into a playbook file under
`src/lib/kit/playbooks/` (installed to `.claude/helpers/kit/playbooks/`; the kit plugin copies
every file under src/lib/kit). In the command leave one line at each place the playbook applies,
e.g. "UI, landing page or animation stream: read and follow the matching section of
`.claude/helpers/kit/playbooks/ui-<command>.md`." The image generation gate stays blocking and its
pointer must say so. Update tests that check the command for kit verbs so they follow the pointer
into the playbook (the reach still has to be proven: command points to playbook, playbook names the
verb), never just delete them.

## Mechanics
- Source of truth: `src/plugins/dot-shortcuts.js` (commands are template literals: escape backticks
  and `${` as the file already does). After editing, run `node scripts/sync-commands.js` to rewrite
  `.claude/commands/.shortcuts/*.md`, then `node scripts/prompt-size.js` to see sizes and rituals.
- Tests: `node --test test/<file>.test.js` for the ones you touch; `npm test` (~several minutes,
  run it in the background) before you finish. Tests that pin a ritual's wording get updated to pin
  the new contract; tests that pin a boundary rule or a script's behaviour stay as they are.
- Commit on your worktree branch as you go (small commits, clear messages, end each message with
  the two lines below). Never push.
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01LSfLzH9kGK2pz1n6N4nU7G
- Write `.claude/marathon/2026-12-09-unhobble/findings-<stream>.md` in your worktree: one row per
  change (file, pattern, why it's obsolete, confidence high/medium/low) and a "Kept on purpose" list
  (what you left and why). The lead builds the audit report from these.
- When done, reply with: commits, before/after `prompt-size.js` numbers for your commands, test
  results (counts, any failures with names), and anything you were unsure about.
