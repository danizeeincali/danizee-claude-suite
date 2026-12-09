# /w-ralph-init

Initialize Pure Ralph structure in the current project. Sets up the bash loop orchestrator and template files.

## What is Pure Ralph?

Pure Ralph is the bash loop approach to AI development:
- **Fresh context each iteration** - No context pollution
- **State through files** - IMPLEMENTATION_PLAN.md is the source of truth
- **External orchestration** - Bash loop controls iteration
- **Backpressure via tests** - Bad work gets rejected automatically

## Usage
```
/w-ralph-init
/w-ralph-init --customize
```

---

## What Gets Created

```
.claude/ralph/
├── loop.sh              # Bash orchestrator (run this!)
├── PROMPT_plan.md       # Planning mode prompt
├── PROMPT_build.md      # Building mode prompt
├── AGENTS.md            # Validation commands (customize this!)
└── IMPLEMENTATION_PLAN.md  # Task tracking (shared state)

specs/
└── .gitkeep             # Place spec files here
```

---

## Execution

Check whether `.claude/ralph/` already exists (`ls -la .claude/ralph/`). If it does, ask the user whether to overwrite all, keep the existing files, or merge (keep customizations); do not overwrite without an answer. Then create the directories (`mkdir -p .claude/ralph specs .claude/plans`) and copy the template files from the installation, or create defaults.

Customize AGENTS.md: detect the project type and set its validation commands (`--customize` lets the user edit them).

| Project Type | Detection | Commands |
|--------------|-----------|----------|
| Node.js | package.json | npm test, npm run build |
| Python | pyproject.toml/setup.py | pytest, mypy |
| Go | go.mod | go test, go build |
| Rust | Cargo.toml | cargo test, cargo build |

---

When done, print:
```
Pure Ralph initialized!

Structure created:
  .claude/ralph/loop.sh (executable)
  .claude/ralph/PROMPT_build.md
  .claude/ralph/PROMPT_plan.md
  .claude/ralph/AGENTS.md
  .claude/ralph/IMPLEMENTATION_PLAN.md
  specs/

To start a Ralph loop:
  1. Add tasks to .claude/ralph/IMPLEMENTATION_PLAN.md
  2. Run: ./.claude/ralph/loop.sh

Modes:
  ./.claude/ralph/loop.sh build    # Build mode (default)
  ./.claude/ralph/loop.sh plan     # Planning mode
  ./.claude/ralph/loop.sh build 50 # Max 50 iterations
```

---

## Example
```
/w-ralph-init
# Creates Pure Ralph structure

# Then start your loop:
./.claude/ralph/loop.sh
```
