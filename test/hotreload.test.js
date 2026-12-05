import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { mkdtempSync, writeFileSync, appendFileSync, mkdirSync, readFileSync, existsSync, statSync, utimesSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import os from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createParser, waitForReload } from "../src/lib/hotreload/events.mjs";
import * as hotreload from "../src/plugins/hotreload.js";
import dotShortcuts from "../src/plugins/dot-shortcuts.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const LIB = path.join(ROOT, "src", "lib", "hotreload");
const SCRIPT = path.join(LIB, "hotreload.sh");

function clock(start = Date.parse("2026-12-04T08:00:00Z")) {
  let t = start;
  return { now: () => new Date(t), tick: (ms) => { t += ms; } };
}

describe("hotreload: event parser", () => {
  it("reports ready when InjectionLite starts watching", () => {
    const ev = createParser({ now: clock().now }).push("🔥 InjectionLite: Watching for source changes under /Users/demi/code/rota/...");
    assert.equal(ev[0].event, "ready");
    assert.deepEqual(ev[0].dirs, ["/Users/demi/code/rota"]);
  });

  it("turns a save into compiling, compiled and reloaded with times", () => {
    const c = clock();
    const p = createParser({ now: c.now });
    assert.equal(p.push("🔥 🔄 [ShiftRow.swift] Recompiling")[0].event, "compiling");
    c.tick(400);
    assert.equal(p.push("🔥 ⚡ Compiled in 402ms")[0].compile_ms, 402);
    c.tick(74);
    const done = p.push("🔥 ✅ Hot reload complete - Rebound 12 symbols, classes []")[0];
    assert.equal(done.event, "reloaded");
    assert.equal(done.file, "ShiftRow.swift");
    assert.equal(done.symbols, 12);
    assert.equal(done.ms, 474);
  });

  it("collects compiler errors as file:line rows", () => {
    const p = createParser({ now: clock().now });
    p.push("🔥 🔄 [ShiftRow.swift] Recompiling");
    assert.deepEqual(p.push("🔥 ❌ Compilation failed:"), []);
    p.push("/Users/demi/code/rota/Rota/ShiftRow.swift:42:17: error: cannot find 'titel' in scope");
    p.push("/Users/demi/code/rota/Rota/ShiftRow.swift:50:3: warning: unused variable");
    const failed = p.push("🔥 InjectionLite: something else").find((e) => e.event === "failed");
    assert.equal(failed.reason, "compile");
    assert.equal(failed.action, "fix");
    assert.deepEqual(failed.errors, [{ path: "/Users/demi/code/rota/Rota/ShiftRow.swift", line: 42, column: 17, message: "cannot find 'titel' in scope" }]);
  });

  it("marks a changed type size, a link failure and a missing build log as needing a rebuild", () => {
    const p = createParser({ now: clock().now });
    p.push("🔥 🔄 [Shift.swift] Recompiling");
    p.push("🔥 ⚠️ Size of type 'Rota.Shift' changed from 48 to 56");
    const shape = p.push("🔥 ⚠️ Size of a type changed over injection, this will likely fail and this injection is blocked.")[0];
    assert.equal(shape.reason, "type-shape");
    assert.equal(shape.action, "rebuild");
    assert.deepEqual(shape.types, ["Rota.Shift"]);
    const q = createParser({ now: clock().now });
    q.push("🔥 🔄 [A.swift] Recompiling");
    assert.equal(q.push("🔥 ❌ Linking failed")[0].reason, "link");
    assert.equal(createParser({ now: clock().now }).push("🔥 ⚠️ Logs dir not initialised. Edit a file and build your project.")[0].reason, "no-build-log");
  });

  it("marks a file InjectionLite cannot find in the build log as needing a rebuild", () => {
    const p = createParser({ now: clock().now });
    const ev = p.push("🔥 ⚠️ Could not locate command for /Users/demi/code/rota-hr/Rota/Screens/FirstRunViews.swift. Try a clean build.")[0];
    assert.equal(ev.event, "failed");
    assert.equal(ev.file, "FirstRunViews.swift");
    assert.equal(ev.reason, "no-build-log");
    assert.equal(ev.action, "rebuild");
  });

  it("reports the SwiftUI redraw and ignores unrelated app output", () => {
    const p = createParser({ now: clock().now });
    assert.equal(p.push("🔥 ✨ Redrawn 3")[0].generation, 3);
    assert.deepEqual(p.push("Rota: loaded 3 shifts"), []);
  });
});

