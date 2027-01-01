/**
 * Tests for the kit competitor verb (the gates and ranking of /w-competitor-match) and the /w-competitor-match and /cm
 * command content. The fixture is a made-up project (Tallybook) and a made-up competitor (ledgerly.example).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { parseRobots, robotsVerdict, termsHits, rankGaps, copiedRuns } from '../src/lib/kit/competitor.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');
const FX = path.join(ROOT, 'test', 'fixtures', 'competitor');
const SITE = 'https://ledgerly.example';

function kit(...args) {
  const r = spawnSync(process.execPath, [CLI, 'competitor', ...args], { cwd: FX, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, out: r.stdout, err: r.stderr, json };
}

describe('competitor — robots rules (RFC 9309)', () => {
  const groups = parseRobots('User-agent: *\nDisallow: /app/\nAllow: /app/pricing\nDisallow: /*.pdf$\nCrawl-delay: 2\n\nUser-agent: BadBot\nUser-agent: OtherBot\nDisallow: /\n');
  it('longest match wins, a tie goes to Allow, * and $ work', () => {
    assert.equal(robotsVerdict(groups, '*', '/features').allowed, true);
    assert.equal(robotsVerdict(groups, '*', '/app/dashboard').allowed, false);
    assert.equal(robotsVerdict(groups, '*', '/app/pricing').allowed, true);
    assert.equal(robotsVerdict(groups, '*', '/docs/guide.pdf').allowed, false);
    assert.equal(robotsVerdict(groups, '*', '/docs/guide.pdf?x=1').allowed, true);
    assert.equal(robotsVerdict(parseRobots('User-agent: *\nDisallow: /a\nAllow: /a\n'), '*', '/a').allowed, true);
    assert.equal(robotsVerdict(groups, '*', '/features').crawl_delay, 2);
  });
  it('a named agent uses its own group, with grouped user-agent lines; others fall back to *', () => {
    assert.equal(robotsVerdict(groups, 'OtherBot/1.0', '/features').allowed, false);
    assert.equal(robotsVerdict(groups, 'Claude', '/features').allowed, true);
  });
  it('no groups allows everything', () => {
    assert.equal(robotsVerdict(parseRobots(''), '*', '/anything').allowed, true);
  });
});

describe('competitor — terms scan', () => {
  it('flags a sentence that bans automated access', () => {
    assert.equal(termsHits('<p>You agree not to use any robot, spider or scraper to access the Service.</p>').length, 1);
    assert.equal(termsHits('Data mining of the site without our prior written consent is prohibited.').length, 1);
    assert.equal(termsHits('You may not use our content to train any AI model.').length, 1);
  });
  it('does not flag ordinary terms', () => {
    assert.deepEqual(termsHits('You must be 18. You may not resell your subscription. We may update these terms.'), []);
  });
});

describe('competitor gate — CLI on the made-up site', () => {
  it('allows public pages and refuses disallowed ones with exit 2 and the rule', () => {
    const r = kit('gate', '--url', `${SITE}/features`, '--url', `${SITE}/app/pricing`, '--url', `${SITE}/app/dashboard`, '--robots', 'site/robots.txt', '--terms', 'site/terms.html');
    assert.equal(r.code, 2);
    assert.equal(r.json.verdict, 'stop');
    assert.deepEqual(r.json.allowed, [`${SITE}/features`, `${SITE}/app/pricing`]);
    assert.deepEqual(r.json.pages[2].why, ['robots: Disallow: /app/']);
  });
  it('goes when every page is allowed', () => {
    const r = kit('gate', '--url', `${SITE}/features`, '--robots', 'site/robots.txt', '--terms', 'site/terms.html');
    assert.equal(r.code, 0);
    assert.equal(r.json.verdict, 'go');
    assert.equal(r.json.terms, 'no ban found');
  });
  it('stops every page when the terms ban scraping', () => {
    const r = kit('gate', '--url', `${SITE}/features`, '--robots', 'site/robots.txt', '--terms', 'site/terms-forbid.html');
    assert.equal(r.code, 2);
    assert.equal(r.json.terms, 'forbids');
    assert.deepEqual(r.json.allowed, []);
    assert.match(r.json.terms_hits[0], /automated means/);
  });
  it('no robots.txt (404) allows, unreachable (5xx or 0) disallows, 200 needs the file', () => {
    assert.equal(kit('gate', '--url', `${SITE}/features`, '--robots-status', '404', '--terms-missing').code, 0);
    assert.equal(kit('gate', '--url', `${SITE}/features`, '--robots-status', '503', '--terms-missing').code, 2);
    assert.equal(kit('gate', '--url', `${SITE}/features`, '--robots-status', '0', '--terms-missing').code, 2);
    assert.equal(kit('gate', '--url', `${SITE}/features`, '--robots-status', '200', '--terms-missing').code, 1);
  });
  it('needs a terms decision, one origin and http(s) URLs', () => {
    assert.equal(kit('gate', '--url', `${SITE}/features`, '--robots', 'site/robots.txt').code, 1);
    assert.equal(kit('gate', '--url', `${SITE}/a`, '--url', 'https://other.example/b', '--robots', 'site/robots.txt', '--terms-missing').code, 1);
    assert.equal(kit('gate', '--url', 'file:///etc/passwd', '--robots', 'site/robots.txt', '--terms-missing').code, 1);
  });
});

describe('competitor gaps — ranking', () => {
  const f = (id, importance, effort, evidence = [`${SITE}/features`]) => ({ id, feature: id, evidence, importance, effort });
  it('scores importance × gap ÷ effort and breaks ties by importance, effort, id', () => {
    const r = rankGaps([f('a', 3, 3), f('b', 2, 1), f('c', 2, 1), f('d', 3, 1), f('e', 1, 1)], { d: 'have', c: 'partial' });
    assert.deepEqual(r.gaps.map((g) => [g.id, g.score]), [['b', 2], ['a', 1], ['c', 1], ['e', 1]]);
    assert.deepEqual(r.matched, ['d']);
  });
  it('refuses a feature with no evidence or evidence the gate did not allow', () => {
    assert.throws(() => rankGaps([f('a', 1, 1, [])], {}), (e) => e.code === 2);
    assert.throws(() => rankGaps([f('a', 1, 1, [`${SITE}/app/dashboard`])], {}, new Set([`${SITE}/features`])), (e) => e.code === 2);
  });
  it('rejects bad levels and statuses', () => {
    assert.throws(() => rankGaps([f('a', 4, 1)], {}), (e) => e.code === 1);
    assert.throws(() => rankGaps([f('a', 1, 1)], { a: 'kinda' }), (e) => e.code === 1);
  });
  it('end to end on the made-up project: gate output feeds gaps', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'competitor-'));
    const g = kit('gate', '--url', `${SITE}/features`, '--url', `${SITE}/app/pricing`, '--robots', 'site/robots.txt', '--terms', 'site/terms.html');
    assert.equal(g.code, 0);
    const gate = path.join(dir, 'gate.json');
    await fs.writeFile(gate, g.out);
    const r = kit('gaps', '--theirs', 'project/theirs.json', '--ours', 'project/ours.json', '--allowed', gate);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.json.gaps.map((x) => x.id), ['late-reminders', 'card-payments', 'receipt-capture', 'pl-export', 'multi-currency', 'mileage']);
    assert.deepEqual(r.json.matched, ['send-invoice']);
    const md = kit('gaps', '--theirs', 'project/theirs.json', '--ours', 'project/ours.json', '--allowed', gate, '--md');
    assert.match(md.out, /\| 1 \| Automatic reminders for late invoices \(`late-reminders`\) \| missing \| 2 \| 1 \| 2 \|/);
  });
});

describe('competitor copy-check', () => {
  it('finds runs of 8+ words copied from a page, ignoring case and punctuation', () => {
    const runs = copiedRuns('Gap: SEND branded invoices, in one click and get paid by card!', ['<p>Send branded invoices in one click and get paid by card, with reminders.</p>']);
    assert.deepEqual(runs, ['send branded invoices in one click and get paid by card']);
    assert.deepEqual(copiedRuns('let customers pay an invoice by card', ['Send branded invoices in one click and get paid by card']), []);
  });
  it('CLI: own words pass, copied text exits 2', () => {
    assert.equal(kit('copy-check', '--draft', 'project/draft-own-words.md', '--source', 'site/features.html,site/pricing.html').code, 0);
    const r = kit('copy-check', '--draft', 'project/draft-copied.md', '--source', 'site/features.html');
    assert.equal(r.code, 2);
    assert.equal(r.json.copied, true);
  });
});

describe('/w-competitor-match and /cm command content', () => {
  const cmds = getCommands();
  const c = cmds['w-competitor-match'].content;
  it('gates before any page, stops on a refusal and keeps function only', () => {
    assert.match(c, /competitor gate/);
    assert.ok(c.indexOf('robots.txt') < c.indexOf('**3. Read.**'));
    assert.match(c, /Exit 2 → \*\*STOP\*\*/);
    assert.match(c, /do not look for another way in/);
    assert.match(c, /Never copy their text/);
    assert.match(c, /competitor copy-check/);
    assert.match(c, /\$K gaps --theirs .* --allowed/);
    assert.match(c, /Build nothing in this command/);
  });
  it('the alias hands off to the parent skill', () => {
    assert.match(cmds.cm.content, /\.shortcuts:w-competitor-match/);
  });
  it('the shipped copies match the generator', async () => {
    for (const name of ['w-competitor-match', 'cm']) {
      assert.equal(await fs.readFile(path.join(ROOT, '.claude', 'commands', '.shortcuts', `${name}.md`), 'utf-8'), cmds[name].content);
    }
    assert.equal(await fs.readFile(path.join(ROOT, '.claude', 'helpers', 'kit', 'competitor.js'), 'utf-8'), await fs.readFile(path.join(ROOT, 'src', 'lib', 'kit', 'competitor.js'), 'utf-8'));
  });
});
