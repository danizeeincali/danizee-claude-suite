# /w-share-loop

Sharing loop: design how a project spreads from one user to the next, as four parts with a count at each step, so the weakest step is plain to see. **Who shares** (which users, at what moment), **what they send** (a link, an invite, a made thing), **what the recipient sees** (the page or message they land on), and **how the recipient becomes a user** (the first real use, then their own first share, which closes the loop). The counts and the arithmetic live in the kit's `share-loop` verb, never in chat. It writes `share-loop/loop.json` (the steps) and `share-loop/report.md` (the verdict) in the project; both are project-owned, so commit them.

## Usage
```
/w-share-loop                    (design the loop for this project)
/w-share-loop <what to focus on> (e.g. "invites from the editor", "the made-up Potluck Planner")
/w-share-loop --update           (refresh the counts of an existing loop, then the report)
/w-share-loop --status           (print the report, change nothing)
/share                           (alias)
```

## Three rules that never bend

1. **Counts only, no personal details.** A step is a count of people or things, never who. No names, e-mail addresses, phone numbers, handles, IP addresses, user ids or addresses that carry one (`?email=`, `?ref=<id>`). The verb refuses them on write; do not paste them into chat, the report or a commit either. Read counts from aggregate queries (`count(*)`, an analytics total), never by listing rows.
2. **Sharing is always the user's own choice.** Every share and send step is something the user decides to do, each time: no auto-posting, no importing a contact book and inviting it, no invite sent on the user's behalf, no pre-ticked "tell my friends", no reward that only pays if the recipient signs up without knowing it. The verb refuses `--choice automatic` on a share or send step. If the product already does one of these, the loop names it as a problem to remove, not a step to count.
3. **Unknown is not zero.** A step nobody has measured is `--count unknown` and reads "unknown" in the report; a rate next to an unknown is unknown. A 0 needs a `--source` saying where it was measured, and a 0 with no source is read as unknown. An unknown step is a thing to measure first, and the weakest step is only "the weakest known step" until it is.

## The ledger

```
K="node .claude/helpers/kit/cli.js share-loop"
$K init --project "<name>" [--period "<e.g. last 30 days>"]
$K step --key <slug> --part share|send|see|join --label "<what is counted>" --count <n|unknown> [--source "<where it was counted>"] [--after <key>]
$K remove --key <slug>
$K check                          # exit 2 with the issues: a missing part, parts out of order, personal details, an automatic send, an unsourced 0
$K report > share-loop/report.md  # each step's count, its rate from the step before, the weakest step, new users per sharer
$K status                         # the same as JSON
```

`step` with a key that exists updates it in place (that is how `--update` refreshes counts). Steps are kept in order; the parts must run share, send, see, join.

## Protocol

**Step 1. Read the product.** From the repository, the README and any analytics or events code, find every way a user can already show the product to someone else (a share button, an invite, a public link to something they made, an export with a mark, a referral code) and every page a recipient can land on. Note which exist, which are planned, and which are missing. If none exists, say so: the loop then starts as a design with every count unknown.

**Step 2. Pick the one loop.** Choose the single loop with the most natural reason to share, the moment the user already wants someone else to see or join (a thing they made, a plan that needs others, a result worth showing). Write one sentence: "<who> shares <what> with <whom> because <reason>; the recipient sees <what> and becomes a user by <action>." If two loops are close, pick the one where the recipient gets value before making an account, and name the other in the report as the next one.

**Step 3. Lay out the steps.** `init`, then add the steps in order, from the widest count to the narrowest, two or three per part. A typical shape:

| Part | Steps (counts) |
|---|---|
| share | users active in the period → users who pressed Share |
| send | links or invites sent |
| see | links opened → recipients who did the thing without an account |
| join | recipients who made an account → new users who shared in turn |

Write labels in the product's words ("Guests who opened the invite page"), not event names.

**Step 4. Fill the counts.** For each step, find the count in the project's own data: an analytics MCP or dashboard the project has, an events table, server logs, a store console. Aggregates only. Give every count a `--source`. What cannot be counted today stays `unknown`; note what event or query would count it. Never estimate a count and enter it as measured; an estimate goes in the report's notes, marked as one.

**Step 5. Check and report.** `check` must exit 0, or every issue is either fixed or written into the report as a known problem (an automatic send the product does today stays a problem until it is removed). Then `report > share-loop/report.md`, and add below it a short **Next** section:
- the weakest known step, and one or two changes that would lift it, each a change to the product the owner can judge;
- the unknown steps, each with the event or query that would count it (measuring comes before optimising);
- what the recipient sees at the weakest recipient-side step, in one line each. A full walk of the product as a recipient is a separate job; name it as a next step, do not do it here.

**Step 6. Close.** Commit `share-loop/` with `/bc` (commit only). Reply with the one-sentence loop, the weakest step, the unknowns, and the link to `share-loop/report.md`. Building a change from **Next** is a separate ask (`/pt` or `/mt`); changing tracking or analytics in production, sending anything to real users, or turning on a schedule waits for the owner's yes.

## Model Policy

The lead reads the product and writes the loop. An `Explore` helper on `sonnet` may sweep a large repository for share and invite paths (read-only). No helper ever reads raw user rows.

## Example

```
/share the made-up Potluck Planner: hosts invite guests to bring a dish
```
gives a loop of hosts who planned a potluck (1,200) → hosts who pressed Invite guests (540, 45%) → invite links sent (3,100) → guests who opened the invite page (1,400, 45%) → guests who picked a dish without an account (unknown) → guests who made an account (90, unknown) → new accounts that hosted their own potluck (unknown), with "measure the dish picks first" as the top next step.
