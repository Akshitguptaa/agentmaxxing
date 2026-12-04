import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encode } from '../lib/share.js';
import { checkPublishable } from '../lib/publish.js';
import { handle, withPreview } from '../worker/app.js';
import { memoryStore } from '../worker/store.js';

const PAGE = '<html><head><title>agentmaxxing</title><meta name="description" content="d"/><meta property="og:title" content="t"/><meta property="og:description" content="d"/><meta property="og:url" content="u"/><link rel="canonical" href="https://agentmaxxing.in"/><meta name="robots" content="index, follow"/><meta name="twitter:title" content="t"/></head><body>page</body></html>';

const USERS = { 'tok-alice-0001': { id: 1, login: 'Alice' }, 'tok-bob-000002': { id: 2, login: 'bob' }, 'tok-carol-0003': { id: 3, login: 'carol' } };

function setup({ cache } = {}) {
  const store = memoryStore();
  const seen = [];
  let clock = 1_000_000;
  const deps = {
    store,
    verify: async (t) => {
      seen.push(t);
      return USERS[t] || null;
    },
    assets: { fetch: async () => new Response(PAGE, { headers: { 'content-type': 'text/html' } }) },
    headers: { 'x-frame-options': 'DENY' },
    now: () => clock,
    cache,
  };
  const call = (method, path, { token, body, type = 'application/json' } = {}) =>
    handle(
      new Request('https://agentmaxxing.in' + path, {
        method,
        headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'content-type': type } : {}) },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
      deps,
    );
  return { store, call, seen, tick: (ms) => (clock += ms) };
}

const stats = (hours, extra = {}) => ({
  v: 1,
  year: 2026,
  hours,
  sessions: 50,
  prompts: 500,
  toolCalls: 5000,
  tokens: { total: hours * 1e7 },
  cost: { usd: hours * 5, coveredShare: 1 },
  activeDays: 60,
  longestStreak: 10,
  busiest: { weekday: 2, hour: 22 },
  longestSession: { hours: 5, agent: 'claude', model: 'claude-opus-5-5' },
  agents: [{ id: 'claude', name: 'Claude Code', share: 1, hours, sessions: 50, tokens: hours * 1e7 }],
  models: [{ id: 'claude-opus-5-5', tokens: hours * 1e7 }],
  modelCount: 1,
  phrases: { fixIt: 3, absolutelyRight: 1, sorry: 0, please: 2, thanks: 1 },
  metrics: { nightShare: 0.6 },
  type: { id: 'night', name: 'Nightmaxxer' },
  heat: '0'.repeat(365),
  ...extra,
});

test('publish puts you on the board; share gives a link without listing you', async () => {
  const { call, tick } = setup();
  let r = await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(300), listed: true } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { login: 'Alice', listed: true, rank: 1, url: 'https://agentmaxxing.in/u/Alice' });

  r = await call('POST', '/api/entry', { token: 'tok-bob-000002', body: { stats: stats(500), listed: true } });
  assert.equal((await r.json()).rank, 1);

  r = await call('POST', '/api/entry', { token: 'tok-carol-0003', body: { stats: stats(900), listed: false } });
  const carol = await r.json();
  assert.equal(carol.listed, false);
  assert.equal(carol.rank, null);
  assert.equal(carol.url, 'https://agentmaxxing.in/u/carol');

  r = await call('GET', '/api/leaderboard?by=hours&year=2026');
  const board = await r.json();
  assert.deepEqual(board.rows.map((x) => [x.rank, x.login]), [[1, 'bob'], [2, 'Alice']], 'share-only entries stay off the board');
  assert.ok(board.rows.every((x) => !('stats' in x) && !('heat' in x)), 'board rows are summaries only');

  // a later `share` keeps you listed
  tick(60_000);
  r = await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(600) } });
  assert.deepEqual([(await r.json()).listed, (await call('GET', '/api/leaderboard')).status], [true, 200]);
  const rows = (await (await call('GET', '/api/leaderboard')).json()).rows;
  assert.deepEqual(rows.map((x) => x.login), ['Alice', 'bob']);
});

test('profiles are public by link, case-insensitive, and cleaned', async () => {
  const { call } = setup();
  await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(300, { type: { id: 'night', name: 'Hacked', line: '<img onerror=x>' } }), listed: true } });
  const r = await call('GET', '/api/u/alice');
  assert.equal(r.status, 200);
  const p = await r.json();
  assert.equal(p.login, 'Alice');
  assert.equal(p.rank, 1);
  assert.equal(p.stats.type.name, 'Nightmaxxer');
  assert.ok(!p.stats.type.line.includes('<'));
  assert.equal(p.stats.handle, '');
  assert.equal((await call('GET', '/api/u/nobody')).status, 404);
  assert.equal((await call('GET', '/api/u/..%2F..%2Fetc')).status, 404);
});

