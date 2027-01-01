/**
 * "Tabby", a made-up invoicing app for trying /w-recipient-walk. Made-up data only; it runs on 127.0.0.1.
 * It has four planted recipient bugs (and gets the rest right) so a walk has something to find:
 *   1. the expired invoice page shows a raw stack trace
 *   2. the revoked invoice page still shows the old title and amount
 *   3. the invoice page lists every recipient's e-mail, not only the one it was sent to
 *   4. a used invite sends the recipient to a sign-up wall with no word of why
 * Usage: `node tabby.js [port]`, or import { start } and call start(0) in a test.
 */
import http from 'node:http';

const INVOICES = {
  inv_fresh: { title: 'Logo design, March', amount: '$480.00', due: '2027-01-15', from: 'Rosa Studio', to: 'kim@client.test', cc: ['lee@othercorp.test'], state: 'fresh' },
  inv_old: { title: 'Logo design, February', amount: '$300.00', from: 'Rosa Studio', to: 'kim@client.test', state: 'expired' },
  inv_gone: { title: 'Secret retainer', amount: '$9,000.00', from: 'Rosa Studio', to: 'kim@client.test', state: 'revoked' },
};
const INVITES = { ivt_new: { team: 'Rosa Studio', by: 'Rosa', state: 'fresh' }, ivt_done: { team: 'Rosa Studio', by: 'Rosa', state: 'used' } };

const page = (title, body) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body><main>${body}</main></body></html>`;
const NOT_FOUND = page('Not found', '<h1>This link does not work</h1><p>It may have expired or been typed wrong. Ask the person who sent it for a new one.</p>');

export function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const send = (code, html) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); };
  let m = url.pathname.match(/^\/i\/([\w-]+)$/);
  if (m) {
    const inv = INVOICES[m[1]];
    if (!inv) return send(404, NOT_FOUND);
    if (inv.state === 'expired') return send(500, page('Error', `<pre>TypeError: Cannot read properties of undefined (reading 'dueDate')\n    at renderInvoice (/srv/tabby/src/invoice.js:41:17)</pre>`)); // bug 1
    if (inv.state === 'revoked') return send(410, page('Gone', `<h1>${inv.title}</h1><p>${inv.amount}</p><p>This invoice was withdrawn.</p>`)); // bug 2
    const recipients = [inv.to, ...inv.cc].map((e) => `<li>${e}</li>`).join(''); // bug 3
    return send(200, page(inv.title, `<h1>${inv.from} sent you an invoice</h1><p>${inv.title}: <b>${inv.amount}</b>, due ${inv.due}</p><p>Sent to:</p><ul>${recipients}</ul><a href="/pay/${m[1]}">Pay now</a>`));
  }
  m = url.pathname.match(/^\/join\/([\w-]+)$/);
  if (m) {
    const ivt = INVITES[m[1]];
    if (!ivt) return send(404, NOT_FOUND);
    if (ivt.state === 'used') { res.writeHead(302, { location: '/signup' }); return res.end(); } // bug 4
    return send(200, page('Join', `<h1>${ivt.by} invited you to ${ivt.team}</h1><p>Joining makes a free account with your e-mail. You can leave any time.</p><a href="/signup?invite=${m[1]}">Join ${ivt.team}</a>`));
  }
  if (url.pathname === '/signup') return send(200, page('Sign up', '<h1>Create your account</h1><form><input name="email"><button>Sign up</button></form>'));
  return send(404, NOT_FOUND);
}

export function start(port = 0) {
  return new Promise((resolve) => { const s = http.createServer(handle).listen(port, '127.0.0.1', () => resolve(s)); });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  start(Number(process.argv[2] || 4321)).then((s) => console.log(`Tabby on http://127.0.0.1:${s.address().port}`));
}
