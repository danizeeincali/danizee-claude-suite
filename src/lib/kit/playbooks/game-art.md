# Game art, effects and screens

For work that makes or changes drawings, characters, sounds, effects or the screens of a game. /w-plan-tdd-swarm and
/w-marathon point here at the step named in each section: read only that section.

Records are JSON files. Start one from its template (`node .claude/helpers/kit/cli.js game-check template <name>`,
`art-brief template`, `art-lint template`), write it with the Write tool, and fill it only from what you saw or measured
in the running product. Paths in a record are read from the project root. If the kit is missing, do each step by hand:
the lists below say everything the commands check.

## Plan: the brief and one approved sample

1. Write the brief: where the art is seen and its smallest size in px, the view angle, the drawing size of each kind,
   what is see-through, the style file, the edges, how it moves, and the existing screenshots or drawings that set the
   direction. `art-brief check --file <brief>` lists what is missing (advisory;
   the style file may still be to come, since Spec makes it).
2. Make one strong sample, the hero item or the character. Put it at its real size on a real screenshot, not on white
   and not enlarged.
3. Show it to the owner and wait: this is the one step that asks. Write their words in `target.approved.quote` and copy
   `target.sample_sha256` from the check's output. If the sample changes later, the approval lapses, so ask again.
4. Match everything after that to the sample: edit from it, or draw beside it.

When the owner says how something should feel instead of what to build, `art-brief effects "<their words>"` lists
effects that can give that feeling and what goes wrong with each. Pick one or two, not the row, and keep the owner's
words in the plan. The table by hand: sparkle is a few glints, rewarding is a quick squash and a burst that grows with the value,
punchy is a freeze and a small shake, magical is one aura, cinematic is a short sequence with a quiet beat, cozy is warm
lights and cool shadows. Keep each for the moments that earn it, and give reduced motion a still version.

As the build of a /w-marathon stream, or when the owner has already approved this look in their own words, do not ask
again: quote that approval. When nobody is there to ask, queue the question for the end-of-run report and go on with
work that does not depend on it.

## Spec: one style file

Colours, the range of line widths, the drawing size and the smallest size live in one JSON file (`art-lint template`).
Drawings name roles from it and page styles use the same values. When the product keeps them in code, write the JSON
from that code in the export script, so there is still one source. A new look is a new style file, never edits spread
through the drawings.

## Tests: effects come back to rest

For each effect that moves, scales, shakes, freezes or flashes something, a headless test:

1. fires it, fires it again about 30 ms later, and samples each value it changes until it should be still;
2. checks that each value is back at rest in time, measured in real time also when the effect freezes the game;
3. starts a new round (or changes the screen) in the middle of the effect, and checks nothing was carried over.

Write the samples to a record (`game-check template feedback`), each time the test runs: Review checks the one from the
finished build. Afterwards somebody plays it: whether a hit feels right,
and whether a tap during a freeze still counts, is not something this test can say.

## Review: screens, text, art, playtest, feel

- **States and sizes** (`screens.json`): default, empty, loading, error and locked, on phone, tablet and desktop. Take a
  picture of each and look at it: the text fits, buttons show their state, the first action is free. A state the screen
  cannot be in gets a `skip` with the reason; default never does. Count new console errors. An action that gives or
  costs something of value is checked on the server; say so, or say that there is none.
- **Readable text** (`text.json`): evaluate what `game-check probe` prints in the page, with every kind of tile and
  button showing. Do it again with the root font size at 200%. Boxes grow with their words. The floor is 11 px on a phone
  and higher on a screen seen from further away (`--min-text 24` on a television); check that one on the real device.
- **Effects** (`feedback.json`): the record of the test above, from the finished build.
- **Art** (`style.json` and `art/`): export each drawing as an SVG file. `art-lint check` finds colours outside the style,
  odd line widths, a wrong drawing size, a file no browser can show, links, scripts and animations, and duplicates. `art-lint sheet` lays them out at real size,
  double and large; `--zoom <file>:<x>,<y>,<w>,<h>` enlarges a region. The lint cannot see whether a sock looks like a
  sock: open the sheet, or screenshot it, and look.
- **Playtest** (`playtest.json`): one entry for each person who played, from watching or from what they said, never
  invented. The ranking counts players, and a problem met before the first action weighs most.

- **Senses** (`channels.json`, advisory): one row for each event, such as a merge, a reward, a level up, a warning. `must`
  is the design: which of screen, vibration and sound it has to reach. `fired` is what really answered when it was
  played, on a device that can vibrate or with the calls recorded. Not every event needs all three: an ordinary tap that
  shakes the phone wears people out. One row for each changed event, and every event once before a release.
- **Motion** (`motion.json`, advisory): stop the clock and capture 6 to 12 frames in a row, 1/60 s apart. In a blank page,
  call the function `game-check script compare` prints with the frames as data URLs and a box for each area, in
  the pictures' own pixels (page pixels times the screen's scale); save its `sheet` and look at
  it, and put its `regions` in the record. Mark what should be calm (`calm`): more than a fifth of it changing in most
  frames is too fast. A jump in one frame means something pops; when it should, say why in `jump_ok`. Before anything is
  drawn, `parts` says how far each part moves in a frame: its speed over the frames per second, and for a pattern made
  of noise its scroll speed over the noise's scale.
- **Cost** (`cost.json`, advisory): on the slowest device at hand, call the function `game-check script timer` prints, once
  while the effect runs and once with it off, in the same place in the game. Repeat a short effect
  for as long as it measures, or most of what it sees is the game at rest. A fast computer proves nothing about a
  phone: name the device. If it is too slow, cut what players notice least first: how much of the screen it covers, the
  size its layer is drawn at, then how often it updates.

## Verification: look and listen in the running game

`assets.json`, one entry for each new or changed asset, with evidence from the running product:

- **art:** no halo around it, readable at the size players see
- **backdrop:** no seams, and what stands on it stays readable
- **sound:** the tail is not cut off, and the level fits the other sounds
- **music:** the loop point is smooth, the end is not cut off, and the level leaves room for the effects

When you cannot listen, record the output and measure it: the last samples near zero, the peak beside the other sounds.
Give that file as the evidence and say it was measured, not heard.

## CHECKPOINT 4: an art stream in a marathon

Each loop pass: export the drawings, `art-lint check`, then `art-lint sheet` and look at it. Fix the drawing, never the
style file. The approval of the sample is settled at the Interview; the loop never asks for it. A question about the
look goes in the end-of-run report.
