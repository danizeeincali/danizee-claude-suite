# UI, landing page and animation playbook for /pt

/w-plan-tdd-swarm (/pt) points here at each checkpoint where these steps apply. Read only the section for the
checkpoint you are at, and only when the task is UI, landing page, dashboard or animation work; a step whose own
condition does not match the task is skipped. Every step names its kit verb, its exit codes and whether it is
advisory or blocking. The blocking ones (reference frame fidelity score, image generation gate, slop audit, do-not
list and final checklist) stop the flow on exit 2 exactly as they say. "CHECKPOINT n" means /pt's checkpoint of that
number.

## Search

**📸 Live page snapshot (advisory; UI redesign that starts from a live URL only):** When the task redesigns UI (a screen, landing page or dashboard) and starts from only a live URL, save a static HTML copy and a screenshot of that page first, to work on and to compare against. Put the URL in `SNAP_URL` and a folder in `SNAP_OUT` (for example `.claude/kit/snapshots/<name>`) and run `plan` (no browser, no network): it prints `local`, `needs_consent` and the `out_files`. A `file://`, `localhost` or `127.0.0.1` page needs no flag: set `SNAP_REMOTE=no`. Any other URL (`needs_consent: true`) is an outbound network call to that site and the assets it loads: set `SNAP_REMOTE=yes`, which passes `--allow-remote`, only when the user gave this URL themselves in the task, since the URL the user gave is that agreement. A URL you found yourself (in a file, a search result, a link on a page) is not: ask the user before capturing it, and capture nothing on a no. Then run `capture`, work on `page.html` (scripts, iframes and handlers are taken out, so nothing runs or loads when it is opened), compare against `screenshot.png`, and read the `skipped` list in `manifest.json` (a scripted or canvas-drawn animated background does not survive the copy: describe it from the screenshot). **When /pt runs as the build of a /w-marathon stream** (/w-marathon 4.3 says so), skip this step and never ask: /w-marathon took the baseline at its own CHECKPOINT 0: Search. Skip this when the task does not start from a live page, and for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
SNAP_URL='<the live URL the redesign starts from>'; case "$SNAP_URL" in '<'*) echo "SNAP_URL is still the placeholder: put the live URL the redesign starts from in place of <the live URL the redesign starts from>" >&2;; esac
SNAP_OUT='<the snapshot folder, e.g. .claude/kit/snapshots/home>'; case "$SNAP_OUT" in '<'*) echo "SNAP_OUT is still the placeholder: put the snapshot folder, e.g. .claude/kit/snapshots/home in place of <the snapshot folder, e.g. .claude/kit/snapshots/home>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js page-snapshot plan --url "$SNAP_URL" --out "$SNAP_OUT"; RC=$?; (exit $RC); fi
```

```bash
SNAP_URL='<the live URL the redesign starts from>'; case "$SNAP_URL" in '<'*) echo "SNAP_URL is still the placeholder: put the live URL the redesign starts from in place of <the live URL the redesign starts from>" >&2;; esac
SNAP_OUT='<the snapshot folder, e.g. .claude/kit/snapshots/home>'; case "$SNAP_OUT" in '<'*) echo "SNAP_OUT is still the placeholder: put the snapshot folder, e.g. .claude/kit/snapshots/home in place of <the snapshot folder, e.g. .claude/kit/snapshots/home>" >&2;; esac
SNAP_REMOTE='<yes only when plan said needs_consent and the user gave this URL themselves, else no>'; case "$SNAP_REMOTE" in yes|no) ;; *) echo "SNAP_REMOTE is still the placeholder: put yes or no in place of <yes only when plan said needs_consent and the user gave this URL themselves, else no>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else ALLOW=''; [ "$SNAP_REMOTE" = yes ] && ALLOW='--allow-remote'; node .claude/helpers/kit/cli.js page-snapshot capture --url "$SNAP_URL" --out "$SNAP_OUT" $ALLOW; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer (`plan`: the files the capture will write; `capture`: `captured: true` with the paths of `page.html`, `screenshot.png` and `manifest.json`; `network_idle: false` means a late asset was left out and listed in `skipped`, and the copy is still written). Exit 1 is wrong input or a page that could not load (a bad URL, an HTTP error, a page that did not answer in time, or, in remote mode, a network that only allows egress through a proxy: remote mode connects directly and ignores `HTTP_PROXY` and `HTTPS_PROXY`): report it and go on without a snapshot. Exit 2 is a refusal by the network policy (a remote URL without `--allow-remote`, an unsupported scheme, credentials in the URL, a remote page that led the browser to a private address): never retry with `SNAP_REMOTE=yes` for a URL the user did not give; report it and go on. Exit 4 means playwright is not installed or its browser cannot start: say so in one line and skip the snapshot; the printed `reason` says which cause (playwright older than 1.48, which needs an upgrade rather than an install, or a browser that cannot apply the remote address guard are also exit 4), so report that `reason` (the Browser check screenshot above is the fallback). The step is advisory: whatever it prints, the workflow goes on.

## Interview

