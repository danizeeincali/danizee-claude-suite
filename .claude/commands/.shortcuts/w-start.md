# /w-start

Cold-start a session by loading project context from plan docs, memories, and git.

## Usage
```
/w-start [plan-file]
```
Default: MASTER_PLAN.md

---

## What it does

Load what a fresh session needs, then give a short context summary and ask what to work on (continue existing work, start a new task, or review the context). The summary names the plan file read, the memories and `docs/solutions/` files that matter, the branch, uncommitted changes and recent commits.

## Memory Sources
- **Claude-Flow**: project/features/*, project/bugs/*, project/implementations/*, etc.
- **Compound Engineering**: docs/solutions/ markdown files
- **Git**: Recent commits and current branch state

## Example
```
/w-start
/w-start ROADMAP.md
/w-start docs/SPRINT_PLAN.md
```
