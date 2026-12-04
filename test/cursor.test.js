import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cursor, cursorPromptTime, parserFor } from '../lib/parsers.js';
import { Tally } from '../lib/stats.js';
import { encode } from '../lib/share.js';
import { cursorDbPath, readCursorDb } from '../bin/cursor-db.js';
import { scan } from '../bin/scan.js';

const year = new Date().getFullYear();
const stamp = (day, h, m) => {
  const hh = h % 12 || 12;
  const mon = new Date(Date.UTC(year, 0, day)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  return `<timestamp>Monday, ${mon} ${day}, ${year}, ${hh}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} (UTC+0)</timestamp>`;
};
const file = (path, body, mtime = Date.UTC(year, 0, 20)) => ({
  path,
  size: body.length,
  mtime,
  lines: async function* () {
    yield* body.split('\n');
  },
  text: async () => body,
});
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n');

let sqlite = null;
try {
  sqlite = await import('node:sqlite');
} catch {
  /* Node before 22.13 */
}

test('Cursor prompt timestamps are read with their UTC offset', () => {
  assert.equal(cursorPromptTime('<timestamp>Thursday, Sep 3, 2026, 6:52 AM (UTC-7)</timestamp>'), Date.UTC(2026, 8, 3, 13, 52));
  assert.equal(cursorPromptTime('<timestamp>Friday, Feb 13, 2026, 12:05 AM (UTC+5:30)</timestamp>'), Date.UTC(2026, 1, 12, 18, 35));
  assert.ok(Number.isNaN(cursorPromptTime('no tag')));
});

test('Cursor transcripts go to the Cursor parser, not Claude', () => {
  assert.equal(parserFor('projects/Users-me-app/agent-transcripts/1b9c0e2a-1111-4222-8333-444455556666/1b9c0e2a-1111-4222-8333-444455556666.jsonl').id, 'cursor');
  assert.equal(parserFor('.cursor/projects/x/agent-transcripts/old-chat.txt').id, 'cursor');
  assert.equal(parserFor('projects/x/agent-transcripts/abc/subagents/s1.jsonl').id, 'cursor');
  assert.equal(parserFor('projects/x/abc.jsonl').id, 'claude');
});

test('Cursor JSONL transcripts: prompts, tools, replies, times; no log text leaks', async () => {
  const chat = 'aaaaaaaa-1111-4222-8333-444455556666';
  const body = jsonl([
    { role: 'user', message: { content: [{ type: 'text', text: `${stamp(15, 10, 0)}\n<user_query>please fix it, the key is sk-SECRET-123 in /home/secretuser/repo</user_query>` }] } },
    { role: 'assistant', message: { content: [{ type: 'text', text: "You're absolutely right, sorry." }, { type: 'tool_use', name: 'Shell', input: { command: 'cat topsecret.txt' } }] } },
    { role: 'user', message: { content: [{ type: 'text', text: `${stamp(15, 10, 12)}\n<user_query>thanks</user_query>` }] } },
    { role: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: {} }] } },
    { type: 'turn_ended' },
    'not json',
  ]);
  const t = new Tally({ year });
  await cursor.parse(file(`projects/x/agent-transcripts/${chat}/${chat}.jsonl`, body), t);
  // a subagent's prompts are the main agent talking, not you
  await cursor.parse(file(`projects/x/agent-transcripts/${chat}/subagents/sub1.jsonl`, jsonl([{ role: 'user', message: { content: [{ type: 'text', text: `${stamp(15, 10, 5)} fix it` }] } }])), t);
  const s = t.finish();
  assert.equal(s.prompts, 2);
  assert.equal(s.sessions, 1, 'the subagent belongs to its chat');
  assert.equal(s.toolCalls, 2);
  assert.equal(s.phrases.fixIt, 1);
  assert.equal(s.phrases.please, 1);
  assert.equal(s.phrases.thanks, 1);
  assert.equal(s.phrases.absolutelyRight, 1);
  assert.equal(s.agents[0].id, 'cursor');
  assert.ok(s.hours > 0.15 && s.hours < 0.3, `10:00 to 10:12 is about 13 minutes, got ${s.hours} h`);
  const out = JSON.stringify(s) + encode(s, 'me');
  for (const secret of ['sk-SECRET-123', 'secretuser', 'topsecret', 'Shell', chat]) assert.ok(!out.includes(secret), `${secret} leaked`);
});

test('old Cursor .txt transcripts, with no times, use the file date', async () => {
  const body = ['user:', '<user_query>fix this bug please</user_query>', 'A:', '[Thinking] hmm', 'Sure.', '[Tool call] read file', '[Tool result] ok', 'Done, sorry for that.'].join('\n');
  const t = new Tally({ year });
  await cursor.parse(file('projects/x/agent-transcripts/legacy.txt', body, Date.UTC(year, 2, 1, 9)), t);
  const s = t.finish();
  assert.equal(s.prompts, 1);
  assert.equal(s.toolCalls, 1);
  assert.equal(s.phrases.fixIt, 1);
  assert.equal(s.phrases.sorry, 1);
  assert.equal(s.range.from, `${year}-03-01`);
});

