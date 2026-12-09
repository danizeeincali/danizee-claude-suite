# /w-perf

Performance Audit - Bottlenecks, N+1 queries, memory issues, optimization opportunities.

## Usage
```
/w-perf [target description]
```

---

## How it runs

Profile the target, rank each bottleneck by impact, and recommend the fix. Ask the user only where the next step needs their choice, and say which categories you could not assess and why.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing).

Search memory (`/w-search`) for past optimizations first.

## Checks
N+1 query detection, memory leaks, CPU bottlenecks, I/O, caching opportunities, bundle size. Report a table of category, finding, impact and location, and what you measured to know.

UI, landing page or animation work: read and follow `.claude/helpers/kit/playbooks/ui-perf.md` (reference frame fidelity, deterministic frame capture). If that file is missing (kit not installed), say so in one line and profile with plain screenshots. Skip it for everything else.

---

### ✅ VERIFICATION CHECKPOINT — tests once

Run the project's tests (and the build, if there is one) once on the finished change and read the result. A green run is not repeated. Fix what fails and run again; after three rounds on the same failure, stop and tell the user what blocks.

### ⛔ CHECKPOINT 3: Compound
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
Memory: project/performance/[target-area]
Doc: docs/solutions/performance/[audit-name].md
```

## Example
```
/w-perf dashboard loading
```