**🎨 Design brief (UI / landing page / animation work only):** When the task is UI, landing page or animation work, batch every missing brief item (audience, offer, brand, references) into this one interview round: write what is known as JSON `{kind: landing|ui|motion, answers: {offer, primary_action, audience, objections, proof, brand, references}}` to `"$BRIEF"`, run the block once and ask every question `questions` prints in as few AskUserQuestion calls as it takes (at most 4 questions each, one call after another in this round: the brief is one batch, the one exception to asking one question at a time), write the answers into the brief JSON, then run the block again and record the stated assumptions `assume` prints for the gaps the owner left open (never stall on them). Skip this for non-UI work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
BRIEF='<the brief JSON you wrote>'; [ -f "$BRIEF" ] || echo "BRIEF is still the placeholder or does not exist: put the path of the brief JSON you wrote in place of <the brief JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-brief questions --file "$BRIEF"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-brief assume --file "$BRIEF"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🩺 Slop triage and refine-only gate (advisory, UI / landing page / dashboard work only):** When the task is UI, landing page or dashboard work on a screen that already exists, grade the existing screen before any edit: scan it into `"$AUDIT"` and grade that file: `grade` says heavy, light or refine-only (no slop), with `why`, a `plan` and a `confirm` question. Ask `confirm.question` with its `options` in this interview (one AskUserQuestion) so the user confirms the direction, then record the answer with the second block, keeping the state next to the spec (`.claude/plans/YYYY-MM-DD-[name]-triage.json`). "Only refine, keep the design" is recorded as `refine-only`: the build then makes only the refinements the grade listed (at most three) and no redesign. Skip this for non-UI work and for a screen that does not exist yet. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
SCREEN='<the existing screen file>'; [ -f "$SCREEN" ] || echo "SCREEN is still the placeholder or does not exist: put the path of the existing screen file in place of <the existing screen file>" >&2
AUDIT='<a new file path for the audit JSON>'; case "$AUDIT" in '<'*) echo "AUDIT is still the placeholder: put a new file path for the audit JSON in place of <a new file path for the audit JSON>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$AUDIT" in '<'*|'') echo "scan refused: AUDIT is still the placeholder, no audit file written" >&2; (exit 1);; *) node .claude/helpers/kit/cli.js slop-audit scan --file "$SCREEN" > "$AUDIT"; RC=$?; (exit $RC);; esac; fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else case "$AUDIT" in '<'*|'') echo "grade refused: AUDIT is still the placeholder" >&2; (exit 1);; *) node .claude/helpers/kit/cli.js slop-triage grade --file "$AUDIT"; RC=$?; (exit $RC);; esac; fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the grade; exit 1 is wrong input (an empty or binary screen file, an audit file that is not `slop-audit scan` output): report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the interview goes on.

After the user answers, record it (`GRADE` is the `grade` printed, `CHOICE` the option the user picked):

```bash
TRIAGE_STATE='<a path for the triage state file>'; case "$TRIAGE_STATE" in '<'*) echo "TRIAGE_STATE is still the placeholder: put a path for the triage state file in place of <a path for the triage state file>" >&2;; esac
GRADE='<the grade that grade printed>'; case "$GRADE" in '<'*) echo "GRADE is still the placeholder: put the grade that grade printed in place of <the grade that grade printed>" >&2;; esac
CHOICE='<the option the user picked, word for word>'; case "$CHOICE" in '<'*) echo "CHOICE is still the placeholder: put the option the user picked, word for word in place of <the option the user picked, word for word>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-triage confirm --state "$TRIAGE_STATE" --grade "$GRADE" --choice "$CHOICE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-triage gate --state "$TRIAGE_STATE"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. `confirm` exit 0 recorded a yes, and `gate` then exits 0 with the `grade` to build to (`refine-only`: only the listed refinements, no redesign). `confirm` exit 2 is "Change the direction": any earlier yes is revoked and `gate` exits 2; grade again once the new direction is written down. `confirm` exit 1 saying the revoke may have failed means the old answer still stands; any other exit 1 is wrong input: fix it. The gate is advisory in this workflow: the interview goes on.

## Plan

**🎬 Showcase or website (animation work only):** When the task is animating a design, decide first whether it is a standalone showcase or a website section: write `{request, has_site_codebase, sections: [{id, kind, has_visual}], mode?}` to `"$MOTION"` and run the motion plan: it says showcase or website (`assumed: true` means ask the owner to confirm) and maps each section to its motion; record that map. Skip this for non-animation work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
MOTION='<the sections JSON you wrote>'; [ -f "$MOTION" ] || echo "MOTION is still the placeholder or does not exist: put the path of the sections JSON you wrote in place of <the sections JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js motion-plan --file "$MOTION"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🧭 Direction brief (advisory, UI / landing page / dashboard work only):** When the task is UI, landing page or dashboard work, write the five-line direction into the plan before any visual change: product (what it is and who it is for, in plain words), character (two or three traits), world (the place its colors, materials and type are borrowed from), moments (at most two places that carry the accent) and signature (one small concrete detail that is unmistakably this product). `template` prints what each line asks, with an example; `from-brief --file "$BRIEF"` prefills product from the design brief of CHECKPOINT 1 and leaves the other four as questions (`todo: true`; delete the `BRIEF` and `from-brief` lines when there is no brief). Skip this for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
BRIEF='<the design brief JSON>'; [ -f "$BRIEF" ] || echo "BRIEF is still the placeholder or does not exist: put the path of the design brief JSON in place of <the design brief JSON>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction template; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction from-brief --file "$BRIEF"; RC=$?; (exit $RC); fi
```

Then write the five lines as `Product: ...`, `Character: ...`, `World: ...`, `Moments: ...`, `Signature: ...` to `"$DIRECTION"`, check them, and copy them into the plan once `ok` is true:

```bash
DIRECTION='<the direction file you wrote>'; [ -f "$DIRECTION" ] || echo "DIRECTION is still the placeholder or does not exist: put the path of the direction file you wrote in place of <the direction file you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js direction check --file "$DIRECTION"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer (`check` exits 0 even when `ok` is false: fix each `problems` row with its `fix` and check again); exit 1 is wrong input (an unknown key, a brief that is not a design brief): fix it, never read it as a pass. The step is advisory: the plan goes on.

**🖼️ Visual direction (advisory; landing page or empty-state work only):** When the task is a landing page or an empty state, decide whether the screen needs a visual before any image is made or generated: write `{screen: landing|dashboard|app|empty-state, has_product_ui, works_without_visual, slot: hero|empty-state|section, direction: {world, character}}` (world and character from the direction brief) to `"$VISUAL_CTX"` and run `decide`: `needed: false` means no visual (a dashboard or app gets none outside an empty state, and a screen that does not work without the visual yet gets none until it does); otherwise `kind` says product-shot, scene or object. Skip this for dashboards and non-UI work, where it is advisory. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
VISUAL_CTX='<the screen context JSON you wrote>'; [ -f "$VISUAL_CTX" ] || echo "VISUAL_CTX is still the placeholder or does not exist: put the path of the screen context JSON you wrote in place of <the screen context JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js visual-direction decide --file "$VISUAL_CTX"; RC=$?; (exit $RC); fi
```

