# UI playbook for /w-marathon

Read this only when a stream builds UI, a landing page, a dashboard or animation. `/w-marathon` points here from each checkpoint below; each section has the same heading as the checkpoint it belongs to, and the step numbers (4.3b, 4.3c, 4.7, 4.8) are the command's. Non-UI streams never need this file.

When the run started from an owner's go that already answers the kickoff, a step below that asks in the Interview batch becomes a stated assumption in the kickoff, and the owner confirms or changes it at the kickoff question (CHECKPOINT 2), which is always asked; the refine-only choice goes in that same question. Two answers are never assumed: capturing a remote live link and generating an image each need the owner's own yes.

How to run a block: put the real path or value in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`) and run the whole block as one Bash call, because shell variables do not persist between calls. The block runs several commands when it has several lines, so read each command's own output, not the block's final status. Exit 1 is wrong input: fix it, never read it as a pass. Every step here is advisory, and the kit is never a prerequisite, except three that block a stream: the image generation gate (no image service call without an approval), the reference fidelity score and the slop audit (both unmet build gates until they pass).

## ⛔ CHECKPOINT 0: Search

**📸 Live page snapshot (advisory; UI / landing page streams that begin from a live link only):** When a stream builds or redesigns UI or a landing page and begins from a live link, snapshot that page once, up front, as the stream's baseline copy: a static HTML copy to work on and a screenshot to compare against. Put the link in `SNAP_URL` and a folder in `SNAP_OUT` (for example `.claude/marathon/<run>/snapshots/<s>`) and run `plan` here (no browser, no network). A `file://`, `localhost` or `127.0.0.1` link needs no flag: capture it now with `SNAP_REMOTE=no`. Any other link (`needs_consent: true`) is an outbound network call to that site and the assets it loads, and only a URL the user gave at the Interview counts as their agreement: ask for the live link in the Interview (CHECKPOINT 1) batch, then run the capture block once, right after the Interview, with `SNAP_REMOTE=yes` (it passes `--allow-remote`) for that URL only. **It never asks mid-run and never waits:** a remote link the user did not give at the Interview (one found in the repo, on a page or in a stream's work) is never captured: put it in the report and a `- [ ] snapshot: <url> needs the owner's yes at the next Interview` line in `checklist.md`, and the stream goes on without a baseline. Hand the stream `page.html`, `screenshot.png` and the `skipped` list in `manifest.json` (a scripted or canvas-drawn animated background does not survive the copy: describe it from the screenshot); the stream's gate never waits on it. Skip this for non-UI work, where it is advisory. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
SNAP_URL='<the live link the stream begins from>'; case "$SNAP_URL" in '<'*) echo "SNAP_URL is still the placeholder: put the live link the stream begins from in place of <the live link the stream begins from>" >&2;; esac
SNAP_OUT='<the snapshot folder, e.g. .claude/marathon/<run>/snapshots/<s>>'; case "$SNAP_OUT" in '<'*) echo "SNAP_OUT is still the placeholder: put the snapshot folder, e.g. .claude/marathon/<run>/snapshots/<s> in place of <the snapshot folder, e.g. .claude/marathon/<run>/snapshots/<s>>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js page-snapshot plan --url "$SNAP_URL" --out "$SNAP_OUT"; RC=$?; (exit $RC); fi
```

```bash
SNAP_URL='<the live link the stream begins from>'; case "$SNAP_URL" in '<'*) echo "SNAP_URL is still the placeholder: put the live link the stream begins from in place of <the live link the stream begins from>" >&2;; esac
SNAP_OUT='<the snapshot folder, e.g. .claude/marathon/<run>/snapshots/<s>>'; case "$SNAP_OUT" in '<'*) echo "SNAP_OUT is still the placeholder: put the snapshot folder, e.g. .claude/marathon/<run>/snapshots/<s> in place of <the snapshot folder, e.g. .claude/marathon/<run>/snapshots/<s>>" >&2;; esac
SNAP_REMOTE='<yes only when plan said needs_consent and the user gave this URL at the Interview, else no>'; case "$SNAP_REMOTE" in yes|no) ;; *) echo "SNAP_REMOTE is still the placeholder: put yes or no in place of <yes only when plan said needs_consent and the user gave this URL at the Interview, else no>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else ALLOW=''; [ "$SNAP_REMOTE" = yes ] && ALLOW='--allow-remote'; node .claude/helpers/kit/cli.js page-snapshot capture --url "$SNAP_URL" --out "$SNAP_OUT" $ALLOW; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer (`plan`: the files the capture will write; `capture`: `captured: true` with the paths of `page.html`, `screenshot.png` and `manifest.json`; `network_idle: false` means a late asset was left out and listed in `skipped`, and the copy is still written). Exit 1 is wrong input or a page that could not load (a bad URL, an HTTP error, a page that did not answer in time, or, in remote mode, a network that only allows egress through a proxy: remote mode connects directly and ignores `HTTP_PROXY` and `HTTPS_PROXY`): note it in the report and go on without a baseline. Exit 2 is a refusal by the network policy (a remote URL without `--allow-remote`, an unsupported scheme, credentials in the URL, a remote page that led the browser to a private address): never retry with `SNAP_REMOTE=yes` for a URL not given at the Interview; note it in the report and go on. Exit 4 means playwright is not installed or its browser cannot start: say so in one line and skip the snapshot; the printed `reason` says which cause (playwright older than 1.48, which needs an upgrade rather than an install, or a browser that cannot apply the remote address guard are also exit 4), so report that `reason`. The step is advisory: whatever it prints, the run goes on.

