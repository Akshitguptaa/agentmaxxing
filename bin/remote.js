// The commands that talk to agentmaxxing.in: your page, the leaderboard,
// unpublish. Only the numbers on your cards are ever sent.

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { big } from '../lib/cards.js';
import { checkPublishable } from '../lib/publish.js';
import { encode } from '../lib/share.js';
import { authFile, configured, deviceLogin, forgetToken, saveToken, savedToken } from './github.js';

export const API = (process.env.AGENTMAXXING_API || 'https://agentmaxxing.in').replace(/\/$/, '');

// What a published profile shows. Printed before anything is sent.
export function publicSummary(s) {
  const models = (s.models || []).map((m) => m.id).join(', ') || 'none';
  return [
    `    ${Math.round(s.hours)} hrs · ${s.sessions} sessions · ${big(s.tokens.total)} tokens · ≈$${Math.round(s.cost.usd)} · ${s.type.name}`,
    `    agents: ${(s.agents || []).map((a) => a.name).join(', ')} · models: ${models}`,
    `    your ${s.year} heatmap, streaks, and how often you typed "fix it", "sorry", "please", "thanks"`,
    '    Never sent: prompts, code, file names, folder paths, repo names.',
  ].join('\n');
}

// Your yes to uploading, remembered next to the saved login so you're asked
// once: { share: true } for your page, { publish: true } for the leaderboard.
export const consentFile = (file = authFile()) => join(dirname(file), 'consent.json');
async function readConsent() {
  try {
    const all = JSON.parse(await readFile(consentFile(), 'utf8'));
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}
async function remember(kind) {
  const all = await readConsent();
  await mkdir(dirname(consentFile()), { recursive: true, mode: 0o700 });
  await writeFile(consentFile(), JSON.stringify({ ...all, [kind]: true }) + '\n', { mode: 0o600 });
}

async function confirm(question, { yes, say }) {
  if (yes) return true;
  if (!process.stdin.isTTY) {
    say('  Not a terminal, so nothing was sent. Add --yes to confirm.');
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return /^y(es)?$/i.test((await rl.question(question)).trim());
  } finally {
    rl.close();
  }
}

async function login({ say, openBrowser }) {
  const saved = await savedToken();
  if (saved) return saved;
  say('\n  Log in with GitHub. agentmaxxing.in only sees your username.');
  const token = await deviceLogin({
    show: async ({ code, url }) => {
      say(`\n  1. Open ${url}`);
      say(`  2. Enter the code  ${code}\n`);
      say('  Waiting for GitHub...');
      openBrowser(url);
    },
  });
  await saveToken(token);
  return token;
}

async function call(method, path, token, body) {
  const send = () =>
    fetch(API + path, {
      method,
      headers: { authorization: `Bearer ${token}`, 'user-agent': 'agentmaxxing-cli', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  let res;
  try {
    res = await send();
  } catch {
    // A dropped connection (a deploy, flaky Wi-Fi): try once more. Sending
    // the same numbers twice is harmless.
    await new Promise((r) => setTimeout(r, 2000));
    res = await send();
  }
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  return { status: res.status, data };
}

// Sends with the saved login; if GitHub has revoked it, logs in again once.
async function withLogin(ctx, send) {
  let token = await login(ctx);
  let r = await send(token);
  if (r.status === 401) {
    await forgetToken();
    token = await login(ctx);
    r = await send(token);
  }
  return r;
}

// listed: false is your own page (the default run), true adds the leaderboard.
export async function publishOrShare(stats, { listed, yes, say, fail, openBrowser }) {
  if (!configured()) fail('logging in is not switched on in this version yet.');
  const raw = JSON.parse(new TextDecoder().decode(Buffer.from(encode(stats), 'base64url')));
  const checked = checkPublishable(raw);
  if (checked.error) fail(`can't upload these stats: ${checked.error}.`);

  const kind = listed ? 'publish' : 'share';
  if ((await readConsent())[kind] === true) {
    say(listed ? '  Updating your leaderboard entry (numbers only)...' : '  Uploading the numbers on your cards (never prompts or code)...');
  } else {
    say(listed ? '\n  This puts you on the public leaderboard, under your GitHub username.' : '\n  Your cards go on agentmaxxing.in/u/<your GitHub username>, a link only you share.');
    say('  Anyone with the link can see:\n');
    say(publicSummary(checked.stats));
    if (!(await confirm(`\n  ${listed ? 'Publish' : 'Upload these numbers'}? You'll only be asked once. [y/N] `, { yes, say }))) {
      say('  Nothing was sent.');
      if (!listed) say('  To see your cards without uploading anything, drop your logs folder on https://agentmaxxing.in');
      say('');
      return false;
    }
    await remember(kind);
  }

  const r = await withLogin({ say, openBrowser }, (t) => call('POST', '/api/entry', t, { stats: raw, listed }));
  // Run twice in a row: the page from a moment ago is already up to date.
  if (r.status === 429 && r.data.url && (!listed || r.data.listed)) {
    say(`\n  Your page was updated under a minute ago: ${r.data.url}\n`);
    openBrowser(r.data.url + '#me');
    return true;
  }
  if (r.status !== 200) fail(r.data.error || `agentmaxxing.in answered ${r.status}`);

  say(`\n  Done, @${r.data.login}.`);
  if (r.data.rank) say(`  You're #${r.data.rank} on the ${stats.year} leaderboard by hours: ${API}/leaderboard`);
  say(`  Your cards: ${r.data.url}`);
  if (!r.data.listed) say('  Join the leaderboard: npx agentmaxxing publish');
  say(`  Take it down any time: npx agentmaxxing unpublish\n`);
  openBrowser(r.data.url + '#me'); // #me: the page shows it as yours
  return true;
}

export async function unpublish({ yes, say, fail, openBrowser }) {
  if (!configured()) fail('logging in is not switched on in this version yet.');
  if (!(await confirm('\n  Remove your page and leaderboard entry from agentmaxxing.in? [y/N] ', { yes, say }))) return say('  Nothing was changed.\n');
  const r = await withLogin({ say, openBrowser }, (t) => call('DELETE', '/api/entry', t));
  if (r.status !== 200) fail(r.data.error || `agentmaxxing.in answered ${r.status}`);
  say('  Removed. Your page and leaderboard entry are gone.\n');
}

export async function logout({ say }) {
  await forgetToken();
  await rm(consentFile(), { force: true });
  say('  Logged out. Your saved GitHub login was deleted from this computer.');
  say('  To revoke it on GitHub too: https://github.com/settings/applications\n');
}
