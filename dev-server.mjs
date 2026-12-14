// Serves dist/ locally with the same security headers as vercel.json. Run with `npm run dev`.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve('dist');
const headers = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.flatMap((h) => h.headers);
// With FIREBASE_EMULATORS set, the page talks to the local Firebase emulators, so let it reach them.
if (process.env.FIREBASE_EMULATORS) {
  const csp = headers.find((h) => h.key === 'Content-Security-Policy');
  csp.value = csp.value
    .replace('connect-src ', 'connect-src http://127.0.0.1:* ws://127.0.0.1:* ')
    .replace('frame-src ', 'frame-src http://127.0.0.1:* ');
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const port = Number(process.env.PORT) || 3000;

createServer((req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = resolve(join(root, path));
  if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  for (const h of headers) res.setHeader(h.key, h.value);
  res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(port, () => console.log(`http://localhost:${port}`));
