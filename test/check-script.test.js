/**
 * scripts/check.sh and the workflow that runs it on every pull request.
 * The script itself is not run here (it runs this suite); its contract is read from the files.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const script = fs.readFileSync(path.join(ROOT, 'scripts', 'check.sh'), 'utf8');
const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'check.yml'), 'utf8');

describe('scripts/check.sh', () => {
  it('is executable and starts from the repository root wherever it is called from', () => {
    assert.ok(fs.statSync(path.join(ROOT, 'scripts', 'check.sh')).mode & 0o100);
    assert.match(script, /^cd "\$\(dirname "\$0"\)\/\.\." \|\| exit 1$/m);
  });

  it('installs dependencies only when needed, then checks the command copies and runs the tests', () => {
    assert.match(script, /if \[ ! -d node_modules \] \|\| \[ package-lock\.json -nt node_modules \]/);
    assert.match(script, /npm ci/);
    assert.match(script, /node scripts\/sync-commands\.js --check/);
    assert.match(script, /npm test/);
  });

  it('runs every check, lists what failed and exits 1 on any failure', () => {
    assert.doesNotMatch(script, /^set -e/m);
    assert.match(script, /echo "Checks failed:"/);
    assert.match(script, /^exit 1$/m);
  });
});

describe('.github/workflows/check.yml', () => {
  it('runs check.sh on every pull request in a job named check', () => {
    assert.match(workflow, /^on:\n  pull_request:\n/m);
    assert.match(workflow, /^jobs:\n  check:\n/m);
    assert.match(workflow, /run: bash scripts\/check\.sh/);
  });

  it('has no condition on the job (a skipped job counts as passed) and reads no secrets', () => {
    assert.doesNotMatch(workflow, /^\s*if:/m);
    assert.doesNotMatch(workflow, /\$\{\{\s*secrets/);
    assert.match(workflow, /^permissions:\n  contents: read$/m);
  });
});
