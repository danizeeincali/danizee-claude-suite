# /w-competitor-match

Match an older competitor's features, not its words. Read its public pages only where its robots.txt and its terms allow, list what the product does in your own words, compare that with this project, and hand back a ranked list of gaps to build. Nothing is built here: the list goes to `/pt` or `/mt`. The gates and the ranking live in the kit's `competitor` verb, never in chat.

## Usage
```
/w-competitor-match <competitor site> [what to compare, e.g. "invoicing"]
/w-competitor-match --report [slug]        print the last gap list
/cm                                        (alias)
```

## Rules

- **The gate comes before any page.** Fetch only `/robots.txt` and the terms page first. Every other page is read only after `competitor gate` lists it under `allowed`. Exit 2 (`verdict: stop`) → do not read the refused pages, do not look for another way in (cached copies, mirrors, other tools, another user agent), and show the owner the rule or the terms sentences. The owner can go on only with the competitor's written permission, and says so in their own words.
- **Public pages only.** No logins, trials, paid accounts, forms or app screens. Honour `crawl_delay`; one page at a time; 15 pages at most per run.
- **Function only.** Describe what a feature does for the user in your own words. Never copy their text, names of their features, logo, colours, screenshots, layout or code into this project, the gap list or a plan. `competitor copy-check` must pass on every file you write from their pages.
- **Every feature cites a page the gate allowed.** No evidence, no row: `competitor gaps --allowed` refuses it.
- **Numbers come from the script.** Rank and score come from `competitor gaps`; importance and effort are your 1 to 3 judgements, with a reason each.
- Saved pages stay under `.claude/competitor/<slug>/pages/` for the checks and are never committed or quoted.

## Steps

```bash
K="node .claude/helpers/kit/cli.js competitor"
D=.claude/competitor/<slug>     # slug = the competitor's domain, e.g. ledgerly-example
```

**1. Scope.** From the arguments: the competitor's site and what to compare. Ask once only if the site is missing. Create `$D/pages/` and add `.claude/competitor/` to `.gitignore` if it is not there.

**2. Gate.**
1. Fetch `https://<site>/robots.txt` into `$D/robots.txt`, noting the HTTP status. Find the terms page (footer links named Terms, Terms of Use, Terms of Service, Legal) and save it to `$D/terms.html`.
2. List the pages you would read (home, features, pricing, changelog, docs, help index) as `--url` flags, then:
   `$K gate --url <page> [--url <page> ...] --robots $D/robots.txt --terms $D/terms.html > $D/gate.json`
   (`--robots-status <code>` instead when robots.txt answered 4xx, 5xx or nothing; `--terms-missing` when there is no terms page, said in the report.)
3. Exit 2 → **STOP**: print the refused pages with `why` and any `terms_hits`, and end. Exit 0 → go on with the `allowed` list only.

**3. Read.** Fetch each allowed page into `$D/pages/`, one at a time, waiting `crawl_delay` seconds between. For an older product, prefer what its changelog, docs and pricing show as lasting over launch claims.

**4. List what it does.** Write `$D/theirs.json`: `[{ "id", "feature", "evidence": [url], "importance": 1-3, "effort": 1-3, "why" }]`. `feature` is one plain line in your words about what the user gets. `importance`: 3 = most users of this kind of product need it, 1 = nice to have. `effort`: cost for THIS project to build it (3 = weeks, 1 = hours). Then `$K copy-check --draft $D/theirs.json --source <every saved page, comma-separated>`; exit 2 → rewrite the runs it lists.

**5. Compare.** Read this project (README, routes, screens, models, tests) and write `$D/ours.json`: `{ "<id>": "have" | "partial" | "missing" }`, and for each have or partial the file that shows it (in the report, not the JSON). Do not mark `have` without a file.

**6. Rank.** `$K gaps --theirs $D/theirs.json --ours $D/ours.json --allowed $D/gate.json --md > $D/gaps.md` (exit 2 → fix the rows it names). Add below it: each top-five gap's reason for importance and effort, what it would look like in this project (our design, our words), and what the project already does that the competitor does not. `copy-check` `gaps.md` too.

**7. Hand back.** Print the top gaps and the path to `gaps.md`, then one line per next step: `/pt <gap>` for one, `/mt build the top <n> gaps from $D/gaps.md` for several. Build nothing in this command.

## --report

Print `$D/gaps.md` and the gate's verdict from `$D/gate.json`. Take no other action.

## Checklist
- [ ] robots.txt and the terms page fetched first, nothing else before `gate`
- [ ] `gate` exit 2 → stopped and showed why
- [ ] only allowed, public pages read, with the crawl delay
- [ ] every feature in my words with an allowed evidence page; `copy-check` passes
- [ ] ranked by `competitor gaps`, saved to `gaps.md`, handed to `/pt` or `/mt`

## Examples
```
/w-competitor-match ledgerly.example invoicing and expenses
/cm oldtool.example
/cm --report ledgerly-example
```
