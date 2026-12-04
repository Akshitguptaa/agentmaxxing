// Security tests for the CLI's local server.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../bin/serve.js';

let dir;
let server;
let port;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'am-serve-'));
  const root = join(dir, 'out');
  await mkdir(join(root, '_next'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<h1>hi</h1>');
  await writeFile(join(root, '_next', 'a.js'), 'console.log(1)');
  await writeFile(join(root, '.env'), 'SECRET=1');
  await writeFile(join(dir, 'outside.txt'), 'outside the web root');
  server = createApp({ root, stats: { v: 1, hours: 3 }, headers: { 'Content-Security-Policy': "default-src 'self'" } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  port = server.address().port;
  server.setPort(port);
});

after(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

function get(path, { host = `127.0.0.1:${port}`, method = 'GET', origin } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers: { host, ...(origin ? { origin } : {}) } }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('serves the page and stats with security headers', async () => {
  const page = await get('/');
  assert.equal(page.status, 200);
  assert.equal(page.body, '<h1>hi</h1>');
  assert.equal(page.headers['content-security-policy'], "default-src 'self'");
  const stats = await get('/stats.json', { host: `localhost:${port}` });
  assert.equal(JSON.parse(stats.body).hours, 3);
  assert.equal(stats.headers['access-control-allow-origin'], undefined, 'no CORS');
});

test('refuses other Host names (DNS rebinding)', async () => {
  for (const host of ['evil.example', `evil.example:${port}`, '127.0.0.1:1', `127.0.0.1.nip.io:${port}`]) {
    const r = await get('/stats.json', { host });
    assert.equal(r.status, 421, host);
    assert.ok(!r.body.includes('hours'));
  }
  // no Host header at all (HTTP/1.0 style), sent over a raw socket
  const raw = await new Promise((resolve, reject) => {
    const s = connect(port, '127.0.0.1', () => s.end('GET /stats.json HTTP/1.0\r\n\r\n'));
    let data = '';
    s.on('data', (c) => (data += c)).on('end', () => resolve(data)).on('error', reject);
  });
  assert.match(raw, /^HTTP\/1\.\d 421/);
  assert.ok(!raw.includes('hours'));
});

test('stays inside the web root', async () => {
  for (const p of ['/../outside.txt', '/..%2Foutside.txt', '/%2e%2e/outside.txt', '/_next/../../outside.txt', '/..\\outside.txt', '/.env', '/%00', '/%E0%A4%A']) {
    const r = await get(p);
    assert.notEqual(r.status, 200, p);
    assert.ok(!r.body.includes('outside the web root') && !r.body.includes('SECRET'), p);
  }
});

test('only GET and HEAD', async () => {
  assert.equal((await get('/', { method: 'POST' })).status, 405);
  assert.equal((await get('/', { method: 'DELETE' })).status, 405);
  assert.equal((await get('/', { method: 'HEAD' })).status, 200);
});
