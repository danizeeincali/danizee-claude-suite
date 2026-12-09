# Review Workflow

Run a comprehensive code review.

## Usage
```
/compound-engineering:workflows:review [PR number or branch]
```

## How it runs
One comprehensive review of the finished change by the lead, covering code simplicity, security, performance, architecture and patterns. A specialist helper (code-simplicity-reviewer, security-sentinel, performance-oracle, architecture-strategist, pattern-recognition-specialist) is available for a part that needs a fresh context or a security angle; none is required.

## Report
1. Code analysis findings
2. Security scan results
3. Performance recommendations
4. Architecture feedback

## Example
```
/compound-engineering:workflows:review PR#47
```
