# /w-search

Search Solutions - Searches memory and solution docs for relevant past work.

## Usage
```
/w-search [query]
```

---

## Execution

Search the namespaces below and the solution docs for the query, and list the matches ranked by relevance with their memory key and date. When there are matches, offer to show any of them in full.

## Memory Namespaces Searched
- `project/features/*`
- `project/bugs/*`
- `project/security/*`
- `project/performance/*`
- `project/architecture/*`
- `project/reviews/*`
- `project/incidents/*`
- `project/implementations/*`
- `project/debugging/*`
- `project/ideas/*`
- `project/ralph-specs/*`

## Example
```
/w-search authentication issues
# Returns:
#   - project/bugs/auth-logout-reset (Dec 2024)
#   - project/features/oauth2-google (Nov 2024)
#   - project/security/auth-module (Oct 2024)
```
