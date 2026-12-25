/**
 * Fix the rule, not the wording: `fix-rule check`, the repeats list, the persona repeats, the standing review checks,
 * the installer seed and the command text.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { checkRecord, wordingOnly, codeShape } from '../src/lib/kit/fix-rule.js';
import { itemsFrom, addItems, tick, emptyState, renderBlock, mergeMarkdown, START, END } from '../src/lib/kit/repeats.js';
import { run as runRepeats } from '../src/lib/kit/repeats.js';
import { run as runFixRule } from '../src/lib/kit/fix-rule.js';
import { parseDiff } from '../src/lib/kit/lenses.js';
import { renderBrief } from '../src/lib/marathon/reviewer.js';
import { DEFAULT_CONFIG as DEFAULTS } from '../src/lib/marathon/config.js';
import { repeatsOf } from '../src/lib/persona/deliver.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';
import { installPackaged } from './helpers/packaged.js';

const diffOf = (file, removed, added) => `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1,${removed.length} +1,${added.length} @@\n${removed.map((l) => `-${l}`).join('\n')}\n${added.map((l) => `+${l}`).join('\n')}\n`;
const newFile = (file, lines) => `diff --git a/${file} b/${file}\nnew file mode 100644\n--- /dev/null\n+++ b/${file}\n@@ -0,0 +1,${lines.length} @@\n${lines.map((l) => `+${l}`).join('\n')}\n`;

const GOOD = {
  finding: { title: 'Saved shows but nothing is saved' },
  kind: 'rule',
  rule: 'A draft row exists before Saved shows',
  rule_test: { file: 'test/save.test.js' },
  expectation: { measure: 'share of anonymous IDs that see Saved and have a saved row', target: '95%', window: '7 days', unit: 'anonymous_id' }
};

describe('fix-rule — wording-only diffs', () => {
  it('strips strings and JSX text down to the code shape', () => {
    assert.equal(codeShape('  toast("Saved");'), 'toast("");');
    assert.equal(codeShape('<p>Your draft is saved</p>'), '<p></p>');
  });
  it('a diff that only rewords a string is wording only; a code change is not', () => {
    assert.equal(wordingOnly(parseDiff(diffOf('src/save.js', ['  toast("Saved");'], ['  toast("Your draft is saved");']))), true);
    assert.equal(wordingOnly(parseDiff(diffOf('src/save.js', ['  toast("Saved");'], ['  if (await saveDraft(d)) toast("Saved");']))), false);
  });
  it('copy files count as wording and test files are left out', () => {
    const d = diffOf('src/locales/en.json', ['  "saved": "Saved"'], ['  "saved": "All saved"']) + newFile('test/save.test.js', ['assert.ok(true)']);
    assert.equal(wordingOnly(parseDiff(d)), true);
  });
});

describe('fix-rule — the record', () => {
  const ruleDiff = parseDiff(diffOf('src/save.js', ['  toast("Saved");'], ['  if (await saveDraft(d)) toast("Saved");']) + newFile('test/save.test.js', ['test()']));
  it('a rule fix with its test in the diff and an anonymous expectation passes', () => {
    const r = checkRecord(GOOD, { diffFiles: ruleDiff });
    assert.equal(r.ok, true, r.failures.join('; '));
    assert.equal(r.wording_only, false);
  });
  it('names each missing piece', () => {
    const r = checkRecord({ kind: 'rule', rule: 'short' }, {});
    assert.equal(r.ok, false);
    assert.ok(r.failures.some((f) => f.startsWith('rule:')));
    assert.ok(r.failures.some((f) => f.startsWith('rule_test.file')));
    assert.ok(r.failures.some((f) => f.startsWith('expectation')));
  });
  it('refuses a rule that is a wording change', () => {
    const r = checkRecord({ ...GOOD, rule: 'Change the toast text to say draft saved' }, { diffFiles: ruleDiff });
    assert.ok(r.failures.some((f) => /names a wording change/.test(f)));
  });
  it('refuses a test file the diff does not touch', () => {
    const r = checkRecord(GOOD, { diffFiles: parseDiff(diffOf('src/save.js', ['a()'], ['b()'])) });
    assert.ok(r.failures.some((f) => /not added or changed in the diff/.test(f)));
  });
  it('the expectation is per anonymous ID, never a person', () => {
    assert.ok(checkRecord({ ...GOOD, expectation: { ...GOOD.expectation, unit: 'user' } }, {}).failures.some((f) => /anonymous_id/.test(f)));
    assert.ok(checkRecord({ ...GOOD, expectation: { ...GOOD.expectation, measure: 'saves by someone@example.com' } }, {}).failures.some((f) => /names a person/.test(f)));
    assert.ok(checkRecord({ ...GOOD, expectation: { ...GOOD.expectation, target: 'most' } }, {}).failures.some((f) => /target needs a number/.test(f)));
  });
  it('a hotfix may leave the expectation for later, never the test', () => {
    const { expectation, ...rest } = GOOD;
    assert.equal(checkRecord(rest, { laterExpectation: true }).ok, true);
    assert.equal(checkRecord({ ...rest, rule_test: {} }, { laterExpectation: true }).ok, false);
  });
  it('a wording fix is fine for a copy finding, refused for a listed repeat', () => {
    const wording = { finding: { title: 'typo' }, kind: 'wording' };
    assert.equal(checkRecord(wording, {}).ok, true);
    assert.equal(checkRecord(wording, { listed: true }).ok, false);
  });
  it('a wording-only diff warns when not listed and is refused when listed, whatever kind says', () => {
    const wd = parseDiff(diffOf('src/save.js', ['  toast("Saved");'], ['  toast("Draft saved");']) + newFile('test/save.test.js', ['test()']));
    const free = checkRecord(GOOD, { diffFiles: wd });
    assert.equal(free.ok, true);
    assert.ok(free.warnings.length >= 1);
    const listed = checkRecord(GOOD, { diffFiles: wd, listed: true });
    assert.equal(listed.ok, false);
    assert.ok(listed.failures.some((f) => /repeats list/.test(f)));
  });
});

describe('repeats — sources and lifecycle', () => {
  it('takes reopened and recurred triage records, and pending ones seen twice only when asked', () => {
    const visit = { raise: [{ fingerprint: 'aa', status: 'reopened', scope: 'page:/a', rule: 'contrast' }, { fingerprint: 'bb', status: 'pending', occurrences: 2, scope: 's', rule: 'r' }, { fingerprint: 'cc', status: 'new', scope: 's', rule: 'r' }], recurred: [{ fingerprint: 'dd', scope: 's', rule: 'r', issue: 'GH-1' }] };
    assert.deepEqual(itemsFrom('triage', visit).map((i) => i.key).sort(), ['triage:aa', 'triage:dd']);
    assert.deepEqual(itemsFrom('triage', visit, { includePending: true }).map((i) => i.key).sort(), ['triage:aa', 'triage:bb', 'triage:dd']);
  });
  it('takes seen-twice categories and persona ids', () => {
    assert.deepEqual(itemsFrom('seen-twice', [{ category: 'unbacked-confirmation', reviews: ['r1', 'r2'], count: 2 }]).map((i) => i.key), ['category:unbacked-confirmation']);
    assert.deepEqual(itemsFrom('persona', { items: [{ id: 'f-1', title: 'x', rounds_fixed: [17] }] }).map((i) => i.key), ['persona:f-1']);
    assert.throws(() => itemsFrom('rows', { items: [{ title: 'no key' }] }), /needs a key/);
    assert.throws(() => itemsFrom('nope', {}), /--from must be/);
  });
  it('counts a return once per session, clears after two clean runs with a rule fix, reopens on a new return', () => {
    const st = emptyState();
    const item = { key: 'persona:f-1', title: 'Saved shows but nothing is saved', why: 'came back' };
    assert.deepEqual(addItems(st, [item], 's1').added, ['persona:f-1']);
    assert.deepEqual(addItems(st, [item], 's1').unchanged, ['persona:f-1']);
    assert.deepEqual(addItems(st, [item], 's2').came_back, ['persona:f-1']);
    // no rule fix yet: absence does not count
    assert.deepEqual(tick(st, 's3').counted, []);
    st.entries[0].rule_fix = { rule: 'A draft row exists before Saved shows', test: 'test/save.test.js' };
    assert.deepEqual(tick(st, 's4').counted, ['persona:f-1']);
    assert.deepEqual(tick(st, 's4').counted, [], 'same session counts once');
    assert.deepEqual(tick(st, 's5').cleared, ['persona:f-1']);
    assert.equal(st.entries[0].status, 'cleared');
    assert.deepEqual(addItems(st, [item], 's6').reopened, ['persona:f-1']);
    assert.equal(st.entries[0].rule_fix, null);
  });
  it('a sighting resets the clean count', () => {
    const st = emptyState();
    addItems(st, [{ key: 'k', title: 't' }], 's1');
    st.entries[0].rule_fix = { rule: 'r', test: 't' };
    tick(st, 's2');
    assert.equal(st.entries[0].clean_runs, 1);
    assert.deepEqual(tick(st, 's3', ['k']).reset, ['k']);
    assert.equal(st.entries[0].clean_runs, 0);
  });
  it('rewrites only its own block of REPEATS.md and escapes titles', () => {
    const st = emptyState();
    addItems(st, [{ key: 'k', title: 'a | b <script>' }], 's1');
    const block = renderBlock(st);
    assert.match(block, /a \\\| b \\<script\\>/);
    const mine = `# Our repeats\n\nProject notes stay.\n\n${START}\nold\n${END}\n\nFooter stays.\n`;
    const out = mergeMarkdown(mine, block);
    assert.match(out, /Project notes stay\./);
    assert.match(out, /Footer stays\./);
    assert.doesNotMatch(out, /\nold\n/);
    assert.match(mergeMarkdown('# Mine\n', block), /# Mine\n\n<!-- repeats:start -->/);
  });
});

describe('repeats and fix-rule — through run()', () => {
  let dir;
  const io = () => ({ cwd: dir });
  before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fix-rule-')); });
  after(async () => { await fs.rm(dir, { recursive: true, force: true }); });

  it('a listed repeat: wording refused, rule fix accepted and recorded on REPEATS.md', async () => {
    await fs.writeFile(path.join(dir, 'p.json'), JSON.stringify({ items: [{ id: 'f-1', title: 'Saved shows but nothing is saved', rounds_fixed: [17] }] }));
    const added = await runRepeats(['add', '--from', 'persona', '--in', 'p.json', '--session', 'r18'], io());
    assert.deepEqual(added.added, ['persona:f-1']);
    assert.match(await fs.readFile(path.join(dir, 'REPEATS.md'), 'utf-8'), /persona:f-1/);

    await fs.writeFile(path.join(dir, 'w.diff'), diffOf('src/save.js', ['  toast("Saved");'], ['  toast("Draft saved");']));
    await fs.writeFile(path.join(dir, 'rec.json'), JSON.stringify({ ...GOOD, finding: { key: 'persona:f-1', title: 'x' } }));
    const refused = await runFixRule(['check', '--in', 'rec.json', '--diff', 'w.diff', '--record'], io());
    assert.equal(refused.exit, 2);
    assert.equal(refused.repeat, true);

    await fs.writeFile(path.join(dir, 'r.diff'), diffOf('src/save.js', ['  toast("Saved");'], ['  if (await saveDraft(d)) toast("Saved");']) + newFile('test/save.test.js', ['test()']));
    const ok = await runFixRule(['check', '--in', 'rec.json', '--diff', 'r.diff', '--record'], io());
    assert.equal(ok.ok, true);
    assert.equal(ok.recorded.rule_fix.test, 'test/save.test.js');
    assert.match(await fs.readFile(path.join(dir, 'REPEATS.md'), 'utf-8'), /A draft row exists before Saved shows/);

    const listed = await runRepeats(['check', '--key', 'persona:f-1'], io());
    assert.equal(listed.listed, true);
  });
  it('refuses a symbolic link on the default state path', async (t) => {
    const d2 = await fs.mkdtemp(path.join(os.tmpdir(), 'fix-rule-link-'));
    t.after(() => fs.rm(d2, { recursive: true, force: true }));
    await fs.mkdir(path.join(d2, '.claude'));
    await fs.symlink(os.tmpdir(), path.join(d2, '.claude', 'kit'));
    await assert.rejects(runRepeats(['list'], { cwd: d2 }), (e) => e.code === 2);
  });
});

describe('persona repeats', () => {
  it('lists findings picked fix in an earlier round that came back', async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'persona-rep-'));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    await fs.writeFile(path.join(dir, 'picks-r17.json'), JSON.stringify({ round: 17, fix: ['f-aaaa1111'] }));
    await fs.writeFile(path.join(dir, 'picks-r18.json'), JSON.stringify({ round: 18, fix: ['f-bbbb2222'] }));
    await fs.writeFile(path.join(dir, 'findings-r18.json'), JSON.stringify({ findings: [{ id: 'f-aaaa1111', title: 'Saved shows but nothing is saved' }, { id: 'f-bbbb2222', title: 'Other' }, { id: 'f-cccc3333', title: 'New' }] }));
    const r = repeatsOf(dir, 18);
    assert.deepEqual(r.items, [{ id: 'f-aaaa1111', title: 'Saved shows but nothing is saved', rounds_fixed: [17] }]);
  });
});

describe('standing review checks', () => {
  it('every marathon review brief carries both checks, and the categories exist', () => {
    const brief = renderBrief({ stream: 's', round: 1, angle: 'a', severityMd: 'sev', diff: 'x', tolerance: {}, categories: DEFAULTS.review.categories });
    assert.match(brief, /Unbacked confirmation/);
    assert.match(brief, /Wide gate/);
    assert.match(brief, /REPEATS\.md/);
    assert.ok(DEFAULTS.review.categories.includes('unbacked-confirmation'));
    assert.ok(DEFAULTS.review.categories.includes('wide-gate'));
  });
});

describe('command text', () => {
  const cmds = getCommands();
  for (const name of ['w-fix', 'w-plan-tdd-swarm', 'w-marathon', 'w-bug-hunt', 'w-chaos-loop', 'w-review', 'w-persona-test', 'w-tdd-swarm', 'w-swarm', 'w-debug', 'w-hotfix']) {
    it(`${name} points at the fix-the-rule playbook`, () => {
      assert.match(cmds[name].content, /kit\/playbooks\/fix-the-rule\.md/);
    });
  }
  it('the playbook ships with the kit and names every verb it uses', () => {
    const pb = fsSync.readFileSync(new URL('../src/lib/kit/playbooks/fix-the-rule.md', import.meta.url), 'utf-8');
    for (const s of ['## Search', '## Fix', '## Verification', '## Review', '## Compound', 'fix-rule check', 'repeats add', 'repeats tick', 'anonymous']) assert.ok(pb.includes(s), s);
  });
});

describe('packaged: install seeds REPEATS.md and ships the verbs', () => {
  let pkg;
  before(async () => { pkg = await installPackaged(); });
  after(async () => { await pkg.cleanup(); });
  it('works from the installed kit with no egress', async () => {
    assert.match(await fs.readFile(path.join(pkg.dir, 'REPEATS.md'), 'utf-8'), /<!-- repeats:start -->/);
    const verbs = JSON.parse(pkg.kit(['help']).out).verbs;
    assert.ok(verbs.includes('fix-rule') && verbs.includes('repeats'));
    assert.ok(fsSync.existsSync(path.join(pkg.dir, '.claude', 'helpers', 'kit', 'playbooks', 'fix-the-rule.md')));
    await fs.writeFile(path.join(pkg.dir, 'rows.json'), JSON.stringify({ items: [{ key: 'escape:save', title: 'Saved again with no row' }] }));
    const r = pkg.kit(['repeats', 'add', '--from', 'rows', '--in', 'rows.json', '--session', 's1']);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(pkg.egress(), []);
  });
});
