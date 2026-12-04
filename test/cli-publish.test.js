import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { authFile, deviceLogin, forgetToken, saveToken, savedToken } from '../bin/github.js';
import { handle } from '../worker/app.js';
import { memoryStore } from '../worker/store.js';

const run = promisify(execFile);
const CLI = join(import.meta.dirname, '..', 'bin', 'agentmaxxing.js');
const year = new Date().getFullYear();

// A local copy of the agentmaxxing.in API, backed by memory, with a fake GitHub.
async function fakeSite() {
  const store = memoryStore();
  const deps = {
    store,
    verify: async (t) => (t === 'tok-local-test-1' ? { id: 42, login: 'tester' } : null),
    assets: { fetch: async () => new Response('page') },
    headers: {},
  };
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await handle(new Request('http://127.0.0.1' + req.url, { method: req.method, headers: req.headers, body }), deps);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { store, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

async function fakeHome() {
  const home = await mkdtemp(join(tmpdir(), 'agentmaxxing-cli-'));
  const dir = join(home, '.claude', 'projects', 'p');
  await mkdir(dir, { recursive: true });
  const at = (min) => new Date(Date.UTC(year, 0, 15, 12, min)).toISOString();
  const lines = [
    { type: 'user', sessionId: 's1', timestamp: at(0), message: { role: 'user', content: 'please fix it, my secret is sk-ant-SECRET' } },
    { type: 'assistant', sessionId: 's1', timestamp: at(10), message: { id: 'm1', model: 'claude-opus-5-5', content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 100, output_tokens: 200 } } },
  ];
  await writeFile(join(dir, 'a.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return home;
}

function envFor(home, site) {
  return {
    PATH: process.env.PATH,
    SYSTEMROOT: process.env.SYSTEMROOT, // Windows needs it for sockets
    HOME: home,
    USERPROFILE: home,
    APPDATA: join(home, 'appdata'),
    XDG_CONFIG_HOME: join(home, '.config'),
    AGENTMAXXING_API: site.url,
    AGENTMAXXING_GITHUB_CLIENT_ID: 'Ov23test',
  };
}

// The CLI's output, whether it exits 0 or not.
const cli = (args, env) =>
  run(process.execPath, [CLI, ...args], { env }).then(
    (r) => ({ ...r, code: 0 }),
    (e) => ({ stdout: e.stdout, stderr: e.stderr, code: e.code }),
  );

test('the default run uploads only after a yes, and remembers it', async () => {
  const site = await fakeSite();
  const home = await fakeHome();
  try {
    const env = envFor(home, site);
    await saveToken('tok-local-test-1', authFile(env, home));

    // No terminal to ask in and no --yes: nothing is sent.
    let r = await cli(['--no-open'], env);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /Anyone with the link can see/);
    assert.match(r.stderr, /Nothing was sent/);
    assert.match(r.stderr, /drop your logs folder on https:\/\/agentmaxxing\.in/);
    assert.equal(site.store.rows.size, 0);

    r = await cli(['--yes', '--no-open'], env);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stderr, /Your cards: https:\/\/agentmaxxing\.in\/u\/tester/);
    assert.match(r.stderr, /Join the leaderboard: npx agentmaxxing publish/);
    assert.doesNotMatch(r.stderr, /127\.0\.0\.1/);
    assert.equal(site.store.rows.get(42).listed, false, 'your page, not the leaderboard');

    // Asked once: the next run goes straight through.
    r = await cli(['--no-open'], env);
    assert.equal(r.code, 0, r.stderr);
    assert.doesNotMatch(r.stderr, /Anyone with the link/);
    assert.match(r.stderr, /Uploading the numbers on your cards/);
    assert.match(r.stderr, /updated under a minute ago: https:\/\/agentmaxxing\.in\/u\/tester/, 'a quick re-run just opens the page');

    // A yes to your page is not a yes to the leaderboard.
    r = await cli(['publish', '--no-open'], env);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /public leaderboard/);
    assert.equal(site.store.rows.get(42).listed, false);

    // logout forgets the yes too.
    await cli(['logout'], env);
    assert.deepEqual(await readdir(join(env.APPDATA, 'agentmaxxing')).catch(() => []), []);

    r = await cli(['--year', 'all'], env);
    assert.equal(r.code, 1);
    assert.match(r.stderr, /--year all only works with --json/);
  } finally {
    site.close();
    await rm(home, { recursive: true, force: true });
  }
});

