# Kickoff — 2026-12-09-unhobble

Source: Anthropic's "Unhobbling agent harnesses" (Lance Martin, 2026-12-08; summary in the Ezi HQ link
library) and the /claude-api prompt-audit + harness-audit guides. Owner's go: Dani, 2026-12-09 06:10Z
("Yes do all that"), on the plan "fix the suite now, then clean up Ezi, then the next round".
The interview was answered from that go and the coordinator's brief (a project thread cannot ask
question cards mid-run); every assumption is listed here.

## Done means
- Every build-path command (/mt, /mtt, /bh, /pt, /w-tdd-swarm, /w-swarm, /w-agent-*, /w-review,
  /w-bg-review, /w-fix, /w-debug, /w-hotfix, /bc, /w-compound) loads fewer tokens, with the before
  and after measured by `scripts/prompt-size.js` and written in the audit report.
- No booster ritual left in any installed command: zero "MANDATORY", "VIOLATION", "restart workflow"
  lines; no "double-check" rituals; no reasoning scaffolds.
- Sub-agents are optional, not required roles: briefs say when a helper pays (independent parallel
  work, fresh context, a scoped build with failing tests) and the lead may do the work itself.
- Review moves to the finished work: one fresh completion review per stream by default
  (passes_in_a_row 1); a second round only when the first was over the tolerance. No reviewer on
  every step or every claim.
- UI/landing-page kit blocks no longer load for non-UI runs (moved to a reference file read only
  when a stream is UI work).
- Real limits are shown to helpers (token budget, and elapsed time on timed runs).
- `npm test` green; tests that pinned rituals are updated, tests that pin boundaries are untouched.
- The audit report (docs/audits/2026-12-09-unhobble.md) lists findings with file, pattern, why and
  confidence, plus what was kept and why.

## You may decide on your own
- Wording, which ritual lines to drop, how to restructure a command into goal + reasons + done.
- Moving optional blocks into reference files the command reads on demand.
- Updating tests that assert a ritual's wording.
- Changing suite defaults (finish-line example, marathon.json passes_in_a_row) in line with the article.
- Dogfooding: this run itself uses one completion review per stream.

## Ask me before
- Removing or loosening any safety, secrets, approval, push/merge or deploy gate (none planned).
- Changing what a kit/marathon script computes (gates, budgets) beyond a default value.

## Never
- Push to main or merge; deploy anything; weaken a test that guards a boundary; delete a safety check.
- Pause or touch the Ezi HQ persona rounds.

## Budget
- Run token budget: 14,000,000
- Usage ceiling: 100% of the weekly allowance, checked before every fan-out
- Helper budget: 150,000 (max 200,000)

## Models
- Lead: the session model · builds: sonnet (opus for the two biggest prompts) · review: opus, once per stream on the finished diff