When a visual is needed, write it as one plain sentence `{"sentence": "..."}` to `"$VISUAL_SENTENCE"` and check it; put the sentence into the plan once `ok` is true. No image is generated in the plan:

```bash
VISUAL_SENTENCE='<the sentence JSON you wrote>'; [ -f "$VISUAL_SENTENCE" ] || echo "VISUAL_SENTENCE is still the placeholder or does not exist: put the path of the sentence JSON you wrote in place of <the sentence JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js visual-direction sentence --file "$VISUAL_SENTENCE"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer (`sentence` exits 0 even when `ok` is false: fix each `problems` row, such as more than 30 words, style words like stunning or glowing, or no concrete subject, and check again); exit 1 is wrong input (an unknown key, a context that is not a JSON object): fix it, never read it as a pass. The step is advisory: the plan goes on.

## Spec

**🧱 Landing page section order (landing page work only):** When the task is a landing page, write the spec as the fixed numbered section sequence `plan` prints (hero, argument, objection handling, the final CTA repeating the hero CTA); `check --file "$SPEC"` lists `missing` and `out_of_order` sections. Skip this for non-landing work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
SPEC='<the spec file>'; [ -f "$SPEC" ] || echo "SPEC is still the placeholder or does not exist: put the path of the spec file in place of <the spec file>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js landing-sections plan; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js landing-sections check --format md --file "$SPEC"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🖼️ Sacred background (animation work with a photo or texture background only):** When the task is animating a design whose background is a photo or texture, write the spec rule that the background is left exactly as designed: put `{selector, container: {w, h}, image: {w, h}, scale_mode, transform?}` in `"$BG"` and add the sizing rules of the `raw_css` it prints (background-size, background-position, background-repeat) to the element's original `background-image` declaration in the spec; that declaration stays exactly as it was exported, and nothing else about the background changes. A rotated or skewed transform exits 1: keep the original export. Skip this for other work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
BG='<the background JSON you wrote>'; [ -f "$BG" ] || echo "BG is still the placeholder or does not exist: put the path of the background JSON you wrote in place of <the background JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js bg-fill css --file "$BG"; RC=$?; (exit $RC); fi
```

Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🎚️ Design tokens (advisory, UI / landing page / dashboard specs only):** When the task is UI, landing page or dashboard work and the project has no design system of its own (no token file, theme or Tailwind config that sets spacing, color and type), write the spec's starting values from the token sheet: `emit` prints CSS custom properties for spacing on a 4px grid, one tinted neutral ramp, text roles that pass contrast, one accent, type, radii, shadows and motion. Set `TOKEN_KIND` to `landing` for a landing page and `app` for an app or dashboard and `HUE` to the brand hue, then copy the `css` it prints into the spec as the token block with each `contrast` ratio. When the project already has a system, use it and skip this. Skip this for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
TOKEN_KIND='<app or landing>'; case "$TOKEN_KIND" in '<'*) echo "TOKEN_KIND is still the placeholder: put app or landing in place of <app or landing>" >&2;; esac
HUE='<the brand hue, 0 to 359>'; case "$HUE" in '<'*) echo "HUE is still the placeholder: put the brand hue, 0 to 359 in place of <the brand hue, 0 to 359>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js design-tokens emit --kind "$TOKEN_KIND" --hue "$HUE" --format css; RC=$?; (exit $RC); fi
```

Exit 0 printed the sheet; exit 1 is wrong input (a hue outside 0 to 359, a kind other than app or landing): fix it, never read it as a pass. The step is advisory: the spec goes on.

**🎞️ Story video authoring (advisory and optional; only when a before-and-after story video is requested for a UI redesign):** When the task redesigns UI and the user asks for a before-and-after story video, spec the story page here, from the original screen: three to five steps, each one only a CSS change layered on the steps before it (values change in place, structure never does), each spacing or corner step with a redline naming the slop it removes, on one timeline of at most ten seconds. `template` prints a story that passes `check`: write your own from it to `"$STORY_PLAN"` (`format` `square` or `wide`, a `credit` naming the author), then run the second block: `check` lists each `problems` row with its `code`, `step` and a `message` that says how to fix it (fix every one until `ok` is true; `notes` are advisory), and `emit` builds the story page from `"$ORIGINAL"` (the original screen's HTML, before the redesign) into `"$STORY_OUT"`. Add the story's steps (`timeline`) to the spec. Hand-off: the Story video renderer in the Build checkpoint (CHECKPOINT 5) renders that page: put the `out` emit printed in its `STORY` and the `format` it printed in its `STORY_FORMAT` (`--format wide` for a wide story: story-render reads the duration but not the format). **When /pt runs as the build of a /w-marathon stream** (/w-marathon 4.3 says so), skip this step and never ask about a video: /w-marathon 4.3c authors the story after the passes, unattended. Skip this when no video was asked for, and for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan template; RC=$?; (exit $RC); fi
```