test('publishing needs a real GitHub login and plausible numbers', async () => {
  const { call, tick } = setup();
  const post = (token, body, type) => call('POST', '/api/entry', { token, body, type });
  assert.equal((await post(undefined, { stats: stats(10) })).status, 401);
  assert.equal((await post('tok-unknown-999', { stats: stats(10) })).status, 401);
  assert.equal((await post('tok-alice-0001', { stats: stats(10) }, 'text/plain')).status, 415);
  assert.equal((await post('tok-alice-0001', 'not json')).status, 400);
  assert.equal((await post('tok-alice-0001', { stats: stats(10), pad: 'x'.repeat(20_000) })).status, 413);

  const bad = [
    stats(0),
    stats(9000), // more than a year
    stats(2000), // more than 60 active days allow
    stats(10, { longestSession: { hours: 50 } }),
    stats(10, { tokens: { total: 1e12 } }),
    stats(10, { year: 'all' }),
    stats(10, { year: 1999 }),
    { not: 'stats' },
  ];
  for (const s of bad) {
    const r = await post('tok-alice-0001', { stats: s, listed: true });
    assert.equal(r.status, 422, JSON.stringify(s).slice(0, 80));
  }

  assert.equal((await post('tok-alice-0001', { stats: stats(10), listed: true })).status, 200);
  assert.equal((await post('tok-alice-0001', { stats: stats(11), listed: true })).status, 429, 'too soon');
  tick(31_000);
  assert.equal((await post('tok-alice-0001', { stats: stats(11), listed: true })).status, 200);
});

test('unpublish removes you, and blocked accounts cannot publish', async () => {
  const { call, store } = setup();
  await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(300), listed: true } });
  assert.equal((await call('DELETE', '/api/entry', { token: 'tok-alice-0001' })).status, 200);
  assert.equal((await call('GET', '/api/u/alice')).status, 404);
  assert.equal((await (await call('GET', '/api/leaderboard')).json()).rows.length, 0);

  store.blocked.add('bob');
  assert.equal((await call('POST', '/api/entry', { token: 'tok-bob-000002', body: { stats: stats(10), listed: true } })).status, 403);
  assert.equal((await call('PUT', '/api/entry', { token: 'tok-bob-000002' })).status, 405);
});

test('the GitHub token is only passed to the check, never stored or echoed', async () => {
  const { call, store, seen } = setup();
  const r = await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(300), listed: true } });
  assert.deepEqual(seen, ['tok-alice-0001']);
  assert.ok(!(await r.text()).includes('tok-'));
  assert.ok(!JSON.stringify([...store.rows.values()]).includes('tok-'));
});

test('/u/<login> serves the page with that person in the link preview', async () => {
  const { call } = setup();
  await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(300), listed: true } });
  const r = await call('GET', '/u/alice');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  const html = await r.text();
  assert.match(html, /<title>@Alice is a Nightmaxxer · agentmaxxing<\/title>/);
  assert.match(html, /og:title" content="@Alice is a Nightmaxxer"/);
  assert.match(html, /og:url" content="https:\/\/agentmaxxing.in\/u\/Alice"/);
  assert.match(html, /300 hrs with AI agents in 2026/);
  assert.match(html, /<link rel="canonical" href="https:\/\/agentmaxxing.in\/u\/Alice"/);
  assert.match(html, /<meta name="robots" content="index, follow"\/>/);
  assert.equal(html.match(/name="robots"/g).length, 1);
  const missing = await call('GET', '/u/nobody');
  assert.equal(missing.status, 404);
  const missingHtml = await missing.text();
  assert.match(missingHtml, /page/, 'still the site, which shows a not-found message');
  assert.match(missingHtml, /content="noindex, follow"/);
});

test('an unlisted /u/<login> page is kept out of search engines', async () => {
  const { call } = setup();
  await call('POST', '/api/entry', { token: 'tok-bob-000002', body: { stats: stats(50), listed: false } });
  const html = await (await call('GET', '/u/bob')).text();
  assert.match(html, /og:title" content="@bob is a/, 'link previews still work');
  assert.match(html, /<meta name="robots" content="noindex, follow"\/>/);
  assert.equal(html.match(/name="robots"/g).length, 1);
});

test('your real stats shape passes the publish checks', async () => {
  const { stats: s } = checkPublishable(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(encode(stats(207, { activeDays: 63 }))
    .replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))));
  assert.ok(s);
  assert.equal(s.type.line, '60% of your sessions started after 10 pm.');
});

// A stand-in for Cloudflare's edge cache (caches.default).
function memoryCache() {
  const m = new Map();
  return {
    m,
    match: async (k) => (m.has(k) ? m.get(k).clone() : undefined),
    put: async (k, r) => void m.set(k, r),
    delete: async (k) => m.delete(k),
  };
}

test('publishing shows up on every board at once, and browsers never keep a copy', async () => {
  const cache = memoryCache();
  const { call, tick } = setup({ cache });
  // Someone looks at the empty boards first, so empty answers are cached.
  for (const by of ['hours', 'tokens', 'cost']) {
    const r = await call('GET', `/api/leaderboard?by=${by}&year=2026`);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await r.json()).rows, []);
  }
  assert.equal((await call('POST', '/api/entry', { token: 'tok-alice-0001', body: { stats: stats(100), listed: true } })).status, 200);
  for (const by of ['hours', 'tokens', 'cost']) {
    const r = await call('GET', `/api/leaderboard?by=${by}&year=2026`);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await r.json()).rows.map((x) => x.login), ['Alice'], `${by} board`);
  }
  // A cached hit is also no-store for the browser.
  const again = await call('GET', '/api/leaderboard?by=hours&year=2026');
  assert.equal(again.headers.get('cache-control'), 'no-store');
  // Unpublish clears the boards too.
  tick(60_000);
  assert.equal((await call('DELETE', '/api/entry', { token: 'tok-alice-0001' })).status, 200);
  for (const by of ['hours', 'tokens', 'cost']) {
    assert.deepEqual((await (await call('GET', `/api/leaderboard?by=${by}&year=2026`)).json()).rows, [], `${by} board after unpublish`);
  }
  assert.equal((await call('GET', '/api/u/alice')).status, 404);
});