## ⛔ CHECKPOINT 1: Interview (HIL — once)

**🎨 Design brief (UI / landing page / animation work only):** When the task is UI, landing page or animation work, ask the missing design brief in this single interview batch and log assumptions instead of stalling: write what is known as JSON `{kind: landing|ui|motion, answers: {offer, primary_action, audience, objections, proof, brand, references}}` to `"$BRIEF"`, run the block once and ask every question `questions` prints in as few AskUserQuestion calls as it takes (at most 4 questions each, one call after another in this round: the brief is one batch, the one exception to asking one question at a time), write the answers into the brief JSON, then run the block again and record the stated assumptions `assume` prints for the gaps the owner left open (never stall on them). Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
BRIEF='<the brief JSON you wrote>'; [ -f "$BRIEF" ] || echo "BRIEF is still the placeholder or does not exist: put the path of the brief JSON you wrote in place of <the brief JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-brief questions --file "$BRIEF"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-brief assume --file "$BRIEF"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🎯 Fidelity finish line (UI streams with a reference design only):** When a stream builds UI from a reference design, add the line `{"id": "fidelity_<s>", "label": "<s>: reference fidelity met", "type": "bool", "op": "is", "value": true, "owner": "build", "stream": "<s>", "source": "measure:fidelity_<s>"}` to the finish line you show the owner, so the blocking fidelity score in 4.3b decides the stream's gate. Skip this for non-UI streams.

**🎬 Showcase or website (animation work only):** When the task is animating a design, ask the showcase-versus-website question here and record the motion map per section: write `{request, has_site_codebase, sections: [{id, kind, has_visual}], mode?}` to `"$MOTION"` and run the motion plan: it says showcase or website (`assumed: true` means ask the owner to confirm) and maps each section to its motion; record that map. Skip this for non-animation work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
MOTION='<the sections JSON you wrote>'; [ -f "$MOTION" ] || echo "MOTION is still the placeholder or does not exist: put the path of the sections JSON you wrote in place of <the sections JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js motion-plan --file "$MOTION"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🧭 Direction brief (advisory, UI / landing page / dashboard streams only):** When a stream builds UI, a landing page or a dashboard, derive its five-line direction (product, character, world, moments, signature) from the product and confirm it in this single interview batch: `template` prints what each line asks, and `from-brief --file "$BRIEF"` prefills product from the design brief above and returns the other four as questions (`todo: true`; delete the `BRIEF` and `from-brief` lines when there is no brief). Propose an answer for each line from what the product is and put the five lines to the owner in the same batch as the design brief ("Confirm or change"), never as a later question. Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
BRIEF='<the design brief JSON>'; [ -f "$BRIEF" ] || echo "BRIEF is still the placeholder or does not exist: put the path of the design brief JSON in place of <the design brief JSON>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction template; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction from-brief --file "$BRIEF"; RC=$?; (exit $RC); fi
```

Then write the confirmed lines as `Product: ...`, `Character: ...`, `World: ...`, `Moments: ...`, `Signature: ...` to `"$DIRECTION"`, check them, and put them in the stream plan once `ok` is true:

```bash
DIRECTION='<the direction file you wrote>'; [ -f "$DIRECTION" ] || echo "DIRECTION is still the placeholder or does not exist: put the path of the direction file you wrote in place of <the direction file you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction check --file "$DIRECTION"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer (`check` exits 0 even when `ok` is false: fix each `problems` row with its `fix` and check again); exit 1 is wrong input (an unknown key, a brief that is not a design brief): fix it, never read it as a pass. The step is advisory: the interview goes on.

