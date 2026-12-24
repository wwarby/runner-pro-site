// Serves the built site the way GitHub Pages does: compressed, folders as pages, and 404.html for anything missing.
// On its own (node tests/serve.js 4173) it keeps running, for the browser tests.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
const SITE = join(import.meta.dirname, '../_site'), SMALL_ALREADY = ['.png', '.jpg', '.webp', '.woff2'], ready = new Map();

async function load(path) {
  if (!ready.has(path)) {
    const body = await readFile(join(SITE, path));
    ready.set(path, SMALL_ALREADY.includes(extname(path)) ? { body } : { body, small: gzipSync(body) });
  }
  return ready.get(path);
}

export async function serve(port = 0) {
  const server = createServer(async (request, response) => {
    let path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)), status = 200;
    if (path.endsWith('/')) path += 'index.html';
    const file = await load(path).catch(() => { status = 404; path = '/404.html'; return load(path); });
    const zip = file.small && /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
    response.writeHead(status, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', ...(zip && { 'content-encoding': 'gzip' }) });
    response.end(zip ? file.small : file.body);
  });
  await new Promise(done => server.listen(port, '127.0.0.1', done));
  return { address: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

if (process.argv[1] === import.meta.filename) console.log((await serve(Number(process.argv[2]) || 4173)).address);
