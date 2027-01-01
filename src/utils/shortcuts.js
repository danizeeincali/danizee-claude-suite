/**
 * Workflow Shortcuts Generator for Danizee Claude Suite
 * Generates WORKFLOW-SHORTCUTS.md with all compound-knowledge workflows
 */

import fs from 'fs/promises';
import path from 'path';

/**
 * Generate the complete WORKFLOW-SHORTCUTS.md content
 */
export function generateWorkflowShortcuts() {
  return `# Workflow Shortcuts

Natural language workflows that **compound knowledge** - each task makes future tasks easier.

---

## How the workflows run

Each workflow states a goal, the reasons behind its few fixed orders (tests before the build, a confirmed cause before the fix, scrub before a commit), and what done looks like. Helper agents are available where they pay (independent parallel parts, a fresh context for a big read) and never required; a small job is done by the lead itself. A workflow asks you only where the next step needs your choice, runs the project's tests once on the finished work, and stores what it learned. Gates that need you (the Interview, the kickoff, a push or merge, a paid image) stop and ask.

Every fix names the rule or stored state it changes, with a test on that rule, never only the wording. A finding that comes back after a fix goes on the project's \`REPEATS.md\`, and its next fix must change a rule.

---

## How It Works

Every workflow follows this pattern:

\`\`\`
┌─────────────────────────────────────────────────┐
│  1. SEARCH FIRST                                │
│     → Check memory for similar past solutions   │
│     → Show relevant patterns if found           │
├─────────────────────────────────────────────────┤
│  2. EXECUTE                                     │
│     → Run the workflow                          │
│     → Pause at checkpoints for review           │
├─────────────────────────────────────────────────┤
│  3. COMPOUND                                    │
│     → Store solution pattern in memory          │
│     → Create/update solution doc                │
│     → Learn from outcome                        │
└─────────────────────────────────────────────────┘
\`\`\`

**At checkpoints**, say "continue" to proceed or give feedback to redirect.

**Result**: The 2nd time you solve a similar problem, it's faster because the workflow finds and applies your previous solution.

---

## Session Management

### Cold-Start Session

**Say:** "Start session with [plan-file]" or "Resume work on [task]"
**Slash:** \`/w-start [plan-file]\`

**What it does:** Boot up a session with full project context - perfect when \`--resume\` isn't available.

**Flow:**
1. **Project Scan** - Read \`CLAUDE.md\`, \`.claude/settings.json\`, tree structure
2. **Load Context** - If plan-file provided, load it into working memory
3. **Memory Sync** - Search memory for related past work
4. **Ready State** - Summary of context loaded, ready for commands

**When to use:**
- Starting fresh VS Code terminal
- Beginning work without \`--resume\` flag
- Switching contexts between different features/bugs
- After system restart or long break

**Example:**
\`\`\`
/w-start .claude/plans/oauth-implementation.md
/w-start
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Project Context
Read CLAUDE.md
Read .claude/settings.json
Bash("ls -la && git status && git log --oneline -5")

# Memory Sync
mcp__claude-flow__memory_search { pattern: "project/*" }
mcp__claude-flow__memory_search { pattern: "session/*" }

# Load Plan (if provided)
Read [plan-file]

# Ready
"Session initialized. Context loaded. Ready for commands."
\`\`\`
</details>

---

### End Session

**Say:** "End session" or "Wrap up work"
**Slash:** \`/w-end [category]\`

**What it does:** Gracefully end a work session - compound knowledge + commit changes.

**Flow:**
1. **Gather Work** - Summarize what was accomplished this session
2. **Compound** - Store patterns and solutions in memory
3. **Commit** - Create a commit with session summary
4. **Handoff** - Generate context for next \`/w-start\`

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| 0 | Summary | Work accomplished this session |
| 1 | Compound | Patterns to store |
| 2 | Commit | Commit message and changes |
| 3 | Handoff | Context saved for next session |

**Categories:** \`feature\`, \`bug\`, \`security\`, \`performance\`, \`architecture\`, \`docs\`, \`refactor\`

**Example:**
\`\`\`
/w-end feature
/w-end bug
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Gather
git diff --stat
git status

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "session/[timestamp]" }
/compound-engineering:workflows:compound

# Commit
git add -A
git commit -m "[category]: [summary]

🤖 Generated with Claude Code

Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>"

# Handoff
Write session summary to .claude/plans/last-session.md
\`\`\`
</details>

---

## Slash Commands (Quick Access)

Use the \`/w-\` prefix for quick workflow invocation:

| Command | Description |
|---------|-------------|
| \`/w-start [plan-file]\` | Cold-start session with project context |
| \`/w-end [category]\` | End session - compound and commit |
| \`/w-tdd-swarm [feature]\` | Full TDD + Swarm + Review combined (recommended) |
| \`/w-plan-tdd-swarm [idea]\` | Deep interview → refine idea → TDD Swarm |
| \`/w-marathon [finish line]\` | Days-long run with a finish line: status file, wake-up, hard ceiling (alias \`/mt\`) |
| \`/w-marathon-times <time> [work]\` | Timed marathon: works a backlog until a deadline (5h, 12pm PST), then wraps up (alias \`/mtt\`) |
| \`/w-bug-hunt <time> [scope]\` | Time-boxed bug hunt: parallel hunters, a verifier per claim, every bug proved by a failing test (alias \`/bh\`) |
| \`/w-chaos-loop <time> [focus]\` | Time-boxed chaos loop: invariants and telemetry first, faults on a throwaway copy, every break proved twice, fixed, reviewed and rerun (alias \`/chaos\`) |
| \`/w-hill-climb <time> <goal>\` | Hill climb a number: one change at a time, kept only when it beats the noise on a dev set and holds on a held-out set; stops on a deadline or a plateau (alias \`/hc\`) |
| \`/w-share-loop [focus]\` | Design a sharing loop with a count at each step (counts only, unknown is not zero, sharing always the user's choice) and name the weakest step (alias \`/share\`) |
| \`/w-recipient-walk [what is sent] [address]\` | Recipient walk: opens a shared link, invoice, invite or file as someone with no account on a phone, including expired, used, mistyped and forwarded links, on local or test copies only; reports where they get stuck or see private data (alias \`/rw\`) |
| \`/w-merge-order [PRs]\` | Merge order for many open pull requests: overlaps, conflicts, dependencies, the order that leaves the least to fix, tested in a throwaway clone; never merges (alias \`/mo\`) |
| \`/w-competitor-match <site> [focus]\` | Competitor match: reads an older competitor's public pages only where robots.txt and its terms allow, lists what it does in our words, compares with this project and ranks the gaps to build (alias \`/cm\`) |
| \`/w-prove-it <core and its proofs>\` | Prove-it build: one shared core, then items that each prove one limit with one measured pass number, one at a time; chaos, hill climb on numbers only, \`/bc\` after each stage (alias \`/prove\`) |
| \`/w-file-import <what>\` | Add file import to the app: preview with problems flagged, confirm, undo the whole import; proved against the kit's hard files (alias \`/import\`) |
| \`/w-bbs [source]\` | Absorb a power from an outside source: intake, fetch, inventory, map, verdict gate, hand-off to a marathon run (alias \`/bbs\`) |
| \`/w-persona-test [round or read <n>]\` | Persona testing: AI testers walk your product from a project file; plan, publish, read and decide a round (alias \`/ptest\`) |
| \`/w-links [links, find <words>, goals]\` | Link thread: reads pasted links (X posts and Articles, LinkedIn posts and articles, web articles) and files them in a link library to find later (alias \`/links\`) |
| \`/w-hotreload [setup, stop]\` | Swift hot reload for agents on a Mac: save a Swift file, see it in the running simulator in seconds, one JSON result per save, \`file:line\` errors when it fails (alias \`/hr\`) |
| \`/w-aeo [setup, readiness, run, report]\` | AEO: is this product the one AI tools name when a buyer asks? Checks the site for AI crawlers, scores answers against rivals, compares week over week with a noise floor and ranks fixes, from the repo's \`aeo/config.json\` (alias \`/aeo\`) |
| \`/w-automate [find, <template>, status]\` | Automations: turns work redone by hand into a scheduled task that starts often and backs off when quiet (\`cadence\`); ready prompts for a back-off loop, an overnight summary, test rounds and a suite rollout; nothing switches on without your yes (alias \`/auto\`) |
| \`/w-background-compound\` | Background write-up + handoff + prune line; commits, never pushes (alias \`/bc\`) |
| \`/bcp\` | Same as \`/bc\` with \`--push\`: commit, push and merge |
| \`/w-swarm [task]\` | Parallel agents for rapid implementation |
| \`/w-fix [bug]\` | Quick bug investigation and fix |
| \`/w-debug [issue]\` | Debug → diagnose → TDD-swarm fix |
| \`/w-hotfix [issue]\` | Critical production fix |
| \`/w-review [PR#]\` | Comprehensive multi-agent review |
| \`/w-security [target]\` | OWASP security audit |
| \`/w-perf [target]\` | Performance bottleneck analysis |
| \`/w-architect [system]\` | Architecture: three options, one recommended |
| \`/w-multi-repo [task]\` | Cross-repository coordination |
| \`/w-compound\` | Store current solution in memory |
| \`/w-search [query]\` | Search past solutions |
| \`/w-ralph-init\` | Initialize Pure Ralph structure |
| \`/w-ralph-this [task]\` | Convert task to IMPLEMENTATION_PLAN.md |
| \`/w-ralph-goals [idea]\` | Interview to build Ralph plan + specs |
| \`/w-ralph-pick [ID]\` | Execute a Ralph candidate |
| \`/w-ralph-batch [mode]\` | Generate overnight bash scripts |

**Example:**
\`\`\`
/w-tdd-swarm OAuth2 authentication with Google
/w-swarm REST API with CRUD endpoints
/w-fix users getting logged out after password reset
\`\`\`

---

## Development Workflows

### Full Cycle Development

**Say:** "Run the full cycle workflow on [feature]"

**What it does:** Plans → implements in isolated worktree → comprehensive review → PR ready.

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| 0 | Search | Similar past solutions found |
| 1 | Planning | Proposed approach and files |
| 2 | Implementation | Code changes before PR |
| 3 | Review | Findings before merge |
| 4 | Compound | Solution summary to store |

**Compounds:**
\`\`\`
Memory: project/features/[feature-name]
Doc: docs/solutions/features/[feature-name].md
Pattern: implementation approach + key decisions
\`\`\`

**Example:**
\`\`\`
User: Run the full cycle workflow on adding OAuth2 authentication with Google
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "auth/*" }

# Execute
/compound-engineering:workflows:plan
npx claude-flow@v3alpha swarm init --topology hierarchical
/compound-engineering:workflows:work
/compound-engineering:workflows:review

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/features/oauth2-google" }
/compound-engineering:workflows:compound
mcp__claude-flow__neural_patterns { action: "learn" }
\`\`\`
</details>

---

### Swarm Build

**Say:** "Use swarm to build [task]"
**Slash:** \`/w-swarm [task]\`

**What it does:** Spawns parallel agents (coder, tester, reviewer) for rapid implementation.

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| 0 | Search | Related implementation patterns |
| 1 | Agent spawn | Agent assignments and strategy |
| 2 | Execution | Completed work before integration |
| 3 | Compound | Implementation pattern to store |

**Compounds:**
\`\`\`
Memory: project/implementations/[task-name]
Doc: docs/solutions/implementations/[task-name].md
Pattern: agent configuration + coordination approach
\`\`\`

**Example:**
\`\`\`
User: Use swarm to build a REST API for user management with CRUD and tests
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "implementations/*api*" }

# Execute
npx claude-flow@v3alpha swarm init --topology hierarchical
Task("coder", "Implement endpoints...", "coder") x3
Task("tester", "Create tests...", "tester") x2
Task("reviewer", "Review code...", "reviewer")

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/implementations/user-api" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### TDD Development

**Say:** "TDD workflow for [feature]"

**What it does:** SPARC methodology: Spec → Tests first → Implementation → Refinement.

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| 0 | Search | Similar test patterns |
| 1 | Specification | Requirements and acceptance criteria |
| 2 | Test creation | Test cases before implementation |
| 3 | Implementation | Code that makes tests pass |
| 4 | Compound | Test patterns to store |

**Compounds:**
\`\`\`
Memory: project/tdd/[feature-name]
Doc: docs/solutions/tdd/[feature-name].md
Pattern: test structure + implementation approach
\`\`\`

**Example:**
\`\`\`
User: TDD workflow for shopping cart with add, remove, and checkout
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "tdd/*cart*" }

# Execute
npx claude-flow@v3alpha sparc tdd "[feature]"

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/tdd/shopping-cart" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Full TDD Swarm

**Say:** "Full TDD Swarm on [feature]"
**Slash:** \`/w-tdd-swarm [feature]\`

**What it does:** Combines planning (Full Cycle) + test-first (TDD) + parallel build (Swarm) + comprehensive review.

**Philosophy:** Plan like Full Cycle, test like TDD, build like Swarm.

**⚠️ Enforcement:**
- MANDATORY: Use TodoWrite first with all 7 phases
- BLOCKING: Build phase is BLOCKED until all tests exist and FAIL
- NEVER skip compound phase at the end

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| ⛔ 0 | Search | Past solutions, TDD patterns, implementations |
| ⛔ 1 | Plan | Architecture, files, approach |
| ⛔ 2 | Spec | Acceptance criteria, test cases |
| ⛔ 3 | Tests | Test files (must fail - no implementation yet) |
| ⛔ 4 | Build | Implementation (tests must pass) |
| ⛔ 5 | Review | Security, performance, patterns, architecture |
| ⛔ 6 | Compound | Complete solution summary |

**Strict TDD Rule:** Build phase is BLOCKED until all tests are written and failing.

**Compounds:**
\`\`\`
Memory: project/full-tdd-swarm/[feature-name]
Doc: docs/solutions/full-tdd-swarm/[feature-name].md
Pattern: plan + test structure + implementation + review findings
\`\`\`

**Example:**
\`\`\`
User: Full TDD Swarm on user authentication with JWT tokens
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# 0. SEARCH (unified)
mcp__claude-flow__memory_search { pattern: "features/*[feature]*" }
mcp__claude-flow__memory_search { pattern: "tdd/*[feature]*" }
mcp__claude-flow__memory_search { pattern: "implementations/*[feature]*" }

# 1. PLAN
/compound-engineering:workflows:plan [feature]

# 2. SPEC
npx claude-flow@v3alpha sparc run spec-pseudocode "[feature]"

# 3. TEST-FIRST (strict: ALL tests before ANY implementation)
npx claude-flow@v3alpha swarm init --topology hierarchical
Task("tester", "Write unit tests for [component-1]", "tester")
Task("tester", "Write unit tests for [component-2]", "tester")
Task("tester", "Write integration tests", "tester")
# GATE: npm run test → ALL MUST FAIL (no implementation yet)

# 4. SWARM BUILD
Task("coder", "Implement [component-1] to pass tests", "coder")
Task("coder", "Implement [component-2] to pass tests", "coder")
Task("coder", "Implement integration layer", "coder")
# VERIFY: npm run test → ALL MUST PASS

# 5. FULL REVIEW
/compound-engineering:workflows:review
Task("security-sentinel", "Security scan", "reviewer")
Task("performance-oracle", "Performance analysis", "reviewer")
Task("architecture-strategist", "Architecture review", "reviewer")
Task("pattern-recognition-specialist", "Pattern analysis", "reviewer")
Task("code-simplicity-reviewer", "Simplicity check", "reviewer")

# 6. COMPOUND
mcp__claude-flow__memory_usage { action: "store", key: "project/full-tdd-swarm/[feature]" }
/compound-engineering:workflows:compound
mcp__claude-flow__neural_patterns { action: "learn" }
\`\`\`
</details>

---

### Idea → TDD Swarm

**Say:** "I have an idea for [rough concept]" or "Help me build [half-baked idea]"
**Slash:** \`/w-plan-tdd-swarm [idea]\`

**What it does:** Deep interview to refine a half-baked idea, then flows into Full TDD Swarm.

**Philosophy:** Ideas need refinement before implementation. This workflow uses structured interviewing to transform vague concepts into clear specs, then executes them with TDD Swarm rigor.

**⚠️ Enforcement:**
- MANDATORY: Use TodoWrite first with all 12 phases
- NEVER skip interview phase - ideas MUST be refined
- BLOCKING: Build is BLOCKED until tests exist and FAIL
- NEVER skip compound phase at the end

**Phase 1: Deep Interview**
- Clarify the core value and purpose
- Define success criteria (how do we know it works?)
- Identify edge cases and constraints
- Explore integration points
- Establish measurable acceptance criteria

**Phase 2: Full TDD Swarm**
- Plan → Tests → Build → Review → Compound

**Interview Questions:**
\`\`\`
• What problem does this solve? Who benefits?
• What does "done" look like? Be specific.
• What are the must-have vs nice-to-have features?
• What are the constraints? (time, tech, security)
• What could go wrong? Edge cases?
• How will we test this works correctly?
• Does this integrate with existing code?
\`\`\`

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| ⛔ 0 | Idea captured | Initial rough concept |
| ⛔ 1 | Interview | Clarified requirements |
| ⛔ 2 | Spec | Refined, actionable specification |
| ⛔ 3 | Plan | Architecture based on refined spec |
| ⛔ 4 | Tests | Test cases (must fail) |
| ⛔ 5 | Build | Implementation (tests pass) |
| ⛔ 6 | Review | Full review |
| ⛔ 7 | Compound | Complete pattern to store |

**Compounds:**
\`\`\`
Memory: project/ideas/[idea-name]
Doc: docs/solutions/ideas/[idea-name].md
Pattern: interview answers + refined spec + implementation
\`\`\`

**Example:**
\`\`\`
User: /w-plan-tdd-swarm I want some kind of caching layer for the API
Claude: Let me interview you to refine this idea...
  - What problem does caching solve here? Slow responses? Rate limits?
  - What data needs caching? All endpoints or specific ones?
  - What's the TTL? Should users be able to invalidate?
  ...
Claude: [Checkpoint 2] Here's the refined spec:
  - Redis cache for /api/products with 5min TTL
  - Cache-Control headers for browser caching
  - Admin endpoint to invalidate cache
User: continue
Claude: [Proceeds to Full TDD Swarm...]
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Phase 1: Deep Interview
AskUserQuestion("What problem does this solve?", options)
AskUserQuestion("What does done look like?", options)
AskUserQuestion("Must-haves vs nice-to-haves?", options)
AskUserQuestion("Constraints?", options)
AskUserQuestion("Edge cases?", options)
AskUserQuestion("How to test?", options)

# Generate refined spec
Write refined spec to .claude/plans/[idea]-spec.md

# Phase 2: Full TDD Swarm
/w-tdd-swarm [refined-spec]

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/ideas/[idea]" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Marathon — a run with a finish line

**Say:** "Keep building this until it's done" or "Run this for days"
**Slash:** \`/w-marathon [finish line]\` · \`/mt\` · \`/w-marathon --resume\` · \`/w-marathon --status\`

**What it does:** One interview, then a loop that keeps going until a measurable finish line is met — with state in files, a wake-up timer, a bar it can't argue with, and a hard ceiling on cost.

**Philosophy:** A task ends when it's done; a finish line keeps producing next steps until the whole thing is true. Anything Claude can forget, lose or talk itself out of lives in a file, a test or a rule it reads every time — never only in chat.

**The eight habits it encodes:**
1. Finish line, not a task (\`finish-line.json\`: one typed line per check, owner build|human)
2. Interview once, then "Nothing, go." — the last question until something waits on you
3. Defaults decided up front (kickoff: done means / may decide alone / ask me before / never)
4. A bar it can't argue with (tolerance per severity + passes in a row; you own the numbers)
5. State outside the chat (\`.claude/marathon/<run-id>/status.md\`, rendered by a script)
6. A wake-up timer (in-session cron + a printed launchd/crontab fallback)
7. One git worktree per stream
8. Human jobs on a checklist Claude reads and never retries

**Scripts decide, the model acts:** \`node .claude/helpers/marathon/cli.js <verb>\` — \`init\`, \`status\`, \`gate --stream\`, \`budget\` (any non-zero exit = do not spawn), \`record\` (run, review, finding, finding-fixed, helper, helper-done, measure, escape), \`stream\`, \`route\`, \`model-stats\`, \`seen-twice\`, \`promote\`, \`review-brief\`, \`review-writeup\`, \`resume\`, \`keeplist\`, \`context\`, \`wake\`, \`page\`, \`finish\`. Everything fails closed: an unreadable finish line, a review without counts, an empty measurement — none of them is a pass.

**Rules:**
- Never spawn a helper after \`cli.js budget\` exits non-zero (2 = ceiling/budget, 1 = broken state)
- Never weaken an assertion; the stream's one completion review looks for loosened tests
- Never retry a \`waitingOnHuman\` line
- Never push or merge without the owner's go (\`/bcp\`)

**Example:**
\`\`\`
/w-marathon Ship /bbs in the suite. One clean review per stream, six green e2e runs, under 10M tokens.
\`\`\`

---

### Timed marathon — a run that stops on the clock

**Say:** "Work on this until 12pm PST" or "Spend five hours on this backlog"
**Slash:** \`/w-marathon-times <time> [work]\` · \`/mtt\` · \`/w-marathon-times --resume\` · \`/w-marathon-times --status\`

**What it does:** The marathon machinery (state in files, a worktree per stream, wake-up, budget ceiling, fresh reviewers) with a deadline as the stop condition instead of a review bar. A stream is done when its last unit run is green, it has had one review and no high finding is open. The last 10% of the run (10 to 60 minutes) is the wrap-up: nothing new starts, the step in hand finishes, \`wrap-up.md\` is written from the scripts' output, then \`/bc\` and \`cli.js finish\`.

**Time:** a duration counted from "Nothing, go." (\`5h\`, \`90m\`, \`1h30m\`) or a clock time with a zone (\`12pm PST\`, \`tomorrow 9am ET\`, \`17:30 Europe/London\`), read by \`cli.js deadline parse|set\`; \`cli.js deadline\` exits 2 at the wrap-up point.

**Example:**
\`\`\`
/mtt 5h Clear the API backlog: pagination on /orders, webhook retries, then the CSV export bug
\`\`\`

---

### Bug hunt — time-boxed

**Say:** "Hunt for bugs in src/api for five hours" or "Bug hunt until noon Pacific"
**Slash:** \`/w-bug-hunt <time> [scope]\` · \`/bh\` · \`--report-only\` · \`--resume\` · \`--status\`

**What it does:** A timed run whose streams are hunt areas. Each round is a Workflow: read-only hunters fan out over the area, one per angle (correctness, input validation, error handling, state and concurrency, security, performance), and every claim goes to a separate verifier. A bug counts only when a test fails on the current code twice the same way (the replay gate decides); anything else is a lead. Proved bugs are fixed while time allows (\`/w-fix\` pattern, \`/w-debug\` for unclear root causes), each area gets one fresh review, and the run ends with \`bug-hunt-report.md\`.

**Example:**
\`\`\`
/bh 12pm PST checkout flow
\`\`\`

---

### Chaos loop — time-boxed

**Say:** "Break the sync server on purpose until 11am PT and fix what falls over" or "Run a chaos loop for five hours"
**Slash:** \`/w-chaos-loop <time> [focus]\` · \`/chaos\` · \`--report-only\` · \`--resume\` · \`--status\`

**What it does:** A timed run whose streams are fault scenarios (kill a process mid-operation, stall the database, a load spike at ten times real traffic, a restart mid-spike, a hot record, mass reconnects). It first writes the invariants (what must always hold, each with a check) and the ask-first list to \`CHAOS.md\`, and adds telemetry wherever a break would not say which invariant failed and why. Faults run only against a throwaway copy. A break counts when the harness fails twice the same way; easy-to-undo fixes are made behind a flag, a separate reviewer checks each one, and the same harness must pass twice. Hard-to-undo fixes (schema, storage layout, data deletion) stop at a menu with a recommendation for the owner. Harnesses stay under \`chaos/\` as regressions, and the run ends with \`chaos-report.md\`.

**Example:**
\`\`\`
/chaos 11am PT checkout under load
\`\`\`

---

### Competitor match — build what an older rival does, in our own way

**Say:** "What does Ledgerly do that we don't?" or "Match an old competitor's features"
**Slash:** \`/w-competitor-match <site> [focus]\` · \`/cm\` · \`--report\`

**What it does:** Fetches the competitor's robots.txt and terms page first; the kit's \`competitor gate\` says which public pages may be read (RFC 9309 robots rules, and any terms sentence banning bots, scraping or automated access stops the run). It reads only those pages, lists each feature in our own words with the page it came from, marks what this project already has, and \`competitor gaps\` ranks the rest by importance ÷ effort into \`gaps.md\`. \`competitor copy-check\` fails on any eight-word run copied from their pages. Function only: never their text, brand or code. Nothing is built; the list goes to \`/pt\` or \`/mt\`.

**Example:**
\`\`\`
/cm ledgerly.example invoicing and expenses
\`\`\`

---

### Hill climb — make one number better, safely

**Say:** "Hill climb the test suite time for two hours" or "Optimize the eval pass rate until 11am PT"
**Slash:** \`/w-hill-climb <time> <goal>\` · \`/hc\` · \`--resume\` · \`--status\`

**What it does:** A timed run with one stream, the climb. It takes a baseline on a dev set and a held-out set, then tries one change at a time: each is measured 3 to 8 times on dev and kept only when its mean beats the best by more than the noise (2 standard errors, or a minimum gain), then checked on the held-out set, which can veto it but never picks ideas. Losing changes are reset. It stops on the deadline, a target, six misses in a row, 40 tries or three held-out vetoes, and ends with a fresh review and \`hill-climb-report.md\` (every try's sample sizes, means and ranges). The arithmetic is the kit's \`hill-climb\` verb. Stricter than \`/w-autoresearch\`, which keeps any single-run win and never stops.

**Example:**
\`\`\`
/hc 2h make the test suite faster (seconds, lower is better)
\`\`\`

---

### Recipient walk — what the person on the other end sees

**Say:** "Walk our invoice link as the client who gets it" or "Check what someone sees when they open an expired invite"
**Slash:** \`/w-recipient-walk [what is sent] [address]\` · \`/rw\` · \`--states expired,used\`

**What it does:** Finds everything the product sends outside itself (share links, invoices, invites, files), makes one link per state on a local or test copy with made-up people (fresh, expired, revoked, used, mistyped, forwarded, opened while signed in as someone else) and walks each in a fresh phone browser with no account. On every screen it asks the recipient's questions (who sent this, what is it, what do they want, is it safe) and notes the first place they cannot answer one. The kit's \`recipient-walk\` verb plans the walks, refuses any address that is not local or test, scans each page for other people's data, secrets and raw errors, and checks every walk has a verdict with evidence. It never messages a real person, and ends with \`recipient-walk/report.md\`.
### Prove-it build — a shared core, proved by many different uses

**Say:** "Build the engine and prove it with 14 very different games" or "Build the chart library and prove it with six charts"
**Slash:** \`/w-prove-it <core and its proofs>\` · \`/prove\` · \`--resume\` · \`--status\`

**What it does:** The order of work from My Mini Avatar's "Build engine and prove 14 games", as one command on \`/w-marathon\`. The kickoff opens with outcome, benefit, feature and implementation, and writes every item's real-use expectation before code. Each item names one limit of the core and one pass number a script measures (never a feeling). Stage 1 builds the core and the first proofs, reviewed until the gate is met, then \`/w-chaos-loop\` on a throwaway copy. Stage 2 builds the other items one at a time: measured, walked by simulated players, reviewed, and closed as kept, fixed, dropped or marked for the main app, with a lesson; a core fix reopens every earlier item for a retest. Stage 3 runs \`/w-hill-climb\` on machine-measured numbers only, \`/w-chaos-loop\` across everything, and the owner's try on the real thing, reported as counts. \`/bc\` after each stage. The kit's \`prove\` verb keeps the counts.

**Example:**
\`\`\`
/prove a chart library, proved by bar, line, map and shared-link charts
\`\`\`

---

### Beg, borrow, steal — absorb a power from an outside source

**Say:** "Look at this repo and see what we should take from it" or "Absorb a power from [source]"
**Slash:** \`/w-bbs <source>\` · \`/bbs\` · \`/w-bbs --resume <run-id>\` · \`/w-bbs --status\`

**What it does:** Takes one source — a git repository URL, a web page URL, a local path or pasted text — and runs six phases: intake (identity, registry check), fetch (GET only, egress line printed), inventory (helpers return JSON only, at most 12 powers), harness map (what we already have, per power), verdict gate (one table, one approval), hand-off (approved powers become streams of a \`/w-marathon\` run).

**The four verdicts, in order of preference:** \`rebuild\` (always legal, preferred) · \`use\` (permissive licence, sandbox present and a clean probe) · \`buy\` (memo only) · \`skip\` (always legal).

**Scripts decide, the model acts:** \`node .claude/helpers/bbs/cli.js <verb>\` — \`cli.js intake\`, \`fetch\`, \`inventory\`, \`map\`, \`verdict\`, \`handoff\`, \`status\`, \`report\`. Identities, licence classes, legal verdicts and counts are never computed in chat.

**Enforcement:**
- NEVER execute fetched code; foreign source is read, never run, and \`fetched/\` is never committed
- GET only, to the hosts the owner named; private hosts and private redirects are refused; never crawl
- JSON only from helpers; a prose answer is rejected
- Exactly one approval: the verdict question. Exit 2 means refused — stop and report
- Safety first, our rules always win; the lead stays on the session model, inventory and map helpers run on haiku, probes on sonnet
- The command ends with the \`/w-marathon --resume <run-id>\` line; the build starts only when you run it

**Example:**
\`\`\`
/w-bbs https://github.com/openqodex/openqodex
\`\`\`

---

## Bug Fix Workflows

### Quick Fix

**Say:** "Quick fix for [bug description]"
**Slash:** \`/w-fix [bug]\`

**What it does:** Fast investigation → targeted fix → verification.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/bugs/[bug-category]
Doc: docs/solutions/bugs/[bug-name].md
Pattern: root cause + fix approach
\`\`\`

**Example:**
\`\`\`
User: Quick fix for users getting logged out after password reset
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "bugs/*auth*" }

# Execute
# Search codebase, analyze, apply minimal fix, run tests

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/bugs/auth-logout-reset" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Deep Debug → TDD Swarm

**Say:** "Debug workflow for [issue]"
**Slash:** \`/w-debug [issue]\`

**What it does:** Thorough investigation → diagnose root cause → TDD-swarm fix with regression tests.

**Fixed orders:** the root cause is confirmed before the fix, and the regression tests are seen failing before the fix is built.

**Phase 1: Debug Investigation**
- Search → Analyze → Investigate → Diagnose root cause

**Phase 2: TDD-Swarm Fix**
- Plan fix → Write regression tests (must fail) → Build fix → Review

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/debugging/[issue-category]
Doc: docs/solutions/debugging/[issue-name].md
Pattern: root cause + regression tests + fix approach
\`\`\`

**Example:**
\`\`\`
User: Debug workflow for intermittent API timeouts in production
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Phase 1: Debug Investigation
mcp__claude-flow__memory_search { pattern: "debugging/*timeout*" }
npx claude-flow@v3alpha sparc debugger "[issue]"
# Read the code and recent git history; root cause confirmed

# Phase 2: TDD-Swarm Fix
/compound-engineering:workflows:plan
# Regression tests written and seen failing (the bug still exists)
# Build the fix; run the tests once on the finished change
/compound-engineering:workflows:review

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/debugging/api-timeouts" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Critical Hotfix

**Say:** "Critical hotfix for [issue]"
**Slash:** \`/w-hotfix [issue]\`

**What it does:** Isolated branch → minimal fix → security-focused review → expedited PR.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/incidents/[incident-type]
Doc: docs/solutions/incidents/[incident-name].md
Pattern: incident response + prevention measures
\`\`\`

**Example:**
\`\`\`
User: Critical hotfix for SQL injection vulnerability in search endpoint
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "incidents/*sql*" }

# Execute
git worktree add ../hotfix-branch hotfix/[issue]
npx claude-flow@v3alpha swarm init --topology star
Task("security-sentinel", "Security review...", "reviewer")

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/incidents/sql-injection-search" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

## Review Workflows

### Full Review

**Say:** "Full review of PR [number]"
**Slash:** \`/w-review [PR#]\`

**What it does:** One strong review pass over code quality, security, performance and architecture; specialist helpers only where a part needs a fresh context or a security angle.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/reviews/[pr-topic]
Doc: docs/solutions/reviews/[pr-number].md
Pattern: key findings + recommendations applied
\`\`\`

**Example:**
\`\`\`
User: Full review of PR 47
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "reviews/*" }

# Execute
/compound-engineering:workflows:review PR#47
# One review pass over the whole change plus the security scan;
# a specialist helper only where a part needs a fresh context

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/reviews/pr-47-auth" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Security Audit

**Say:** "Security audit on [target]"
**Slash:** \`/w-security [target]\`

**What it does:** OWASP top 10, auth/authz, data exposure analysis.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/security/[target-area]
Doc: docs/solutions/security/[audit-name].md
Pattern: vulnerabilities found + remediation applied
\`\`\`

**Example:**
\`\`\`
User: Security audit on the authentication module
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "security/*auth*" }

# Execute
Task("security-sentinel", "Full security scan...", "reviewer")
# Checks: SQL injection, XSS, CSRF, auth bypass, secrets, input validation

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/security/auth-module" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Performance Audit

**Say:** "Performance audit on [target]"
**Slash:** \`/w-perf [target]\`

**What it does:** Bottlenecks, N+1 queries, memory issues, optimization opportunities.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/performance/[target-area]
Doc: docs/solutions/performance/[audit-name].md
Pattern: bottlenecks found + optimizations applied
\`\`\`

**Example:**
\`\`\`
User: Performance audit on the dashboard loading
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "performance/*dashboard*" }

# Execute
Task("performance-oracle", "Profile and analyze...", "analyst")
npx claude-flow@v3alpha analysis bottleneck-detect

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/performance/dashboard" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

## Architecture Workflows

### Architecture

**Say:** "Architecture options for [system]"
**Slash:** \`/w-architect [system]\`

**What it does:** Explores at least three design options for a complex change and recommends one.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/architecture/[system-name]
Doc: docs/solutions/architecture/[system-name]-adr.md
Pattern: decision rationale + trade-offs considered
\`\`\`

**Example:**
\`\`\`
User: Architecture options for microservices migration
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "architecture/*microservices*" }

# Execute
# Three or more design options, trade-offs, one recommendation (an ADR)

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/architecture/microservices" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

### Multi-Repository

**Say:** "Multi-repo workflow for [task]"
**Slash:** \`/w-multi-repo [task]\`

**What it does:** Coordinates changes across repos with dependency awareness.

**Where it stops:** it works through to the end on its own and asks you only where it needs a choice.

**Compounds:**
\`\`\`
Memory: project/multi-repo/[task-name]
Doc: docs/solutions/multi-repo/[task-name].md
Pattern: coordination approach + dependency handling
\`\`\`

**Example:**
\`\`\`
User: Multi-repo workflow for updating shared auth library across all repos
\`\`\`

<details>
<summary>Under the hood</summary>

\`\`\`bash
# Search
mcp__claude-flow__memory_search { pattern: "multi-repo/*" }

# Execute
npx claude-flow@v3alpha swarm init --topology mesh
Task("multi-repo-swarm", "Coordinate changes...", "coordinator")
npx claude-flow@v3alpha github multi-repo --repos "frontend,backend,mobile"

# Compound
mcp__claude-flow__memory_usage { action: "store", key: "project/multi-repo/auth-library-update" }
/compound-engineering:workflows:compound
\`\`\`
</details>

---

## Utility Workflows

### Compound This

**Say:** "Compound this solution" or "Document what we just solved"
**Slash:** \`/w-compound [category]\`

**What it does:** Captures current context as reusable knowledge (ad-hoc).

**Example:**
\`\`\`
User: Compound this solution
Claude: What category? (feature/bug/security/performance/architecture)
User: bug
Claude: Stored as project/bugs/[auto-named] + created docs/solutions/bugs/[name].md
\`\`\`

---

### Background Compound (/bc) and Background Compound Push (/bcp)

**Say:** "Compound this in the background"
**Slash:** \`/w-background-compound [category] [--push]\` · \`/bc\` · \`/bcp\`

**What it does:** A background agent (sonnet) writes the lessons up; the lead writes the handoff (status rows, standing rules, memory), measures the context from the transcript and hands you the right line: nothing under 50%, a ready-to-run \`/compact\` with a generated keep-list between 50% and 80%, \`/clear\` plus the resume line above 80%. Only you can run that line — Claude cannot compact itself.

**\`/bc\` commits and never pushes. \`/bcp\` is the owner's go: it also pushes and merges.**

Two suite hooks make automatic compaction behave the same way: \`PreCompact\` stamps the status file and records the compaction, \`SessionStart(compact)\` prints the resume line and the active stream's row.

**Configure per project, install once:** a project names its status, kickoff and rules files in \`.claude/bc.json\`; \`npx github:danizeeincali/danizee-claude-suite install-user\` puts one \`/bc\` and its hooks in \`~/.claude\` for every project.

---

### Search Solutions

**Say:** "Search for solutions to [problem]" or "What patterns exist for [category]?"
**Slash:** \`/w-search [query]\`

**What it does:** Searches memory and solution docs for relevant past work.

**Example:**
\`\`\`
User: Search for solutions to authentication issues
Claude: Found 3 matches:
  - project/bugs/auth-logout-reset (Dec 2024)
  - project/features/oauth2-google (Nov 2024)
  - project/security/auth-module (Oct 2024)
\`\`\`

---

## Pure Ralph (Bash Loop Approach)

Pure Ralph uses external bash orchestration for **fresh context each iteration**.

### Key Principle

Each iteration starts FRESH - no context pollution. State passes through \`IMPLEMENTATION_PLAN.md\` only.

\`\`\`
┌────────────────────────────────────────────────────────────┐
│ while [ tasks_remaining ]; do                               │
│   cat PROMPT.md AGENTS.md IMPLEMENTATION_PLAN.md | claude   │
│                          ↓                                  │
│   Fresh Claude reads plan → picks ONE task → executes       │
│   → validates → marks done → commits → exits                │
│                          ↓                                  │
│   IMPLEMENTATION_PLAN.md updated (state preserved!)         │
│ done                                                        │
└────────────────────────────────────────────────────────────┘
\`\`\`

### Project Structure

\`\`\`
.claude/ralph/
├── loop.sh              # Bash orchestrator (run this!)
├── PROMPT_build.md      # Build mode prompt
├── PROMPT_plan.md       # Planning mode prompt
├── AGENTS.md            # Validation commands (customize!)
└── IMPLEMENTATION_PLAN.md  # Task tracking (shared state)

specs/
└── *.md                 # Specification files
\`\`\`

### Differences from Plugin-Style

| Aspect | Plugin-Style | Pure Ralph (Bash Loop) |
|--------|--------------|------------------------|
| Context | Accumulates | Fresh each iteration |
| Orchestration | Internal hooks | External bash loop |
| State | In-memory | File-based (IMPLEMENTATION_PLAN.md) |
| Task scope | Multiple per session | ONE per iteration |
| Completion | String matching | Plan file + git commit |

### Quick Start

\`\`\`bash
# 1. Initialize Ralph structure
/w-ralph-init

# 2. Create implementation plan from a task
/w-ralph-this "Build authentication with JWT tokens"

# 3. Run the loop (in your terminal, not Claude)
./.claude/ralph/loop.sh

# Options:
./.claude/ralph/loop.sh build 50   # Max 50 iterations
./.claude/ralph/loop.sh plan       # Planning mode
\`\`\`

---

### Ralph Init

**Say:** "Initialize Ralph" or "Set up Pure Ralph"
**Slash:** \`/w-ralph-init\`

**What it does:** Creates the Pure Ralph directory structure in your project.

**Creates:**
\`\`\`
.claude/ralph/loop.sh           # Bash orchestrator
.claude/ralph/PROMPT_build.md   # Build mode prompt
.claude/ralph/PROMPT_plan.md    # Planning mode prompt
.claude/ralph/AGENTS.md         # Validation commands
.claude/ralph/IMPLEMENTATION_PLAN.md  # Task tracking
specs/                          # Spec files directory
\`\`\`

**Example:**
\`\`\`
/w-ralph-init
# Creates structure, then:
./.claude/ralph/loop.sh
\`\`\`

---

### Ralph This

**Say:** "Ralph this [task]" or "Create Ralph plan for [task]"
**Slash:** \`/w-ralph-this [task or file path]\`

**What it does:** Converts a task into an IMPLEMENTATION_PLAN.md and outputs the command to run.

**Flow:**
1. Parse task into atomic steps (one per iteration)
2. Create/update \`IMPLEMENTATION_PLAN.md\`
3. Verify \`AGENTS.md\` has correct validation commands
4. Output the bash command to run

**Key difference:** Does NOT run the loop internally - outputs the command for you to run.

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| 0 | Parse | Task breakdown and scope |
| 1 | Plan | IMPLEMENTATION_PLAN.md created |
| 2 | Agents | Validation commands verified |
| 3 | Command | Bash command to run |

**Example:**
\`\`\`
/w-ralph-this Build a REST API with CRUD endpoints and tests

# Creates IMPLEMENTATION_PLAN.md with tasks like:
# - [ ] Create types in src/types/api.ts
# - [ ] Implement GET endpoint
# - [ ] Implement POST endpoint
# - [ ] Write tests
# - [ ] Add error handling

# Then run in terminal:
./.claude/ralph/loop.sh
\`\`\`

---

### Ralph Goals

**Say:** "Ralph goals for [rough idea]" or "Interview me for Ralph"
**Slash:** \`/w-ralph-goals [idea]\`

**What it does:** Interactive interview to build a complete Ralph setup from a rough idea.

**Flow:**
1. **Interview** - Clarify acceptance criteria, architecture, verification
2. **Generate Plan** - Create IMPLEMENTATION_PLAN.md with atomic tasks
3. **Generate Specs** - Create spec files in specs/ directory
4. **Configure AGENTS.md** - Set up validation commands
5. **Output Command** - Show how to run

**Interview Categories:**
\`\`\`
• Acceptance Criteria - What does "done" look like?
• Architecture - What's the high-level design?
• Verification - How do we test it works?
• Scope - What's explicitly out of scope?
\`\`\`

**Checkpoints:**
| # | After | You Review |
|---|-------|------------|
| 0 | Idea | Initial concept captured |
| 1 | Interview | Requirements clarified |
| 2 | Plan | IMPLEMENTATION_PLAN.md created |
| 3 | Specs | Spec files generated |
| 4 | Agents | AGENTS.md configured |
| 5 | Command | Ready to run |

**Example:**
\`\`\`
/w-ralph-goals I want to build a CLI tool for markdown conversion

# Interview extracts requirements
# Generates:
#   .claude/ralph/IMPLEMENTATION_PLAN.md (12 tasks)
#   specs/cli-interface.md
#   specs/markdown-parser.md
#   specs/html-output.md
#   Configured AGENTS.md

# Then run:
./.claude/ralph/loop.sh
\`\`\`

---

### Ralph Pick

**Say:** "Pick Ralph candidate [ID]" or "Execute RC-001"
**Slash:** \`/w-ralph-pick [ID]\`

**What it does:** Select a Ralph candidate and create its IMPLEMENTATION_PLAN.md for execution.

**Flow:**
1. **Load Candidates** - Read \`.claude/ralph-candidates.md\`
2. **Select** - User picks candidate by ID or priority
3. **Create Plan** - Generate IMPLEMENTATION_PLAN.md from candidate spec
4. **Output Command** - Show how to run with loop.sh

**Example:**
\`\`\`
/w-ralph-pick RC-001
/w-ralph-pick --priority P1

# Then run:
./.claude/ralph/loop.sh
\`\`\`

---

### Ralph Batch

**Say:** "Generate overnight Ralph script" or "Batch Ralph"
**Slash:** \`/w-ralph-batch [mode]\`

**What it does:** Generate overnight bash scripts that run Pure Ralph loops on multiple candidates/projects.

**Uses the bash loop approach:**
- Each candidate gets its own Ralph loop via \`loop.sh\`
- Fresh context for every iteration
- State persisted through IMPLEMENTATION_PLAN.md files

**Modes:**
| Mode | Flag | Description |
|------|------|-------------|
| Script | \`--script\` | Generate \`overnight-ralph.sh\` |
| Multi-project | \`--multi-project\` | Batch multiple project dirs |
| Diagnostics | \`--diagnostics\` | Run diagnostics from candidates |

**Generated Script Example:**
\`\`\`bash
#!/bin/bash
# Pure Ralph Batch - Generated [DATE]

LOG_FILE="ralph-batch-$(date +%Y%m%d-%H%M%S).log"

# Candidate: RC-001
cat > .claude/ralph/IMPLEMENTATION_PLAN.md << 'EOF'
# Implementation Plan: RC-001
...
EOF
./.claude/ralph/loop.sh build 50

# Candidate: RC-002
...
\`\`\`

**Running Overnight:**
\`\`\`bash
# Generate script
/w-ralph-batch --script

# Run with nohup
nohup ./overnight-ralph.sh > overnight.log 2>&1 &

# Or with screen
screen -S ralph ./overnight-ralph.sh

# Check progress
tail -f ralph-batch-*.log
\`\`\`

**Example:**
\`\`\`
/w-ralph-batch --script
# Generates overnight-ralph.sh with all ready candidates

./overnight-ralph.sh
# Runs all Ralph loops sequentially
# Each iteration: fresh context, one task, commit, exit
\`\`\`

---

## Ralph Candidates System

During compound phases, patterns are logged to \`.claude/ralph-candidates.md\`:

### Candidate Types

| ID Format | Type | Purpose |
|-----------|------|---------|
| RC-### | General | Standard Ralph candidates |
| RC-D### | Diagnostic | Verify patterns/code exists |
| RC-F### | Fix | Restore code if diagnostic fails |

### Auto-Generated QA

\`/w-compound\` automatically generates diagnostic and fix candidates:

1. **Analyze Changes** - Parse git diff for new functions/interfaces
2. **Generate Diagnostics** - Create RC-D### to verify patterns exist
3. **Generate Fixes** - Create paired RC-F### to restore if needed

### Diagnostic → Fix Flow

\`\`\`
1. Run RC-D### diagnostic command
2. If STATUS: PASS → log "VERIFIED" → skip RC-F###
3. If STATUS: FAIL → run RC-F### → re-run RC-D### to verify
4. Report: VERIFIED | RESTORED | FAILED
\`\`\`

### AI-Verifiable Completion Tests

| Type | Format | Example |
|------|--------|---------|
| File exists | \`File exists: path\` | \`File exists: src/api/users.ts\` |
| Pattern match | \`Pattern: "regex" in file\` | \`Pattern: "export.*getUser" in src/api.ts\` |
| Test passes | \`Test: command\` | \`Test: npm test -- --grep "getUser"\` |
| Lint clean | \`Lint: command\` | \`Lint: npm run lint\` |
| Build passes | \`Build: command\` | \`Build: npm run build\` |

### Batch Processing

\`\`\`bash
# Generate overnight script
/w-ralph-batch --script

# Process by priority
/w-ralph-batch --priority P1

# Run diagnostics first, fixes only if needed
/w-ralph-batch --diagnostics

# Phased execution (P1 → P2 → P3)
/w-ralph-batch --phased
\`\`\`

---

## Quick Reference

### Workflow Summary

| Workflow | Slash | Natural Language | Best For |
|----------|-------|------------------|----------|
| Cold-Start | \`/w-start\` | "start session with [plan]" | Resume without --resume |
| End Session | \`/w-end\` | "end session" | Compound and commit before disconnect |
| Full TDD Swarm | \`/w-tdd-swarm\` | "Full TDD Swarm on [X]" | New features (recommended) |
| Idea → TDD Swarm | \`/w-plan-tdd-swarm\` | "I have an idea for [X]" | Half-baked ideas → features |
| Swarm Build | \`/w-swarm\` | "swarm to build [X]" | Parallel implementation |
| Full Cycle | - | "full cycle workflow on [X]" | Features without strict TDD |
| TDD | - | "TDD workflow for [X]" | Simple test-first |
| Quick Fix | \`/w-fix\` | "quick fix for [X]" | Simple bugs |
| Deep Debug → TDD | \`/w-debug\` | "debug workflow for [X]" | Complex issues with regression tests |
| Hotfix | \`/w-hotfix\` | "critical hotfix for [X]" | Production emergencies |
| Full Review | \`/w-review\` | "full review of PR [#]" | Comprehensive review |
| Security Audit | \`/w-security\` | "security audit on [X]" | Security analysis |
| Perf Audit | \`/w-perf\` | "performance audit on [X]" | Optimization |
| Architect | \`/w-architect\` | "architecture options for [X]" | Complex design |
| Multi-Repo | \`/w-multi-repo\` | "multi-repo workflow for [X]" | Cross-repo changes |
| Compound This | \`/w-compound\` | "compound this solution" | Ad-hoc capture |
| Search Solutions | \`/w-search\` | "search for solutions to [X]" | Find past work |
| Ralph Init | \`/w-ralph-init\` | "initialize ralph" | Setup Pure Ralph structure |
| Ralph This | \`/w-ralph-this\` | "ralph this [task]" | Create IMPLEMENTATION_PLAN.md |
| Ralph Goals | \`/w-ralph-goals\` | "ralph goals for [idea]" | Interview → Plan → Specs |
| Ralph Pick | \`/w-ralph-pick\` | "pick candidate RC-001" | Execute queued candidate |
| Ralph Batch | \`/w-ralph-batch\` | "generate overnight script" | Batch/overnight runs |

### Key Agents

| Agent | Purpose |
|-------|---------|
| coder | Implementation |
| tester | Test creation |
| reviewer | Code review |
| security-sentinel | Security scanning |
| performance-oracle | Performance analysis |
| architecture-strategist | Design review |
| analyst | Deep analysis |

### Memory Namespaces

| Namespace | Contents |
|-----------|----------|
| \`project/features/*\` | Feature implementations |
| \`project/bugs/*\` | Bug fixes |
| \`project/security/*\` | Security findings |
| \`project/performance/*\` | Performance optimizations |
| \`project/architecture/*\` | Design decisions |
| \`project/reviews/*\` | Review findings |
| \`project/incidents/*\` | Incident responses |
| \`project/ideas/*\` | Refined ideas from interviews |
| \`project/ralph/*\` | Ralph loop patterns |
| \`project/ralph-specs/*\` | Generated Ralph specs |

---

## Tips

1. **Be specific** - More detail = better pattern matching
2. **Review checkpoint 0** - Past solutions may already solve your problem
3. **Name patterns well** - Good names make future searches easier
4. **Trust the compound** - Don't skip the final checkpoint
5. **Search first manually** - "Search for solutions to [X]" before starting if unsure
6. **Log Ralph candidates** - Repeating patterns become future automation
7. **Batch overnight work** - Use \`/w-ralph-batch --script\` for unattended runs
8. **Run diagnostics nightly** - \`/w-ralph-batch --diagnostics\` catches accidental deletions
`;
}

/**
 * Write the WORKFLOW-SHORTCUTS.md file
 */
export async function writeWorkflowShortcuts(targetDir) {
  const content = generateWorkflowShortcuts();
  const filePath = path.join(targetDir, 'WORKFLOW-SHORTCUTS.md');

  await fs.writeFile(filePath, content, 'utf-8');

  return filePath;
}

/**
 * Check if shortcuts file exists
 */
export async function shortcutsExist(targetDir) {
  const filePath = path.join(targetDir, 'WORKFLOW-SHORTCUTS.md');

  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export default {
  generateWorkflowShortcuts,
  writeWorkflowShortcuts,
  shortcutsExist
};