async function makeDb(path) {
  const db = new sqlite.DatabaseSync(path);
  db.exec('CREATE TABLE cursorDiskKV (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)');
  db.exec('CREATE TABLE ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)');
  const put = db.prepare('INSERT INTO cursorDiskKV (key, value) VALUES (?, ?)');
  const at = (min) => Date.UTC(year, 4, 10, 14, min);
  put.run('composerData:chat-1', JSON.stringify({ composerId: 'chat-1', createdAt: at(0), name: 'Refactor secret-billing-service' }));
  put.run('bubbleId:chat-1:b1', JSON.stringify({ type: 1, createdAt: new Date(at(0)).toISOString(), text: 'please fix it in /Users/secretuser/billing' }));
  put.run('bubbleId:chat-1:b2', JSON.stringify({ type: 2, createdAt: new Date(at(3)).toISOString(), text: "You're absolutely right.", modelInfo: { modelName: 'claude-4.5-sonnet' }, tokenCount: { inputTokens: 1200, outputTokens: 300 } }));
  put.run('bubbleId:chat-1:b3', JSON.stringify({ type: 2, createdAt: new Date(at(9)).toISOString(), toolFormerData: { name: 'edit_file', params: '{"path":"secret.ts"}' }, modelInfo: { modelName: 'default' }, tokenCount: { inputTokens: 0, outputTokens: 0 } }));
  put.run('bubbleId:chat-1:b4', JSON.stringify({ type: 1, text: 'thanks' })); // no time: uses the chat's start
  put.run('bubbleId:chat-1:bad', 'not json');
  db.close();
}

test('the Cursor app database: prompts, tools, models, tokens; read-only; no text leaks', { skip: !sqlite && 'needs node:sqlite (Node 22.13+)' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'agentmaxxing-cursor-'));
  try {
    const path = join(dir, 'state.vscdb');
    await makeDb(path);
    const before = createHash('sha256').update(await readFile(path)).digest('hex');
    const t = new Tally({ year });
    const res = await readCursorDb(t, { path });
    assert.equal(res.messages, 4);
    // a transcript of the same chat is not counted again
    await cursor.parse(file('projects/x/agent-transcripts/chat-1/chat-1.jsonl', jsonl([{ role: 'user', message: { content: `${stamp(10, 14, 0)} again` } }])), t);
    const s = t.finish();
    assert.equal(s.prompts, 2);
    assert.equal(s.sessions, 1);
    assert.equal(s.toolCalls, 1);
    assert.equal(s.tokens.total, 1500);
    assert.deepEqual(s.models.map((m) => m.id), ['claude-4.5-sonnet']);
    assert.equal(s.phrases.absolutelyRight, 1);
    assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'), before, 'database unchanged');
    const out = JSON.stringify(s) + encode(s, 'me');
    for (const secret of ['secretuser', 'billing', 'secret.ts', 'edit_file', 'chat-1']) assert.ok(!out.includes(secret), `${secret} leaked`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('scan finds Cursor transcripts and the app database in their usual places', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'agentmaxxing-home-'));
  try {
    const env = { APPDATA: join(home, 'appdata'), XDG_CONFIG_HOME: join(home, '.config') };
    const chat = 'bbbbbbbb-1111-4222-8333-444455556666';
    const dir = join(home, '.cursor', 'projects', 'Users-me-app', 'agent-transcripts', chat);
    await mkdir(dir, { recursive: true });
    const f = join(dir, chat + '.jsonl');
    await writeFile(f, jsonl([{ role: 'user', message: { content: [{ type: 'text', text: `${stamp(2, 9, 0)}<user_query>hi</user_query>` }] } }, { role: 'assistant', message: { content: [{ type: 'text', text: 'ok' }] } }]));
    await utimes(f, new Date(Date.UTC(year, 0, 2, 9, 5)), new Date(Date.UTC(year, 0, 2, 9, 5)));
    if (sqlite) {
      const db = cursorDbPath(env, home);
      await mkdir(join(db, '..'), { recursive: true });
      await makeDb(db);
    } else t.diagnostic('node:sqlite missing: only transcripts checked');

    const notes = [];
    const s = await scan({ year, env, home, onNote: (n) => notes.push(n) });
    assert.ok(s.files.cursor >= 1);
    assert.equal(s.prompts, sqlite ? 3 : 1);
    assert.deepEqual(notes, []);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('the Cursor database path on each system', () => {
  assert.equal(cursorDbPath({ APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'C:\\Users\\a', 'win32'), join('C:\\Users\\a\\AppData\\Roaming', 'Cursor', 'User', 'globalStorage', 'state.vscdb'));
  assert.equal(cursorDbPath({}, '/Users/a', 'darwin'), join('/Users/a', 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage', 'state.vscdb'));
  assert.equal(cursorDbPath({}, '/home/a', 'linux'), join('/home/a', '.config', 'Cursor', 'User', 'globalStorage', 'state.vscdb'));
  assert.equal(cursorDbPath({ XDG_CONFIG_HOME: '/x' }, '/home/a', 'linux'), join('/x', 'Cursor', 'User', 'globalStorage', 'state.vscdb'));
});
