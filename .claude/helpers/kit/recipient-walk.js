/**
 * recipient-walk — the checks behind /w-recipient-walk: walk a product as the person who RECEIVES something from it (a
 * shared link, an invoice, an invite, a file) with no account, no context and often a phone. The model does the walking
 * in a browser; this verb plans the walks, refuses a target that is not a local or test copy, scans what the recipient
 * saw for private data, and checks that every planned walk came back with a verdict and evidence.
 *
 *   recipient-walk plan    [--kinds link,invoice,invite,file] [--states fresh,expired,...] [--devices phone,desktop]
 *   recipient-walk target  --url <address> [--allow host,host]
 *   recipient-walk leaks   --page <file> [--private <file>] [--sender <text>]
 *   recipient-walk cover   --plan <file> --results <file>
 *
 * plan. One walk per kind × state. `fresh` is walked on every device; every other state on the first device only
 * (phone by default: most recipients open the thing from a message on their phone). States:
 *   fresh     the link as sent, opened by the person it was sent to
 *   expired   the link after its time ran out
 *   revoked   the sender took it back or deleted the thing
 *   used      already used once (invite accepted, invoice paid, one-time link opened)
 *   wrong     a mistyped or cut-off token (copied from a message that wrapped)
 *   forwarded opened by someone it was NOT sent to (the recipient forwarded it)
 *   signed-in opened while signed in as a different account
 * Each walk says what the recipient must be able to tell and do, and what they must never see.
 *
 * target. Exit 0 only for a local or test copy: localhost, *.localhost, 127.0.0.0/8, ::1, 0.0.0.0, *.test, *.local,
 * *.example, *.invalid, example.com/.org/.net, a private 10/172.16-31/192.168 address, a file: address, or a host listed with --allow (the
 * project's own staging). Anything else is refused with exit 2: this command never walks production.
 *
 * leaks. Reads a page's text or HTML (what the recipient saw) and lists what a stranger should not see: each line of
 * --private (other recipients, internal ids, amounts from other invoices: one string per line, `#` starts a comment),
 * e-mail addresses other than --sender, secrets shaped like keys or tokens, internal ids in the page, stack traces and
 * raw error text, and "undefined"/"null"/"NaN"/"[object Object]" shown as words. Exit 2 when it finds anything.
 *
 * cover. --plan is plan's JSON; --results is `[{ id, verdict, where?, evidence?, note? }]` with verdict ok | stuck |
 * leak | blocked. Every planned walk needs a result, and every stuck or leak needs `where` (the screen or step) and
 * `evidence` (a screenshot path or the quoted text). Exit 2 when any walk is missing or thin.
 *
 * Stateless: nothing is written. JSON on stdout. Exit codes: 0 ok · 1 invalid input · 2 refused (see above).
 */
import fs from 'fs/promises';
import path from 'path';
import { KitExit } from './kit-exit.js';

export const verb = 'recipient-walk';
export const usage = 'cli.js recipient-walk plan [--kinds link,invoice,invite,file] [--states fresh,expired,revoked,used,wrong,forwarded,signed-in] [--devices phone,desktop] | '
  + 'target --url <address> [--allow host,host] | leaks --page <file> [--private <file>] [--sender <text>] | cover --plan <file> --results <file>';

const SUBS = ['plan', 'target', 'leaks', 'cover'];
export const KINDS = ['link', 'invoice', 'invite', 'file'];
export const DEVICES = ['phone', 'desktop'];
export const VERDICTS = ['ok', 'stuck', 'leak', 'blocked'];

const KIND_WORDS = {
  link: { thing: 'shared page', act: 'read what was shared and know who shared it' },
  invoice: { thing: 'invoice', act: 'see who is asking, how much, for what and by when, and pay or ask a question' },
  invite: { thing: 'invite', act: 'see who invited them and to what, and join without guessing what happens next' },
  file: { thing: 'shared file', act: 'see what the file is and who sent it, and open or download it' },
};

export const STATES = {
  fresh: { setup: 'the {thing} as sent, opened by the person it was sent to', expect: 'they can {act}; anything that needs an account says why and keeps their place' },
  expired: { setup: 'the {thing} after its time ran out', expect: 'a plain page saying it expired, who to ask, and a way to ask; never a blank page, a sign-in wall or an error code' },
  revoked: { setup: 'the {thing} after the sender took it back or deleted it', expect: 'a plain page saying it is no longer available; nothing of the old content, title or sender details beyond a name' },
  used: { setup: 'the {thing} after it was already used once (accepted, paid or opened)', expect: 'they learn it was already used and what to do now (sign in, see the receipt); never a second charge or a second account' },
  wrong: { setup: 'the {thing} with a mistyped or cut-off token, as when a message wraps the address', expect: 'the same plain "not found or expired" page as a real miss, no hint whether the token nearly matched, no stack trace' },
  forwarded: { setup: 'the {thing} opened by someone it was NOT sent to', expect: 'the product decides on purpose: either it works and says who it was shared with, or it asks for the right person; nothing of the sender\'s account beyond the shared thing' },
  'signed-in': { setup: 'the {thing} opened while signed in as a different account', expect: 'they are told which account they are using and can switch; the thing never lands in the wrong account silently' },
};
export const DEFAULT_STATES = Object.keys(STATES);
export const NEVER = [
  'any other recipient\'s name, e-mail or data',
  'the sender\'s private details beyond what they chose to share (e-mail, other projects, account ids)',
  'internal ids, keys, tokens, stack traces or raw error text',
  'a sign-up or sign-in wall before they can see what was sent to them, unless the page says why',
];

