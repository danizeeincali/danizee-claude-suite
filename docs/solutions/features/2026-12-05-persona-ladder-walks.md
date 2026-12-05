# Persona kit: ladders, butler-blind walks and report import (2026-12-05)

**PR:** danizee-claude-suite #32 · **Code:** `src/lib/persona/{project,plan,brief,report-shape,read,cli}.js` · **Test:** `test/persona-ladder.test.js`

## What and why
Ezi HQ's onboarding ladder (rungs 0 to 5, contract in ezi-design `@ezi/design/ladder`) is walked by persona testers
before there are real users. Two projects run those rounds (Ezi HQ and Utility BBS), so the walk method lives in the
suite's persona kit, product-agnostic: a project names its own ladder in `project.json`.

## Decisions
- Everything is optional and appears only when set: a plain round's walks carry exactly `id, persona, door, jobs,
  width` (a test holds the keys), and findings gain `ladder` only when a walk started on a rung or a report gave a
  ladder key. Old rounds and reports read the same.
- A door's `rung` must be a *place* on the ladder; a rung with `place: false` (a hand-off) is a move nobody starts on.
- Butler-blind walks carry one job: a second job in the brief would be the brief, not the product, moving them along.
- `would_leave: true` is churn whatever rung was reached; move values up 4, stay 3, down 2, churn 1 (Dani's order).
- `import` exists because Dot (ChatGPT's agent) has no MCP on its plan and files GitHub issues instead. It strips first,
  then refuses only what would put a wrong report in place (unplanned walk, unreadable block, another walk's id, an
  existing report without `--replace`); softer problems are listed, as `read` lists them.

## Lessons
- `stripFragments` keeps a secret path's name and drops what follows it; a test that expects the path gone is wrong.
- Adding a field to `DEFAULTS` changes `withDefaults`' shape; one literal test pins it, update it deliberately.
- The command doc has two copies (`src/plugins/dot-shortcuts.js` template and `.claude/commands/.shortcuts/`); edit
  both and check they are byte-equal.
