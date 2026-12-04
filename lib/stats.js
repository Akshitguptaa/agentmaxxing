// The stats engine. Parsers feed it events; it keeps only counts.
//
// Privacy rule: no string that came from a log file may ever reach the output,
// except model names that pass the safeModel() check. Prompt and reply text is
// matched against fixed patterns the moment it arrives, then dropped.

import { costOf } from './prices.js';

export const AGENTS = {
  claude: 'Claude Code',
  codex: 'Codex CLI',
  gemini: 'Gemini CLI',
  copilot: 'Copilot CLI',
  cursor: 'Cursor',
};

const IDLE_MIN = 15; // a gap longer than this between events is not "time with agents"
const MIN = 60_000;

const RX = {
  fixIt: /\bfix (?:it|this|that|pls|please)\b/gi,
  please: /\b(?:please|pls|plz)\b/i,
  thanks: /\b(?:thanks|thank you|thx|ty)\b/i,
  fixWords: /\b(?:fix|error|bug|broken|failing|crash)\w*/i,
  absolutelyRight: /\byou(?:'|’)?re absolutely right\b/gi,
  sorry: /\b(?:sorry|apologi[sz]e)\b/gi,
};

const countAll = (rx, s) => (s.match(rx) || []).length;

export function safeModel(m) {
  if (typeof m !== 'string') return null;
  m = m.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._:\-/]{1,47}$/.test(m)) return null;
  if (m.startsWith('<')) return null;
  return m.replace(/^.*\//, ''); // drop provider prefixes like "openai/"
}

const emptyTokens = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 });
const sumTokens = (t) => t.input + t.output + t.cacheRead + t.cacheWrite5m + t.cacheWrite1h;

export class Tally {
  constructor({ year } = {}) {
    // year: a number, or 'all'
    this.year = year ?? new Date().getFullYear();
    this.sessions = new Map(); // agent \u0000 session -> { agent, minutes:Set, start, prompts }
    this.usage = new Map(); // dedupe key -> { agent, model, ts, tokens }
    this.agentFiles = {};
    this.prompts = 0;
    this.promptWords = 0;
    this.pleasePrompts = 0;
    this.fixWordPrompts = 0;
    this.phrases = { fixIt: 0, absolutelyRight: 0, sorry: 0, please: 0, thanks: 0 };
    this.tools = 0;
    this.toolNames = new Map();
    this.first = Infinity;
    this.last = -Infinity;
    this.skippedLines = 0;
  }

  inYear(ts) {
    if (!Number.isFinite(ts)) return false;
    if (this.year === 'all') return true;
    return new Date(ts).getFullYear() === this.year;
  }

  file(agent) {
    this.agentFiles[agent] = (this.agentFiles[agent] || 0) + 1;
  }

  skip() {
    this.skippedLines++;
  }

  // A session already counted from another source (the Cursor app's database
  // and its transcripts describe the same chats). Holds ids only.
  claim(agent, session) {
    (this.claims ||= new Set()).add(agent + '\u0000' + session);
  }

  claimed(agent, session) {
    return !!this.claims && this.claims.has(agent + '\u0000' + session);
  }

  session(agent, session, ts) {
    if (!this.inYear(ts)) return null;
    const key = agent + '\u0000' + session;
    let s = this.sessions.get(key);
    if (!s) {
      s = { agent, minutes: new Set(), start: ts, prompts: 0, models: new Set() };
      this.sessions.set(key, s);
    }
    if (ts < s.start) s.start = ts;
    s.minutes.add(Math.floor(ts / MIN));
    if (ts < this.first) this.first = ts;
    if (ts > this.last) this.last = ts;
    return s;
  }

  touch(agent, session, ts) {
    this.session(agent, session, ts);
  }

