// Share links carry the stats in the URL fragment (after #). Browsers never
// send the fragment to a server, so the numbers stay between you and whoever
// you send the link to.
//
// A friend's link is untrusted input: decode() rebuilds a clean object with
// only the fields the cards use, as numbers or short plain strings.

import { TYPES } from './stats.js';

export const SITE_URL = 'https://agentmaxxing.in/';

// A friend's type must be one of ours; anything else shows as Vibemaxxer.
const TYPE_NAMES = new Map([...TYPES.map((t) => [t.id, t.name]), ['vibe', 'Vibemaxxer']]);
const TYPE_BY_ID = new Map(TYPES.map((t) => [t.id, t]));

// The few numbers the type card's one-liner needs. Numbers only.
const METRIC_MAX = {
  nightShare: 1, weekendShare: 1, shortSessionShare: 1, pleaseRate: 1, fixRate: 1, topAgentShare: 1,
  avgPromptWords: 1e4, toolsPerPrompt: 1e5, longestSessionHours: 1e4, maxModelsInAMonth: 1000, agentsOver10: 10,
};

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function encode(stats, handle) {
  const { files, metrics, shareUrl: _, ...rest } = stats;
  const payload = { ...rest, metrics: pickMetrics(metrics), handle: cleanHandle(handle) || undefined };
  return b64url(new TextEncoder().encode(JSON.stringify(payload)));
}

export function shareUrl(stats, handle) {
  return SITE_URL + '#s=' + encode(stats, handle);
}

export function fromHash(hash) {
  const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(hash || '');
  if (!m) return null;
  try {
    return decode(JSON.parse(new TextDecoder().decode(unb64url(m[1]))));
  } catch {
    return null;
  }
}

function pickMetrics(m) {
  const out = {};
  for (const k of Object.keys(METRIC_MAX)) out[k] = n(m && m[k], METRIC_MAX[k]);
  return out;
}

const n = (x, max = 1e15) => (Number.isFinite(Number(x)) ? Math.min(Math.max(Number(x), 0), max) : 0);
const str = (x, max = 48) => (typeof x === 'string' ? x.replace(/[^\w .,:%’'“”@+\-/()!?]/g, '').slice(0, max) : '');
export const cleanHandle = (h) => str(h, 30).replace(/^@+/, '').replace(/[^\w]/g, '');

export function decode(o) {
  if (!o || o.v !== 1) return null;
  const out = {
    v: 1,
    year: o.year === 'all' ? 'all' : n(o.year, 3000),
    range: o.range ? { from: str(o.range.from, 10), to: str(o.range.to, 10) } : null,
    hours: n(o.hours),
    sessions: n(o.sessions),
    prompts: n(o.prompts),
    toolCalls: n(o.toolCalls),
    tokens: { total: n(o.tokens && o.tokens.total) },
    cost: { usd: n(o.cost && o.cost.usd), coveredShare: n(o.cost && o.cost.coveredShare, 1) },
    activeDays: n(o.activeDays, 366),
    longestStreak: n(o.longestStreak, 366),
    busiest: { weekday: n(o.busiest && o.busiest.weekday, 6), hour: n(o.busiest && o.busiest.hour, 23) },
    longestSession: { hours: n(o.longestSession && o.longestSession.hours, 1e4), agent: str(o.longestSession && o.longestSession.agent, 16), model: str(o.longestSession && o.longestSession.model) || null },
    agents: (Array.isArray(o.agents) ? o.agents : []).slice(0, 8).map((a) => ({ id: str(a.id, 16), name: str(a.name, 24), share: n(a.share, 1), hours: n(a.hours), sessions: n(a.sessions), tokens: n(a.tokens) })),
    models: (Array.isArray(o.models) ? o.models : []).slice(0, 5).map((m) => ({ id: str(m.id), tokens: n(m.tokens) })),
    modelCount: n(o.modelCount, 1000),
    phrases: { fixIt: n(o.phrases && o.phrases.fixIt), absolutelyRight: n(o.phrases && o.phrases.absolutelyRight), sorry: n(o.phrases && o.phrases.sorry), please: n(o.phrases && o.phrases.please), thanks: n(o.phrases && o.phrases.thanks) },
    metrics: pickMetrics(o.metrics),
    type: null, // set below, once metrics are clean
    heat: typeof o.heat === 'string' ? o.heat.replace(/[^0-4]/g, '').slice(0, 366) : '',
    handle: cleanHandle(o.handle),
  };
  return withType(out, o.type);
}

// The type's one-liner is rebuilt here from clean numbers, never taken from
// the link, so a link can't put its own words on a card.
function withType(s, t) {
  const id = t && TYPE_NAMES.has(t.id) ? t.id : 'vibe';
  let line = 'No single habit stood out. You just vibed.';
  const def = TYPE_BY_ID.get(id);
  if (def) {
    try {
      line = def.line(s);
    } catch {
      line = def.rule;
    }
  }
  s.type = { id, name: TYPE_NAMES.get(id), line: String(line).slice(0, 160) };
  return s;
}
