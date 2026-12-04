// Cloudflare entry point. Cloudflare runs it only for /api/* and /u/<name>
// (run_worker_first in wrangler.jsonc); every other file is served directly.
import headers from '../out/security-headers.json';
import { handle } from './app.js';
import { d1Store } from './store.js';

export default {
  fetch(request, env, ctx) {
    return handle(request, {
      store: d1Store(env.DB),
      verify: githubUser,
      assets: env.ASSETS,
      headers,
      cache: caches.default,
      ctx,
    });
  },
};

// Ask GitHub whose token this is. The token is not stored anywhere.
async function githubUser(token) {
  const res = await fetch('https://api.github.com/user', {
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'agentmaxxing.in' },
  });
  if (!res.ok) return null;
  const u = await res.json();
  return u && u.type === 'User' ? { id: u.id, login: u.login } : null;
}
