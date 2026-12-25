---
name: overnight-summary
title: One summary for the owner after a push of unattended work, waking stalled threads first
schedule: once, at the time promised (a reminder, not a repeating task)
params: project, due, threads
optional: device, extra
---
Summary due by {{due}}, as promised to the owner. Post it even if they are away.

1. List the threads and read these first: {{threads}}. Also read any thread started or restarted since the push began.
2. A thread that stopped on a usage limit, an API error or a wait it no longer needs: send it one message to carry on
   (once per thread). Never answer a question that is the owner's to answer.
3. Post ONE short message in the project chat, phone-friendly, about 150 words at most:
   - Built: what is finished, with links to its pull requests or files.
   - Tested: what was run and what passed or failed. Say plainly when something only ran on made-up data or is not
     tested on {{device}} yet.
   - Needs the owner: each as one yes/no, with the link where they answer it. "Nothing" when nothing.
   - Still working: what is still going and when it should finish.
   Say plainly when something is not finished. Never call a pull request merged or a build live without checking it.
{{extra}}

Never merge, deploy, publish, spend or send outside the project in this run.
