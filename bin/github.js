// "Log in with GitHub" for a command-line tool: GitHub's device flow.
// You get a short code, approve it on github.com, and this tool gets a token
// with no scopes: it can only read your public profile. The token is saved
// in your user config folder (readable only by you) so you log in once, and
// it is sent only to agentmaxxing.in, which uses it to look up your username.

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

// The OAuth app's client ID. Public by design (it is in every login URL).
export const CLIENT_ID = process.env.AGENTMAXXING_GITHUB_CLIENT_ID || 'Ov23liAGENTMAXXINGTODO';
export const configured = () => !CLIENT_ID.endsWith('TODO');

export function authFile(env = process.env, home = homedir(), platform = process.platform) {
  const base =
    platform === 'win32' ? env.APPDATA || join(home, 'AppData', 'Roaming') : env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.startsWith('/') ? env.XDG_CONFIG_HOME : join(home, '.config');
  return join(base, 'agentmaxxing', 'auth.json');
}

export async function savedToken(file = authFile()) {
  try {
    const t = JSON.parse(await readFile(file, 'utf8')).token;
    return typeof t === 'string' && t ? t : null;
  } catch {
    return null;
  }
}

export async function saveToken(token, file = authFile()) {
  await mkdir(join(file, '..'), { recursive: true, mode: 0o700 });
  await writeFile(file, JSON.stringify({ token }) + '\n', { mode: 0o600 });
}

export async function forgetToken(file = authFile()) {
  await rm(file, { force: true });
}

const form = (o) => new URLSearchParams(o).toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(url, body, fetchImpl) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'agentmaxxing-cli' },
    body: form(body),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return res.json();
}

// Runs the device flow. show({ code, url }) tells the user what to do.
export async function deviceLogin({ show, fetchImpl = fetch, wait = sleep, clientId = CLIENT_ID } = {}) {
  const start = await post('https://github.com/login/device/code', { client_id: clientId, scope: '' }, fetchImpl);
  if (!start.device_code) throw new Error(start.error_description || 'GitHub did not start the login');
  await show({ code: start.user_code, url: start.verification_uri || 'https://github.com/login/device' });

  let interval = Math.max(5, Number(start.interval) || 5);
  const deadline = Date.now() + Math.min(Number(start.expires_in) || 900, 900) * 1000;
  while (Date.now() < deadline) {
    await wait(interval * 1000);
    const r = await post(
      'https://github.com/login/oauth/access_token',
      { client_id: clientId, device_code: start.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' },
      fetchImpl,
    );
    if (r.access_token) return r.access_token;
    if (r.error === 'authorization_pending') continue;
    if (r.error === 'slow_down') {
      interval = Number(r.interval) || interval + 5;
      continue;
    }
    if (r.error === 'access_denied') throw new Error('login cancelled on GitHub');
    if (r.error === 'expired_token') break;
    throw new Error(r.error_description || r.error || 'GitHub login failed');
  }
  throw new Error('the login code expired. Run the command again.');
}