**🧹 Slop finish line (UI / landing page / dashboard streams only, only when the kit is installed):** When a stream builds UI, a landing page or a dashboard, run the block for it: when `.claude/helpers/kit/cli.js` exists it prints the line `{"id": "slop_<s>", "label": "<s>: no unresolved slop signs", "type": "bool", "op": "is", "value": true, "owner": "build", "stream": "<s>", "source": "measure:slop_<s>"}` with the stream's name in place of `<s>`; add that printed line to the finish line you show the owner, so the blocking slop audit in 4.3c decides the stream's gate. When the kit is missing the block prints no line and says so: add no `slop_<s>` line, say so in one line and go on (only the kit's slop audit records that measure, so the line could never be met). Skip this for non-UI streams. Before running the block, put the stream's name in place of the `NAME='<...>'` placeholder at its top.

```bash
STREAM='<the stream name>'; case "$STREAM" in '<'*) echo "STREAM is still the placeholder: put the stream name in place of <the stream name>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): no slop_$STREAM finish line added, the slop audit is skipped, advisory"; (exit 0); else case "$STREAM" in '<'*|'') echo "slop finish line refused: STREAM is still the placeholder or empty" >&2; (exit 1);; *) printf '{"id": "slop_%s", "label": "%s: no unresolved slop signs", "type": "bool", "op": "is", "value": true, "owner": "build", "stream": "%s", "source": "measure:slop_%s"}\n' "$STREAM" "$STREAM" "$STREAM" "$STREAM";; esac; fi
```

Exit 0 with a printed line: add it as is. Exit 0 with "kit not installed": add nothing. Exit 1: the placeholder is still there; fill it.

**🔗 Live link (UI / landing page streams only):** When a stream builds or redesigns UI or a landing page and begins from a live link, ask for that link in this single interview batch: the URL, and a yes or no for capturing it if it is a remote site (an outbound network call to that site). A yes given here is the only agreement the capture needs. Right after the Interview, run the Live page snapshot capture block under CHECKPOINT 0: Search for each agreed remote link, with `SNAP_REMOTE=yes` for that URL only; a no, or no link, means no capture and the stream goes on without a baseline.

## ⛔ CHECKPOINT 2: Kickoff (HIL — the last question)

**🩺 Slop triage and refine-only option (advisory, UI / landing page / dashboard streams only):** When a stream redesigns UI, a landing page or a dashboard that already exists, grade the existing screen before the kickoff question: scan it into `"$AUDIT"` and `grade` it (heavy, light or refine-only, with `why` and a `plan`). Add one line per such stream to the USER GATE question below ("<stream>: <grade>, <why>") and offer its `confirm.options` there, "Only refine, keep the design" included, so this stays the last question. After the answer, record it per stream with the second block (state in `.claude/marathon/<run-id>/triage-<s>.json`): "Only refine, keep the design" is recorded as `refine-only`, and that stream's loop then makes only the listed refinements and no redesign. Skip this for non-UI streams and for screens that do not exist yet. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
SCREEN='<the existing screen file>'; [ -f "$SCREEN" ] || echo "SCREEN is still the placeholder or does not exist: put the path of the existing screen file in place of <the existing screen file>" >&2
AUDIT='<a new file path for the audit JSON>'; case "$AUDIT" in '<'*) echo "AUDIT is still the placeholder: put a new file path for the audit JSON in place of <a new file path for the audit JSON>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$AUDIT" in '<'*|'') echo "scan refused: AUDIT is still the placeholder, no audit file written" >&2; (exit 1);; *) node .claude/helpers/kit/cli.js slop-audit scan --file "$SCREEN" > "$AUDIT"; RC=$?; (exit $RC);; esac; fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$AUDIT" in '<'*|'') echo "grade refused: AUDIT is still the placeholder" >&2; (exit 1);; *) node .claude/helpers/kit/cli.js slop-triage grade --file "$AUDIT"; RC=$?; (exit $RC);; esac; fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the grade; exit 1 is wrong input (an empty or binary screen file, an audit file that is not `slop-audit scan` output): report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the kickoff goes on.

After the owner answers, record it per stream (`GRADE` is the `grade` printed, `CHOICE` the option the owner picked):

```bash
TRIAGE_STATE='<a path for the triage state file>'; case "$TRIAGE_STATE" in '<'*) echo "TRIAGE_STATE is still the placeholder: put a path for the triage state file in place of <a path for the triage state file>" >&2;; esac
GRADE='<the grade that grade printed>'; case "$GRADE" in '<'*) echo "GRADE is still the placeholder: put the grade that grade printed in place of <the grade that grade printed>" >&2;; esac
CHOICE='<the option the user picked, word for word>'; case "$CHOICE" in '<'*) echo "CHOICE is still the placeholder: put the option the user picked, word for word in place of <the option the user picked, word for word>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-triage confirm --state "$TRIAGE_STATE" --grade "$GRADE" --choice "$CHOICE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-triage gate --state "$TRIAGE_STATE"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. `confirm` exit 0 recorded a yes, and `gate` then exits 0 with the `grade` to build to (`refine-only`: only the listed refinements, no redesign). `confirm` exit 2 is "Change the direction": any earlier yes is revoked and `gate` exits 2; grade again once the new direction is written down. `confirm` exit 1 saying the revoke may have failed means the old answer still stands; any other exit 1 is wrong input: fix it. The gate is advisory in this workflow: the kickoff goes on.

## ⛔ CHECKPOINT 4: Loop — per stream, until the build gate is met

**4.3b Design kit (UI / landing page / animation streams only).** When the stream builds UI, a landing page or animation, run these each loop pass inside the worktree; skip all of it for non-UI streams. Delete the lines for inputs this task does not have (no layer export, no looping visuals, no tagline) before running the block; a placeholder warning followed by `ENOENT` means that line should have been removed, not that you should invent the input. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
TAGLINE='<the tagline text file>'; [ -f "$TAGLINE" ] || echo "TAGLINE is still the placeholder or does not exist: put the path of the tagline text file in place of <the tagline text file>" >&2
PAGE='<the page or copy file>'; [ -f "$PAGE" ] || echo "PAGE is still the placeholder or does not exist: put the path of the page or copy file in place of <the page or copy file>" >&2
LAYERS='<the layers JSON you wrote>'; [ -f "$LAYERS" ] || echo "LAYERS is still the placeholder or does not exist: put the path of the layers JSON you wrote in place of <the layers JSON you wrote>" >&2
ENTRANCE_GROUPS='<the groups JSON you wrote>'; [ -f "$ENTRANCE_GROUPS" ] || echo "ENTRANCE_GROUPS is still the placeholder or does not exist: put the path of the groups JSON you wrote in place of <the groups JSON you wrote>" >&2
STORIES='<the stories JSON you wrote>'; [ -f "$STORIES" ] || echo "STORIES is still the placeholder or does not exist: put the path of the stories JSON you wrote in place of <the stories JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js word-reveal emit --text-file "$TAGLINE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js sample-content lint --file "$PAGE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js layer-place --file "$LAYERS"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js entrance --file "$ENTRANCE_GROUPS"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js keyframes check --file "$STORIES"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js keyframes emit; RC=$?; (exit $RC); fi
```

