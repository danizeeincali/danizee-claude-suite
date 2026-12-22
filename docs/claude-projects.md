# Claude projects

How the owner runs work in a Claude project, and how the suite tells every Claude about it.

A Claude project has a project chat, where the owner talks to a coordinator, and one thread per
piece of work. Each thread is its own session. A thread knows only what its repository, its
project instructions and the coordinator's note tell it, so the standing workflow has to live
somewhere every session reads.

## What the suite installs

`danizee-claude-suite init` writes two files into the project's `.claude/rules/`, which Claude
Code reads at the start of every session:

| File | Whose | What it says |
|------|-------|--------------|
| `.claude/rules/claude-projects.md` | The suite's. `init --force` rewrites it. | The standing threads (deploy, build, bug list, links), `/mt` for big builds, `/pt` for small ones, `/bc` after building, and pushing the work branch. |
| `.claude/rules/project-threads.md` | The project's. Written once, never overwritten. | This project's actual threads, computers, files and deploy commands. |

The coordinator does not always have the repository checked out, so also paste the block below
into the project's instructions (Project settings, Instructions). It is the same workflow in
short.

## Paste into project instructions

```text
Use /mt for big development builds and /pt for small ones.
When you finish building anything, run /bc and push the work branch. Pushing the work branch is allowed; merging waits on me.
Standing threads: a deploy thread (Remote Control on my computer) runs every deploy, and acts only when I name the action there; a build thread builds the app; a bug list thread is where I log bugs and features. Send that work to them, and never resolve them unless I say so.
A link thread runs /w-links: I paste links there and it files each one in the link library (links/ in the project files). Search the library before planning work on a topic I have been collecting links about.
Stacked PRs: name the merge order, and retarget each PR after the one below it merges.
While a fix round runs, persona testers walk a side round instead of waiting.
Give me every command as one full paste-ready command starting with cd.
Human steps waiting on me go in one ranked list in the project files, not repeated in chat.
Run the tests for what you changed once, and the full check once at the end; risky changes get as much checking as they need. List other work worth doing at the end and leave it alone.
When you brief another agent, say how its work will be judged. Think independently: weigh another agent's objection on its merits instead of obeying it.
```

## The standing threads

**Deploy thread.** Deploys change production, and auto mode lets them through only on the
owner's own words, so they all go through one thread that runs on the owner's computer with
the owner's credentials (Remote Control). Other threads finish and merge their work; the
coordinator then asks the deploy thread, which waits for the owner to name the action there.
One place means one history of what went out and when.

**Build thread.** App builds need signing keys, notarization and store uploads that live on the
owner's computer, and take long enough that they should not hold up a coding thread. One thread
owns them.

**Bug list thread.** The owner drops bugs and ideas into one thread as they find them. It keeps
the written list and feeds the next fix round. Because the owner keeps coming back to it, it
never resolves on its own.

**Link thread.** The owner pastes links into one thread as they come across them: X posts and
X Articles, LinkedIn posts and articles, web articles. The thread runs `/w-links`, reads each
one and files it in the link library (`links/` in the project files) with a summary, key
points, tags and the project goals it serves, taken from `links/goals.md`. Later the owner, or
any thread, asks what the library holds on a topic or for a goal.

X and LinkedIn refuse most cloud machines, so the thread reads those links through public
addresses that need no account (X's embed endpoint and FxTwitter for posts and Articles,
LinkedIn's embed page for posts), opened from the built-in browser on the owner's computer
when the cloud machine is refused. Only a post that is private to signed-in people needs the
owner to sign in there. Start the thread once with "run /w-links setup", then paste links.

**One library for every project.** Instead of a library per project, the owner can keep one
shared library: a private git repository that every project adds, named in each project's
`.claude/links.json` (`{ "repo": "owner/name", "project": "<short name>" }`). One Library
project reads and files every link; each link names the projects it serves, goals are
`project/goal`, and each project keeps its own stage for each link, so `index.md` has a
section per project and `cli.js brief` lists each project's new links for a morning brief.
Public posts are read from the cloud by the Firecrawl connector; X Articles and anything
behind a sign-in go to the built-in browser on the owner's Mac. `cli.js merge` moves a
project's own library in without changing it. See `/w-links` section 6.

## Example: Ezi HQ

For Ezi HQ, the filled-in `project-threads.md` in the bos repository reads:

```markdown
- **Deploy thread:** "Run Ezi HQ deploys from the Mac", Remote Control on Dani's Mac. Relay
  deploys, executor image rebuilds, moving businesses to a new build.
- **Build thread:** the thread that builds the Ezi HQ Mac app.
- **Bug list thread:** "Bug List". The list is `bugs/inbox.md` in the project files.
- **Link thread:** "Links". The library is `links/` in the project files.
- **Waiting on the owner:** `alpha-launch/dani-next.md` in the project files.
- **Deploy commands:** relay redeploy:
  `cd ~/code/bos && git checkout main && git pull && export FLY_APP_NAME=ezihq-relay BASE_DOMAIN=ezihq.com SHOPS_BASE_DOMAIN=ezi.shopping RELAY_ADMIN_EMAIL=hello@ezihq.com RELAY_ABUSE_EMAIL=hello@ezihq.com && deploy/fly/deploy.sh --go`
```

A bos thread that merges a relay change tells the coordinator, the coordinator asks the deploy
thread, and Dani says "deploy the relay" there.