describe("hotreload: wait", () => {
  const since = Date.parse("2026-12-04T08:00:00Z");
  const fast = { pollMs: 5, settleMs: 30, redrawMs: 0 };
  function setup() {
    const events = path.join(mkdtempSync(path.join(os.tmpdir(), "hr-")), "events.jsonl");
    writeFileSync(events, "");
    return { events, add: (e) => appendFileSync(events, JSON.stringify(e) + "\n") };
  }

  it("returns 0 for a reload of the saved file after the save, by file name or full path", async () => {
    const { events, add } = setup();
    add({ ts: "2026-12-04T07:59:00.000Z", event: "reloaded", file: "A.swift", symbols: 3 });
    add({ ts: "2026-12-04T08:00:01.000Z", event: "reloaded", file: "B.swift", symbols: 3 });
    assert.equal((await waitForReload({ events, file: "A.swift", since, timeoutMs: 60, ...fast })).code, 2);
    add({ ts: "2026-12-04T08:00:02.000Z", event: "reloaded", file: "A.swift", symbols: 3 });
    assert.equal((await waitForReload({ events, file: "/Users/demi/code/rota/Rota/A.swift", since, timeoutMs: 200, ...fast })).code, 0);
  });

  it("returns 1 with errors on failure, and for a reload that replaced nothing", async () => {
    const { events, add } = setup();
    add({ ts: "2026-12-04T08:00:01.000Z", event: "failed", file: "A.swift", reason: "compile", errors: [{ path: "/x/A.swift", line: 4, column: 2, message: "boom" }] });
    const r = await waitForReload({ events, file: "A.swift", since, timeoutMs: 200, ...fast });
    assert.equal(r.code, 1);
    assert.equal(r.event.errors[0].line, 4);
    const z = setup();
    z.add({ ts: "2026-12-04T08:00:01.000Z", event: "reloaded", file: "A.swift", symbols: 0 });
    const n = await waitForReload({ events: z.events, file: "A.swift", since, timeoutMs: 200, ...fast });
    assert.equal(n.code, 1);
    assert.match(n.hint, /interposable/);
  });

  it("lets a retry that succeeds win over an earlier failure", async () => {
    const { events, add } = setup();
    add({ ts: "2026-12-04T08:00:01.000Z", event: "failed", file: "A.swift", reason: "compile", errors: [] });
    setTimeout(() => add({ ts: "2026-12-04T08:00:01.900Z", event: "reloaded", file: "A.swift", symbols: 2 }), 15);
    assert.equal((await waitForReload({ events, file: "A.swift", since, timeoutMs: 500, ...fast })).code, 0);
  });

  it("reports the redraw, and still returns 0 with a hint when none comes", async () => {
    const { events, add } = setup();
    add({ ts: "2026-12-04T08:00:01.000Z", event: "reloaded", file: "A.swift", symbols: 3 });
    setTimeout(() => add({ ts: "2026-12-04T08:00:02.000Z", event: "redrawn", generation: 1 }), 15);
    const r = await waitForReload({ events, file: "A.swift", since, timeoutMs: 500, ...fast, redrawMs: 400 });
    assert.equal(r.event.redrawn, true);
    const z = setup();
    z.add({ ts: "2026-12-04T08:00:01.000Z", event: "reloaded", file: "A.swift", symbols: 3 });
    const n = await waitForReload({ events: z.events, file: "A.swift", since, timeoutMs: 500, ...fast, redrawMs: 40 });
    assert.equal(n.code, 0);
    assert.equal(n.event.redrawn, false);
    assert.match(n.hint, /hotReloadable/);
  });

  it("answers any file with a failure that names no file (no readable build log) instead of timing out", async () => {
    const { events, add } = setup();
    add({ ts: "2026-12-04T08:00:01.000Z", event: "failed", file: null, reason: "no-build-log", action: "rebuild" });
    const r = await waitForReload({ events, file: "FirstRunViews.swift", since, timeoutMs: 300, ...fast });
    assert.equal(r.code, 1);
    assert.equal(r.event.reason, "no-build-log");
    assert.match(r.hint, /rebuild/);
  });

  it("returns 3 when hot reload is not running", async () => {
    assert.equal((await waitForReload({ events: path.join(os.tmpdir(), "no-such-hr", "events.jsonl"), since: 0, timeoutMs: 50, ...fast })).code, 3);
  });
});