Build the tagline section as the word reveal `word-reveal emit` prints; replace each placeholder `sample-content lint` flags; place exported layer images at the `layer-place` positions; apply the `entrance` timeline and stagger; build looping stories on the shared-clock keyframe engine (`keyframes check` must say `ok: true`, then `keyframes emit` prints the engine). The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer; exit 1 is wrong input: fix it. These are advisory: the loop goes on.

**🎯 Reference frame fidelity (BLOCKING for UI / animation work with a reference design):** When the task is UI or animation work with a reference design, render the still with motion off (take the screenshot with `prefers-reduced-motion: reduce` emulated, which the word reveal and entrance CSS honour by showing their end state, and each keyframe story held at its own local t=0, its design state: read the loop at clock `loop_ms - offset_ms` for that story) to `"$ACTUAL"`, export the reference to `"$REF"`, list the containers as `[{id, x, y, w, h}]` in `"$REGIONS"`, and score them with blurred PSNR. Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
REF='<the reference PNG>'; [ -f "$REF" ] || echo "REF is still the placeholder or does not exist: put the path of the reference PNG in place of <the reference PNG>" >&2
ACTUAL='<the rendered still PNG>'; [ -f "$ACTUAL" ] || echo "ACTUAL is still the placeholder or does not exist: put the path of the rendered still PNG in place of <the rendered still PNG>" >&2
REGIONS='<the containers JSON you wrote>'; [ -f "$REGIONS" ] || echo "REGIONS is still the placeholder or does not exist: put the path of the containers JSON you wrote in place of <the containers JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js fidelity --ref "$REF" --actual "$ACTUAL" --regions "$REGIONS"; RC=$?; (exit $RC); fi
```

Exit 0: the frame and every container meet the target, go on. **Exit 2 stops: a score under target is an unmet build gate, and the stream is not done until it passes**: record every score with `cli.js record measure key=fidelity_<s> value=false` (exit 2) or `value=true` (exit 0). The stream's finish line carries `{"id": "fidelity_<s>", "label": "<s>: reference fidelity met", "type": "bool", "op": "is", "value": true, "owner": "build", "stream": "<s>", "source": "measure:fidelity_<s>"}` (added at the Interview for every UI stream with a reference design), so the scripted gate (4.8) stays unmet until the latest score passes; test runs never write this measure, and a fix round (4.7 → 4.4) on such a stream scores fidelity again before 4.4; fix the regions it lists with `pass: false` (a low `structural_psnr` means a misplaced layer, a high one a small offset) and score again. Exit 1 is wrong input (size mismatch, not a PNG): fix it and score again, never read it as a pass. With no kit it is skipped like every kit step.

**4.3c Unslop kit (UI / landing page / dashboard streams only).** When the stream builds UI, a landing page or a dashboard, run the steps below inside the worktree on each loop pass, after 4.3b and before 4.4; skip all of them for non-UI streams. Each is advisory except the image generation gate and the slop audit, which block.

**🎚️ Design tokens (advisory, UI streams only):** When the stream builds UI, a landing page or a dashboard and the project has no design system of its own, pull spacing, color, radius and motion values from the token sheet: `emit` prints them as CSS custom properties (once per stream, into the stream's stylesheet; `TOKEN_KIND` is `landing` or `app`, `HUE` the brand hue), and `check --file "$CSS"` lints the stream's stylesheet against the sheet each pass: fix each `issues` row (off-grid spacing, heavy weights, a second accent, extra shadows). When the project already has a system, use it and skip this. Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
TOKEN_KIND='<app or landing>'; case "$TOKEN_KIND" in '<'*) echo "TOKEN_KIND is still the placeholder: put app or landing in place of <app or landing>" >&2;; esac
HUE='<the brand hue, 0 to 359>'; case "$HUE" in '<'*) echo "HUE is still the placeholder: put the brand hue, 0 to 359 in place of <the brand hue, 0 to 359>" >&2;; esac
CSS='<the stream stylesheet>'; [ -f "$CSS" ] || echo "CSS is still the placeholder or does not exist: put the path of the stream stylesheet in place of <the stream stylesheet>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-tokens emit --kind "$TOKEN_KIND" --hue "$HUE" --format css; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-tokens check --file "$CSS"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer (`check` exits 0 even with issues: fix them on this pass); exit 1 is wrong input: fix it, never read it as a pass. The step is advisory: the loop goes on.

**📐 Ordered redline passes (advisory, UI / landing page / dashboard streams only):** When the stream builds UI, a landing page or a dashboard, run one ordered pass per loop iteration, from spacing to motion (spacing, color, icons, copy, type, layout, details, visuals, motion): `next --state "$PASSES"` names this iteration's pass (keep the progress file in `.claude/marathon/<run-id>/passes-<s>.json`), apply it across the whole screen, then `mark` it (second block). When the triage grade is refine-only, make only its listed refinements instead. Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
PASSES='<a path for the passes progress file>'; case "$PASSES" in '<'*) echo "PASSES is still the placeholder: put a path for the passes progress file in place of <a path for the passes progress file>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes plan; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes next --state "$PASSES"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer; a `next` with `ok: false` names a `problem` (a pass unknown, repeated or out of order in the progress file) and its `fix`: repair the file as `fix` says. `next: null` means all nine are done. Exit 1 is a broken progress file: fix it, never read it as a pass. The step is advisory: the loop goes on.

After the pass is finished across the whole screen, record it (`PASS` is the pass id `next` printed):

```bash
PASSES='<a path for the passes progress file>'; case "$PASSES" in '<'*) echo "PASSES is still the placeholder: put a path for the passes progress file in place of <a path for the passes progress file>" >&2;; esac
PASS='<the pass id next printed>'; case "$PASS" in '<'*) echo "PASS is still the placeholder: put the pass id next printed in place of <the pass id next printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes mark --state "$PASSES" --pass "$PASS"; RC=$?; (exit $RC); fi
```

`mark` exit 0 recorded the pass and names the `next` one; exit 2 refused a pass that is not the next in order or is already done (the file is left as it was): do the pass `next` names first. Exit 1 is an unknown pass id or a broken file. Advisory: the loop goes on.

**🖼️ Visual direction (advisory; landing page streams only):** When the stream builds a landing page, choose the visual style and write the prompt recipe only after the screen works without it: write the screen context to `"$VISUAL_CTX"` (`{screen, has_product_ui, works_without_visual, slot, direction}`) and run `decide`: until `works_without_visual` is true it says no visual (build the screen first). Skip this for non-UI work and dashboards, where it is advisory. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
VISUAL_CTX='<the screen context JSON you wrote>'; [ -f "$VISUAL_CTX" ] || echo "VISUAL_CTX is still the placeholder or does not exist: put the path of the screen context JSON you wrote in place of <the screen context JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js visual-direction decide --file "$VISUAL_CTX"; RC=$?; (exit $RC); fi
```

