# /w-bg-security

Background Security Audit - Full auto-proceed OWASP scan with no user gates.

**Philosophy:** scan, analyze, document, all autonomous. The scan stays complete: this is a security control.

## Usage
```
/w-bg-security [target description]
```

---

## How it runs

Audit the target for the checks below, rank what is found by severity, give a recommended fix for each, store the lessons and commit. Nothing stops to ask. Say which categories you could not assess and why: a gap in the scan is reported, never hidden.

Checks: SQL injection, XSS, CSRF, authentication bypass, secrets exposure, input validation, authorization flaws. Report category, finding, severity and location.

Launch checks: also run the four login tests, the paid-call limits and the spending limits from `/w-security` ("Launch checks"). Nothing here can ask, so report dashboard spending caps as "confirm in dashboard", never as passed, and stop the commit to report a secret found in frontend code, a bundle or git history.

UI work: screenshot the page before and after with agent-browser (`npx playwright install` if it is missing), focusing on auth flows and how input is shown.

1. Search memory (`/w-search`) for past security findings.
2. Scan, then analyze and prioritize the risks with recommended fixes. A fresh-context helper pays for a part too big to hold (one module, one service); the lead does a small target itself. Give each helper the token budget it has.
3. Run the project's tests and build once if anything changed and read the result; after three rounds on the same failure, log the error and mark the workflow FAILED.
4. Compound: memory key `project/security/<target-area>`, doc `docs/solutions/security/<audit-name>.md`; add an `RC-NNN` entry to `.claude/ralph-candidates.md` when the pattern will repeat.
5. Commit all changes with a descriptive message (audit summary, workflow `/w-bg-security`, co-author attribution) and report the commit hash, files and branch. Never push.

## Compounds
```
Memory: project/security/[target-area]
Doc: docs/solutions/security/[audit-name].md
```

## Example
```
/w-bg-security authentication module
```

Ralph candidate check: a pattern that will repeat becomes an `RC-NNN` entry in `.claude/ralph-candidates.md`.

Autoresearch candidate check (RC-A): something measurable that could be optimized unattended becomes an `RC-A[NNN]` entry there, scored 1 to 10 on potential, blast_radius, risk and value.