```bash
STORY_PLAN='<the story JSON you wrote>'; [ -f "$STORY_PLAN" ] || echo "STORY_PLAN is still the placeholder or does not exist: put the path of the story JSON you wrote in place of <the story JSON you wrote>" >&2
ORIGINAL='<the original screen HTML>'; [ -f "$ORIGINAL" ] || echo "ORIGINAL is still the placeholder or does not exist: put the path of the original screen HTML in place of <the original screen HTML>" >&2
STORY_OUT='<the story page HTML path to write>'; case "$STORY_OUT" in '<'*) echo "STORY_OUT is still the placeholder: put the story page HTML path to write in place of <the story page HTML path to write>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan check --file "$STORY_PLAN"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-plan emit --file "$STORY_PLAN" --page "$ORIGINAL" --out "$STORY_OUT"; RC=$?; (exit $RC); fi
```

The block runs two commands, so read each one's own output, not the block's final status. `check` exits 0 even when `ok` is false: read `ok` and `problems`, never the exit code, as the verdict. `emit` exit 0 wrote the page (`out`, `bytes`, `duration_ms`, `steps`, `format`, `stripped`: the scripts and links taken out of the original). Exit 1 is a story that is not ok, wrong input (a bad flag, an unreadable, empty or oversize file, JSON that is not an object, a missing `--page`) or an `--out` that is the `--page` or `--file` itself: fix it, never read it as a pass. The step is advisory and optional: the spec goes on without the story.

## Tests

**🎯 Reference frame fidelity (BLOCKING for UI / animation work with a reference design):** When the task is UI or animation work with a reference design, this step only records the expectation here, because no UI exists yet to render: export the reference to `"$REF"`, list the containers as `[{id, x, y, w, h}]` in `"$REGIONS"`, and add the expectation "the rendered still matches the reference in every container" to the test list, with both paths. The blocking score (`node .claude/helpers/kit/cli.js fidelity` with blurred PSNR) runs at the end of CHECKPOINT 5 Build, once the still is rendered and before motion is added; that is where Exit 2 stops the flow. Skip this for non-UI work. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

**🎞️ Deterministic frame capture (animation work only):** When the task is animation work, plan the frame-by-frame capture under a stepped fake clock here so test captures are repeatable: `plan` prints the stepped fake-clock times (`steps_ms`, one per frame); add the expectation "test captures use these steps" to the test list. No page exists yet at this point, so `capture` runs at the end of CHECKPOINT 5 Build, once the page renders. Skip this for non-animation work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js frame-capture plan --fps 30 --frames 60; RC=$?; (exit $RC); fi
```

Exit 0 printed the plan; exit 1 is wrong input. The step is advisory: whatever it prints, the workflow goes on.

## Build

**🎨 Design kit while building (UI / landing page / animation work only):** When the task is UI, landing page or animation work, snap every off-scale font size in `"$CSS"` to the nearest smaller Tailwind step with its paired line height (`type-scale audit` lists each `changes` row); build a large benefit statement (`"$TAGLINE"`) as the scroll-triggered word reveal `word-reveal emit` prints; place each exported layer from `"$LAYERS"` (`{frame, layers: [{id, z, bounds, render_bounds?, image?, clipped_by_parent?, effects_even?, stroke_geometry?, shape?}]}`) at the `left/top/width/height` `layer-place` prints; pick each element group's entrance from `"$ENTRANCE_GROUPS"` (`{groups: [{id, kind, order, covered?, items}]}`) with the stagger `entrance` prints (covered layers arrive last); and drive looping in-page visuals from one shared-clock keyframe engine: `keyframes check` the stories in `"$STORIES"` (`ok: false` lists seams to fix), then `keyframes emit` the engine. Skip what does not apply, and all of it for non-UI work. Delete the lines for inputs this task does not have (no layer export, no looping visuals, no tagline) before running the block; a placeholder warning followed by `ENOENT` means that line should have been removed, not that you should invent the input. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
CSS='<the stylesheet>'; [ -f "$CSS" ] || echo "CSS is still the placeholder or does not exist: put the path of the stylesheet in place of <the stylesheet>" >&2
TAGLINE='<the tagline text file>'; [ -f "$TAGLINE" ] || echo "TAGLINE is still the placeholder or does not exist: put the path of the tagline text file in place of <the tagline text file>" >&2
LAYERS='<the layers JSON you wrote>'; [ -f "$LAYERS" ] || echo "LAYERS is still the placeholder or does not exist: put the path of the layers JSON you wrote in place of <the layers JSON you wrote>" >&2
ENTRANCE_GROUPS='<the groups JSON you wrote>'; [ -f "$ENTRANCE_GROUPS" ] || echo "ENTRANCE_GROUPS is still the placeholder or does not exist: put the path of the groups JSON you wrote in place of <the groups JSON you wrote>" >&2
STORIES='<the stories JSON you wrote>'; [ -f "$STORIES" ] || echo "STORIES is still the placeholder or does not exist: put the path of the stories JSON you wrote in place of <the stories JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js type-scale audit --file "$CSS"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js word-reveal emit --text-file "$TAGLINE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js layer-place --file "$LAYERS"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js entrance --file "$ENTRANCE_GROUPS"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js keyframes check --file "$STORIES"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js keyframes emit; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer; exit 1 is wrong input or a broken state: report it and fix the input, never read it as a pass. The step is advisory: whatever it prints, the workflow goes on.

**🎯 Reference frame fidelity score (BLOCKING for UI / animation work with a reference design):** When the task is UI or animation work with a reference design, run this at the end of Build, once the UI is built: render the still with motion off (take the screenshot with `prefers-reduced-motion: reduce` emulated, which the word reveal and entrance CSS honour by showing their end state, and each keyframe story held at its own local t=0, its design state: read the loop at clock `loop_ms - offset_ms` for that story) to `"$ACTUAL"` and score it against the `"$REF"` and `"$REGIONS"` recorded at CHECKPOINT 4: Tests, with blurred PSNR. Skip this for non-UI work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
REF='<the reference PNG>'; [ -f "$REF" ] || echo "REF is still the placeholder or does not exist: put the path of the reference PNG in place of <the reference PNG>" >&2
ACTUAL='<the rendered still PNG>'; [ -f "$ACTUAL" ] || echo "ACTUAL is still the placeholder or does not exist: put the path of the rendered still PNG in place of <the rendered still PNG>" >&2
REGIONS='<the containers JSON you wrote>'; [ -f "$REGIONS" ] || echo "REGIONS is still the placeholder or does not exist: put the path of the containers JSON you wrote in place of <the containers JSON you wrote>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js fidelity --ref "$REF" --actual "$ACTUAL" --regions "$REGIONS"; RC=$?; (exit $RC); fi
```