When a visual is needed, write `{sentence, style: photo|illustration|render|collage, palette: [hex], aspect}` to `"$VISUAL_PROMPT"` and print the recipe: it checks the one-sentence brief and prints the `prompt`, `negative`, `size` and `placement` the image gate below asks about:

```bash
VISUAL_PROMPT='<the prompt context JSON you wrote>'; [ -f "$VISUAL_PROMPT" ] || echo "VISUAL_PROMPT is still the placeholder or does not exist: put the path of the prompt context JSON you wrote in place of <the prompt context JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js visual-direction prompt --file "$VISUAL_PROMPT"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input (a sentence that fails the sentence check, an unknown key, a bad palette or aspect): fix it, never read it as a pass. The step is advisory: the loop goes on.

**🌗 Glyph and duotone effects (advisory; landing page streams with a hero image only):** When the stream builds a landing page with a hero image, apply a single duotone or glyph treatment (or halftone or dither) to the main visual only, in the visuals pass: set `EFFECT`, `PALETTE` (the page's ink and paper colors) and `SELECTOR` (the hero image), `check` the palette contrast and paste the snippet `emit` prints. Never more than one treatment, never on other images. Skip this for non-UI work and for a hero with no image. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
EFFECT='<glyph, halftone, dither or duotone>'; case "$EFFECT" in '<'*) echo "EFFECT is still the placeholder: put glyph, halftone, dither or duotone in place of <glyph, halftone, dither or duotone>" >&2;; esac
PALETTE='<the ink and paper colors as #hex,#hex, dark first>'; case "$PALETTE" in '<'*) echo "PALETTE is still the placeholder: put the ink and paper colors as #hex,#hex, dark first in place of <the ink and paper colors as #hex,#hex, dark first>" >&2;; esac
SELECTOR='<the CSS selector of the hero image>'; case "$SELECTOR" in '<'*) echo "SELECTOR is still the placeholder: put the CSS selector of the hero image in place of <the CSS selector of the hero image>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects list; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects check --kind "$EFFECT" --palette "$PALETTE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects emit --kind "$EFFECT" --palette "$PALETTE" --selector "$SELECTOR"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer (`check` warns when the contrast is under 3 and still exits 0: pick colors further apart); exit 1 is wrong input (an unknown kind, a bad palette, a third color for halftone, an unsafe selector): fix it, never read it as a pass. The step is advisory: the loop goes on.

**🛑 Image generation gate (BLOCKING for UI / landing page streams that generate an image):** When the stream is UI or landing page work and an image would be generated (a paid image service or any image tool), require approval of the prompt, model and size first. No image service may be called until `image-gate check` exits 0 for that exact request. Write the prompt to `"$PROMPT_FILE"`, set `IMG_MODEL` and `IMG_SIZE` (WxH) to what the image tool will be sent and `IMG_ASSET` to the relative project path the result is saved to, and keep the ledger in `"$IMG_STATE"` (`.claude/kit/image-gate.json`). `request` queues one yes/no `question` that shows the service, model, size, estimated cost and file name first and the prompt after them. **Never ask it in the middle of the loop and never wait for it** (no question tool here: the loop runs unattended): while the request is pending, put the empty slot (the slot block below) in place of the image, add the request to `checklist.md` as a human job (`- [ ] image <id>: yes or no for <asset>`, with the question in the report), and the loop goes on. Approvals are collected only at the run's existing human-in-the-loop points: the once-only Interview (when the image is already known then, put the printed question in that batch) or the end-of-run report and handoff, where pending requests are listed once under "Waiting on human". Only after the owner's yes is recorded with `approve` may a later loop pass run `check` and, after `check` exits 0, call the image service. Skip this when no image is generated, and for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line, then queue the same yes/no in plain words with the prompt, model and size as that `checklist.md` line, leave the slot empty, and call no image tool before a yes given at one of those points.

```bash
PROMPT_FILE='<the prompt text file you wrote>'; [ -f "$PROMPT_FILE" ] || echo "PROMPT_FILE is still the placeholder or does not exist: put the path of the prompt text file you wrote in place of <the prompt text file you wrote>" >&2
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_MODEL='<the model the image tool will be sent>'; case "$IMG_MODEL" in '<'*) echo "IMG_MODEL is still the placeholder: put the model the image tool will be sent in place of <the model the image tool will be sent>" >&2;; esac
IMG_SIZE='<the size the image tool will be sent, WxH>'; case "$IMG_SIZE" in '<'*) echo "IMG_SIZE is still the placeholder: put the size the image tool will be sent, WxH in place of <the size the image tool will be sent, WxH>" >&2;; esac
IMG_ASSET='<the project path the image is saved to, e.g. assets/generated/hero.png>'; case "$IMG_ASSET" in '<'*) echo "IMG_ASSET is still the placeholder: put the project path the image is saved to, e.g. assets/generated/hero.png in place of <the project path the image is saved to, e.g. assets/generated/hero.png>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate request --state "$IMG_STATE" --prompt-file "$PROMPT_FILE" --model "$IMG_MODEL" --size "$IMG_SIZE" --asset "$IMG_ASSET"; RC=$?; (exit $RC); fi
```

Exit 0 queued the request (`id`, `status: pending`, `question`, `next`): do not ask it now; place the slot and go on. Asking again for the same request returns the same record, and `reroll: true` means it was already used: change the prompt instead of rerolling the same one. Exit 1 is wrong input (an empty prompt or one with hidden control characters, an absolute, `..` or temporary asset path): fix it.

While the request is pending, leave an empty slot of the image's exact layout size (`SLOT_W`, `SLOT_H`, `SLOT_RADIUS`) in its place and go on with the loop:

```bash
SLOT_W='<the image width in px>'; case "$SLOT_W" in '<'*) echo "SLOT_W is still the placeholder: put the image width in px in place of <the image width in px>" >&2;; esac
SLOT_H='<the image height in px>'; case "$SLOT_H" in '<'*) echo "SLOT_H is still the placeholder: put the image height in px in place of <the image height in px>" >&2;; esac
SLOT_RADIUS='<the layout radius in px>'; case "$SLOT_RADIUS" in '<'*) echo "SLOT_RADIUS is still the placeholder: put the layout radius in px in place of <the layout radius in px>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate slot --width "$SLOT_W" --height "$SLOT_H" --radius "$SLOT_RADIUS"; RC=$?; (exit $RC); fi
```

When the owner answers at the Interview or at the end-of-run handoff, record a yes (a later loop pass then claims it with `check` before the call):

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate approve --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
```

