// Installer paths that reported success when the work did not happen (or destroyed the owner's file):
//  - a settings.json that does not parse was read as {} and a fresh one written over it (update, init,
//    uninstall, install-user on ~/.claude/settings.json), each printing success
//  - `update` in a folder with no install ran a full install there and printed "updated successfully"
//  - `uninstall` left the /autoresearch command, skill and hook behind
//  - a .mcp.json that does not parse (the owner's MCP servers) was replaced by one holding only terminal-agents
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs/promises';
import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { readSettings } from '../src/utils/settings.js';
import { DaniZeeSuiteInstaller } from '../src/installer.js';
import { installUser } from '../src/plugins/bc.js';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'cli.js');
const BAD = '{"permissions":{"allow":["Bash(ls)"],},\n"danizee-suite":{}}\n'; // a hand edit's trailing comma

describe('installer — no silent success', () => {
  let root, home;
  const cli = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf-8', env: { ...process.env, HOME: home, USERPROFILE: home } });
  before(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'installer-silent-'));
    home = path.join(root, 'home');
    await fs.mkdir(home);
  });
  after(async () => { await fs.rm(root, { recursive: true, force: true }); });

  it('readSettings: missing is {}, invalid JSON or a non-object throws and names the file', async () => {
    const d = path.join(root, 'rs', '.claude');
    await fs.mkdir(d, { recursive: true });
    assert.deepEqual(await readSettings(d), {});
    await fs.writeFile(path.join(d, 'settings.json'), BAD);
    await assert.rejects(readSettings(d), /settings\.json is not valid JSON.*Nothing was changed/s);
    await fs.writeFile(path.join(d, 'settings.json'), '[1]');
    await assert.rejects(readSettings(d), /not a JSON object/);
  });

  it('install over an invalid settings.json refuses before writing anything', async () => {
    const dir = path.join(root, 'inst');
    await fs.mkdir(path.join(dir, '.claude'), { recursive: true });
    await fs.writeFile(path.join(dir, '.claude', 'settings.json'), BAD);
    await assert.rejects(new DaniZeeSuiteInstaller({ path: dir, force: true, homeDir: home }).install(), /not valid JSON/);
    assert.equal(await fs.readFile(path.join(dir, '.claude', 'settings.json'), 'utf-8'), BAD);
    assert.deepEqual(await fs.readdir(path.join(dir, '.claude')), ['settings.json'], 'no plugin files were written');
    assert.equal(fsSync.existsSync(path.join(dir, 'WORKFLOW-SHORTCUTS.md')), false);
  });

  it('CLI update: an invalid settings.json exits 1 and is left as it was; check shows why', async () => {
    const dir = path.join(root, 'upd');
    await fs.mkdir(dir);
    assert.equal(cli(['init'], dir).status, 0);
    await fs.writeFile(path.join(dir, '.claude', 'settings.json'), BAD);
    const r = cli(['update'], dir);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /not valid JSON/);
    assert.equal(await fs.readFile(path.join(dir, '.claude', 'settings.json'), 'utf-8'), BAD);
    const c = cli(['check'], dir);
    assert.match(c.stdout, /settings\.json is not valid JSON/);
    const u = cli(['uninstall'], dir);
    assert.equal(u.status, 1);
    assert.equal(await fs.readFile(path.join(dir, '.claude', 'settings.json'), 'utf-8'), BAD);
    assert.ok(fsSync.existsSync(path.join(dir, '.claude', 'commands')), 'uninstall removed nothing');
  });

  it('CLI update in a folder with no install exits 1 and writes nothing', async () => {
    const dir = path.join(root, 'empty');
    await fs.mkdir(dir);
    const r = cli(['update', '--path', dir], root);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stderr, /No suite install at .*nothing was changed/);
    assert.deepEqual(await fs.readdir(dir), []);
  });

  it('CLI uninstall with nothing installed says so', async () => {
    const dir = path.join(root, 'none');
    await fs.mkdir(dir);
    const r = cli(['uninstall', '--path', dir], root);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /No suite install at .*nothing was removed/);
    assert.doesNotMatch(r.stdout, /uninstalled/);
  });

  it('uninstall removes the /autoresearch command, skill and hook', async () => {
    const dir = path.join(root, 'auto');
    await fs.mkdir(dir);
    assert.equal(cli(['init'], dir).status, 0);
    assert.ok(fsSync.existsSync(path.join(dir, '.claude', 'commands', 'autoresearch.md')));
    assert.equal(cli(['uninstall'], dir).status, 0);
    for (const rel of ['commands/autoresearch.md', 'skills/autoresearch', 'hooks/autoresearch-context.sh']) {
      assert.equal(fsSync.existsSync(path.join(dir, '.claude', rel)), false, `${rel} left behind`);
    }
  });

  it('install over an invalid .mcp.json refuses and leaves the owner\'s file alone', async () => {
    const dir = path.join(root, 'mcp');
    await fs.mkdir(dir);
    const mcp = '{"mcpServers":{"mine":{"command":"x"},}}\n';
    await fs.writeFile(path.join(dir, '.mcp.json'), mcp);
    await assert.rejects(new DaniZeeSuiteInstaller({ path: dir, force: true, homeDir: home }).install(), /\.mcp\.json is not valid JSON/);
    assert.equal(await fs.readFile(path.join(dir, '.mcp.json'), 'utf-8'), mcp);
    assert.equal(fsSync.existsSync(path.join(dir, '.claude')), false, 'nothing was installed');
    // a valid one keeps the owner's servers and gains terminal-agents
    await fs.writeFile(path.join(dir, '.mcp.json'), '{"mcpServers":{"mine":{"command":"x"}}}');
    await new DaniZeeSuiteInstaller({ path: dir, force: true, homeDir: home }).install();
    const after = JSON.parse(await fs.readFile(path.join(dir, '.mcp.json'), 'utf-8'));
    assert.deepEqual(Object.keys(after.mcpServers).sort(), ['mine', 'terminal-agents']);
  });

  it('install-user never replaces an invalid ~/.claude/settings.json', async () => {
    const h = path.join(root, 'home2');
    await fs.mkdir(path.join(h, '.claude'), { recursive: true });
    await fs.writeFile(path.join(h, '.claude', 'settings.json'), BAD);
    await assert.rejects(installUser(h, {}), /not valid JSON/);
    assert.equal(await fs.readFile(path.join(h, '.claude', 'settings.json'), 'utf-8'), BAD);
    assert.deepEqual(await fs.readdir(path.join(h, '.claude')), ['settings.json'], 'no /bc files were written');
  });
});
