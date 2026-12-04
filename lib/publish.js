// What goes on the public leaderboard and profile pages, and the checks a
// published entry must pass. Used by the CLI (to show you what will be made
// public) and by the server (which trusts nothing the client sends).
//
// Numbers are self-reported from your own logs. These checks catch mistakes
// and lazy cheating, not determined cheating: GitHub login proves who
// published an entry, not that its numbers are real.

import { decode } from './share.js';

export const API_PATH = '/api';
export const BOARDS = {
  hours: { label: 'Hours', key: 'hours' },
  tokens: { label: 'Tokens', key: 'tokens' },
  cost: { label: 'API cost', key: 'cost' },
};
export const MAX_BODY_BYTES = 16 * 1024;
export const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/; // GitHub's username rules

// Clean the stats and check they are plausible. Returns { stats } or { error }.
export function checkPublishable(raw) {
  const s = decode(raw);
  if (!s) return { error: 'not agentmaxxing stats' };
  if (typeof s.year !== 'number' || s.year < 2024 || s.year > new Date().getUTCFullYear()) {
    return { error: 'publish one calendar year at a time (not --year all)' };
  }
  const maxHours = 24 * 366;
  const checks = [
    [s.hours > 0, 'no agent hours to publish'],
    [s.hours <= maxHours, 'more hours than the year has'],
    [s.activeDays >= 1 && s.hours <= s.activeDays * 24 + 0.1, 'more hours than your active days allow'],
    [s.longestSession.hours <= s.hours + 0.1, 'longest session is longer than all your hours'],
    [s.sessions >= 1 && s.sessions <= s.hours * 3600, 'session count is not plausible'],
    [s.tokens.total <= s.hours * 2e9, 'more tokens per hour than any agent can use'],
    [s.cost.usd <= s.tokens.total * 1e-4 + 1, 'cost is not plausible for those tokens'],
    [s.longestStreak <= s.activeDays, 'streak is longer than your active days'],
  ];
  for (const [ok, why] of checks) if (!ok) return { error: why };
  s.handle = '';
  return { stats: s };
}

// The short public summary a leaderboard row shows.
export function rowOf(login, s) {
  return {
    login,
    hours: s.hours,
    tokens: s.tokens.total,
    cost: s.cost.usd,
    sessions: s.sessions,
    type: s.type.name,
    year: s.year,
  };
}

export const profileUrl = (site, login) => `${site.replace(/\/$/, '')}/u/${login}`;