  prompt(agent, session, ts, text) {
    const s = this.session(agent, session, ts);
    if (!s || typeof text !== 'string') return;
    text = text.trim();
    if (!text) return;
    s.prompts++;
    this.prompts++;
    this.promptWords += text.split(/\s+/).length;
    this.phrases.fixIt += countAll(RX.fixIt, text);
    const pl = RX.please.test(text);
    const th = RX.thanks.test(text);
    if (pl) this.phrases.please++;
    if (th) this.phrases.thanks++;
    if (pl || th) this.pleasePrompts++;
    if (RX.fixWords.test(text)) this.fixWordPrompts++;
  }

  reply(agent, session, ts, text) {
    const s = this.session(agent, session, ts);
    if (!s || typeof text !== 'string') return;
    this.phrases.absolutelyRight += countAll(RX.absolutelyRight, text);
    this.phrases.sorry += countAll(RX.sorry, text);
  }

  tool(agent, session, ts, name) {
    const s = this.session(agent, session, ts);
    if (!s) return;
    this.tools++;
    // tool names are counted but never output: MCP tool names can carry project names
    const n = typeof name === 'string' ? name.slice(0, 64) : '?';
    this.toolNames.set(n, (this.toolNames.get(n) || 0) + 1);
  }

  // key: a dedupe id. Claude Code writes the same message's usage on several
  // lines; for those we keep the largest value of each field.
  tokens(agent, session, ts, key, model, t) {
    const s = this.session(agent, session, ts);
    if (!s) return;
    const m = safeModel(model);
    if (m) s.models.add(m);
    const clean = emptyTokens();
    for (const k of Object.keys(clean)) {
      const v = Number(t[k]);
      clean[k] = Number.isFinite(v) && v > 0 ? v : 0;
    }
    const prev = this.usage.get(key);
    if (prev) {
      for (const k of Object.keys(clean)) prev.tokens[k] = Math.max(prev.tokens[k], clean[k]);
      if (!prev.model && m) prev.model = m;
    } else {
      this.usage.set(key, { agent, model: m, ts, tokens: clean });
    }
  }

  finish() {
    return computeStats(this);
  }
}

// Active minutes from a sorted list of minute stamps: each stamp counts one
// minute, and gaps up to IDLE_MIN between stamps count in full.
function activeMinutes(sorted) {
  if (!sorted.length) return 0;
  let total = 1;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1];
    total += gap <= IDLE_MIN ? gap : 1;
  }
  return total;
}