test('publish and unpublish against a local copy of the site', async () => {
  const site = await fakeSite();
  const home = await fakeHome();
  try {
    const env = envFor(home, site);
    const tokenFile = authFile(env, home);
    await saveToken('tok-local-test-1', tokenFile);

    let r = await run(process.execPath, [CLI, 'publish', '--yes', '--no-open'], { env });
    assert.match(r.stderr, /Anyone with the link can see/);
    assert.match(r.stderr, /Never sent: prompts, code/);
    assert.match(r.stderr, /Done, @tester\./);
    assert.match(r.stderr, /You're #1 on the \d{4} leaderboard/);
    assert.match(r.stderr, /Your cards: https:\/\/agentmaxxing\.in\/u\/tester/);

    const entry = site.store.rows.get(42);
    assert.equal(entry.listed, true);
    assert.ok(!JSON.stringify(entry).includes('sk-ant-SECRET'), 'no log text is sent');
    assert.ok(!JSON.stringify(entry).includes(home.split(/[\\/]/).pop()), 'no paths are sent');

    // Without --yes and without a terminal, nothing is sent.
    r = await run(process.execPath, [CLI, 'unpublish', '--no-open'], { env });
    assert.match(r.stderr, /Nothing was changed/);
    assert.ok(site.store.rows.has(42));

    r = await run(process.execPath, [CLI, 'unpublish', '--yes', '--no-open'], { env });
    assert.match(r.stderr, /Removed/);
    assert.ok(!site.store.rows.has(42));

    r = await run(process.execPath, [CLI, 'logout'], { env });
    assert.equal(await savedToken(tokenFile), null);
  } finally {
    site.close();
    await rm(home, { recursive: true, force: true });
  }
});

test('GitHub device login: waits, slows down when asked, returns the token', async () => {
  const calls = [];
  const answers = [{ error: 'authorization_pending' }, { error: 'slow_down', interval: 10 }, { access_token: 'gho_abc' }];
  const fetchImpl = async (url, init) => {
    calls.push([url, String(init.body)]);
    const data = url.endsWith('/device/code')
      ? { device_code: 'dc', user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', interval: 5, expires_in: 900 }
      : answers.shift();
    return new Response(JSON.stringify(data), { status: 200 });
  };
  const waits = [];
  let shown;
  const token = await deviceLogin({ fetchImpl, wait: async (ms) => waits.push(ms), show: (s) => (shown = s), clientId: 'Ov23test' });
  assert.equal(token, 'gho_abc');
  assert.deepEqual(shown, { code: 'ABCD-1234', url: 'https://github.com/login/device' });
  assert.deepEqual(waits, [5000, 5000, 10000]);
  assert.match(calls[0][1], /scope=&|scope=$/, 'asks for no scopes');
  assert.match(calls[1][1], /grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code/);

  await assert.rejects(
    deviceLogin({
      fetchImpl: async (url) => new Response(JSON.stringify(url.endsWith('/device/code') ? { device_code: 'd', user_code: 'X', interval: 5 } : { error: 'access_denied' })),
      wait: async () => {},
      show: () => {},
      clientId: 'x',
    }),
    /cancelled/,
  );
});

test('the saved login is private to you', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'agentmaxxing-auth-'));
  const file = join(dir, 'agentmaxxing', 'auth.json');
  try {
    await saveToken('gho_secret', file);
    assert.equal(await savedToken(file), 'gho_secret');
    if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o077, 0, 'no access for group or others');
    else t.diagnostic('Windows: the file lives in your own AppData folder');
    await forgetToken(file);
    assert.equal(await savedToken(file), null);
    await assert.doesNotReject(readFile(join(dir, 'agentmaxxing'), 'utf8').catch(() => {}));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
