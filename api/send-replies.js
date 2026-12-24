// Runs once a day (see "crons" in vercel.json). Emails each person the replies to them that they haven't read,
// answered or been emailed about, unless they've turned emails off.
import { Q } from '../src/questions.js';
import { forYou, repliesIn } from '../src/replies.js';
import { SITE, buildEmail, firebase, same } from '../lib/email.js';

const DAY = 24 * 60 * 60 * 1000;
const STOP_AFTER = 45 * 1000; // leave time to finish before Vercel's limit; anyone left over is emailed the next day
const GAP = 550; // Resend allows a couple of emails a second
const title = Object.fromEntries(Q.map((q) => [q.id, q.t]));
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req) {
  const { CRON_SECRET, RESEND_API_KEY, EMAIL_FROM, MAILER_SERVICE_ACCOUNT } = process.env;
  if (!CRON_SECRET || !same(req.headers.get('authorization') || '', `Bearer ${CRON_SECRET}`)) return json({ error: 'Not allowed' }, 401);
  const missing = Object.entries({ RESEND_API_KEY, EMAIL_FROM, MAILER_SERVICE_ACCOUNT }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    console.log(`Reply emails aren't set up yet. Missing: ${missing.join(', ')}`);
    return json({ skipped: 'not set up', missing });
  }
  const result = await run({ key: RESEND_API_KEY, from: EMAIL_FROM });
  console.log(JSON.stringify(result)); // counts only: never log addresses or what people wrote
  return json(result, result.failed ? 500 : 200);
}

async function run({ key, from }) {
  const { db, auth } = firebase();
  const began = Date.now();
  // The first run only notes when emails began, so nobody is emailed about replies from before that.
  const state = db.doc('mail/state');
  const start = (await state.get()).data()?.start;
  if (!start) {
    await state.set({ start: began });
    return { started: true, sent: 0, failed: 0 };
  }

  const [qs, namesDoc, us, sentDocs] = await Promise.all([db.collection('q').get(), db.doc('meta/names').get(), db.collection('u').get(), db.collection('mail').get()]);
  const names = namesDoc.data() || {};
  const read = Object.fromEntries(us.docs.map((d) => [d.id, d.data()]));
  const sentTo = Object.fromEntries(sentDocs.docs.map((d) => [d.id, d.data().upTo || 0]));
  const msgs = [], people = new Set();
  for (const d of qs.docs) {
    if (!title[d.id]) continue;
    for (const m of repliesIn(d.id, d.data())) {
      msgs.push(m);
      people.add(m.by);
      if (m.to) people.add(m.to);
    }
  }

  const due = [];
  for (const uid of people) {
    const r = read[uid] || {};
    if (r.off === true) continue;
    // A week's limit means turning emails back on doesn't bring a pile of old replies.
    const since = Math.max(start, sentTo[uid] || 0, began - 7 * DAY);
    const fresh = forYou(msgs, uid, { all: Number(r.all) || 0, ids: new Set(Array.isArray(r.ids) ? r.ids : []) }).filter((m) => m.t > since);
    if (fresh.length) due.push({ uid, fresh });
  }
  due.sort((a, b) => a.fresh.at(-1).t - b.fresh.at(-1).t); // longest wait first

  const address = {};
  for (let i = 0; i < due.length; i += 100) {
    const { users } = await auth.getUsers(due.slice(i, i + 100).map(({ uid }) => ({ uid })));
    for (const u of users) if (u.email && u.emailVerified && !u.disabled) address[u.uid] = u.email;
  }

  let sent = 0, failed = 0, inARow = 0, left = 0;
  for (const { uid, fresh } of due) {
    if (!address[uid]) continue;
    if (Date.now() - began > STOP_AFTER || inARow >= 3) { left++; continue; }
    // Record it before sending, so a crash or a second run at the same time can't email anyone twice.
    const ref = db.doc(`mail/${uid}`), upTo = fresh[0].t, before = sentTo[uid] || 0;
    const claimed = await db.runTransaction(async (tx) => {
      if (((await tx.get(ref)).data()?.upTo || 0) !== before) return false;
      tx.set(ref, { upTo });
      return true;
    });
    if (!claimed) continue;
    const items = fresh.map((m) => ({ from: names[m.by] || 'Someone', title: title[m.q], text: m.x, link: `${SITE}/#${m.q}/${m.by}/${m.id}` }));
    const problem = await send(key, { from, to: address[uid], ...buildEmail(uid, items) }, `${uid}-${upTo}`);
    if (problem) {
      failed++;
      inARow++;
      console.error(`An email wasn't sent: ${problem}`);
      await ref.set({ upTo: before }); // try again tomorrow
    } else {
      sent++;
      inARow = 0;
    }
    await new Promise((r) => setTimeout(r, GAP));
  }
  return { sent, failed, left };
}

async function send(key, mail, id) {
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