Exit 0: the frame and every container meet the target, go on. **Exit 2 stops the flow: do not go on to Review until the score passes**; fix the regions it lists with `pass: false` (a low `structural_psnr` means a misplaced layer, a high one a small offset) and score again. Exit 1 is wrong input (size mismatch, not a PNG): fix it and score again, never read it as a pass. With no kit it is skipped like every kit step.

**🎞️ Deterministic frame capture (animation work only):** When the task is animation work, now that the page renders, record it frame by frame on the stepped fake clock planned at CHECKPOINT 4: Tests into `"$FRAMES"`, so test captures are repeatable. Skip this for non-animation work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (a file:// or localhost URL for `URL`); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
URL='<the file:// or localhost page URL>'
FRAMES='<the output frames directory>'
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js frame-capture capture --url "$URL" --out "$FRAMES" --fps 30 --frames 60; RC=$?; (exit $RC); fi
```

Exit 0 printed the captured frames and `manifest.json`; exit 1 is wrong input or a page that did not load; exit 2 refused a URL that is not file:// or localhost (nothing was fetched); exit 4 means playwright (1.48+ with its Chromium) is not usable: report the printed `reason` and fall back to plain screenshots. The step is advisory: whatever it prints, the workflow goes on.

**📐 Ordered redline passes (advisory, UI / landing page / dashboard work only):** When the task builds or redesigns UI, landing page or dashboard screens, apply the nine passes `plan` prints in that order (spacing, color, icons, copy, type, layout, details, visuals, motion), finishing each one across the whole screen before the next starts: `next --state "$PASSES"` names the pass to do now, and `mark` records it once done (second block), so the order holds across sessions. When the triage grade is refine-only, make only its listed refinements instead. When nearly every line changes, `next --all-at-once` gives the remaining passes as one `batch`, still applied and marked in order. Skip this for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
PASSES='<a path for the passes progress file>'; case "$PASSES" in '<'*) echo "PASSES is still the placeholder: put a path for the passes progress file in place of <a path for the passes progress file>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes plan; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes next --state "$PASSES"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer; a `next` with `ok: false` names a `problem` (a pass unknown, repeated or out of order in the progress file) and its `fix`: repair the file as `fix` says. `next: null` means all nine are done. Exit 1 is a broken progress file: fix it, never read it as a pass. The step is advisory: the build goes on.

After the pass is finished across the whole screen, record it (`PASS` is the pass id `next` printed):

```bash
PASSES='<a path for the passes progress file>'; case "$PASSES" in '<'*) echo "PASSES is still the placeholder: put a path for the passes progress file in place of <a path for the passes progress file>" >&2;; esac
PASS='<the pass id next printed>'; case "$PASS" in '<'*) echo "PASS is still the placeholder: put the pass id next printed in place of <the pass id next printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redline-passes mark --state "$PASSES" --pass "$PASS"; RC=$?; (exit $RC); fi
```

`mark` exit 0 recorded the pass and names the `next` one; exit 2 refused a pass that is not the next in order or is already done (the file is left as it was): do the pass `next` names first. Exit 1 is an unknown pass id or a broken file. Advisory: the build goes on.

**🌗 Glyph and duotone effects (advisory; a landing page hero image only):** When the task is a landing page whose hero image needs to match the palette, offer the user one treatment for the main visual only: glyph, halftone, dither or duotone (`list` says when each fits); never more than one, and never on other images. Set `EFFECT` to the kind, `PALETTE` to the page's ink and paper colors and `SELECTOR` to the hero image: `check` reports the contrast between the darkest and lightest color, and `emit` prints the `html`, `css` and `js` snippet to paste into the page. Skip this for other work and for a hero with no image. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
EFFECT='<glyph, halftone, dither or duotone>'; case "$EFFECT" in '<'*) echo "EFFECT is still the placeholder: put glyph, halftone, dither or duotone in place of <glyph, halftone, dither or duotone>" >&2;; esac
PALETTE='<the ink and paper colors as #hex,#hex, dark first>'; case "$PALETTE" in '<'*) echo "PALETTE is still the placeholder: put the ink and paper colors as #hex,#hex, dark first in place of <the ink and paper colors as #hex,#hex, dark first>" >&2;; esac
SELECTOR='<the CSS selector of the hero image>'; case "$SELECTOR" in '<'*) echo "SELECTOR is still the placeholder: put the CSS selector of the hero image in place of <the CSS selector of the hero image>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects list; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects check --kind "$EFFECT" --palette "$PALETTE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js image-effects emit --kind "$EFFECT" --palette "$PALETTE" --selector "$SELECTOR"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer (`check` warns when the contrast is under 3 and still exits 0: pick colors further apart); exit 1 is wrong input (an unknown kind, a bad palette, a third color for halftone, an unsafe selector): fix it, never read it as a pass. The step is advisory: the build goes on.

**🛑 Image generation gate (BLOCKING for UI / landing page work that generates an image):** When the task is UI or landing page work and an image would be generated (a paid image service or any image tool), show the prompt, model and size and wait for approval first. No image service may be called until `image-gate check` exits 0 for that exact request. Write the prompt to `"$PROMPT_FILE"`, set `IMG_MODEL` and `IMG_SIZE` (WxH) to what the image tool will be sent and `IMG_ASSET` to the relative project path the result is saved to, and keep the ledger in `"$IMG_STATE"` (`.claude/kit/image-gate.json`). `request` prints one yes/no `question` that shows the service, model, size, estimated cost and file name first and the prompt after them: put it to the user exactly as printed (AskUserQuestion) and wait for the answer. **When /pt runs as the build of a /w-marathon stream** (/w-marathon 4.3 says so when it hands over the stream's plan and skips to the Plan gate), put that stream's name in `MT_STREAM` (otherwise `none`): then never ask and never wait (the loop runs unattended): queue the request as /w-marathon 4.3c says (place the empty slot from its pending-slot block, add `- [ ] image <id>: yes or no for <asset>` to the run's `checklist.md`, put the question in the report) and go on; the block prints that reminder. Skip this when no image is generated, and for non-UI work. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line, then ask the same yes/no in plain words with the prompt, model and size, and call no image tool before a yes.

```bash
PROMPT_FILE='<the prompt text file you wrote>'; [ -f "$PROMPT_FILE" ] || echo "PROMPT_FILE is still the placeholder or does not exist: put the path of the prompt text file you wrote in place of <the prompt text file you wrote>" >&2
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_MODEL='<the model the image tool will be sent>'; case "$IMG_MODEL" in '<'*) echo "IMG_MODEL is still the placeholder: put the model the image tool will be sent in place of <the model the image tool will be sent>" >&2;; esac
IMG_SIZE='<the size the image tool will be sent, WxH>'; case "$IMG_SIZE" in '<'*) echo "IMG_SIZE is still the placeholder: put the size the image tool will be sent, WxH in place of <the size the image tool will be sent, WxH>" >&2;; esac
IMG_ASSET='<the project path the image is saved to, e.g. assets/generated/hero.png>'; case "$IMG_ASSET" in '<'*) echo "IMG_ASSET is still the placeholder: put the project path the image is saved to, e.g. assets/generated/hero.png in place of <the project path the image is saved to, e.g. assets/generated/hero.png>" >&2;; esac
MT_STREAM='<the /w-marathon stream name when /w-marathon 4.3 runs /pt as its build, else none>'; case "$MT_STREAM" in '<'*) echo "MT_STREAM is still the placeholder: put the /w-marathon stream name when /w-marathon 4.3 runs /pt as its build, else none in place of <the /w-marathon stream name when /w-marathon 4.3 runs /pt as its build, else none>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then case "$MT_STREAM" in none|'') echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes";; *) echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: inside /w-marathon stream $MT_STREAM: do not ask: queue the yes or no with the prompt, model and size in plain words in checklist.md, leave the slot empty, and call no image tool before a yes";; esac; (exit 0); else node .claude/helpers/kit/cli.js image-gate request --state "$IMG_STATE" --prompt-file "$PROMPT_FILE" --model "$IMG_MODEL" --size "$IMG_SIZE" --asset "$IMG_ASSET"; RC=$?; case "$MT_STREAM" in none|'') ;; *) [ $RC -ne 0 ] || echo "inside /w-marathon stream $MT_STREAM: do not ask and do not wait: place the empty slot, add '- [ ] image <id>: yes or no for $IMG_ASSET' to checklist.md, put the question in the report, and go on" >&2;; esac; (exit $RC); fi
```

Exit 0 printed the request (`id`, `status: pending`, `question`, `next`); asking again for the same request returns the same record, and `reroll: true` means it was already used: change the prompt instead of rerolling the same one. Exit 1 is wrong input (an empty prompt or one with hidden control characters, an absolute, `..` or temporary asset path): fix it.

On yes, record the approval:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate approve --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
```

