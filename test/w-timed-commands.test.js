/**
 * Tests for the /w-marathon-times (/mtt), /w-bug-hunt (/bh) and /w-chaos-loop (/chaos) command content.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(__dirname);
const commands = getCommands();

for (const [name, alias] of [['w-marathon-times', 'mtt'], ['w-bug-hunt', 'bh'], ['w-chaos-loop', 'chaos']]) {
  describe(`/${name} and /${alias}`, () => {
    const c = () => commands[name].content;

    it('is registered with its header, and the alias hands over to it', () => {
      assert.ok(commands[name], `${name} missing from getCommands()`);
      assert.ok(c().startsWith(`# /${name}\n`));
      assert.ok(commands[alias].content.startsWith(`# /${alias} — alias for /${name}\n`), 'the bbs usage counter reads aliases from this header');
      assert.match(commands[alias].content, new RegExp(`\\.shortcuts:${name}`));
      assert.match(commands[alias].description, new RegExp(`alias for /${name}`));
    });

    it('carries no booster ritual, never TodoWrite, and has no escaped backticks', () => {
      for (const ritual of [/MANDATORY/, /VIOLATION/, /restart workflow/i, /REQUIRED OUTPUT/, /AUTO-PROCEED/, /Workflow INCOMPLETE/]) {
        assert.doesNotMatch(c(), ritual);
        assert.doesNotMatch(commands[alias].content, ritual);
      }
      assert.ok(!c().includes('TodoWrite'));
      assert.ok(!c().includes('\\`'));
    });

    it('takes a duration or a clock time with a zone, read by the deadline script', () => {
      assert.match(c(), /5h/);
      assert.match(c(), /12pm PST/);
      assert.match(c(), /cli\.js deadline parse <time>/);
      assert.match(c(), /deadline set/);
      assert.match(c(), /--mode timed/);
    });

    it('stops on the clock: deadline before every step, nothing new after exit 2, then a wrap-up', () => {
      assert.match(c(), /`cli\.js deadline`/);
      assert.match(c(), /Exit 2 → (go to )?CHECKPOINT 5/);
      assert.match(c(), /Wrap-up/);
      assert.match(c(), /cli\.js finish/);
      assert.match(c(), /--replace/);
      assert.match(c(), /Exit 3/);
    });

    it('splits the time from the arguments and sets a clock time by its absolute form', () => {
      assert.match(c(), /cli\.js deadline split --text-file <file>/);
      assert.match(c(), /--zone <the zone the parse printed>/);
      assert.match(c(), /cli\.js deadline --run <run-id>/);
      assert.match(c(), /`absolute`/);
    });

    it('keeps the marathon guard rails', () => {
      assert.match(c(), /cli\.js budget/);
      assert.match(c(), /non-zero/);
      assert.match(c(), /NEVER weaken|never weaken|NEVER weaken, skip or delete/i);
      assert.match(c(), /never push or merge without the owner's go/i);
      assert.match(c(), /waitingOnHuman/);
      assert.match(c(), /\/bc\b/);
      assert.match(c(), /Nothing, go\./);
      assert.match(c(), /--resume/);
      assert.match(c(), /--status/);
      assert.match(c(), /\.claude\/commands\/\.shortcuts\/w-marathon\.md/, 'shared steps point at the installed /w-marathon file');
      assert.ok(!/fable/i.test(c()));
    });

    it('is installed as a shortcut file equal to the generator output', async () => {
      for (const n of [name, alias]) {
        const file = await fs.readFile(path.join(ROOT, '.claude', 'commands', '.shortcuts', `${n}.md`), 'utf-8');
        assert.equal(file, commands[n].content, `${n}.md is stale: regenerate from dot-shortcuts.js`);
      }
    });
  });
}

describe('/w-marathon-times specifics', () => {
  const c = () => commands['w-marathon-times'].content;
  it('has the timed finish line and the run-out rule', () => {
    assert.match(c(), /reviews\.count/);
    assert.match(c(), /If the backlog runs out/);
    assert.match(c(), /wrap-up\.md/);
  });

  it('every helper brief shows the deadline and the time left', () => {
    assert.match(c(), /Show every helper the real limits\.\*\* Each brief states the deadline \(`deadline_local`\), the minutes of work left \(`work_minutes_left`/);
    assert.match(c(), /`wrap_up_at`\) and its token budget/);
  });

  it('a budget stop leaves the run paused: no helpers, no /bc, no finish', () => {
    assert.match(c(), /After a `budget` exit 2\*\* the run is PAUSED and no helper may start, so there is no `\/bc` and no `cli\.js finish`/);
  });
});

describe('/w-bug-hunt specifics', () => {
  const c = () => commands['w-bug-hunt'].content;
  it('hunts with a Workflow of read-only hunters and one separate check of the claimed bugs per round', () => {
    assert.match(c(), /Workflow tool/);
    assert.match(c(), /export const meta = \{/);
    assert.match(c(), /parallel\(ANGLES\.map/);
    assert.match(c(), /then \*\*one\*\* check of the round's claimed bugs as a batch \(not one verifier per claim\)/);
    assert.equal((c().match(/phase: 'Check'/g) || []).length, 1, 'one check agent per round, not one per row');
    assert.doesNotMatch(c(), /pipeline\(/);
    assert.match(c(), /model: 'opus'/);
    assert.match(c(), /read-only/i);
    assert.match(c(), /The verifier is never the hunter/);
    assert.match(c(), /r && Array\.isArray\(r\.rows\)/, 'a lost hunter never crashes the round');
    assert.match(c(), /found\.flat\(\)\.filter\(Boolean\)/);
  });

  it('the hunter roster is optional: angles are a menu and the lead may hunt alone', () => {
    assert.match(c(), /\*\*Angles:\*\* a menu, not a roster/);
    assert.match(c(), /0 means the lead hunts alone/);
    assert.match(c(), /For a small area the lead hunts itself/);
    assert.match(c(), /give every helper its real limits: its token budget, the deadline and the minutes of work left/);
  });

  it('counts a bug only when a program proves it twice; the rest are leads', () => {
    assert.match(c(), /replay-gate --file/);
    assert.match(c(), /leads\.md/);
    assert.match(c(), /found_by=hunter/);
    assert.match(c(), /--init|init bh-<slug> --mode timed --command w-bug-hunt/);
  });

  it('report-only and unfixable bugs never pin the hunt to one area', () => {
    assert.match(c(), /remove the `open_high` line from `finish-line\.json`/);
    assert.match(c(), /record run kind=unit status=green stream=<area>/);
    assert.match(c(), /state=blocked next="unfixed: <bug titles>"/);
  });

  it('uses the suite workflows and ends with a report', () => {
    assert.match(c(), /\/w-debug/);
    assert.match(c(), /\/w-fix/);
    assert.match(c(), /\/w-security/);
    assert.match(c(), /--report-only/);
    assert.match(c(), /bug-hunt-report\.md/);
    assert.match(c(), /reflect lessons save --role bh --text-file/);
  });
});

describe('/w-chaos-loop specifics', () => {
  const c = () => commands['w-chaos-loop'].content;
  it('starts from invariants with checks, telemetry, a throwaway target and an ask-first list kept in CHAOS.md', () => {
    assert.match(c(), /`CHAOS\.md` at the project root/);
    assert.match(c(), /\*\*Invariants\*\* \(each with its check command\)/);
    assert.match(c(), /\*\*4\.3 Telemetry check\.\*\* Before any fault/);
    assert.match(c(), /rows scanned against rows returned/);
    assert.match(c(), /Never production, a shared service or the owner's own ports and data/);
    assert.match(c(), /A harness that cannot prove where it points does not run/);
  });

  it('proves a break by two identical failed runs and closes a fix only by the same harness passing twice', () => {
    assert.match(c(), /replay-gate --file/);
    assert.match(c(), /found_by=chaos/);
    assert.match(c(), /rerun \*\*the same harness\*\* with the same load and seed, twice/);
    assert.match(c(), /A different scenario passing proves nothing about this one/);
    assert.match(c(), /leads\.md/);
  });

  it('stops for the owner on anything hard to undo, and the reviewer is never the fixer', () => {
    assert.match(c(), /Hard to undo → stop and ask/);
    assert.match(c(), /database schema or migrations/);
    assert.match(c(), /The reviewer is never the fixer/);
    assert.match(c(), /state=blocked next="waiting: <the question>"/);
    assert.match(c(), /asks\.md/);
    assert.match(c(), /loosen an invariant/);
  });

  it('runs on the timed marathon as its own command and ends with a report', () => {
    assert.match(c(), /init chaos-<slug> --mode timed --command w-chaos-loop/);
    assert.match(c(), /chaos-report\.md/);
    assert.match(c(), /kit\/playbooks\/fix-the-rule\.md/);
    assert.match(c(), /reflect lessons save --role chaos --text-file/);
    assert.match(c(), /\/w-debug/);
    assert.match(c(), /--report-only/);
    assert.match(c(), /names `\/w-chaos-loop --resume`/);
  });
});
