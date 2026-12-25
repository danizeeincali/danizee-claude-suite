---
name: suite-rollout
title: After a suite release, plan the update of every project on the owner's Mac and apply it once they say yes
schedule: once after each release (a reminder), or weekly while projects are behind
params: root
optional: suite_ref, extra
---
Suite rollout check. The owner's projects live under {{root}} on their Mac.

1. Start a Remote Control session on the owner's Mac in {{root}}, with these instructions: "Get the suite at
   {{suite_ref}}: download that commit as an archive into a new temporary folder and unpack it (npx github: fails on this
   Mac), run `npm ci --omit=dev` there, then run `node <that folder>/bin/cli.js rollout --root {{root}} --json`. Change
   nothing else. Report the JSON."
2. Post the plan in one short message: how many projects are ready, and each skip with its reason (marathon running,
   uncommitted work, no git, worktree). If none are ready, say so and stop.
3. Ask the owner with a decision card: "Update the N ready projects to <version>?" (Update / Not now). Only on their
   yes, run the same command with `--apply` in a Remote Control session, then post which projects updated, which
   failed and why. Updated projects keep uncommitted changes for the owner to review: never commit, push or merge them.
{{extra}}

Never update a project the plan skipped, and never pass --include-no-git without the owner naming those projects.
