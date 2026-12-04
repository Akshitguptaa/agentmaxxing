// The commands that talk to agentmaxxing.in: publish, share, unpublish.
// Everything else in the CLI stays on your machine.

import { createInterface } from 'node:readline/promises';
import { big } from '../lib/cards.js';
import { checkPublishable } from '../lib/publish.js';
import { encode } from '../lib/share.js';
import { configured, deviceLogin, forgetToken, saveToken, savedToken } from './github.js';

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
  say('\n  Log in with GitHub. It only shows your username on agentmaxxing.in.');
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
  const res = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${token}`, 'user-agent': 'agentmaxxing-cli', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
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

export async function publishOrShare(stats, { listed, yes, say, fail, openBrowser }) {
  if (!configured()) fail('the leaderboard is not switched on in this version yet.');
  const raw = JSON.parse(new TextDecoder().decode(Buffer.from(encode(stats), 'base64url')));
  const checked = checkPublishable(raw);
  if (checked.error) fail(`can't publish these stats: ${checked.error}.`);

  say(listed ? '\n  This puts you on the public leaderboard, under your GitHub username.' : '\n  This makes a public link to your cards, under your GitHub username.');
  say('  Anyone with the link can see:\n');
  say(publicSummary(checked.stats));
  if (!(await confirm(`\n  ${listed ? 'Publish' : 'Share'}? [y/N] `, { yes, say }))) return say('  Nothing was sent.\n');

  const r = await withLogin({ say, openBrowser }, (t) => call('POST', '/api/entry', t, { stats: raw, listed }));
  if (r.status !== 200) fail(r.data.error || `agentmaxxing.in answered ${r.status}`);

  say(`\n  Done, @${r.data.login}.`);
  if (r.data.rank) say(`  You're #${r.data.rank} on the ${stats.year} leaderboard by hours: ${API}/leaderboard`);
  say(`  Your cards: ${r.data.url}`);
  say(`  Take it down any time: npx agentmaxxing unpublish\n`);
  openBrowser(r.data.url);
}

export async function unpublish({ yes, say, fail, openBrowser }) {
  if (!configured()) fail('the leaderboard is not switched on in this version yet.');
  if (!(await confirm('\n  Remove your profile and leaderboard entry from agentmaxxing.in? [y/N] ', { yes, say }))) return say('  Nothing was changed.\n');
  const r = await withLogin({ say, openBrowser }, (t) => call('DELETE', '/api/entry', t));
  if (r.status !== 200) fail(r.data.error || `agentmaxxing.in answered ${r.status}`);
  say('  Removed. Your link and leaderboard entry are gone.\n');
}

export async function logout({ say }) {
  await forgetToken();
  say('  Logged out. Your saved GitHub login was deleted from this computer.');
  say('  To revoke it on GitHub too: https://github.com/settings/applications\n');
}
