// Builds the site into dist/: copies src/, adds the Firebase browser library and writes config.js.
// config.js gets the Firebase web app settings from Vercel's environment variables, or from
// .env.local when working locally. These settings are public by design: every Firebase web app
// sends them to the browser. What protects the data is firestore.rules, not secrecy.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

function envLocal() {
  if (!existsSync('.env.local')) return {};
  const out = {};
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2').replace(/,$/, '');
  }
  return out;
}
const env = { ...envLocal(), ...process.env };
const pick = (...names) => (names.map((n) => env[n]).find((v) => v && v.trim()) || '').trim();
const cfg = {
  apiKey: pick('FIREBASE_API_KEY', 'NEXT_PUBLIC_FIREBASE_API_KEY'),
  authDomain: pick('FIREBASE_AUTH_DOMAIN', 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'),
  projectId: pick('FIREBASE_PROJECT_ID', 'NEXT_PUBLIC_FIREBASE_PROJECT_ID'),
  appId: pick('FIREBASE_APP_ID', 'NEXT_PUBLIC_FIREBASE_APP_ID'),
};

function stop(msg) {
  console.error(`\nBuild stopped: ${msg}\n`);
  process.exit(1);
}

// Anything that looks like a server credential must never end up in a web page.
const all = Object.values(cfg).join(' ');
if (/PRIVATE KEY|service_account|"type"\s*:|client_email|-----BEGIN/i.test(all)) {
  stop('One of the FIREBASE_ settings holds a service account or private key. Use the web app settings from Project settings → Your apps instead; a server key must never go in a web page.');
}

const set = Object.values(cfg).filter(Boolean).length;
if (set) {
  if (set < 4) stop('Set all four: FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID and FIREBASE_APP_ID.');
  if (!/^AIza[0-9A-Za-z_-]{35}$/.test(cfg.apiKey)) stop('FIREBASE_API_KEY should start with AIza and be 39 characters long.');
  if (!/^([a-z0-9-]+\.(firebaseapp\.com|web\.app)|aisafetydebates\.org)$/.test(cfg.authDomain)) stop('FIREBASE_AUTH_DOMAIN should be aisafetydebates.org or look like your-project.firebaseapp.com (no https://).');
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(cfg.projectId)) stop('FIREBASE_PROJECT_ID should look like your-project-1a2b3.');
  if (!/^1:\d+:web:[0-9a-f]+$/.test(cfg.appId)) stop('FIREBASE_APP_ID should look like 1:123456789012:web:abc123def456.');
} else if (env.VERCEL) {
  stop('Add FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID and FIREBASE_APP_ID in the Vercel project’s Settings → Environment Variables, then redeploy.');
} else if (!env.FIREBASE_EMULATORS) {
  console.warn('No Firebase settings found, so the page will say it isn’t connected yet. See README.');
}

// Local testing only: point the page at the Firebase emulators.
if (env.FIREBASE_EMULATORS) {
  if (env.VERCEL) stop('FIREBASE_EMULATORS is for local testing only. Remove it from the Vercel env vars.');
  cfg.emulators = { auth: 'http://127.0.0.1:9099', firestoreHost: '127.0.0.1', firestorePort: 8080 };
  if (!cfg.projectId) Object.assign(cfg, { apiKey: 'demo-key', authDomain: 'demo-test.firebaseapp.com', projectId: 'demo-test', appId: '1:1:web:1' });
}

// Firebase's browser files import firebase-app.js from Google's CDN. Point them at our own copy
// instead, so the page loads no scripts from other sites and every file shares one Firebase app.
const libDir = 'node_modules/firebase';
const files = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'];
for (const f of files) if (!existsSync(`${libDir}/${f}`)) stop(`${libDir}/${f} is missing. Run npm install first.`);

rmSync('dist', { recursive: true, force: true });
cpSync('src', 'dist', { recursive: true });
mkdirSync('dist/vendor', { recursive: true });
for (const f of files) {
  let code = readFileSync(`${libDir}/${f}`, 'utf8');
  code = code.replace(/from\s*"https:\/\/www\.gstatic\.com\/firebasejs\/[0-9.]+\/firebase-app\.js"/g, 'from"./firebase-app.js"');
  if (/(from|import)\s*\(?\s*["']https?:/.test(code)) stop(`${f} still imports code from another site. Check the Firebase version.`);
  writeFileSync(`dist/vendor/${f}`, code);
}
writeFileSync('dist/config.js', `window.SITE_CONFIG=${JSON.stringify(cfg)};\n`);
console.log(`Built dist/${cfg.projectId ? ` for Firebase project ${cfg.projectId}` : ''}${cfg.emulators ? ' (emulators)' : ''}`);
