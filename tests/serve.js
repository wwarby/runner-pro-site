// Serves the built site for the browser checks
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.xml': 'text/xml' };
const SITE = join(import.meta.dirname, '../_site');

export async function serve() {
  const server = createServer(async (request, response) => {
    let path = normalize(new URL(request.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    try { const body = await readFile(join(SITE, path)); response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/plain' }).end(body); }
    catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  return { address: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}
