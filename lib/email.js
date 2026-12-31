// Shared by the server functions in api/. Nothing here is sent to the browser.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

export const SITE = 'https://aisafetydebates.org';
export const NAME = 'AI safety debates';

let services;
// MAILER_SERVICE_ACCOUNT is the private key of a service account limited to the database and reading sign-in
// accounts. It bypasses firestore.rules, so it must only ever live in Vercel's environment variables.
export function firebase() {
  if (services) return services;
  const emulated = process.env.FIRESTORE_EMULATOR_HOST;
  const app = getApps()[0] || initializeApp(emulated ? { projectId: 'demo-test' } : { credential: cert(JSON.parse(process.env.MAILER_SERVICE_ACCOUNT)) });
  return (services = { app, db: getFirestore(app) });
}
// Looks up sign-in addresses for up to 100 people: { uid: address }, verified and active accounts only.
// Calls Google directly because firebase-admin/auth can't load on Vercel (it require()s an ES module).
export async function addresses(uids) {
  const { app } = firebase();
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const base = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com';
  const project = emulator ? 'demo-test' : JSON.parse(process.env.MAILER_SERVICE_ACCOUNT).project_id;
  const token = emulator ? 'owner' : (await app.options.credential.getAccessToken()).access_token;
  const res = await fetch(`${base}/v1/projects/${project}/accounts:lookup`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ localId: uids }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(`Looking up addresses failed: Google said ${res.status} ${e.error?.status || ''}`.trim());
  }
  const out = {};
  for (const u of (await res.json()).users || []) if (u.email && u.emailVerified && !u.disabled) out[u.localId] = u.email;
  return out;
}

// Sends one email through Resend. Returns what went wrong, or "" if it was sent.
export async function send(key, mail, id) {
  try {
    const res = await fetch(process.env.RESEND_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': id },
      body: JSON.stringify(mail),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return '';
    const e = await res.json().catch(() => ({}));
    return `Resend said ${res.status} ${e.name || ''}`.trim();
  } catch (e) {
    return `couldn't reach Resend (${e.name})`;
  }
}

export function same(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
// Proves an unsubscribe link came from one of our emails. User ids are public, so the id alone isn't enough.
export function unsubToken(uid) {
  return createHmac('sha256', process.env.CRON_SECRET).update(`unsubscribe:${uid}`).digest('base64url');
}
export function unsubLink(uid) {
  return `${SITE}/api/unsubscribe?u=${encodeURIComponent(uid)}&k=${unsubToken(uid)}`;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Replies are written by strangers, so web addresses in them are left out of emails sent from our domain.
const noLinks = (s) => s.replace(/\b(?:[A-Za-z][A-Za-z0-9+.-]*:\/\/|[Ww]{3}\.)\S+|\b[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[a-z]{2,}\b(?:\/\S*)?/g, '[link]');
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const tidy = (s, n) => clip(noLinks(s).replace(/\s+/g, ' ').trim(), n);
const SHOWN = 10;

// items: [{ from, title, text, link }], newest first.
export function buildEmail(uid, items) {
  const n = items.length;
  const head = `${n} new ${n === 1 ? 'reply' : 'replies'} to you`;
  const list = items.slice(0, SHOWN).map((i) => ({ who: tidy(i.from, 60), title: i.title, text: tidy(i.text, 280), link: i.link }));
  const more = n > SHOWN ? `And ${n - SHOWN} more on the site.` : '';
  const stop = unsubLink(uid);
  const why = 'You’re getting this because someone replied to you on the site. It’s sent once a day at most.';
  const text = [head, ...list.map((i) => `${i.who} on “${i.title}”:\n${i.text}\nRead and reply: ${i.link}`), more, `—\n${why}\nStop these emails: ${stop}`].filter(Boolean).join('\n\n');
  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px 16px;background:#ffffff;color:#0a0a0a;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"><div style="max-width:560px;margin:0 auto">
<p style="margin:0 0 4px;font-size:14px;color:#4a4a4a">${esc(NAME)}</p>
<h1 style="margin:0 0 20px;font-size:24px;line-height:1.2">${esc(head)}</h1>
${list.map((i) => `<div style="border-top:2px solid #0a0a0a;padding:14px 0 18px"><p style="margin:0 0 6px"><b>${esc(i.who)}</b> on “${esc(i.title)}”</p><p style="margin:0 0 10px">${esc(i.text)}</p><a href="${esc(i.link)}" style="color:#00704a;font-weight:700">Read and reply</a></div>`).join('\n')}
${more ? `<p style="border-top:2px solid #0a0a0a;padding-top:14px"><a href="${SITE}" style="color:#00704a;font-weight:700">${esc(more)}</a></p>` : ''}
<p style="border-top:1px solid #c8c8c2;margin:8px 0 0;padding-top:14px;font-size:13px;color:#4a4a4a">${esc(why)} <a href="${esc(stop)}" style="color:#4a4a4a">Stop these emails</a></p>
</div></body></html>`;
  return {
    subject: `${head} on ${NAME}`,
    text,
    html,
    headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}
