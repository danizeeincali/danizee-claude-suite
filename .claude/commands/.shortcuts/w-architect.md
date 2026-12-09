# /w-architect

Architecture - explore at least three design options for a complex change and recommend one; helpers only where a part needs its own fresh context.

## Usage
```
/w-architect [system description]
```

---

## How it runs

Design the system by exploring real alternatives, then recommend one. Ask the user only where the next step needs their choice (typically which option to take).

1. Search memory (`/w-search`) for related architecture decisions. Optional: search the Pi Brain (`curl -s -G "https://pi.ruv.io/v1/memories/search" --data-urlencode "q=<system description>" --data top_k=3`).
2. Generate at least three design options. A helper per option (or per lens such as scale, data, security) pays when the options are big enough to need a fresh context each; for a small design the lead writes them itself. Give each helper the token budget it has.
3. Compare the options in a table of option, description, pros and cons, then recommend one with its rationale, the trade-offs accepted and an implementation roadmap.
4. UI work: check the chosen design against the page with agent-browser (`npx playwright install` if it is missing).

Nothing in this command changes code: the output is the decision record. If tests or a build changed because of it, run them once before closing.

### ⛔ CHECKPOINT 4: Compound
Store the lessons: memory key and solution doc as under Compounds below.
Ralph candidate check: when the work shows a pattern that will repeat, add an `RC-NNN` entry (next free id, priority P1 to P3, completion tests a script can check) to `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): when the diff shows something measurable that could be optimized unattended (a runtime, test duration, bundle size, query count, coverage), append an `RC-A[NNN]` entry to `.claude/ralph-candidates.md`. Score it 1 to 10 on potential, blast_radius, risk and value; composite = potential*0.35 + (10-blast_radius)*0.15 + (10-risk)*0.15 + value*0.35.
```
## RC-A[NNN]: [Title]
**KPI:** [metric_name]
**Baseline:** [current value]
**Benchmark:** `[command to measure]`
**Impact Score:** [composite] (potential: N, blast_radius: N, risk: N, value: N)
**Files in scope:** [paths]
**Constraints:** [what must not break]
```

---

## Compounds
```
Memory: project/architecture/[system-name]
Doc: docs/solutions/architecture/[system-name]-adr.md
```

## Example
```
/w-architect microservices migration
```
