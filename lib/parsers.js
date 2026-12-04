// One parser per agent. Each one reads a log file and calls the Tally.
// Parsers run unchanged in Node (CLI) and in a browser Web Worker (folder drop).
//
// A "file" is { path, lines(): AsyncIterable<string>, text(): Promise<string> }.
// path uses forward slashes and is relative to whatever folder was scanned.
//
// Format status:
//   claude  - checked against real Claude Code logs (Dec 2026)
//   codex   - Codex CLI rollout files; check against a fresh install
//   gemini  - Gemini CLI saved chats; check against a fresh install
//   copilot - experimental: format not confirmed, reads common field names

// Size limits, so one huge or corrupt file can't exhaust memory.
export const MAX_STREAM_BYTES = 2 * 1024 ** 3; // files read line by line
export const MAX_WHOLE_BYTES = 256 * 1024 ** 2; // files read whole (Gemini chats)
export const MAX_LINE_CHARS = 32 * 1024 ** 2; // longer lines are skipped

const parseJSON = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
};
const tsOf = (v) => {
  const n = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v);
  return Number.isFinite(n) ? n : NaN;
};
const textOf = (content) => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (typeof c === 'string' ? c : c && (c.type === 'text' || c.type === 'input_text' || c.type === 'output_text' || c.text) ? c.text || '' : ''))
      .join('\n');
  }
  return '';
};
// Text a person typed, not a wrapper the agent injected (system reminders,
// slash-command echoes, "[Request interrupted by user]" and the like).
const isHumanText = (t) => typeof t === 'string' && t.trim() !== '' && !/^\s*(?:<|\[|Caveat:)/.test(t);
const baseName = (p) => p.split('/').pop().replace(/\.[^.]+$/, '');

export const claude = {
  id: 'claude',
  name: 'Claude Code',
  experimental: false,
  // ~/.claude/projects/<project>/<session>.jsonl, plus <session>/subagents/*.jsonl
  match: (p) => /(?:^|\/)projects\/.+\.jsonl$/.test(p),
  async parse(file, tally) {
    for await (const line of file.lines()) {
      if (!line.includes('"timestamp"')) continue;
      const d = parseJSON(line);
      if (!d) {
        tally.skip();
        continue;
      }
      if (d.type !== 'user' && d.type !== 'assistant') continue;
      const ts = tsOf(d.timestamp);
      const sid = d.sessionId || baseName(file.path);
      const m = d.message || {};
      if (d.type === 'assistant') {
        if (m.model === '<synthetic>') continue;
        tally.touch('claude', sid, ts);
        for (const c of Array.isArray(m.content) ? m.content : []) {
          if (c.type === 'tool_use') tally.tool('claude', sid, ts, c.name);
          else if (c.type === 'text') tally.reply('claude', sid, ts, c.text);
        }
        const u = m.usage;
        if (u) {
          const cc = u.cache_creation || {};
          const has1h = cc.ephemeral_1h_input_tokens != null || cc.ephemeral_5m_input_tokens != null;
          tally.tokens('claude', sid, ts, 'c:' + (m.id || d.requestId || d.uuid), m.model, {
            input: u.input_tokens,
            output: u.output_tokens,
            cacheRead: u.cache_read_input_tokens,
            cacheWrite5m: has1h ? cc.ephemeral_5m_input_tokens : u.cache_creation_input_tokens,
            cacheWrite1h: has1h ? cc.ephemeral_1h_input_tokens : 0,
          });
        }
      } else {
        tally.touch('claude', sid, ts);
        // Sidechain "user" turns are the main agent prompting a subagent.
        if (d.isMeta || d.isSidechain) continue;
        const c = m.content;
        if (Array.isArray(c) && c.some((x) => x && x.type === 'tool_result')) continue;
        const t = textOf(c);
        if (isHumanText(t)) tally.prompt('claude', sid, ts, t);
      }
    }
  },
};

export const codex = {
  id: 'codex',
  name: 'Codex CLI',
  experimental: false,
  // ~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl
  match: (p) => /(?:^|\/)sessions\/(?:.+\/)?rollout-[^/]*\.jsonl$/.test(p),
  async parse(file, tally) {
    let sid = baseName(file.path);
    let model = null;
    let lastTotal = null;
    let n = 0;
    for await (const line of file.lines()) {
      n++;
      const d = parseJSON(line);
      if (!d || typeof d !== 'object') {
        tally.skip();
        continue;
      }
      const ts = tsOf(d.timestamp);
      const p = d.payload || {};
      switch (d.type) {
        case 'session_meta':
          if (p.id) sid = p.id;
          if (p.model) model = p.model;
          break;
        case 'turn_context':
          if (p.model) model = p.model;
          break;
        case 'event_msg':
          if (p.type === 'user_message') {
            if (isHumanText(p.message)) tally.prompt('codex', sid, ts, p.message);
          } else if (p.type === 'agent_message') {
            tally.reply('codex', sid, ts, p.message);
          } else if (p.type === 'token_count' && p.info) {
            let u = p.info.last_token_usage;
            const tot = p.info.total_token_usage;
            if (!u && tot && lastTotal) {
              u = {};
              for (const k of Object.keys(tot)) u[k] = (tot[k] || 0) - (lastTotal[k] || 0);
            } else if (!u && tot) u = tot;
            if (tot) lastTotal = tot;
            if (u) {
              const cached = u.cached_input_tokens || 0;
              tally.tokens('codex', sid, ts, `x:${sid}:${n}`, model, {
                input: (u.input_tokens || 0) - cached,
                output: u.output_tokens || 0, // reasoning tokens are part of output
                cacheRead: cached,
                cacheWrite5m: 0,
                cacheWrite1h: 0,
              });
            }
          } else {
            tally.touch('codex', sid, ts);
          }
          break;
        case 'response_item':
          if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call') {
            tally.tool('codex', sid, ts, p.name || 'shell');
          } else {
            tally.touch('codex', sid, ts);
          }
          break;
        default:
          tally.touch('codex', sid, ts);
      }
    }
  },
};

