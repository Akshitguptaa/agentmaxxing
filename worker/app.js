// The agentmaxxing API, run by Cloudflare only for /api/* and /u/<login>.
// Everything else on the site is a static file Cloudflare serves without
// running this code.
//
//   GET    /api/leaderboard?by=hours|tokens|cost&year=2026   top 100
//   GET    /api/u/<login>                                     one profile
//   POST   /api/entry      { stats, listed }   needs a GitHub token
//   DELETE /api/entry                          needs a GitHub token
//   GET    /u/<login>      the site, with link-preview tags for that person
//
// The GitHub token is used once, to ask GitHub who you are, and never stored.

import { BOARDS, LOGIN_RE, MAX_BODY_BYTES, checkPublishable, profileUrl, rowOf } from '../lib/publish.js';
import { big } from '../lib/cards.js';

const SITE = 'https://agentmaxxing.in';
const TOP = 100;
const MIN_SECONDS_BETWEEN_PUBLISHES = 30;

// deps: { store, verify(token) -> {id, login} | null, assets, headers, cache?, now? }
export async function handle(request, deps) {
  const url = new URL(request.url);
  const path = url.pathname;
  const json = (code, data, extra = {}) =>
    new Response(JSON.stringify(data), {
      status: code,
      headers: { ...deps.headers, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
    });

  try {
    if (path === '/api/leaderboard') {
      if (request.method !== 'GET') return json(405, { error: 'method not allowed' });
      const by = BOARDS[url.searchParams.get('by')] ? url.searchParams.get('by') : 'hours';
      const year = Number(url.searchParams.get('year')) || new Date().getUTCFullYear();
      return cached(deps, leaderboardKey(by, year), 60, async () => {
        await deps.store.init();
        const rows = await deps.store.top(by, year, TOP);
        return json(200, { by, year, rows: rows.map((r, i) => ({ rank: i + 1, ...r })) }, { 'cache-control': 'public, max-age=60' });
      });
    }

    const profile = /^\/api\/u\/([^/]+)$/.exec(path);
    if (profile) {
      if (request.method !== 'GET') return json(405, { error: 'method not allowed' });
      const login = profile[1];
      if (!LOGIN_RE.test(login)) return json(404, { error: 'no such profile' });
      return cached(deps, profileKey(login), 30, async () => {
        await deps.store.init();
        const e = await deps.store.get(login.toLowerCase());
        if (!e) return json(404, { error: 'no such profile' }, { 'cache-control': 'public, max-age=30' });
        const rank = e.listed ? await deps.store.rank('hours', e.year, e.hours) : null;
        return json(200, { login: e.login, listed: !!e.listed, rank, url: profileUrl(SITE, e.login), stats: e.stats }, { 'cache-control': 'public, max-age=30' });
      });
    }

    if (path === '/api/entry') {
      if (request.method !== 'POST' && request.method !== 'DELETE') return json(405, { error: 'method not allowed' });
      const token = /^Bearer ([\w.-]{10,255})$/.exec(request.headers.get('authorization') || '');
      if (!token) return json(401, { error: 'log in with GitHub first' });
      const who = await deps.verify(token[1]);
      if (!who || !Number.isSafeInteger(who.id) || !LOGIN_RE.test(who.login || '')) return json(401, { error: 'GitHub did not accept that login. Run: npx agentmaxxing logout' });

      await deps.store.init();
      if (request.method === 'DELETE') {
        const gone = await deps.store.byId(who.id);
        await deps.store.remove(who.id);
        await forget(deps, who.login, [gone && gone.year]);
        return json(200, { removed: true });
      }

      if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) return json(415, { error: 'send JSON' });
      const text = await readLimited(request, MAX_BODY_BYTES);
      if (text == null) return json(413, { error: 'too large' });
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return json(400, { error: 'not JSON' });
      }
      if (await deps.store.isBlocked(who.login.toLowerCase())) return json(403, { error: 'this account cannot publish' });

      const checked = checkPublishable(body && body.stats);
      if (checked.error) return json(422, { error: checked.error });
      const s = checked.stats;

      const now = deps.now ? deps.now() : Date.now();
      const prev = await deps.store.byId(who.id);
      if (prev && now - prev.updatedAt < MIN_SECONDS_BETWEEN_PUBLISHES * 1000) {
        return json(429, { error: `wait ${MIN_SECONDS_BETWEEN_PUBLISHES} seconds between publishes`, login: prev.login, listed: !!prev.listed, url: profileUrl(SITE, prev.login) });
      }
      // `share` never takes you off the board; only unpublish does.
      const listed = body.listed === true || !!(prev && prev.listed);
      await deps.store.put({ id: who.id, login: who.login, year: s.year, listed, row: rowOf(who.login, s), stats: s, updatedAt: now });
      await forget(deps, who.login, [s.year, prev && prev.year]);
      const rank = listed ? await deps.store.rank('hours', s.year, s.hours) : null;
      return json(200, { login: who.login, listed, rank, url: profileUrl(SITE, who.login) });
    }

    if (path.startsWith('/api/')) return json(404, { error: 'not found' });

    const page = /^\/u\/([^/]+)\/?$/.exec(path);
    if (page && (request.method === 'GET' || request.method === 'HEAD')) {
      const login = LOGIN_RE.test(page[1]) ? page[1] : null;
      let e = null;
      if (login) {
        await deps.store.init();
        e = await deps.store.get(login.toLowerCase());
      }
      const res = await deps.assets.fetch(new Request(new URL('/', url), { method: 'GET' }));
      // Only people on the leaderboard get indexed: an unlisted page is for
      // whoever has the link, and a missing one is a 404.
      const html = withPreview(await res.text(), e, !!e?.listed);
      return new Response(request.method === 'HEAD' ? null : html, {
        status: e ? 200 : 404,
        headers: { ...deps.headers, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=60' },
      });
    }

    return deps.assets.fetch(request);
  } catch {
    return json(500, { error: 'something went wrong' });
  }
}

