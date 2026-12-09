# /w-ralph-this

Convert a task description into a Pure Ralph loop. Creates IMPLEMENTATION_PLAN.md and outputs the command to run.

## What is Pure Ralph?

Pure Ralph uses a bash loop for fresh context each iteration:
- Each iteration reads IMPLEMENTATION_PLAN.md
- Picks ONE task, completes it, marks done
- Commits changes, exits
- Bash loop restarts with fresh context

**Key difference from plugin-style:** Context doesn't accumulate. State passes through files only.

## Usage
```
/w-ralph-this [task description]
/w-ralph-this Build a REST API with CRUD endpoints and tests
/w-ralph-this .claude/plans/feature-spec.md
```

---

## Rules

- Output the bash command; never run the loop inside this session, because each iteration needs a fresh context.
- Break the task into atomic, one-iteration steps, each with a verification, and always write IMPLEMENTATION_PLAN.md.

---

## Execution

Read the task (inline text or a file path) and work out its parts.

---

Break it into atomic tasks (one per iteration) and write `.claude/ralph/IMPLEMENTATION_PLAN.md`:
```markdown
# Implementation Plan

## Status
- Total tasks: N
- Completed: 0
- In Progress: 0
- Remaining: N

## Tasks

### Phase 1: Foundation
- [ ] Task 1 description
  - Verify: [command or check]
- [ ] Task 2 description
  - Verify: [command or check]

### Phase 2: Core Implementation
- [ ] Task 3 description
...

## Discoveries

<!-- Learnings will be captured here during execution -->
```

---

Check that `AGENTS.md` has the right validation commands for the project; if they need updating, ask whether to auto-detect them, let the user edit them, or keep the current ones.

---

Output the run command:

```
╔════════════════════════════════════════════════════╗
║  Pure Ralph Ready!                                 ║
╠════════════════════════════════════════════════════╣
║  Plan: .claude/ralph/IMPLEMENTATION_PLAN.md        ║
║  Tasks: N tasks in M phases                        ║
╠════════════════════════════════════════════════════╣
║  To start the loop:                                ║
║                                                    ║
║    ./.claude/ralph/loop.sh                         ║
║                                                    ║
║  Options:                                          ║
║    ./.claude/ralph/loop.sh build 50   # Max 50    ║
║    ./.claude/ralph/loop.sh plan       # Plan mode ║
╚════════════════════════════════════════════════════╝
```

---

If the user asks to run it now, tell them:
```
Starting Pure Ralph loop...
This session will end. The bash loop will orchestrate fresh Claude instances.
Run this command in your terminal:

  ./.claude/ralph/loop.sh

Or for verbose output:
  ./.claude/ralph/loop.sh build 999 --verbose
```

The loop is run by the user, never from inside this session.

---

## Example
```
/w-ralph-this Build authentication with JWT tokens

# Creates plan with tasks like:
# - [ ] Create auth types in src/types/auth.ts
# - [ ] Implement JWT utilities in src/lib/jwt.ts
# - [ ] Add login endpoint
# - [ ] Add refresh endpoint
# - [ ] Add auth middleware
# - [ ] Write tests for auth flow

# Then user runs:
./.claude/ralph/loop.sh
```
