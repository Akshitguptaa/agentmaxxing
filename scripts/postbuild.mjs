// After `next build`: lock the static site down.
//
// Next.js writes a few inline <script> tags into each page. Instead of allowing
// all inline scripts ('unsafe-inline'), this hashes each one and allows only
// those exact scripts. Then it writes the same policy three ways:
//   - a <meta> tag in every HTML file (works on any host)
//   - out/_headers (Cloudflare Pages and Netlify send these as real headers)
//   - out/security-headers.json (the CLI's local server sends these)
//
// The policy's key line is connect-src 'self': the page can't send anything
// to any other server, so log data has nowhere to go.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUT = new URL('../out/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

async function* htmlFiles(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* htmlFiles(p);
    else if (e.name.endsWith('.html')) yield p;
  }
}

const hashes = new Set();
const pages = [];
for await (const file of htmlFiles(OUT)) {
  const html = await readFile(file, 'utf8');
  pages.push([file, html]);
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1]) hashes.add(`'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`);
  }
}
if (!pages.length) throw new Error('postbuild: no HTML in out/. Did next build run?');

const directives = {
  'default-src': ["'self'"],
  'script-src': ["'self'", ...[...hashes].sort()],
  'style-src': ["'self'"],
  'img-src': ["'self'", 'blob:', 'data:'],
  'font-src': ["'self'"],
  'connect-src': ["'self'"],
  'worker-src': ["'self'"],
  'manifest-src': ["'self'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
  'object-src': ["'none'"],
};
const policy = (extra = {}) =>
  Object.entries({ ...directives, ...extra })
    .map(([k, v]) => `${k} ${v.join(' ')}`)
    .join('; ');

// frame-ancestors is ignored in <meta>, so it only goes in the headers.
const metaPolicy = policy();
const headerPolicy = policy({ 'frame-ancestors': ["'none'"] });

const headers = {
  'Content-Security-Policy': headerPolicy,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=(), payment=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

for (const [file, html] of pages) {
  const tag = `<meta http-equiv="Content-Security-Policy" content="${metaPolicy}">`;
  // first thing in <head>, so it applies before any script
  await writeFile(file, html.replace(/<head>/, `<head>${tag}`), 'utf8');
}

const lines = ['/*', ...Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`)];
lines.push('  Strict-Transport-Security: max-age=31536000; includeSubDomains');
lines.push('/_next/static/*', '  Cache-Control: public, max-age=31536000, immutable');
await writeFile(join(OUT, '_headers'), lines.join('\n') + '\n', 'utf8');
await writeFile(join(OUT, 'security-headers.json'), JSON.stringify(headers, null, 2) + '\n', 'utf8');

console.log(`postbuild: locked ${pages.length} page(s), ${hashes.size} inline script hash(es)`);
