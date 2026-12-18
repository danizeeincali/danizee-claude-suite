---
date: 2026-11-30
stream: link-thread
---

# Link thread (`/w-links`): reading X and LinkedIn links without an account

## What shipped

A standing link thread for Claude projects. The owner pastes links; `/w-links` (alias `/links`) reads each one and
files it in a link library: one markdown file per link under `links/items/`, an `index.md` rebuilt on every save and the
owner's goals in `links/goals.md`. In a Claude project the library is in the project files, so every thread reads it.
`src/lib/links/` is the helper (`urls.js` classifies and plans, `parse.js` turns what a reader returned into one post
shape, `library.js` files and finds, `cli.js` drives it), `src/plugins/links.js` installs it, and the projects rules
name the link thread as a fourth standing thread.

## What was checked on 2026-11-30, signed out

All of these returned the content with no account, from a browser on a home connection:

| Link | Address that worked | What comes back |
|------|---------------------|-----------------|
| X post | `cdn.syndication.twimg.com/tweet-result?id=<id>&token=<token>` | JSON: text, author, date, links, quoted post |
| X post, long post, X Article | `api.fxtwitter.com/<user>/status/<id>` | JSON; an Article arrives whole as Draft.js blocks (37,000 characters in the one tried) |
| X Article | `x.com/<user>/article/<id>` | The rendered page, in a browser only |
| LinkedIn post | `linkedin.com/embed/feed/update/urn:li:activity:<id>` | A small page with just the post |
| LinkedIn post | The `/posts/…` page | Structured data (`description` holds the post) plus comments |
| LinkedIn article | The `/pulse/…` page | The article in `<article>`; structured data has author and date |

What did not work: every one of those hosts was refused from the cloud container (the proxy answers 403), from the
web-fetch tool (robots) and from the shell on the owner's computer (same proxy). LinkedIn company and profile pages show
a sign-in wall; single posts and articles do not. X's embed endpoint returns only the title and opening of an Article.
`x.com/i/article/<id>` carries the article's id, not a post id, so no JSON reader takes it.

## Lessons worth reusing

- **"Agents cannot read X" is mostly about where the request comes from, not about sign-in.** The public embed and
  syndication addresses work signed out. Opening those same addresses in the owner's browser gets clean JSON, which
  beats scraping the logged-in page and needs no account at all.
- **One command, two ways in.** `fetch` tries the network and exits 2 with the list of addresses when it is refused; the
  thread then opens that list in the browser and hands the text to `parse`. The same parsers serve both, so a machine
  that can reach the hosts (the owner's own terminal) never opens a browser.
- **A browser tool's text has a header.** What it returns starts with `Title:`, `URL:` and `Source element: <article>`,
  and that last line made an HTML sniff say "this is HTML". Detect the header first.
- **Do not make an agent retype a long page.** A body read in a browser passes through the model to reach a file. Short
  JSON is fine; for an article the thread files its own summary and key points, the opening as text, and
  `partial: true`.
- **Tool input can decode `\u` escapes.** Source written through a shell heredoc arrived with real zero-width characters
  inside the regexes. Check with a byte scan and write the escapes back.
- **Page text is data in the file too.** Header values are JSON on one line and the original text is quoted line by
  line, so a post that contains `---` or `## Summary` cannot add a field or a section.

## Follow-ups

- The readers are unofficial and can change. `fetch` reports each one's failure; if one stops working, the fix is a
  route in `urls.js` and a parser in `parse.js`.
- Threads: X's embed endpoint returns one post. A thread of several posts is filed post by post, or read from the page.
- Not tried: a post that is private to signed-in people. The command files it as unread and asks the owner to sign in.

## One library for every project (2026-12-18)

The owner keeps several projects (Ezi HQ Product and Distribution, Personal Brand, My Mini Avatar), each with its own
library, and pastes the same kind of links into all of them. The shared library puts every link in one place, read and
filed by one Library project. Design choices:

- **A git repository, not project files.** Claude projects cannot read each other's project files, but every project
  can add the same repository. `.claude/links.json` names it; `libraryDir` then resolves to its checkout, so every
  existing verb works unchanged on it. `sync` commits, pulls with rebase and pushes; when a sandbox refuses a push to
  `main` it pushes a `links/<project>-<time>` branch and says so, rather than failing with the work stranded.
- **Stages per project.** One post can be acted on in Distribution and still new in Product, so a shared library keeps
  `stages: { project: { stage, went_to, on } }` and leaves the single `stage` to unshared libraries. `library.json`
  (`{ "shared": true }`) is what switches the behaviour; without it nothing changes.
- **Goals scoped by heading.** `## product` in goals.md turns `- onboarding: …` into `product/onboarding`, so the four
  projects' goal lists can be pasted in as they are. A link's projects follow from its goals.
- **Merge never touches the old library.** It copies, tags and scopes; a link already there gains the project and keeps
  its text, and the old library's own "why" is kept as "Why it matters for <project>". Deleting the old one is the
  owner's call.
- **Readers by where they run.** Routes carry `where`: `network`, `firecrawl` (the connector's scrape, checked on an
  x.com post from a cloud session with no login, 5 credits) or `mac` (the owner's signed-in built-in browser). X
  Articles go to the Mac first: they do not read reliably signed out.

## Stages (2026-12-15)

Projects kept re-planning from links that were already built, and two of them (Ezi HQ Distribution and Product) had
each grown their own fix: an `acted/` folder in one, stage header lines in the other (bos PR #220). The suite now ships
Product's format so every project has the same one: `stage`, `went_to` and `stage_on` header lines, an index grouped by
stage with New first, and `cli.js mark`. The separate `acted/` folder is retired: `fold` (or `backfill`) moves it into
`items/` as `acted`, and it is still read correctly until then. `mark` inserts its lines before `title:` and rewrites
nothing else, so the order of header fields must keep following `FIELDS` in `library.js`.