On no, record the decline and leave an empty slot of the image's exact layout size (`SLOT_W`, `SLOT_H`, `SLOT_RADIUS`) in its place:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
SLOT_W='<the image width in px>'; case "$SLOT_W" in '<'*) echo "SLOT_W is still the placeholder: put the image width in px in place of <the image width in px>" >&2;; esac
SLOT_H='<the image height in px>'; case "$SLOT_H" in '<'*) echo "SLOT_H is still the placeholder: put the image height in px in place of <the image height in px>" >&2;; esac
SLOT_RADIUS='<the layout radius in px>'; case "$SLOT_RADIUS" in '<'*) echo "SLOT_RADIUS is still the placeholder: put the layout radius in px in place of <the layout radius in px>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate decline --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate slot --width "$SLOT_W" --height "$SLOT_H" --radius "$SLOT_RADIUS"; RC=$?; (exit $RC); fi
```

Declined means an empty slot plus the prompt in the report, and the build goes on. Put the `slot` `html` and `css` on the page (no text inside it) and the prompt, model, size and file name in the final report, never on the page. `approve` and `decline` exit 2 when the request was already answered.

Right before the image call, claim the approval with the exact request about to be sent (the same prompt file, model, size and asset):

```bash
PROMPT_FILE='<the prompt text file you wrote>'; [ -f "$PROMPT_FILE" ] || echo "PROMPT_FILE is still the placeholder or does not exist: put the path of the prompt text file you wrote in place of <the prompt text file you wrote>" >&2
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_MODEL='<the model the image tool will be sent>'; case "$IMG_MODEL" in '<'*) echo "IMG_MODEL is still the placeholder: put the model the image tool will be sent in place of <the model the image tool will be sent>" >&2;; esac
IMG_SIZE='<the size the image tool will be sent, WxH>'; case "$IMG_SIZE" in '<'*) echo "IMG_SIZE is still the placeholder: put the size the image tool will be sent, WxH in place of <the size the image tool will be sent, WxH>" >&2;; esac
IMG_ASSET='<the project path the image is saved to, e.g. assets/generated/hero.png>'; case "$IMG_ASSET" in '<'*) echo "IMG_ASSET is still the placeholder: put the project path the image is saved to, e.g. assets/generated/hero.png in place of <the project path the image is saved to, e.g. assets/generated/hero.png>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 2); else node .claude/helpers/kit/cli.js image-gate check --state "$IMG_STATE" --prompt-file "$PROMPT_FILE" --model "$IMG_MODEL" --size "$IMG_SIZE" --asset "$IMG_ASSET"; RC=$?; (exit $RC); fi
```

**Exit 2 stops: do not call the image tool.** The `status` says why: pending (ask first), declined (use the slot), claimed or used (this approval is spent: request again), unknown (the prompt, model, size or asset changed since the yes: request again and ask again), mismatch. Exit 0 claimed the approval for this one call: send the image tool exactly `show.prompt`, `show.model` and `show.size`, and save the image to `show.asset`. Exit 1 is wrong input or a broken ledger: fix it, never read it as a yes. Without the kit the exit 2 means no recorded approval: ask the yes/no in plain words; on a yes the call may go ahead, on a no leave the slot empty.

After the call, when an image was made, mark the request used:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate used --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
```

