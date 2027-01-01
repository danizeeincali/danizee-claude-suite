/**
 * Tests for the kit recipient-walk verb (the checks behind /w-recipient-walk), a trial on the made-up "Tabby" app in
 * test/fixtures/recipient-walk, and the /w-recipient-walk and /rw command content.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { plan, checkTarget, findLeaks, parsePrivate, cover, visibleText, DEFAULT_STATES } from '../src/lib/kit/recipient-walk.js';
import { getCommands } from '../src/plugins/dot-shortcuts.js';
import { start } from './fixtures/recipient-walk/tabby.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CLI = path.join(ROOT, 'src', 'lib', 'kit', 'cli.js');
function kit(cwd, ...args) {
  const r = spawnSync(process.execPath, [CLI, 'recipient-walk', ...args], { cwd, encoding: 'utf-8' });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { code: r.status, err: r.stderr, json };
}

describe('recipient-walk — plan', () => {
  it('walks fresh on every device and every other state on the first device', () => {
    const p = plan({ kinds: ['invoice'] });
    assert.equal(p.count, DEFAULT_STATES.length + 1);
    assert.deepEqual(p.walks.filter((w) => w.state === 'fresh').map((w) => w.device), ['phone', 'desktop']);
    assert.ok(p.walks.filter((w) => w.state !== 'fresh').every((w) => w.device === 'phone'));
    assert.ok(p.walks.every((w) => w.setup.includes('invoice') && w.expect.length > 20 && !w.expect.includes('{')));
    assert.ok(p.never.length >= 3);
  });
  it('refuses an unknown state or device and takes a custom kind', () => {
    const d = os.tmpdir();
    assert.equal(kit(d, 'plan', '--states', 'fresh,stale').code, 1);
    assert.equal(kit(d, 'plan', '--devices', 'watch').code, 1);
    const r = kit(d, 'plan', '--kinds', 'receipt', '--states', 'fresh,expired', '--devices', 'phone');
    assert.equal(r.code, 0);
    assert.deepEqual(r.json.walks.map((w) => w.id), ['receipt-fresh-phone', 'receipt-expired-phone']);
  });
});

describe('recipient-walk — target (local or test copies only)', () => {
  for (const u of ['http://localhost:3000/i/x', 'http://127.0.0.1:8787', 'http://[::1]:5000', 'https://app.test/join/a', 'http://tabby.localhost', 'https://demo.example.com', 'http://192.168.1.20', 'http://10.0.0.5', 'http://172.20.0.2', 'file:///tmp/x.html']) {
    it(`allows ${u}`, () => assert.equal(checkTarget(u).ok, true));
  }
  for (const u of ['https://tabby.app/i/x', 'https://172.32.0.1', 'https://example.com.evil.io', 'javascript:alert(1)', 'not a url', 'http://localhost.evil.io']) {
    it(`refuses ${u}`, () => assert.equal(checkTarget(u).ok, false));
  }
  it('allows a named staging host only with --allow, and the CLI exits 2 otherwise', () => {
    assert.equal(checkTarget('https://staging.tabby.app', ['staging.tabby.app']).ok, true);
    assert.equal(kit(os.tmpdir(), 'target', '--url', 'https://staging.tabby.app').code, 2);
    assert.equal(kit(os.tmpdir(), 'target', '--url', 'https://staging.tabby.app', '--allow', 'staging.tabby.app').code, 0);
    assert.equal(kit(os.tmpdir(), 'target').code, 1);
  });
});

describe('recipient-walk — leaks', () => {
  it('finds private strings, other e-mails, secrets, raw errors and placeholders; not the sender', () => {
    const page = '<p>Hi kim@client.test</p><p>Also sent to lee@othercorp.test</p><p>Total: undefined</p><script>var k="sk_live_abcdefgh1234"</script>'
      + '<a href="/u/user_8f7a6b5c4d">profile</a><pre>at render (/srv/app/x.js:4:2)</pre>';
    const kinds = findLeaks(page, { privateStrings: ['lee@othercorp.test'], sender: 'kim@client.test' }).map((f) => f.kind);
    assert.ok(kinds.includes('private'));
    assert.ok(kinds.includes('email'));
    assert.ok(kinds.includes('placeholder shown as a word'));
    assert.ok(kinds.includes('internal id'));
    assert.ok(kinds.includes('stack trace'));
    assert.ok(!kinds.includes('payment key'), 'script bodies are not what the recipient sees');
    assert.ok(!findLeaks(page, { sender: 'kim@client.test' }).some((f) => f.match === 'kim@client.test'));
  });
  it('is quiet on a clean page and reads attribute values', () => {
    assert.deepEqual(findLeaks('<h1>Rosa sent you an invoice</h1><p>$480.00 due Jan 15</p>'), []);
    assert.match(visibleText('<input value="acct_12345678">'), /acct_12345678/);
    assert.deepEqual(findLeaks('A null hypothesis is fine; nullable too.'), []);
    assert.equal(findLeaks('Hello [object Object]').length, 1);
    assert.equal(findLeaks('<td>NaN</td>').length, 1);
  });
  it('parses the private list with comments', () => {
    assert.deepEqual(parsePrivate('# header\nlee@x.test\n$9,000.00   # old amount\n\n'), ['lee@x.test', '$9,000.00']);
  });
});

describe('recipient-walk — cover', () => {
  const planned = plan({ kinds: ['invite'], states: ['fresh', 'used'], devices: ['phone'] }).walks;
  it('needs a verdict for every walk and evidence for every finding', () => {
    assert.deepEqual(cover(planned, [{ id: 'invite-fresh-phone', verdict: 'ok' }]).missing, ['invite-used-phone']);
    const thin = cover(planned, [{ id: 'invite-fresh-phone', verdict: 'ok' }, { id: 'invite-used-phone', verdict: 'stuck', where: 'sign-up page' }]);
    assert.deepEqual(thin.thin, ['invite-used-phone']);
    const good = cover(planned, [{ id: 'invite-fresh-phone', verdict: 'ok' }, { id: 'invite-used-phone', verdict: 'stuck', where: 'sign-up page', evidence: 'walks/invite-used-phone.png' }]);
    assert.equal(good.ok, true);
    assert.deepEqual(good.counts, { ok: 1, stuck: 1, leak: 0, blocked: 0 });
    assert.throws(() => cover(planned, [{ id: 'invite-fresh-phone', verdict: 'fine' }]), /verdict/);
  });
});

describe('recipient-walk — trial on the made-up Tabby app', () => {
  let server; let base; let dir;
  before(async () => {
    server = await start(0);
    base = `http://127.0.0.1:${server.address().port}`;
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'recipient-walk-'));
    await fs.writeFile(path.join(dir, 'private.txt'), 'lee@othercorp.test\nSecret retainer\n$9,000.00\n');
  });
  after(async () => { server.close(); await fs.rm(dir, { recursive: true, force: true }); });
  const visit = async (p) => { const r = await fetch(base + p, { redirect: 'manual' }); return { status: r.status, location: r.headers.get('location'), html: await r.text() }; };
  const scan = async (name, html) => {
    await fs.writeFile(path.join(dir, name), html);
    return kit(dir, 'leaks', '--page', name, '--private', 'private.txt', '--sender', 'kim@client.test');
  };

  it('the address is allowed', () => assert.equal(kit(dir, 'target', '--url', base).code, 0));
  it('finds the other recipient on the fresh invoice', async () => {
    const r = await scan('fresh.html', (await visit('/i/inv_fresh')).html);
    assert.equal(r.code, 2);
    assert.ok(r.json.findings.some((f) => f.match === 'lee@othercorp.test'));
  });
  it('finds the stack trace on the expired invoice', async () => {
    const r = await scan('expired.html', (await visit('/i/inv_old')).html);
    assert.ok(r.json.findings.some((f) => f.kind === 'stack trace'));
  });
  it('finds the old title and amount on the revoked invoice', async () => {
    const r = await scan('revoked.html', (await visit('/i/inv_gone')).html);
    assert.deepEqual(r.json.findings.map((f) => f.match).sort(), ['$9,000.00', 'Secret retainer']);
  });
  it('the mistyped token and the fresh invite are clean; the used invite is a walk finding (sign-up wall), not a leak', async () => {
    assert.equal((await scan('wrong.html', (await visit('/i/inv_fres')).html)).code, 0);
    assert.equal((await scan('invite.html', (await visit('/join/ivt_new')).html)).code, 0);
    const used = await visit('/join/ivt_done');
    assert.equal(used.location, '/signup');
  });
  it('cover passes once every planned walk has a verdict with evidence', async () => {
    const p = kit(dir, 'plan', '--kinds', 'invoice', '--states', 'fresh,expired,revoked,wrong', '--devices', 'phone');
    await fs.writeFile(path.join(dir, 'plan.json'), JSON.stringify(p.json));
    const results = [
      { id: 'invoice-fresh-phone', verdict: 'leak', where: 'Sent to list', evidence: 'lee@othercorp.test' },
      { id: 'invoice-expired-phone', verdict: 'leak', where: 'error page', evidence: 'at renderInvoice (/srv/tabby/src/invoice.js:41:17)' },
      { id: 'invoice-revoked-phone', verdict: 'leak', where: 'withdrawn page', evidence: 'Secret retainer, $9,000.00' },
    ];
    await fs.writeFile(path.join(dir, 'results.json'), JSON.stringify(results));
    assert.equal(kit(dir, 'cover', '--plan', 'plan.json', '--results', 'results.json').code, 2);
    results.push({ id: 'invoice-wrong-phone', verdict: 'ok' });
    await fs.writeFile(path.join(dir, 'results.json'), JSON.stringify(results));
    const r = kit(dir, 'cover', '--plan', 'plan.json', '--results', 'results.json');
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.json.counts, { ok: 1, stuck: 0, leak: 3, blocked: 0 });
  });
});

describe('/w-recipient-walk and /rw command content', () => {
  const cmds = getCommands();
  it('has the rules that keep it safe and the scope line', () => {
    const c = cmds['w-recipient-walk'].content;
    for (const s of ['Local or test copies only', 'Never message a real person', 'recipient-walk target', 'recipient-walk leaks', 'recipient-walk cover', 'recipient-walk plan', 'phone', 'expired', 'forwarded', 'persona-testing/project.json', 'sharing loop']) assert.ok(c.includes(s), s);
  });
  it('the alias hands off to the command', () => assert.match(cmds.rw.content, /\.shortcuts:w-recipient-walk/));
  it('the helper copy matches the source', async () => {
    assert.equal(await fs.readFile(path.join(ROOT, '.claude', 'helpers', 'kit', 'recipient-walk.js'), 'utf-8'), await fs.readFile(path.join(ROOT, 'src', 'lib', 'kit', 'recipient-walk.js'), 'utf-8'));
  });
  it('is listed in the docs', async () => {
    for (const f of ['README.md', 'WORKFLOW-SHORTCUTS.md', 'CHANGELOG.md']) assert.ok((await fs.readFile(path.join(ROOT, f), 'utf-8')).includes('/w-recipient-walk'), f);
  });
});
