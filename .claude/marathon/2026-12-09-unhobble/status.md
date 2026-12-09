# Marathon 2026-12-09-unhobble

- State: RUNNING
- Budget: 600,000 / 14,000,000 tokens
- Allowance: unknown (ceiling 100%)
- Gate (run-wide, all streams): 0/1 clean reviews — build gate not met, full gate not met
- Escapes: 0
- Next for you: Continue stream "marathon" (next: build) — /w-marathon --resume 2026-12-09-unhobble.

## Streams

| Stream | Isolation | Plan | State | Gate | Phase | Next | Tasks | Escapes |
|---|---|---|---|---|---|---|---|---|
| marathon | ../suite-marathon |  | active | clean 0/1 |  | build |  | 0 |
| pt | ../suite-pt |  | active | clean 0/1 |  | build |  | 0 |
| other | ../suite-other |  | active | clean 0/1 |  | build |  | 0 |

## Finish line

| Line | Owner | Status | Actual | Target |
|---|---|---|---|---|
| Green unit runs in a row | build | met | 1 | at_least 1 |
| Clean reviews in a row | build | failing | 0 | at_least 1 |
| High findings in the latest review | build | failing | — | at_most 0 |
| Open high findings | build | met | 0 | at_most 0 |
| Helpers that blew their budget | build | met | 0 | at_most 2 |
| Ritual lines left in installed commands (MANDATORY/VIOLATION/restart workflow/double-check) | build | failing | — | at_most 0 |
| Cut in tokens loaded by build-path commands (%) | build | failing | — | at_least 25 |
| npm test green | build | failing | — | is true |

## Waiting on human

none