export const gemini = {
  id: 'gemini',
  name: 'Gemini CLI',
  experimental: false,
  // ~/.gemini/tmp/<project-hash>/chats/session-*.json
  match: (p) => /(?:^|\/)chats\/session-[^/]*\.json$/.test(p),
  async parse(file, tally) {
    if (file.size > MAX_WHOLE_BYTES) {
      tally.skip();
      return;
    }
    const d = parseJSON(await file.text());
    if (!d || !Array.isArray(d.messages)) {
      tally.skip();
      return;
    }
    const sid = d.sessionId || baseName(file.path);
    for (const [i, msg] of d.messages.entries()) {
      const ts = tsOf(msg.timestamp ?? d.startTime);
      if (msg.type === 'user') {
        const t = textOf(msg.content);
        if (isHumanText(t)) tally.prompt('gemini', sid, ts, t);
        else tally.touch('gemini', sid, ts);
      } else if (msg.type === 'gemini' || msg.type === 'model' || msg.type === 'assistant') {
        tally.reply('gemini', sid, ts, textOf(msg.content));
        for (const tc of Array.isArray(msg.toolCalls) ? msg.toolCalls : []) tally.tool('gemini', sid, ts, tc && tc.name);
        const t = msg.tokens;
        if (t) {
          const cached = t.cached || 0;
          tally.tokens('gemini', sid, ts, `g:${sid}:${msg.id || i}`, msg.model, {
            input: (t.input || 0) - cached + (t.tool || 0),
            output: (t.output || 0) + (t.thoughts || 0),
            cacheRead: cached,
            cacheWrite5m: 0,
            cacheWrite1h: 0,
          });
        }
      } else {
        tally.touch('gemini', sid, ts);
      }
    }
  },
};

export const copilot = {
  id: 'copilot',
  name: 'Copilot CLI',
  experimental: true,
  // ~/.copilot/session-state/<session>/*.jsonl  (format not confirmed)
  match: (p) => /(?:^|\/)session-state\/.+\.jsonl$/.test(p),
  async parse(file, tally) {
    const parts = file.path.split('/');
    const sid = parts[parts.indexOf('session-state') + 1] || baseName(file.path);
    for await (const line of file.lines()) {
      const d = parseJSON(line);
      if (!d || typeof d !== 'object') continue;
      const ts = tsOf(d.timestamp ?? d.ts ?? d.time ?? d.createdAt);
      if (!Number.isFinite(ts)) continue;
      const type = String(d.type || d.event || d.kind || '').toLowerCase();
      const data = d.data || d.payload || d;
      if (type.includes('user')) {
        const t = textOf(data.content ?? data.message ?? data.text);
        if (isHumanText(t)) tally.prompt('copilot', sid, ts, t);
        else tally.touch('copilot', sid, ts);
      } else if (type.includes('tool') && /start|call|request|exec/.test(type)) {
        tally.tool('copilot', sid, ts, data.toolName || data.name);
      } else if (type.includes('assistant')) {
        tally.reply('copilot', sid, ts, textOf(data.content ?? data.message ?? data.text));
      } else {
        tally.touch('copilot', sid, ts);
      }
    }
  },
};

// Order matters for folder drops: the most specific patterns come first.
export const PARSERS = [codex, copilot, gemini, claude];

export function parserFor(path) {
  return PARSERS.find((p) => p.match(path)) || null;
}