function invalid(m) { return new KitExit(m, 1); }

export function parseArgs(args) {
  const flags = {};
  let sub = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = a.slice(2, eq < 0 ? undefined : eq);
      const v = eq >= 0 ? a.slice(eq + 1) : args[++i];
      if (v === undefined) throw invalid(`--${name} needs a value`);
      flags[name] = v;
    } else if (sub === null) sub = a;
    else throw invalid(`unexpected word "${String(a).slice(0, 40)}"`);
  }
  return { sub, flags };
}

function list(text, allowed, what) {
  const xs = String(text).split(',').map((x) => x.trim()).filter(Boolean);
  if (!xs.length) throw invalid(`--${what} is empty`);
  for (const x of xs) if (allowed && !allowed.includes(x)) throw invalid(`unknown ${what.replace(/s$/, '')} "${x.slice(0, 40)}": ${allowed.join(', ')}`);
  return [...new Set(xs)];
}

/** The walks: fresh on every device, every other state on the first device. */
export function plan({ kinds = KINDS, states = DEFAULT_STATES, devices = DEVICES } = {}) {
  const walks = [];
  for (const kind of kinds) {
    const w = KIND_WORDS[kind] || { thing: kind, act: `use the ${kind}` };
    const fill = (s) => s.replaceAll('{thing}', w.thing).replaceAll('{act}', w.act);
    for (const state of states) {
      for (const device of state === 'fresh' ? devices : devices.slice(0, 1)) {
        walks.push({ id: `${kind}-${state}-${device}`, kind, state, device, setup: fill(STATES[state].setup), expect: fill(STATES[state].expect) });
      }
    }
  }
  return { walks, never: NEVER, count: walks.length };
}

const LOCAL_SUFFIXES = ['.localhost', '.test', '.local', '.example', '.invalid'];
/** `{ ok, host, why }` — ok only for a local or test copy, or a host on the allow list. */
export function checkTarget(address, allow = []) {
  let u;
  try { u = new URL(address); } catch { return { ok: false, host: null, why: 'not an address' }; }
  if (u.protocol === 'file:') return { ok: true, host: null, why: 'a local file' };
  if (!['http:', 'https:'].includes(u.protocol)) return { ok: false, host: null, why: `${u.protocol} is not walked` };
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (allow.map((h) => h.toLowerCase()).includes(host)) return { ok: true, host, why: 'on the --allow list' };
  if (host === 'localhost' || host === '::1' || host === '0.0.0.0') return { ok: true, host, why: 'this computer' };
  if (LOCAL_SUFFIXES.some((s) => host.endsWith(s)) || /(?:^|\.)example\.(?:com|org|net)$/.test(host)) return { ok: true, host, why: 'a reserved test name' };
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    if (a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)) return { ok: true, host, why: 'a private address' };
  }
  return { ok: false, host, why: 'not a local or test copy; add the project\'s staging host with --allow if it is one' };
}

