// The "Stop these emails" link. Opening it only shows a button, because mail scanners open links on their own.
// Pressing the button, or a mail app's own unsubscribe button (which POSTs here), turns emails off.
import { SITE, firebase, same, unsubToken } from '../lib/email.js';

function page(title, body, status = 200) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>:root{color-scheme:light dark}body{margin:0 auto;max-width:520px;padding:48px 20px;font:16px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}h1{font-size:26px;line-height:1.15}button{font:inherit;font-weight:800;min-height:44px;padding:0 20px;border:2px solid currentColor;background:transparent;color:inherit;cursor:pointer}</style></head>
<body><h1>${title}</h1>${body}<p><a href="${SITE}">Go to the site</a></p></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
function who(req) {
  const p = new URL(req.url, SITE).searchParams, uid = p.get('u') || '';
  return process.env.CRON_SECRET && /^[A-Za-z0-9_-]{1,128}$/.test(uid) && same(p.get('k') || '', unsubToken(uid)) ? uid : null;
}
const bad = () => page('That link didn’t work', '<p>It may be incomplete. You can also turn emails off at the top of the site when you’re signed in.</p>', 400);

export function GET(req) {
  if (!who(req)) return bad();
  return page('Stop reply emails?', '<p>You’ll no longer be emailed when someone replies to you.</p><form method="post"><button>Stop reply emails</button></form>');
}
export async function POST(req) {
  const uid = who(req);
  if (!uid) return bad();
  try {
    await firebase().db.doc(`u/${uid}`).set({ off: true }, { merge: true });
  } catch (e) {
    console.error(`Unsubscribe failed: ${e.code || e.name}`);
    return page('Something went wrong', '<p>Your emails are still on. Please try again in a few minutes, or turn them off at the top of the site when you’re signed in.</p>', 500);
  }
  return page('Reply emails are off', '<p>You can turn them back on at the top of the site when you’re signed in.</p>');
}