const pad2 = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function computeStats(t) {
  const sessions = [...t.sessions.values()];
  const all = new Set();
  const perAgent = {};
  const dayMinutes = new Map();
  const slot = new Array(7 * 24).fill(0);
  let night = 0;
  let weekend = 0;
  let short = 0;
  let longest = { minutes: 0, agent: null, model: null };

  for (const s of sessions) {
    const mins = [...s.minutes].sort((a, b) => a - b);
    const am = activeMinutes(mins);
    if (am > longest.minutes) longest = { minutes: am, agent: s.agent, model: [...s.models][0] || null };
    if (am < 5) short++;
    const start = new Date(s.start);
    const h = start.getHours();
    if (h >= 22 || h < 4) night++;
    const a = (perAgent[s.agent] ||= { sessions: 0, minutes: new Set(), tokens: 0 });
    a.sessions++;
    for (const m of mins) {
      all.add(m);
      a.minutes.add(m);
    }
  }

  const allSorted = [...all].sort((a, b) => a - b);
  const totalMinutes = activeMinutes(allSorted);
  let weekendMinutes = 0;
  for (const m of allSorted) {
    const d = new Date(m * MIN);
    const k = dayKey(d);
    dayMinutes.set(k, (dayMinutes.get(k) || 0) + 1);
    slot[d.getDay() * 24 + d.getHours()]++;
    if (d.getDay() === 0 || d.getDay() === 6) weekendMinutes++;
  }

  // tokens, models, cost
  const tok = emptyTokens();
  const models = new Map();
  const monthModels = new Map();
  let cost = 0;
  let pricedTokens = 0;
  for (const u of t.usage.values()) {
    for (const k of Object.keys(tok)) tok[k] += u.tokens[k];
    const n = sumTokens(u.tokens);
    if (perAgent[u.agent]) perAgent[u.agent].tokens += n;
    if (u.model) {
      models.set(u.model, (models.get(u.model) || 0) + n);
      const mk = new Date(u.ts).getMonth();
      if (!monthModels.has(mk)) monthModels.set(mk, new Set());
      monthModels.get(mk).add(u.model);
      const c = costOf(u.model, u.tokens);
      if (c != null) {
        cost += c;
        pricedTokens += n;
      }
    }
  }
  const totalTokens = sumTokens(tok);

  // calendar
  const days = [...dayMinutes.keys()].sort();
  let streak = 0;
  let run = 0;
  let prev = null;
  for (const k of days) {
    const d = new Date(k + 'T12:00:00');
    run = prev && (d - prev) / 86_400_000 < 1.5 ? run + 1 : 1;
    streak = Math.max(streak, run);
    prev = d;
  }

  const heatYear = t.year === 'all' ? new Date(t.last > 0 ? t.last : Date.now()).getFullYear() : t.year;
  const heat = [];
  const vals = [...dayMinutes.values()].sort((a, b) => a - b);
  const q = (p) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] || 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  for (let d = new Date(heatYear, 0, 1); d.getFullYear() === heatYear; d.setDate(d.getDate() + 1)) {
    const v = dayMinutes.get(dayKey(d)) || 0;
    heat.push(v === 0 ? 0 : v <= cuts[0] ? 1 : v <= cuts[1] ? 2 : v <= cuts[2] ? 3 : 4);
  }

  let busiest = 0;
  for (let i = 1; i < slot.length; i++) if (slot[i] > slot[busiest]) busiest = i;

  const agents = Object.entries(perAgent)
    .map(([id, a]) => ({
      id,
      name: AGENTS[id] || id,
      sessions: a.sessions,
      hours: round1(activeMinutes([...a.minutes].sort((x, y) => x - y)) / 60),
      tokens: a.tokens,
    }))
    .sort((x, y) => y.hours - x.hours);
  const agentHours = agents.reduce((s, a) => s + a.hours, 0) || 1;
  for (const a of agents) a.share = round3(a.hours / agentHours);

  const topModels = [...models.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, tokens]) => ({ id, tokens }));

  const n = sessions.length || 1;
  const metrics = {
    nightShare: round3(night / n),
    weekendShare: round3(weekendMinutes / (totalMinutes || 1)),
    shortSessionShare: round3(short / n),
    pleaseRate: round3(t.pleasePrompts / (t.prompts || 1)),
    fixRate: round3(t.fixWordPrompts / (t.prompts || 1)),
    avgPromptWords: round1(t.promptWords / (t.prompts || 1)),
    toolsPerPrompt: round1(t.tools / (t.prompts || 1)),
    longestSessionHours: round1(longest.minutes / 60),
    maxModelsInAMonth: Math.max(0, ...[...monthModels.values()].map((s) => s.size)),
    agentsOver10: agents.filter((a) => a.share >= 0.1).length,
    topAgentShare: agents[0]?.share || 0,
  };

  const stats = {
    v: 1,
    year: t.year,
    range: t.first <= t.last ? { from: dayKey(new Date(t.first)), to: dayKey(new Date(t.last)) } : null,
    hours: round1(totalMinutes / 60),
    sessions: sessions.length,
    prompts: t.prompts,
    toolCalls: t.tools,
    tokens: { total: totalTokens, ...tok },
    cost: { usd: Math.round(cost), coveredShare: round3(pricedTokens / (totalTokens || 1)) },
    activeDays: days.length,
    longestStreak: streak,
    busiest: { weekday: Math.floor(busiest / 24), hour: busiest % 24 },
    longestSession: { hours: metrics.longestSessionHours, agent: longest.agent, model: longest.model },
    agents,
    models: topModels,
    modelCount: models.size,
    phrases: { ...t.phrases },
    metrics,
    heat: heat.join(''),
  };
  stats.type = pickType(stats);
  return stats;
}