On a no, record the decline and leave an empty slot of the image's exact layout size (`SLOT_W`, `SLOT_H`, `SLOT_RADIUS`) in its place:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
SLOT_W='<the image width in px>'; case "$SLOT_W" in '<'*) echo "SLOT_W is still the placeholder: put the image width in px in place of <the image width in px>" >&2;; esac
SLOT_H='<the image height in px>'; case "$SLOT_H" in '<'*) echo "SLOT_H is still the placeholder: put the image height in px in place of <the image height in px>" >&2;; esac
SLOT_RADIUS='<the layout radius in px>'; case "$SLOT_RADIUS" in '<'*) echo "SLOT_RADIUS is still the placeholder: put the layout radius in px in place of <the layout radius in px>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate decline --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate slot --width "$SLOT_W" --height "$SLOT_H" --radius "$SLOT_RADIUS"; RC=$?; (exit $RC); fi
```

Declined means an empty slot, not a stalled loop: the stream goes on with the slot. Put the `slot` `html` and `css` on the page (no text inside it) and the prompt, model, size and file name in the final report, never on the page. `approve` and `decline` exit 2 when the request was already answered.

Right before the image call, claim the approval with the exact request about to be sent (the same prompt file, model, size and asset):

```bash
PROMPT_FILE='<the prompt text file you wrote>'; [ -f "$PROMPT_FILE" ] || echo "PROMPT_FILE is still the placeholder or does not exist: put the path of the prompt text file you wrote in place of <the prompt text file you wrote>" >&2
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_MODEL='<the model the image tool will be sent>'; case "$IMG_MODEL" in '<'*) echo "IMG_MODEL is still the placeholder: put the model the image tool will be sent in place of <the model the image tool will be sent>" >&2;; esac
IMG_SIZE='<the size the image tool will be sent, WxH>'; case "$IMG_SIZE" in '<'*) echo "IMG_SIZE is still the placeholder: put the size the image tool will be sent, WxH in place of <the size the image tool will be sent, WxH>" >&2;; esac
IMG_ASSET='<the project path the image is saved to, e.g. assets/generated/hero.png>'; case "$IMG_ASSET" in '<'*) echo "IMG_ASSET is still the placeholder: put the project path the image is saved to, e.g. assets/generated/hero.png in place of <the project path the image is saved to, e.g. assets/generated/hero.png>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 2); else node .claude/helpers/kit/cli.js image-gate check --state "$IMG_STATE" --prompt-file "$PROMPT_FILE" --model "$IMG_MODEL" --size "$IMG_SIZE" --asset "$IMG_ASSET"; RC=$?; (exit $RC); fi
```

**Exit 2 stops: do not call the image tool.** The `status` says why: pending (still queued: keep the slot and go on; never ask mid-loop), declined (use the slot), claimed or used (this approval is spent: request again), unknown (the prompt, model, size or asset changed since the yes: request again and ask again), mismatch. Exit 0 claimed the approval for this one call: send the image tool exactly `show.prompt`, `show.model` and `show.size`, and save the image to `show.asset`. Exit 1 is wrong input or a broken ledger: fix it, never read it as a yes. Without the kit the exit 2 means no recorded approval: ask the yes/no in plain words at the Interview or the end-of-run handoff (never mid-loop); on a yes the call may go ahead, on a no leave the slot empty.

After the call, when an image was made, mark the request used:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate used --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
```

