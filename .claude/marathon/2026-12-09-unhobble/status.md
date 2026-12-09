# Marathon 2026-12-09-unhobble

- State: RUNNING
- Budget: 1,362,025 / 14,000,000 tokens
- Allowance: unknown (ceiling 100%)
- Gate (run-wide, all streams): 1/1 clean reviews — build gate met, full gate met
- Escapes: 0
- Next for you: All streams done and the build gate is met — run `cli.js gate`, then `cli.js finish`.

## Streams

| Stream | Isolation | Plan | State | Gate | Phase | Next | Tasks | Escapes |
|---|---|---|---|---|---|---|---|---|
| marathon | ../suite-marathon |  | done | met | done | merged into claude/project-thread-iy13sa; PR #34 |  | 0 |
| pt | ../suite-pt |  | done | met | done | merged into claude/project-thread-iy13sa; PR #34 |  | 0 |
| other | ../suite-other |  | done | clean 1/1 | done | merged into claude/project-thread-iy13sa; PR #34 |  | 0 |

## Finish line

| Line | Owner | Status | Actual | Target |
|---|---|---|---|---|
| Green unit runs in a row | build | met | 3 | at_least 1 |
| Clean reviews in a row | build | met | 1 | at_least 1 |
| High findings in the latest review | build | met | 0 | at_most 0 |
| Open high findings | build | met | 0 | at_most 0 |
| Helpers that blew their budget | build | met | 2 | at_most 2 |
| Ritual lines left in installed commands (MANDATORY/VIOLATION/restart workflow/double-check) | build | met | 0 | at_most 0 |
| Cut in tokens loaded by build-path commands (%) | build | met | 36.4 | at_least 25 |
| npm test green | build | met | true | is true |

## Waiting on human

none