When the call failed before any image was made, release the claim once, so `check` may claim it again without a new yes:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
IMG_ID='<the id request printed>'; case "$IMG_ID" in '<'*) echo "IMG_ID is still the placeholder: put the id request printed in place of <the id request printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate release --state "$IMG_STATE" --id "$IMG_ID"; RC=$?; (exit $RC); fi
```

`used` and `release` exit 0 on success and exit 2 on a refused change (release works once per request; after that a failed call needs a new request and a new yes). Before the final report, list every request still pending, claimed or declined:

```bash
IMG_STATE='<the gate ledger path, .claude/kit/image-gate.json>'; case "$IMG_STATE" in '<'*) echo "IMG_STATE is still the placeholder: put the gate ledger path, .claude/kit/image-gate.json in place of <the gate ledger path, .claude/kit/image-gate.json>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): gate not kept by the kit: ask the user yes or no with the prompt, model and size in plain words, and call no image tool before a yes"; (exit 0); else node .claude/helpers/kit/cli.js image-gate report --state "$IMG_STATE"; RC=$?; (exit $RC); fi
```

Put each `report` row (prompt, model, size, `save_as`) in the final report. This step is blocking: with the kit installed, no image call happens without a `check` that exited 0.

**🎬 Story video renderer (advisory and optional; only when the user asks for a before-and-after video of a UI redesign):** When the user asks for a before-and-after video of a UI redesign, render the story page (one self-contained HTML page that declares its length with `<meta name="story-duration-ms" content="...">`) to MP4 with the headless browser and ffmpeg: `plan` prints the size, frame count and ffmpeg arguments without rendering, `render` captures the frames on a stepped clock and encodes `"$VIDEO_OUT"` (`STORY_FORMAT` is `wide` for 1920x1080 and `square` for 1080x1080: when the page came from the Story video authoring step at CHECKPOINT 3: Spec, put its `out` in `STORY` and the `format` its `emit` printed in `STORY_FORMAT`, since story-render reads the page's duration but not its format), and `play` prints the URL to watch it live. Skip this when no video was asked for. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
STORY='<the story page HTML>'; [ -f "$STORY" ] || echo "STORY is still the placeholder or does not exist: put the path of the story page HTML in place of <the story page HTML>" >&2
VIDEO_OUT='<the output .mp4 path>'; case "$VIDEO_OUT" in '<'*) echo "VIDEO_OUT is still the placeholder: put the output .mp4 path in place of <the output .mp4 path>" >&2;; esac
STORY_FORMAT='<square or wide, the format story-plan emit printed>'; case "$STORY_FORMAT" in '<'*) echo "STORY_FORMAT is still the placeholder: put square or wide, the format story-plan emit printed in place of <square or wide, the format story-plan emit printed>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-render plan --file "$STORY" --format "$STORY_FORMAT"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-render render --file "$STORY" --out "$VIDEO_OUT" --format "$STORY_FORMAT"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js story-render play --file "$STORY" --format "$STORY_FORMAT"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0 printed the answer (`render`: the `out` path, frame count and bytes; any `blocked_origins` are outside fonts or images missing from the video). Exit 1 is a story page with no or a bad duration, a `STORY_FORMAT` that is still the placeholder or not square or wide (put the format story-plan emit printed, or square when the page did not come from story-plan), or a failed encode (the tail of ffmpeg's stderr is printed): fix it. Exit 4 means ffmpeg with libx264 or playwright is not installed: say so with the `reason` and give the `play` URL instead. The step is advisory and optional: the build goes on without the video.

## Review

**🎨 Design review (UI / landing page / animation work only):** When the change is UI, landing page or animation work, lint the placeholder copy, names, prices and figures in `"$PAGE"` against the believable-content checklist (each `findings` row is a filler phrase to replace), and check that the photo or texture background of `"$BG_SELECTOR"` in `"$CSS"` keeps its original fill and transform and is never animated, swapped or filtered. Skip this for non-UI work. Before running a block, put the real path in place of each `NAME='<...>'` placeholder at its top (the path of a file you wrote with the Write tool holding the CSS selector for `SEL_FILE`: a selector such as `[data-bg='hero']` is page text and never goes into a shell argument); shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
PAGE='<the page or copy file>'; [ -f "$PAGE" ] || echo "PAGE is still the placeholder or does not exist: put the path of the page or copy file in place of <the page or copy file>" >&2
CSS='<the stylesheet>'; [ -f "$CSS" ] || echo "CSS is still the placeholder or does not exist: put the path of the stylesheet in place of <the stylesheet>" >&2
SEL_FILE='<the file holding the background element selector>'; [ -f "$SEL_FILE" ] || echo "SEL_FILE is still the placeholder or does not exist: put the path of the file holding the background element selector in place of <the file holding the background element selector>" >&2
BG_SELECTOR=$(cat "$SEL_FILE")
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js sample-content lint --file "$PAGE"; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js bg-fill guard --file "$CSS" --selector "$BG_SELECTOR"; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. `sample-content lint` always exits 0, so report each of its `findings` rows. `bg-fill guard` exit 0 means the background is clean; it exits 2 when the background is animated, transitioned, swapped or filtered: report each `violations` row as a review finding. Exit 1 is wrong input: report it, never read it as a pass. Both steps are advisory here: the review goes on.

**🧹 Slop audit (BLOCKING for UI / landing page / dashboard work):** When the task is UI, landing page or dashboard work, walk every changed screen against the slop-sign list: `signs` prints the list, and `scan --strict --file "$SCREEN"` (HTML, CSS, JSX or markdown) prints one `hits` row per sign found, with its line and `fix`. Write one line per sign into the review table (the sign, where it is, its fix), fix it and scan again; then check by eye each sign listed in `manual` (scan cannot see those) and write one line for each one present. Run it once per changed screen file. Skip this for non-UI work, where it is advisory. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
SCREEN='<the changed screen file>'; [ -f "$SCREEN" ] || echo "SCREEN is still the placeholder or does not exist: put the path of the changed screen file in place of <the changed screen file>" >&2
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-audit signs; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js slop-audit scan --strict --file "$SCREEN"; RC=$?; (exit $RC); fi
```