function fakeApp() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "hrapp-"));
  writeFileSync(path.join(dir, "project.yml"), "name: Rota\ntargets:\n  Rota:\n    settings:\n      base:\n        PRODUCT_BUNDLE_IDENTIFIER: com.danizee.rota\n");
  mkdirSync(path.join(dir, "Rota"));
  writeFileSync(path.join(dir, "Rota", "RotaApp.swift"), "WindowGroup { ContentView() }\n");
  return dir;
}
const env = (dir, extra = {}) => ({ ...process.env, HOTRELOAD_APP_ROOT: dir, HOTRELOAD_UDID: "FAKE-UDID", HOTRELOAD_LOADER: "/tmp/HotReloadLoader", ...extra });

describe("hotreload: hotreload.sh", () => {
  it("plans a Debug-only build with the overrides on the command line, and injects only at launch", () => {
    const dir = fakeApp();
    const out = execFileSync("bash", [SCRIPT, "plan"], { cwd: dir, env: env(dir), encoding: "utf8" });
    const build = out.split("\n").find((l) => l.includes("xcodebuild") && l.includes("-scheme Rota"));
    for (const want of ["-configuration Debug", "-Xlinker -interposable", "EMIT_FRONTEND_COMMAND_LINES=YES", "COMPILATION_CACHE_ENABLE_CACHING=NO", ".hotreload/DerivedData", ".hotreload/build.log"]) assert.ok(build.includes(want), want);
    assert.ok(out.includes("SIMCTL_CHILD_DYLD_INSERT_LIBRARIES=/tmp/HotReloadLoader"));
    assert.ok(out.includes(`SIMCTL_CHILD_INJECTION_DIRECTORIES=${dir}`));
    assert.match(out, /simctl launch .*FAKE-UDID com\.danizee\.rota -HotReloadingBuildLogsDir/);
    assert.doesNotMatch(out, /Release|archive|-exportArchive|altool|upload/i);
    assert.doesNotMatch(out, /(^|\s)DYLD_INSERT_LIBRARIES=/m);
  });

  it("builds the loader as its own package, beside the script", () => {
    const dir = fakeApp();
    const out = execFileSync("bash", [SCRIPT, "plan"], { cwd: dir, env: env(dir), encoding: "utf8" });
    assert.match(out, /xcodebuild -scheme HotReloadLoader -configuration Debug .*\.hotreload\/LoaderData/);
    assert.match(readFileSync(SCRIPT, "utf8"), /cd "\$HERE\/Loader"/);
  });

  it("setup adds the Debug file and the .gitignore lines once, and asks for .hotReloadable()", () => {
    const dir = fakeApp();
    writeFileSync(path.join(dir, ".gitignore"), "build/");
    const first = spawnSync("bash", [SCRIPT, "setup"], { cwd: dir, env: env(dir), encoding: "utf8" });
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stderr, /\.hotReloadable\(\)/);
    spawnSync("bash", [SCRIPT, "setup"], { cwd: dir, env: env(dir), encoding: "utf8" });
    const swift = readFileSync(path.join(dir, "Rota", "Debug", "HotReload.swift"), "utf8");
    assert.match(swift, /#if DEBUG/);
    assert.equal(readFileSync(path.join(dir, ".gitignore"), "utf8"), "build/\n.hotreload/\n.claude/helpers/hotreload/Loader/.swiftpm/\n");
    writeFileSync(path.join(dir, "Rota", "RotaApp.swift"), "WindowGroup { ContentView().hotReloadable() }\n");
    assert.match(execFileSync("bash", [SCRIPT, "setup"], { cwd: dir, env: env(dir), encoding: "utf8" }), /is on the root view/);
  });

  it("reads the newest whole build log and skips a cut-off one", () => {
    const dir = fakeApp();
    const logs = path.join(dir, ".hotreload", "DerivedData", "Logs", "Build");
    mkdirSync(logs, { recursive: true });
    const good = path.join(logs, "good.xcactivitylog");
    writeFileSync(good, gzipSync(Buffer.from("compile commands")));
    const cut = path.join(logs, "cut.xcactivitylog");
    writeFileSync(cut, gzipSync(Buffer.from("x".repeat(5000) + Math.random())).subarray(0, 20));
    utimesSync(good, new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
    const out = execFileSync("bash", [SCRIPT, "buildlog"], { cwd: dir, env: env(dir), encoding: "utf8" }).trim();
    assert.equal(out, good);
  });

  it("builds once more when the newest build log is cut off", () => {
    const src = readFileSync(SCRIPT, "utf8");
    const build = src.slice(src.indexOf("cmd_build()"), src.indexOf("stop_follower()"));
    assert.match(build, /gunzip -t "\$newest"[\s\S]*"\$\{cmd\[@\]\}"/);
  });

  it("keeps macOS bash 3.2 safe and refuses an unknown command", () => {
    assert.doesNotMatch(readFileSync(SCRIPT, "utf8"), /"\$\{extra\[@\]\}"(?!\})/);
    const dir = fakeApp();
    assert.notEqual(spawnSync("bash", [SCRIPT, "archive"], { cwd: dir, env: env(dir) }).status, 0);
  });

  it("names .claude/helpers/hotreload, not the old ezi-design path, everywhere but the credits", () => {
    for (const f of ["hotreload.sh", "events.mjs", "README.md", "HotReload.swift"]) {
      assert.doesNotMatch(readFileSync(path.join(LIB, f), "utf8"), /(^|[^.\w/])tools\/hotreload/m, f);
    }
  });

  it("keeps the SwiftUI refresh inside #if DEBUG and pins InjectionLite exactly", () => {
    const swift = readFileSync(path.join(LIB, "HotReload.swift"), "utf8");
    assert.match(swift, /#if DEBUG[\s\S]*INJECTION_BUNDLE_NOTIFICATION[\s\S]*#endif/);
    assert.match(readFileSync(path.join(LIB, "Loader", "Package.swift"), "utf8"), /InjectionLite\.git", exact: "3\.0\.3"/);
  });
});

describe("hotreload: plugin and commands", () => {
  it("installs the helpers executable, reports installed, and uninstalls only its folder", async () => {
    const claudeDir = path.join(mkdtempSync(path.join(os.tmpdir(), "hrplug-")), ".claude");
    const dry = await hotreload.install(claudeDir, { dryRun: true });
    assert.ok(dry.files.includes(path.join("helpers", "hotreload", "hotreload.sh")));
    assert.equal(await hotreload.isInstalled(claudeDir), false);
    const res = await hotreload.install(claudeDir);
    assert.ok(res.files.includes(path.join("helpers", "hotreload", "Loader", "Package.swift")));
    assert.equal(await hotreload.isInstalled(claudeDir), true);
    assert.ok(statSync(path.join(claudeDir, "helpers", "hotreload", "hotreload.sh")).mode & 0o111);
    await fs.mkdir(path.join(claudeDir, "helpers", "links"), { recursive: true });
    await hotreload.uninstall(claudeDir);
    assert.equal(existsSync(path.join(claudeDir, "helpers", "hotreload")), false);
    assert.equal(existsSync(path.join(claudeDir, "helpers", "links")), true);
  });

  it("ships /w-hotreload with the loop, the one-build rule and the Mac-only rule, and /hr as its alias", () => {
    const cmds = dotShortcuts.getCommands();
    const body = cmds["w-hotreload"].content;
    for (const want of ["hotreload.sh setup", "hotreload.sh wait", "hotreload.sh shot", "One build at a time", "Mac only", "rm -rf .hotreload", "rebuild"]) assert.ok(body.includes(want), want);
    assert.match(cmds.hr.content, /\.shortcuts:w-hotreload/);
  });
});
