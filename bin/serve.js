// The CLI's local web server. It serves the built site (out/) and the stats,
// and nothing else, to this machine only.
//
// Defences:
// - listens on 127.0.0.1, so other machines can't connect
// - DNS rebinding: a website can point its own domain at 127.0.0.1 and then
//   read from this server. The Host header check refuses any request that
//   doesn't name 127.0.0.1 or localhost on our port.
// - no CORS headers, so other origins can't read responses
// - GET and HEAD only; paths are confined to out/; dotfiles are refused
// - the site's security headers (CSP etc.) are sent on every response
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

export function createApp({ root, stats, headers = {} }) {
  const ROOT = normalize(root);
  const body = JSON.stringify(stats);
  let allowedHosts = new Set();

  const server = createServer(async (req, res) => {
    const send = (code, type, data, extra = {}) => {
      res.writeHead(code, { ...headers, 'cache-control': 'no-store', 'content-type': type, ...extra });
      res.end(req.method === 'HEAD' ? undefined : data);
    };
    try {
      if (!allowedHosts.has(String(req.headers.host || '').toLowerCase())) return send(421, 'text/plain', 'wrong host');
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'method not allowed', { allow: 'GET, HEAD' });

      let path;
      try {
        path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      } catch {
        return send(400, 'text/plain', 'bad request');
      }
      if (path.includes('\0') || path.split('/').some((seg) => seg.startsWith('.') && seg !== '.well-known')) {
        return send(404, 'text/plain', 'not found');
      }
      if (path === '/stats.json') return send(200, 'application/json', body);

      // Next.js static export: /  -> index.html, /about -> about.html
      const candidates = path.endsWith('/') ? [path + 'index.html'] : [path, path + '.html'];
      for (const c of candidates) {
        const file = normalize(join(ROOT, c));
        if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(403, 'text/plain', 'forbidden');
        try {
          if (!(await stat(file)).isFile()) continue;
        } catch {
          continue;
        }
        return send(200, TYPES[extname(file)] || 'application/octet-stream', await readFile(file));
      }
      const notFound = await readFile(join(ROOT, '404.html')).catch(() => 'not found');
      return send(404, 'text/html; charset=utf-8', notFound);
    } catch {
      if (!res.headersSent) send(500, 'text/plain', 'error');
      else res.destroy();
    }
  });

  // call after listen(), once the port is known
  server.setPort = (port) => {
    allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  };
  return server;
}

export async function loadHeaders(root) {
  try {
    const h = JSON.parse(await readFile(join(root, 'security-headers.json'), 'utf8'));
    return Object.fromEntries(Object.entries(h).filter(([k, v]) => typeof k === 'string' && typeof v === 'string'));
  } catch {
    return {};
  }
}
