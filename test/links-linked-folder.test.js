import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainScript } from "../src/lib/links/cli.js";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SRC = path.join(ROOT, "src", "lib", "links");

// Regression: through a linked folder (a Claude project's shared files are one) the links command printed nothing and
// exited 0, because argv[1] kept the link while import.meta.url was the real path.
describe("links: run through a linked folder", () => {
  let tmp;
  before(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), "links-linked-"));
    await fs.cp(SRC, path.join(tmp, "real", "links"), { recursive: true });
    await fs.symlink(path.join(tmp, "real"), path.join(tmp, "shared"));
  });
  after(() => fs.rm(tmp, { recursive: true, force: true }));

  it("prints its answer and exits 0 when called by the linked path", () => {
    const r = spawnSync(process.execPath, [path.join(tmp, "shared", "links", "cli.js"), "help"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /"usage"/);
  });

  it("still reports wrong input with exit 1 by the linked path, never a silent 0", () => {
    const r = spawnSync(process.execPath, [path.join(tmp, "shared", "links", "cli.js"), "no-such-verb"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Unknown verb/);
  });

  it("isMainScript compares real paths and is false when imported", () => {
    const real = path.join(tmp, "real", "links", "cli.js");
    const url = pathToFileURL(real).href;
    assert.equal(isMainScript(path.join(tmp, "shared", "links", "cli.js"), url), true);
    assert.equal(isMainScript(real, url), true);
    assert.equal(isMainScript(path.join(tmp, "real", "links", "parse.js"), url), false);
    assert.equal(isMainScript(undefined, url), false);
    assert.equal(isMainScript(path.join(tmp, "missing.js"), url), false);
  });
});
