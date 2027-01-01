# /w-merge-order

Merge order: one order for many open pull requests (or branches), worked out before anyone merges. It finds which change the same files, which conflict, which were built on another, and the order that leaves the least to fix; then it merges them in that order in a throwaway clone, runs the tests on the combined result and on the base alone, and reports. It is read-only: it never merges, pushes, rebases, comments or closes anything. The work lives in the kit's `merge-order` verb, never in chat.

## Usage
```
/w-merge-order                        every open pull request against the default branch
/w-merge-order 46 48 49 50            these pull requests
/w-merge-order feat/a feat/b          these branches (any ref the repo resolves)
/w-merge-order ... --test "npm test"  the test command (found from the project when left out)
/mo                                   (alias)
```

## The tool

```
M="node .claude/helpers/kit/cli.js merge-order"
$M plan --base origin/main --prs 46,48,49,50 [--last 46] [--first 48] --md          # overlaps, conflicts, dependencies, order
$M try  --base origin/main --prs 46,48,49,50 --last 46 --setup "npm ci" --test "npm test" --md
$M try  --base origin/main --branch feat/a --branch feat/b --test "pytest -q" --md
```

(Write the flags out in full in each call; `M` above is shorthand.) `--prs` fetches `pull/<n>/head` from `--remote` (default `origin`) into the throwaway clone only; `--branch` takes refs the repository already has. Drop `--md` for JSON. Exit 0: every branch merges in the order and the combined result fails no more tests than the base. Exit 2: a branch is blocked (it conflicts with what merged before it, and so needs a rebase first) or the combined result fails tests the base passes. Exit 1: bad input.

How the order is chosen: dependencies first (a branch built on another goes after it); then, at each step, a clean merge over a conflict, then the branch that leaves the fewest of the remaining branches conflicting with the result, then the smaller change, then the order given. `--first` / `--last` pin one branch.

---

## Rules

- **Read-only.** Never merge, push, rebase, force-push, close, label, approve or comment on a pull request, and never change a branch. The verb works in a throwaway `git clone --shared` under the system temp folder whose push URL is disabled, and deletes it afterwards (`--keep` leaves it for a look). Merging in the recommended order is the owner's call; ask once, at the end.
- **Compare with the base, not with zero.** A test that already fails on the base is not the branches' fault. Report the base's and the combined result's numbers side by side, and name only new failures as new.
- **Every number comes from the verb.** Overlaps, conflicts, dependencies, the order and the test counts come from its output, never from reading diffs by eye.
- **Pull requests against another base are a separate run.** Group them by base branch first.

## Model Policy

The lead runs it alone; it is one tool call and a reply. No helpers.

---

## PROTOCOL

**1. What to order.** With no arguments, list the open pull requests (`gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100"`, or the GitHub tools the session has): number, title, base branch, draft or not, head branch. Leave drafts in, marked. Group by base branch; one run per base. With numbers or branch names, use those.

**2. Base.** `git fetch origin <base>` and pass `--base origin/<base>`.

**3. Tests.** Use `--test` when given. Otherwise take the project's own: `npm test` (package.json `scripts.test`), `pytest -q`, `go test ./...`, `cargo test`, or the project's check script (`./check.sh`, `make test`). Add `--setup` for installs the test needs on a fresh checkout (`npm ci` when there is a lockfile). No test command found → run `plan` only and say so.

**4. Pins.** A pull request that only bumps the version or writes release notes (version files, CHANGELOG, a release tag) goes `--last`, unless it is already behind another that changes the same version lines; the verb will show that as a conflict. An owner's wish ("46 last") is a pin too.

**5. Run.** `$M try ... --md`. It can take twice the test suite's time (base plus combined), plus one install per checkout.

**6. When something is wrong.**
- Blocked branch: name it, its conflicting files and the branch it clashes with (from the pairs table). The fix is a rebase of that branch onto the ones before it, done by its owner or in its own thread.
- New test failures: find the branch that brings each one. Run `try` with only that branch (`--branch <it>` or `--prs <n>`) and then with the branches merged before it; the first run that fails it names the culprit. Do not try to fix it here.

**7. Report** (in chat, no file), leading with the answer:
1. The order, one line per pull request: number, title, why it goes there (depends on, conflicts, pinned).
2. Blocked pull requests and what each needs.
3. Tests: base alone vs combined (pass, fail, time), the new failures and which pull request brings each.
4. Then ask once: "Merge in this order?" The owner merges; after each merge the rest may need a fresh run.

---

## Examples

```
/w-merge-order
/mo 46 48 49 50 --test "npm test"
/mo feat/search feat/filters --test "pytest -q"
```