When the call failed before any image was made, release the claim once, so `check` may claim it again without a new yes:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate release --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
```

`used` and `release` exit 0 on success and exit 2 on a refused change (release works once per request; after that a failed call needs a new request and a new yes). Before the final report, list every request still pending, claimed or declined:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate report --state "$IMG_STATE"; RC=$?; (exit $RC); fi
```

Put each `report` row (prompt, model, size, `save_as`) in the final report. This step is blocking: with the kit installed, no image call happens without a `check` that exited 0.

**🧹 Slop audit (BLOCKING for UI / landing page / dashboard streams):** When the stream builds UI, a landing page or a dashboard, run the slop audit on every changed screen file of the stream each loop pass, all of them in one run of the block: put every changed screen file in `SCREENS`, one path per line. The block runs `scan --strict --file` on each file (one `hits` row per sign with its `fix`) and records one `slop_<s>` measure for the whole pass; fix the hits on this pass and check the `manual` signs by eye. **A fix round (4.7 → 4.4) on a UI stream that touched a screen file runs this block again before 4.4, over every changed screen file of the stream (the whole set, not only the fixed file)**, so the gate never reads the clean `slop_<s>` recorded before the fix. Skip this for non-UI streams, where it is advisory. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
STREAM='<the stream name>'; case "$STREAM" in '<'*) echo "STREAM is still the placeholder: put the stream name in place of <the stream name>" >&2;; esac
SCREENS='<every changed screen file of the stream, one path per line>'; case "$SCREENS" in '<'*) echo "SCREENS is still the placeholder: put every changed screen file of the stream, one path per line in place of <every changed screen file of the stream, one path per line>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-audit signs; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$STREAM|$SCREENS" in '<'*|*'|<'*|'|'*|*'|') echo "slop audit refused: STREAM or SCREENS is still the placeholder or empty, nothing recorded" >&2; (exit 1);; *) ALL=0; N=0; while IFS= read -r SCREEN; do [ -n "$SCREEN" ] || continue; N=$((N+1)); echo "== $SCREEN"; node .claude/helpers/kit/cli.js slop-audit scan --strict --file "$SCREEN"; RC=$?; if [ $RC -eq 1 ]; then ALL=1; elif [ $RC -ne 0 ] && [ $ALL -ne 1 ]; then ALL=2; fi; done <<< "$SCREENS"; [ $N -gt 0 ] || ALL=1; if [ $ALL -eq 0 ]; then V=true; else V=false; fi; node .claude/helpers/marathon/cli.js record measure key="slop_$STREAM" value=$V > /dev/null || ALL=1; echo "slop audit: $N file(s) scanned, worst exit $ALL, recorded slop_$STREAM=$V"; (exit $ALL);; esac; fi
```

The block prints one `== <file>` line and that file's scan JSON per file, then one summary line. It records one measure for the whole pass: `cli.js record measure key=slop_<s> value=true` only when every file's scan exited 0, otherwise `cli.js record measure key=slop_<s> value=false` (one dirty file makes the whole pass false, whatever order the files come in). Never scan the files one by one with separate records: the gate reads the latest measure, so a clean file recorded after a dirty one would hide it. Exit 0: no sign the scan can see in any file. **Exit 2 stops: unresolved signs are an unmet build gate, and the stream is not done until one pass scans every changed screen file clean.** The stream's finish line carries `{"id": "slop_<s>", "label": "<s>: no unresolved slop signs", "type": "bool", "op": "is", "value": true, "owner": "build", "stream": "<s>", "source": "measure:slop_<s>"}` (added at the Interview for every UI stream when the kit is installed), so the scripted gate (4.8) stays unmet until a whole pass is clean. Exit 1 is wrong input (an empty, binary or oversize file, an empty `SCREENS`, an unfilled placeholder) and records `value=false` when it got as far as scanning: fix it, never read it as a pass.

**🎞️ Story video authoring (advisory; UI streams that ship a redesign story only):** When the stream redesigns UI and its plan ships a before-and-after story video (decided at the Interview: never ask about it in the loop), author the story once, on the loop pass where `redline-passes next` reports every pass done, from the original screen: write the screen as it was at the stream's base to `"$ORIGINAL"` (`git show <base>:<screen file>`), write three to five CSS-only steps that take it to the redesigned screen to `"$STORY_PLAN"` (start from `story-plan template`; each spacing or corner step with a redline naming the slop it removes; the `format` and `credit` from the plan), run `check` and fix every `problems` row by its `message` until `ok` is true, and `emit` the page to `"$STORY_OUT"` in the stream's worktree. **It never asks mid-loop and never waits**: a story the loop cannot make pass (or a plan that names no format or credit) is written down, not asked: put the `problems` (or a `- [ ] story: <what is missing>` line in `checklist.md`) in the end-of-run report and go on; a missing credit only gets the default credit, as the `credit-missing` note says. Hand-off: put the `out` and `format` emit printed in the stream's report, and render the video as the Story video renderer step in /pt's Build checkpoint (CHECKPOINT 5) does (its `STORY` is `out` and its `STORY_FORMAT` the printed `format`: `--format wide` for a wide story); without ffmpeg give the `play` URL. Skip this when the plan ships no story, and for non-UI work, where it is advisory. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
STORY_PLAN='<the story JSON you wrote>'; [ -f "$STORY_PLAN" ] || echo "STORY_PLAN is still the placeholder or does not exist: put the path of the story JSON you wrote in place of <the story JSON you wrote>" >&2
ORIGINAL='<the original screen HTML>'; [ -f "$ORIGINAL" ] || echo "ORIGINAL is still the placeholder or does not exist: put the path of the original screen HTML in place of <the original screen HTML>" >&2
STORY_OUT='<the story page HTML path to write>'; case "$STORY_OUT" in '<'*) echo "STORY_OUT is still the placeholder: put the story page HTML path to write in place of <the story page HTML path to write>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan check --file "$STORY_PLAN"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan emit --file "$STORY_PLAN" --page "$ORIGINAL" --out "$STORY_OUT"; RC=$?; (exit $RC); fi
```

