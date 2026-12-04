// One parser per agent. Each one reads a log file and calls the Tally.
// Parsers run unchanged in Node (CLI) and in a browser Web Worker (folder drop).
//
// A "file" is { path, size, mtime, lines(): AsyncIterable<string>, text(): Promise<string> }.
// path uses forward slashes and is relative to whatever folder was scanned.
//
// Format status:
//   claude  - checked against real Claude Code logs (Dec 2026)
//   codex   - Codex CLI rollout files; check against a fresh install
//   gemini  - Gemini CLI saved chats; check against a fresh install
//   copilot - experimental: format not confirmed, reads common field names
//   cursor  - experimental: agent transcripts, from a published description of
//             the format; not yet checked against a real install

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

// Cursor stamps each prompt with the local minute and its UTC offset:
// <timestamp>Thursday, Sep 3, 2026, 6:52 AM (UTC-7)</timestamp>
const CURSOR_TS = /<timestamp>[A-Za-z]+, ([A-Za-z]{3}) (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}) (AM|PM)(?: \(UTC(?:([+-]\d{1,2})(?::(\d{2}))?)?\))?<\/timestamp>/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function cursorPromptTime(text) {
  const m = CURSOR_TS.exec(text || '');
  if (!m) return NaN;
  const month = MONTHS.indexOf(m[1]);
  if (month < 0) return NaN;
  const hour = (Number(m[4]) % 12) + (m[6] === 'PM' ? 12 : 0);
  const sign = m[7] && m[7].startsWith('-') ? -1 : 1;
  const offset = sign * (Math.abs(Number(m[7] || 0)) * 60 + Number(m[8] || 0));
  return Date.UTC(Number(m[3]), month, Number(m[2]), hour, Number(m[5])) - offset * 60_000;
}
// What the person typed: inside <user_query> when Cursor wraps it.
const cursorQuery = (t) => {
  const m = /<user_query>([\s\S]*?)<\/user_query>/.exec(t || '');
  return (m ? m[1] : t || '').replace(/<timestamp>[\s\S]*?<\/timestamp>/g, '').trim();
};

// Cursor's agent transcripts (the Cursor CLI, and the agent in the app):
// ~/.cursor/projects/<project>/agent-transcripts/<chat>/<chat>.jsonl, older
// ones as .txt. Lines carry no times: a prompt's time comes from the
// <timestamp> tag Cursor adds, else from the file's last change.
// The Cursor app's own database is read separately (bin/cursor-db.js).
export const cursor = {
  id: 'cursor',
  name: 'Cursor',
  experimental: true,
  match: (p) => /(?:^|\/)agent-transcripts\/(?:.+\/)?[^/]+\.(?:jsonl|txt)$/.test(p),
  async parse(file, tally) {
    const parts = file.path.split('/');
    const i = parts.indexOf('agent-transcripts');
    const sub = parts.indexOf('subagents');
    const sid = sub > 0 ? parts[sub - 1] : parts.length - i > 2 ? parts[i + 1] : baseName(file.path);
    if (tally.claimed('cursor', sid)) return; // already counted from the Cursor app
    const fallback = Number.isFinite(file.mtime) ? file.mtime : NaN;
    let ts = fallback;
    const isSubagent = sub > 0;
    const userTurn = (raw) => {
      const at = cursorPromptTime(raw);
      if (Number.isFinite(at)) ts = at;
      const q = cursorQuery(raw);
      if (!isSubagent && q) tally.prompt('cursor', sid, ts, q);
      else tally.touch('cursor', sid, ts);
    };

    if (file.path.endsWith('.jsonl')) {
      for await (const line of file.lines()) {
        const d = parseJSON(line);
        if (!d || typeof d !== 'object') {
          if (line.trim()) tally.skip();
          continue;
        }
        const c = d.message ? d.message.content : d.content;
        if (d.role === 'user') userTurn(textOf(c));
        else if (d.role === 'assistant') {
          tally.touch('cursor', sid, ts);
          for (const b of Array.isArray(c) ? c : []) {
            if (b && (b.type === 'tool_use' || b.type === 'tool-call')) tally.tool('cursor', sid, ts, b.name || b.toolName);
            else if (b && b.type === 'text') tally.reply('cursor', sid, ts, b.text);
          }
          if (typeof c === 'string') tally.reply('cursor', sid, ts, c);
        }
      }
      return;
    }

    // Older plain-text transcripts: "user:" and "A:" blocks.
    let who = null;
    let buf = [];
    const flush = () => {
      if (who === 'user') userTurn(buf.join('\n'));
      else if (who === 'assistant') tally.reply('cursor', sid, ts, buf.join('\n'));
      buf = [];
    };
    for await (const line of file.lines()) {
      if (/^\s*user:\s*/i.test(line)) {
        flush();
        who = 'user';
        buf.push(line.replace(/^\s*user:\s*/i, ''));
      } else if (/^\s*A:\s*/.test(line)) {
        flush();
        who = 'assistant';
        tally.touch('cursor', sid, ts);
        buf.push(line.replace(/^\s*A:\s*/, ''));
      } else if (who === 'assistant' && /^\s*\[Tool call\]\s*\S/i.test(line)) {
        tally.tool('cursor', sid, ts, line.replace(/^\s*\[Tool call\]\s*/i, '').trim());
      } else if (!/^\s*\[(?:Tool result|Thinking)\]/i.test(line)) {
        buf.push(line);
      }
    }
    flush();
  },
};

// Order matters for folder drops: the most specific patterns come first.
// cursor before claude: both live under a "projects/" folder.
export const PARSERS = [codex, copilot, gemini, cursor, claude];

export function parserFor(path) {
  return PARSERS.find((p) => p.match(path)) || null;
}