// The 12 maxxer types. Each scores how far past its threshold you are; the
// highest score of at least 1 wins.
export const TYPES = [
  { id: 'night', rule: 'Over half your sessions start after 10 pm', name: 'Nightmaxxer', score: (m) => m.nightShare / 0.5, line: (s) => `${pct(s.metrics.nightShare)} of your sessions started after 10 pm.` },
  { id: 'please', rule: 'Please or thanks in 1 of every 5 prompts', name: 'Pleasemaxxer', score: (m) => m.pleaseRate / 0.2, line: (s) => `You said please or thanks in ${pct(s.metrics.pleaseRate)} of prompts. The robots will remember.` },
  { id: 'tool', rule: 'Over 25 tool calls for every prompt you type', name: 'Toolmaxxer', score: (m) => m.toolsPerPrompt / 25, line: (s) => `${s.metrics.toolsPerPrompt} tool calls for every prompt you typed. You just watched.` },
  { id: 'session', rule: 'A single session longer than 6 hours', name: 'Sessionmaxxer', score: (m) => m.longestSessionHours / 6, line: (s) => `Your longest session ran ${s.metrics.longestSessionHours} hours.` },
  { id: 'restart', rule: 'Most sessions over in under 5 minutes', name: 'Restartmaxxer', score: (m) => m.shortSessionShare / 0.5, line: (s) => `${pct(s.metrics.shortSessionShare)} of your sessions lasted under 5 minutes. Fresh context, every time.` },
  { id: 'agent', rule: '3 or more agents, each over 10% of your hours', name: 'Agentmaxxer', score: (m) => m.agentsOver10 / 3, line: (s) => `${s.metrics.agentsOver10} agents, each over 10% of your hours. Polyamorous.` },
  { id: 'loyal', rule: 'One agent gets over 90% of your hours', name: 'Loyaltymaxxer', score: (m) => (m.topAgentShare / 0.9) * 0.8, line: (s) => `${pct(s.metrics.topAgentShare)} of your hours with one agent.` },
  { id: 'fix', rule: '“fix”, “error” or “bug” in a third of your prompts', name: 'Fixmaxxer', score: (m) => m.fixRate / 0.33, line: (s) => `“fix”, “error” or “bug” in ${pct(s.metrics.fixRate)} of your prompts.` },
  { id: 'prompt', rule: 'Your average prompt runs past 120 words', name: 'Promptmaxxer', score: (m) => m.avgPromptWords / 120, line: (s) => `Your average prompt was ${s.metrics.avgPromptWords} words. That's an essay.` },
  { id: 'terse', rule: 'Your average prompt is under 8 words', name: 'Tersemaxxer', score: (m) => (m.avgPromptWords > 0 ? 8 / m.avgPromptWords : 0), line: (s) => `Your average prompt was ${s.metrics.avgPromptWords} words. Efficient.` },
  { id: 'weekend', rule: 'Over 40% of your hours on Saturday and Sunday', name: 'Weekendmaxxer', score: (m) => m.weekendShare / 0.4, line: (s) => `${pct(s.metrics.weekendShare)} of your agent hours were on weekends.` },
  { id: 'model', rule: '4 or more models in a single month', name: 'Modelmaxxer', score: (m) => m.maxModelsInAMonth / 4, line: (s) => `${s.metrics.maxModelsInAMonth} different models in a single month.` },
];

function pickType(stats) {
  let best = null;
  let bestScore = 1;
  for (const t of TYPES) {
    const sc = t.score(stats.metrics);
    if (Number.isFinite(sc) && sc >= bestScore) {
      best = t;
      bestScore = sc;
    }
  }
  if (!best) return { id: 'vibe', name: 'Vibemaxxer', line: 'No single habit stood out. You just vibed.' };
  return { id: best.id, name: best.name, line: best.line(stats) };
}

function pct(x) {
  return Math.round(x * 100) + '%';
}
function round1(x) {
  return Math.round(x * 10) / 10;
}
function round3(x) {
  return Math.round(x * 1000) / 1000;
}