const SECRET_RES = [
  [/\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{8,}\b/g, 'payment key'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, 'GitHub token'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g, 'JWT'],
  [/\bAKIA[0-9A-Z]{16}\b/g, 'AWS key'],
  [/\b(?:api[_-]?key|secret|password|access[_-]?token)\s*[:=]\s*["']?[^\s"'<]{6,}/gi, 'named secret'],
];
const ERROR_RES = [
  [/\bat [\w$.<>]+ \((?:\/|[A-Za-z]:\\|file:|node:|webpack)[^)]*:\d+:\d+\)/g, 'stack trace'],
  [/\b(?:Traceback \(most recent call last\)|TypeError: |ReferenceError: |SyntaxError: |Unhandled(?:Promise)?Rejection|ECONNREFUSED|SQLSTATE|ORA-\d{5})/g, 'raw error text'],
  [/(?:^[ \t]*|[:$][ \t]*|\s{2,})(undefined|null|NaN|\[object Object\])(?=[ \t]*[.,!?]?[ \t]*$|\s{2,})/gm, 'placeholder shown as a word'],
  [/\[object Object\]/g, 'placeholder shown as a word'],
];
const INTERNAL_RES = [
  [/\b(?:user|usr|acct|account|org|tenant|cus|cust)_[A-Za-z0-9]{6,}\b/g, 'internal id'],
];
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

/** Strip tags, scripts and styles from HTML so what is scanned is what the recipient could read, plus attribute values that leak (href, value, data-*). */
export function visibleText(page) {
  if (!/<[a-z!][^>]*>/i.test(page)) return page;
  const attrs = [...page.matchAll(/\s(?:href|src|value|title|alt|content|data-[\w-]+)\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
  const text = page.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return `${text}\n${attrs.join('\n')}`;
}

const clip = (s, n = 120) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Findings `{ kind, match }` in what the recipient saw. */
export function findLeaks(page, { privateStrings = [], sender = '' } = {}) {
  const text = visibleText(String(page));
  const out = [];
  const seen = new Set();
  const add = (kind, match) => { const k = `${kind}|${match}`; if (!seen.has(k)) { seen.add(k); out.push({ kind, match: clip(match) }); } };
  const lower = text.toLowerCase();
  for (const p of privateStrings) if (p && lower.includes(p.toLowerCase())) add('private', p);
  const senderLower = String(sender).toLowerCase();
  for (const m of text.matchAll(EMAIL_RE)) {
    const e = m[0].toLowerCase();
    if (senderLower && senderLower.includes(e)) continue;
    if (/@(?:example\.(?:com|org|net)|[\w.-]+\.(?:test|example|invalid))$/.test(e) && privateStrings.length === 0) continue;
    add('email', m[0]);
  }
  for (const [re, kind] of [...SECRET_RES, ...ERROR_RES, ...INTERNAL_RES]) for (const m of text.matchAll(re)) add(kind, (m[1] || m[0]).trim());
  return out;
}

export function parsePrivate(text) {
  return String(text).split(/\r?\n/).map((l) => l.replace(/\s+#.*$/, '').trim()).filter((l) => l && !l.startsWith('#'));
}

/** `{ ok, missing, thin, extra, counts }` — every planned walk has a result with evidence where it found something. */
export function cover(planned, results) {
  if (!Array.isArray(results)) throw invalid('--results must be a JSON array of { id, verdict, where?, evidence? }');
  const ids = new Set(planned.map((w) => w.id));
  const byId = new Map();
  for (const r of results) {
    if (!r || typeof r.id !== 'string') throw invalid('every result needs an id');
    if (!VERDICTS.includes(r.verdict)) throw invalid(`result ${clip(r.id, 60)}: verdict must be one of ${VERDICTS.join(', ')}`);
    byId.set(r.id, r);
  }
  const missing = [...ids].filter((id) => !byId.has(id));
  const thin = [...byId.values()].filter((r) => ids.has(r.id) && ['stuck', 'leak'].includes(r.verdict) && !(String(r.where || '').trim() && String(r.evidence || '').trim())).map((r) => r.id);
  const extra = [...byId.keys()].filter((id) => !ids.has(id));
  const counts = Object.fromEntries(VERDICTS.map((v) => [v, [...byId.values()].filter((r) => ids.has(r.id) && r.verdict === v).length]));
  return { ok: missing.length === 0 && thin.length === 0, missing, thin, extra, counts };
}

async function readText(io, file, flag) {
  try { return await fs.readFile(path.resolve(io.cwd, file), 'utf-8'); } catch (e) { throw invalid(`cannot read --${flag}: ${e.code || e.message}`); }
}
async function readJson(io, file, flag) {
  const t = await readText(io, file, flag);
  try { return JSON.parse(t); } catch { throw invalid(`--${flag} is not JSON`); }
}

export async function run(args, io) {
  const { sub, flags } = parseArgs(args);
  if (!SUBS.includes(sub)) throw invalid(`unknown subcommand "${clip(String(sub ?? ''), 40)}": ${SUBS.join(', ')}`);

  if (sub === 'plan') {
    return plan({
      kinds: flags.kinds ? list(flags.kinds, null, 'kinds') : KINDS,
      states: flags.states ? list(flags.states, DEFAULT_STATES, 'states') : DEFAULT_STATES,
      devices: flags.devices ? list(flags.devices, DEVICES, 'devices') : DEVICES,
    });
  }
  if (sub === 'target') {
    if (!flags.url) throw invalid('--url <address> is required');
    const r = checkTarget(flags.url, flags.allow ? list(flags.allow, null, 'allow') : []);
    return { ...r, exit: r.ok ? 0 : 2 };
  }
  if (sub === 'leaks') {
    if (!flags.page) throw invalid('--page <file> is required');
    const page = await readText(io, flags.page, 'page');
    const privateStrings = flags.private ? parsePrivate(await readText(io, flags.private, 'private')) : [];
    const findings = findLeaks(page, { privateStrings, sender: flags.sender || '' });
    return { ok: findings.length === 0, findings, exit: findings.length ? 2 : 0 };
  }
  // cover
  if (!flags.plan || !flags.results) throw invalid('--plan <file> and --results <file> are required');
  const p = await readJson(io, flags.plan, 'plan');
  const planned = Array.isArray(p) ? p : p.walks;
  if (!Array.isArray(planned)) throw invalid('--plan must be plan\'s JSON (with walks) or an array of walks');
  const r = cover(planned, await readJson(io, flags.results, 'results'));
  return { ...r, exit: r.ok ? 0 : 2 };
}