The block runs two commands, so read each one's own output, not the block's final status. `check` exits 0 even when `ok` is false: read `ok` and `problems`, never the exit code, as the verdict. `emit` exit 0 wrote the page (`out`, `bytes`, `duration_ms`, `steps`, `format`, `stripped`). Exit 1 is a story that is not ok, wrong input or an `--out` that is the `--page` or `--file` itself: fix it on this pass, never read it as a pass. The step is advisory: the loop goes on without the story, and the stream's gate never waits on it.

## Completion Checklist

**✅ Do-not list and final checklist (advisory, UI / landing page / dashboard streams only):** When a stream built UI, a landing page or a dashboard, confirm the do-not limits and the template-fit test before closing it: `list` prints the do-not limits and the closing checklist (each with how to check it), and `check` compares the screen before the stream (`"$BEFORE"`, from the stream's base) with the screen after it (`"$AFTER"`) and runs the swap-the-product-name template test on the new copy. For a new screen, run `template-test --name "$PRODUCT_NAME" --file "$AFTER"` instead. Skip this for non-UI streams. If `.claude/helpers/kit/cli.js` is missing, say so in one line and go on.

```bash
BEFORE='<the screen file before the change>'; [ -f "$BEFORE" ] || echo "BEFORE is still the placeholder or does not exist: put the path of the screen file before the change in place of <the screen file before the change>" >&2
AFTER='<the screen file after the change>'; [ -f "$AFTER" ] || echo "AFTER is still the placeholder or does not exist: put the path of the screen file after the change in place of <the screen file after the change>" >&2
PRODUCT_NAME='<the product name>'; case "$PRODUCT_NAME" in '<'*) echo "PRODUCT_NAME is still the placeholder: put the product name in place of <the product name>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redesign-checklist list; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redesign-checklist check --before "$BEFORE" --after "$AFTER" --name "$PRODUCT_NAME"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer: put each `violations` row and a failing `template` test in the stream's closing note and fix what you can before `/bc`; exit 1 is wrong input: fix it, never read it as a pass. The step is advisory: the run goes on.
