# /w-bg-idea-tdd-swarm

Background Idea → TDD Swarm - Interview to refine, then full auto-proceed build.

**Philosophy:** the interview is the only gate. Once the user confirms the refined spec, everything else (build, test, review, compound, commit) runs without stopping.

## Usage
```
/w-bg-idea-tdd-swarm [description or file path]
/w-bg-idea-tdd-swarm user authentication system
/w-bg-idea-tdd-swarm .claude/plans/auth-idea.md
```

---

## How it runs

An idea is refined with the user first, because a build on a vague idea builds the wrong thing; after the user confirms the spec, the rest is autonomous. The one hard order in the build: the tests are written and seen failing before the implementation.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

1. Search memory (`/w-search`) for past solutions.
2. Interview the user (below), save the refined spec to `.claude/plans/YYYY-MM-DD-[name].md`, and ask once: "Interview complete. Here's the refined spec. Proceed to autonomous build?" (continue, add more questions, or revise the spec).
3. After the user confirms, plan the architecture (3 to 5 bullets, the files to create or modify, the approach and why) and write the acceptance criteria and test cases.
4. Write all the tests and run them to see them fail for the right reason, then build until they pass. Helpers pay for independent parts (one per module with its failing tests ready) or a fresh context for a big read; a small build the lead does itself. Give each helper the token budget it has.
5. Review the finished change once (security, performance, architecture, regressions) and fix what matters.
6. Run the tests and build once on the finished change and read the result. After three rounds on the same failure, log the error and mark the workflow FAILED.
7. Compound: memory key `project/ideas/<idea-name>`, doc `docs/solutions/ideas/<idea-name>.md`; add an `RC-NNN` entry to `.claude/ralph-candidates.md` when the pattern will repeat.
8. Commit all changes with a descriptive message (the feature from the refined spec, workflow `/w-bg-idea-tdd-swarm`, files changed and tests added, co-author attribution) and report the commit hash, files and branch. Never push.

## Interview

**Interview Categories:**

**Technical & Architecture**
- Implementation approach, tradeoffs, edge cases
- How this fits with existing systems
- What could break or need migration

**Human & Workflow**
- Who else is affected?
- What's the manual fallback if automation fails?
- How will you know it's working? What does success look like?

**Strategic**
- Why now? What's the cost of waiting?
- What's the simplest version that delivers value?
- What would make you regret building this?

**Interview Rules:**
- Ask one question at a time with AskUserQuestion
- Go deep on answers revealing uncertainty or assumptions
- Do not ask obvious questions; push on what the user has not thought about
- Capture quotable moments verbatim for the spec
- End with: "What did I forget to ask about?"

## Compounds
```
Memory: project/ideas/[idea-name]
Doc: docs/solutions/ideas/[idea-name].md
```

## Example
```
/w-bg-idea-tdd-swarm I want some kind of notification system but I'm not sure exactly what
```

Ralph candidate check: a pattern that will repeat becomes an `RC-NNN` entry in `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): something measurable that could be optimized unattended becomes an `RC-A[NNN]` entry there, scored 1 to 10 on potential, blast_radius, risk and value.
