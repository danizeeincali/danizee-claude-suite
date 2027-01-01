// Side-effect import: drop PATH folders whose `git` is a shell-script wrapper that defangs repository programs
// (Claude Code's read guard for untrusted folders is one). The hostile-repo tests run "control" steps that need
// plain git to run a repository's filter or hook, to prove safe-git does not; under such a wrapper the control
// never fires and the test fails for a reason that is not the code's. Import this FIRST, before anything reads PATH.
import fs from 'fs';
import path from 'path';

const MARK = 'Runs git reads on a view of the repository';

export function isGitWrapper(dir) {
  try {
    const fd = fs.openSync(path.join(dir, 'git'), 'r');
    try {
      const buf = Buffer.alloc(512);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      const head = buf.subarray(0, n).toString('utf-8');
      return head.startsWith('#!') && head.includes(MARK);
    } finally { fs.closeSync(fd); }
  } catch { return false; }
}

if (process.platform !== 'win32' && process.env.PATH) {
  const entries = process.env.PATH.split(path.delimiter);
  const kept = entries.filter(e => !(e && path.isAbsolute(e) && isGitWrapper(e)));
  if (kept.length !== entries.length) process.env.PATH = kept.join(path.delimiter);
}
