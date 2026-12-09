# /w-agent-interview-swarm

Interview then Spawn Autonomous Agent. Interactive interview refines the idea, then spawns a terminal agent (tmux + worktree) to build it with zero gates.

**Philosophy:** Humans are best at requirements. Agents are best at execution. Split the work.

## Usage
```
/w-agent-interview-swarm [description or file path]
/w-agent-interview-swarm I want some kind of notification system
```

The interview is the only part with user gates; after it everything is autonomous. The spawned agent runs /w-agent-tdd-swarm (gateless) and creates the PR itself.

---

## Execution Protocol

### PHASE 0: Context and search
Run /w-start on yourself first to load project context, memory, follow-ups and session state. Then look for past solutions (memory keys, `docs/solutions/`, similar code). Optionally search Pi Brain for public knowledge and share what applies during the interview:
```bash
curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=[idea description]" --data top_k=3
```

---

### PHASE 1: Interview
Interview the owner until the spec is one they would sign; the agent that builds it cannot ask. Ask one question at a time with AskUserQuestion, go deep where an answer shows uncertainty or an assumption, and skip what the request or the code already answers. Cover the approach, tradeoffs, edge cases and what could break or need migration; who else is affected, the manual fallback, and how they will know it works; why now, the simplest version that delivers value, and what would make them regret building it. Capture quotable answers verbatim, and end with "What did I forget to ask about?"

**USER GATE:** AskUserQuestion: "Interview complete. Here's the refined spec. Ready to spawn the agent?" with the options ["Spawn agent", "Add more questions", "Revise spec"]. Wait for the answer.

---

### PHASE 2: Save Spec
Save the refined spec to `.claude/plans/YYYY-MM-DD-[name].md`: requirements, acceptance criteria, key decisions, the owner's quotes.

---

### PHASE 3: Spawn Terminal Agent
Use the spawn_terminal_agent MCP tool:

- `repo_path`: Current repository path
- `task`: The complete refined spec from the interview
- `workflow`: "/w-agent-tdd-swarm"
- `parent_agent_id`: Your own tmux session name (so the child can notify you when done)

To find your own tmux session name, run: `tmux display-message -p '#S'` (if not in tmux, omit parent_agent_id)

Then tell the user the agent ID, the branch name and the spec file, and that:
- the agent notifies you when done via `redirect_terminal_agent` (or "not in tmux" when no parent was passed)
- it writes a report to `.claude/agent-reports/{agent-id}.md`
- it creates a PR with `gh pr create --fill` when its push gate lets the push go on
- status can be checked with the `check_terminal_agents` MCP tool and the report read with `get_agent_report`
