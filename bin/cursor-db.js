// Node-only: read the Cursor app's chats from its database (state.vscdb).
//
// Cursor keeps every agent and chat message in one SQLite file:
//   table cursorDiskKV, key "bubbleId:<chat>:<message>", value = JSON with
//   type (1 = you, 2 = Cursor), createdAt, text, modelInfo.modelName,
//   tokenCount.{inputTokens,outputTokens}, toolFormerData.name (tool calls)
//   key "composerData:<chat>": the chat, with createdAt
// This format is not documented by Cursor and changes between versions, so
// every field is optional here. Recent versions often record 0 tokens.
//
// Reading SQLite needs node:sqlite (Node 22.13+), so there are no dependencies.
// The file is opened read-only and never changed.

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

export function cursorDbPath(env = process.env, home = homedir(), platform = process.platform) {
  let base;
  if (platform === 'win32') base = env.APPDATA || join(home, 'AppData', 'Roaming');
  else if (platform === 'darwin') base = join(home, 'Library', 'Application Support');
  else base = env.XDG_CONFIG_HOME && isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : join(home, '.config');
  return join(base, 'Cursor', 'User', 'globalStorage', 'state.vscdb');
}

// node:sqlite, without its "experimental feature" warning. null if this Node
// doesn't have it (before 22.13, or 22.5-22.12 without a flag).
async function loadSqlite() {
  const emit = process.emitWarning;
  process.emitWarning = (w, ...rest) => {
    if (/sqlite/i.test(String(w && w.message ? w.message : w))) return;
    return emit.call(process, w, ...rest);
  };
  try {
    return await import('node:sqlite');
  } catch {
    return null;
  } finally {
    process.emitWarning = emit;
  }
}

const tsOf = (v) => {
  const n = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : typeof v === 'string' ? (/^\d+$/.test(v) ? Number(v) : Date.parse(v)) : NaN;
  return Number.isFinite(n) ? n : NaN;
};

// Reads the database into the tally. Returns { messages } or { error } (a
// short reason to show, never file contents). Missing database: null.
export async function readCursorDb(tally, { path = cursorDbPath(), onProgress } = {}) {
  if (!existsSync(path)) return null;
  const sqlite = await loadSqlite();
  if (!sqlite) return { error: `the Cursor app's chats need Node 22.13 or newer to read (this is ${process.versions.node})` };

  let db;
  try {
    db = new sqlite.DatabaseSync(path, { readOnly: true });
  } catch {
    return { error: "couldn't open the Cursor app's database" };
  }
  try {
    const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'cursorDiskKV'").get();
    if (!has) return { messages: 0 };

    // When each chat started: used for messages that carry no time.
    const started = new Map();
    const chats = db.prepare(
      `SELECT substr(key, 14) AS id,
              CASE WHEN json_valid(value, 10) THEN json_extract(value, '$.createdAt') END AS createdAt
         FROM cursorDiskKV WHERE key >= 'composerData:' AND key < 'composerData;'`,
    );
    for (const r of chats.iterate()) {
      if (typeof r.id !== 'string' || /[\r\n\0]/.test(r.id)) continue;
      started.set(r.id, tsOf(r.createdAt));
      tally.claim('cursor', r.id); // its transcript, if any, is the same chat
    }

    const bubbles = db.prepare(
      `SELECT key,
              json_extract(value, '$.type') AS type,
              json_extract(value, '$.createdAt') AS createdAt,
              json_extract(value, '$.text') AS text,
              json_extract(value, '$.modelInfo.modelName') AS model,
              json_extract(value, '$.tokenCount.inputTokens') AS input,
              json_extract(value, '$.tokenCount.outputTokens') AS output,
              json_extract(value, '$.toolFormerData.name') AS tool
         FROM cursorDiskKV
        WHERE key >= 'bubbleId:' AND key < 'bubbleId;' AND json_valid(value, 10)`,
    );
    let n = 0;
    for (const r of bubbles.iterate()) {
      n++;
      if (n % 5000 === 0) onProgress?.(n);
      const parts = String(r.key).split(':');
      const chat = parts[1];
      if (!chat || /[\r\n\0]/.test(chat)) continue;
      let ts = tsOf(r.createdAt);
      if (!Number.isFinite(ts)) ts = started.get(chat);
      if (!Number.isFinite(ts)) continue; // no way to place it in time
      tally.claim('cursor', chat);
      const text = typeof r.text === 'string' ? r.text : '';
      if (r.type === 1) {
        if (text.trim()) tally.prompt('cursor', chat, ts, text);
        else tally.touch('cursor', chat, ts);
        continue;
      }
      if (r.tool) tally.tool('cursor', chat, ts, r.tool);
      if (text) tally.reply('cursor', chat, ts, text);
      else tally.touch('cursor', chat, ts);
      if (r.model || r.input || r.output) {
        tally.tokens('cursor', chat, ts, 'cu:' + parts.slice(1).join(':'), r.model === 'default' ? null : r.model, {
          input: r.input,
          output: r.output,
          cacheRead: 0,
          cacheWrite5m: 0,
          cacheWrite1h: 0,
        });
      }
    }
    return { messages: n };
  } catch (e) {
    return { error: /locked|busy/i.test(String(e && e.message)) ? 'the Cursor app is busy writing its database; try again in a moment' : "couldn't read the Cursor app's database" };
  } finally {
    db.close();
  }
}