Exit 0: no sign the scan can see; check the `manual` signs and go on. **Exit 2 stops the review: unresolved signs are open findings; fix every `hits` row and scan again until it exits 0.** Exit 1 is wrong input (an empty, binary or oversize file): fix it, never read it as a pass.

**✅ Do-not list and final checklist (BLOCKING for UI / landing page / dashboard work):** When the task is UI, landing page or dashboard work, check the redesign against the do-not list and the closing checklist: `list` prints both, each item with how to check it, and you write one line per checklist item in the review. Then compare the screen before the change (`"$BEFORE"`, for example `git show <base>:<file>` saved to a temp file) with the screen after it (`"$AFTER"`) under the product's name: `check --strict` reports each dropped or reordered section, removed form field or link, invented number and new looping motion as a `violations` row, and runs the swap-the-product-name template test on the new copy (`template.generic` lists sentences that would fit any product). For a new screen with no before version, run the second block instead: it runs `template-test --name "$PRODUCT_NAME" --file "$AFTER"` and reads its `pass` field (template-test has no `--strict` and always exits 0), and exits 2 when `pass` is false. Skip this for non-UI work, where it is advisory. Before running a block, put the real path or value in place of each `NAME='<...>'` placeholder at its top; shell variables do not persist between Bash calls, so run the block as one. If `.claude/helpers/kit/cli.js` is missing, say so in one line and continue; the kit is advisory and never blocks a workflow that worked before.

```bash
BEFORE='<the screen file before the change>'; [ -f "$BEFORE" ] || echo "BEFORE is still the placeholder or does not exist: put the path of the screen file before the change in place of <the screen file before the change>" >&2
AFTER='<the screen file after the change>'; [ -f "$AFTER" ] || echo "AFTER is still the placeholder or does not exist: put the path of the screen file after the change in place of <the screen file after the change>" >&2
PRODUCT_NAME='<the product name>'; case "$PRODUCT_NAME" in '<'*) echo "PRODUCT_NAME is still the placeholder: put the product name in place of <the product name>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redesign-checklist list; RC=$?; (exit $RC); fi
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else node .claude/helpers/kit/cli.js redesign-checklist check --before "$BEFORE" --after "$AFTER" --name "$PRODUCT_NAME" --strict; RC=$?; (exit $RC); fi
```

The block runs several commands, so read each command's own output and error line, not the block's final status. Exit 0: no do-not violation and the template test passes; go on. **Exit 2 stops the review: restore what was removed, remove what was invented, rewrite each generic sentence with the product's own nouns, and check again until it exits 0.** Exit 1 is wrong input (an empty, binary or unreadable file, a missing name): fix it, never read it as a pass.

For a new screen (no before version), the template test on its own:

```bash
AFTER='<the new screen file>'; [ -f "$AFTER" ] || echo "AFTER is still the placeholder or does not exist: put the path of the new screen file in place of <the new screen file>" >&2
PRODUCT_NAME='<the product name>'; case "$PRODUCT_NAME" in '<'*) echo "PRODUCT_NAME is still the placeholder: put the product name in place of <the product name>" >&2;; esac
if [ ! -f .claude/helpers/kit/cli.js ]; then echo "kit not installed (.claude/helpers/kit/cli.js missing): step skipped, advisory"; (exit 0); else OUT=$(node .claude/helpers/kit/cli.js redesign-checklist template-test --name "$PRODUCT_NAME" --file "$AFTER"); RC=$?; printf '%s\n' "$OUT"; if [ $RC -eq 0 ]; then printf '%s' "$OUT" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.exit(JSON.parse(s).pass===true?0:2))'; RC=$?; [ $RC -ne 2 ] || echo "template test failed (pass: false): the review stops" >&2; fi; (exit $RC); fi
```

`template-test` exits 0 whatever it finds, so the block reads its `pass` field: `pass: false` stops the review exactly like exit 2 of `check --strict`, and the block exits 2. **Exit 2 stops the review: name the product in the headline or hero and rewrite each `generic` sentence with the product's own nouns, then run it again until it exits 0.** Exit 0: `pass` is true; go on. Exit 1 is wrong input (an empty, binary or unreadable file, a missing name): fix it, never read it as a pass.
