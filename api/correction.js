// The "Confirm or correct it" form under the inferred positions. Emails what was sent to the page owner, at the address
// they sign in with. Anyone can use it without an account, so everything is checked and the number per day is capped.
import { randomUUID } from 'node:crypto';
import { Q } from '../src/questions.js';
import { FIGURES } from '../src/figures.js';
import { SITE, addresses, firebase, send } from '../lib/email.js';

const PER_DAY = 40; // Resend's free plan sends 100 emails a day, and reply emails need some of them
const KIND = ['This is me, and it’s right', 'This is me, but it’s wrong', 'I’m someone else, and something’s wrong'];
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const text = (v, n) => (typeof v === 'string' && v.length <= n ? v.trim() : null);

export async function POST(req) {
  // Browsers say where a request came from, so other sites can't use this form through their visitors.
  if (!/^application\/json\b/.test(req.headers.get('content-type') || '') || !['same-origin', null].includes(req.headers.get('sec-fetch-site'))) return json({ error: 'Not allowed' }, 403);
  let b;
  try {
    const raw = await req.text();
    b = raw.length <= 8000 ? JSON.parse(raw) : null;
  } catch {}
  if (!b || typeof b !== 'object') return json({ error: 'Not understood' }, 400);
  if (b.h) return json({ ok: true }); // a hidden box that only bots fill in
  const q = Q.find((i) => i.id === b.q), f = q && FIGURES[q.id]?.find((i) => i.p === b.p);
  const x = text(b.x, 1000), e = text(b.e, 200);
  const emailOk = e === '' ? b.k === 2 : e && /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(e);
  if (!f || ![0, 1, 2].includes(b.k) || x == null || (b.k && !x) || !emailOk) return json({ error: 'Something is missing' }, 400);

  const { RESEND_API_KEY, EMAIL_FROM, MAILER_SERVICE_ACCOUNT } = process.env;
  if (!RESEND_API_KEY || !EMAIL_FROM || !MAILER_SERVICE_ACCOUNT) {
    console.error('A correction wasn’t sent: emails aren’t set up');
    return json({ error: 'Not set up' }, 503);
  }
  try {
    const { db } = firebase();
    const owner = (await db.doc('meta/site').get()).data()?.owner;
    const to = owner && (await addresses([owner]))[owner];
    if (!to) throw new Error('no address for the page owner');
    const day = new Date().toISOString().slice(0, 10), ref = db.doc('mail/corrections');
    const room = await db.runTransaction(async (tx) => {
      const d = (await tx.get(ref)).data(), n = d?.day === day ? d.n : 0;
      if (n >= PER_DAY) return false;
      tx.set(ref, { day, n: n + 1 });
      return true;
    });
    if (!room) {
      console.error('A correction wasn’t sent: today’s limit was reached');
      return json({ error: 'Too many today' }, 429);
    }
    const problem = await send(RESEND_API_KEY, {
      from: EMAIL_FROM,
      to,
      ...(e ? { reply_to: e } : {}),
      subject: `${b.k ? 'Correct' : 'Confirm'}: ${f.p} on “${q.t}”`,
      text: [
        `${f.p} on “${q.t}”`,
        `The site says: ${q.o[f.s]}\nThey chose: ${KIND[b.k]}`,
        x && `What they wrote:\n${x}`,
        `Their email: ${e || 'not given'}`,
        b.k < 2 && 'Anyone can fill in this form, so check it’s really them before changing anything.',
        `See it: ${SITE}/#${q.id}`,
      ].filter(Boolean).join('\n\n'),
    }, randomUUID());
    if (problem) throw new Error(problem);
  } catch (err) {
    console.error(`A correction wasn’t sent: ${err.code || (err instanceof SyntaxError ? err.name : err.message)}`); // never what was written, an address or part of a key
    return json({ error: 'Not sent' }, 502);
  }
  return json({ ok: true });
}