// Link previews (X, iMessage, Slack) read these tags from the HTML.
export function withPreview(html, e, indexable = true) {
  const robots = indexable ? 'index, follow' : 'noindex, follow';
  html = html.replace(/<meta name="robots" content="[^"]*"\/?>/, '').replace('</head>', `<meta name="robots" content="${robots}"/></head>`);
  if (!e) return html;
  const s = e.stats;
  const title = `@${e.login} is a ${s.type.name}`;
  const desc = `${Math.round(s.hours).toLocaleString('en-US')} hrs with AI agents in ${s.year}, ${big(s.tokens.total)} tokens. How agentmaxxed are you?`;
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)} · agentmaxxing</title>`)
    .replace(/(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*"/g, `$1${esc(title)}"`)
    .replace(/(<meta (?:property|name)="(?:og|twitter):description" content=")[^"]*"/g, `$1${esc(desc)}"`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${esc(profileUrl(SITE, e.login))}"`)
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${esc(profileUrl(SITE, e.login))}"`);
}

async function readLimited(request, max) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > max) return null;
  const text = await request.text();
  return new TextEncoder().encode(text).length > max ? null : text;
}

// A short edge cache in front of the database, per Cloudflare data center.
// Publishing clears it (forget), so it is never stale for long. Browsers get
// no-store: a copy kept in someone's browser can't be cleared, and Cloudflare
// may stretch a public max-age to hours on the way out.
const leaderboardKey = (by, year) => `${SITE}/api/leaderboard?by=${by}&year=${year}`;
const profileKey = (login) => `${SITE}/api/u/${login.toLowerCase()}`;
const noStore = (res) => {
  const out = new Response(res.body, res);
  out.headers.set('cache-control', 'no-store');
  return out;
};

async function cached(deps, key, seconds, make) {
  if (!deps.cache) return noStore(await make());
  const hit = await deps.cache.match(key);
  if (hit) return noStore(hit);
  const res = await make();
  if (res.status === 200 || res.status === 404) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set('cache-control', `public, max-age=${seconds}`);
    const put = deps.cache.put(key, copy);
    if (deps.ctx && deps.ctx.waitUntil) deps.ctx.waitUntil(put);
    else await put;
  }
  return noStore(res);
}

// Clear the cached profile and every board for the years the entry touched.
async function forget(deps, login, years) {
  if (!deps.cache) return;
  const keys = [profileKey(login)];
  for (const y of new Set(years.filter(Boolean))) for (const by of Object.keys(BOARDS)) keys.push(leaderboardKey(by, y));
  await Promise.all(keys.map((k) => deps.cache.delete(k)));
}
