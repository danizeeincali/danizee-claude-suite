# /w-ralph-goals

Build a complete Pure Ralph setup from a rough idea through interactive interview.

## What This Does

1. **Interviews you** to understand the idea deeply
2. **Creates IMPLEMENTATION_PLAN.md** with atomic tasks
3. **Generates spec files** in specs/ directory
4. **Configures AGENTS.md** for your project
5. **Outputs the run command**

## Usage
```
/w-ralph-goals [rough idea]
/w-ralph-goals I want to build a CLI tool
/w-ralph-goals create a REST API with authentication
```

---

## Rules

- Ask one question at a time with AskUserQuestion, and skip a question the idea already answers.
- Generate atomic tasks: one task is one Ralph iteration.

---

## Interview Categories

**Acceptance Criteria**
- What does "done" look like?
- How will we verify each feature works?

**Architecture & Approach**
- What's the high-level design?
- What files/modules need to be created?
- What dependencies are needed?

**Verification**
- What test framework to use?
- What commands validate success?
- What's the build command?

**Scope & Safety**
- What's explicitly OUT of scope?
- Are there any risky operations to avoid?

---

## Execution

Start from the rough idea and confirm the requirements with the user before generating files.

---

Continue the interview on:
- Architecture approach
- Key components needed
- Testing strategy
- Dependencies

---

Generate `.claude/ralph/IMPLEMENTATION_PLAN.md` (one task per Ralph iteration):
```markdown
# Implementation Plan: [Name]

## Status
- Total tasks: N
- Completed: 0
- In Progress: 0
- Remaining: N

## Acceptance Criteria
[From interview]

## Tasks

### Phase 1: Setup
- [ ] Task 1
  - Verify: [command]
- [ ] Task 2
  - Verify: [command]

### Phase 2: Core
- [ ] Task 3
...

### Phase N: Polish
- [ ] Final task
  - Verify: All tests pass, build succeeds

## Discoveries

<!-- Will be populated during execution -->
```

---

Generate spec files in `specs/`:

For each major component/feature:
```markdown
# Spec: [Component Name]

## Purpose
[What this component does]

## Interface
[API/function signatures]

## Behavior
[Expected behavior, edge cases]

## Tests
[Test cases to implement]
```

---

Configure `.claude/ralph/AGENTS.md` for the project type with:
- Build command
- Test command
- Lint command
- Type check command (if applicable)

---

Output the run command:
```
╔════════════════════════════════════════════════════════════╗
║  Pure Ralph Setup Complete!                                 ║
╠════════════════════════════════════════════════════════════╣
║  Plan: .claude/ralph/IMPLEMENTATION_PLAN.md                 ║
║  Tasks: N tasks in M phases                                 ║
║  Specs: K spec files in specs/                              ║
╠════════════════════════════════════════════════════════════╣
║  To start the loop:                                         ║
║                                                             ║
║    ./.claude/ralph/loop.sh                                  ║
║                                                             ║
╚════════════════════════════════════════════════════════════╝
```

---

## Example
```
/w-ralph-goals I want to build a markdown-to-HTML converter CLI

# Interview extracts:
# - Should support GitHub-flavored markdown
# - CLI interface with --input and --output flags
# - Tests with Jest
# - TypeScript project

# Generates:
# - .claude/ralph/IMPLEMENTATION_PLAN.md (12 tasks)
# - specs/cli-interface.md
# - specs/markdown-parser.md
# - specs/html-output.md
# - Configured AGENTS.md
```
