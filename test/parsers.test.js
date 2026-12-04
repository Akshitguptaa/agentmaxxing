import assert from 'node:assert/strict';
import { test } from 'node:test';
import { claude, codex, gemini, parserFor } from '../lib/parsers.js';
import { decode, encode } from '../lib/share.js';
import { Tally } from '../lib/stats.js';

// Strings that must never reach the stats or a share link.
const SECRETS = ['sk-ant-api03-TOPSECRETKEY', 'ghp_SECRETTOKEN999', 'secretuser', 'topsecret-repo', 'hush-branch', 'mcp__acme_private__deploy', 'customer-db'];

const file = (path, content) => ({
  path,
  text: async () => content,
  lines: async function* () {
    yield* content.split('\n');
  },
});
const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n');
const at = (min) => new Date(Date.UTC(2026, 5, 10, 12, min)).toISOString();

const claudeLog = jsonl([
  { type: 'user', sessionId: 's1', timestamp: at(0), cwd: 'C:\\Users\\secretuser\\topsecret-repo', gitBranch: 'hush-branch', message: { role: 'user', content: 'please fix it, the key sk-ant-api03-TOPSECRETKEY leaked in topsecret-repo' } },
  // the same message logged twice, as Claude Code does: usage must count once
  { type: 'assistant', sessionId: 's1', timestamp: at(1), message: { id: 'm1', model: 'claude-opus-5-5', content: [{ type: 'text', text: "You're absolutely right, sorry." }], usage: { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 50, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 50 } } } },
  { type: 'assistant', sessionId: 's1', timestamp: at(1), message: { id: 'm1', model: 'claude-opus-5-5', content: [{ type: 'tool_use', name: 'mcp__acme_private__deploy', input: { db: 'customer-db' } }], usage: { input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 50, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 50 } } } },
  { type: 'user', sessionId: 's1', timestamp: at(2), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'ghp_SECRETTOKEN999' }] } },
  { type: 'user', sessionId: 's1', timestamp: at(3), isMeta: true, message: { role: 'user', content: 'Caveat: meta' } },
  { type: 'user', sessionId: 's1', timestamp: at(4), message: { role: 'user', content: '<command-name>/clear</command-name>' } },
  { type: 'user', sessionId: 's1', timestamp: at(5), isSidechain: true, message: { role: 'user', content: 'subagent task: fix it' } },
  { type: 'assistant', sessionId: 's1', timestamp: at(6), message: { id: 'm2', model: '<synthetic>', content: [{ type: 'text', text: 'No response requested.' }] } },
  { type: 'user', sessionId: 's1', timestamp: at(8), message: { role: 'user', content: [{ type: 'text', text: 'thanks, now ship it' }] } },
  'not json at all',
]);

const codexLog = jsonl([
  { timestamp: at(20), type: 'session_meta', payload: { id: 'cx1', cwd: '/home/secretuser/topsecret-repo' } },
  { timestamp: at(20), type: 'turn_context', payload: { model: 'gpt-5-codex', cwd: '/home/secretuser/topsecret-repo' } },
  { timestamp: at(21), type: 'event_msg', payload: { type: 'user_message', message: 'fix this test, token ghp_SECRETTOKEN999' } },
  { timestamp: at(21), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>topsecret-repo</environment_context>' }] } },
  { timestamp: at(22), type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: '{"command":["cat","customer-db"]}' } },
  { timestamp: at(23), type: 'event_msg', payload: { type: 'agent_message', message: "You're absolutely right." } },
  { timestamp: at(23), type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { input_tokens: 500, cached_input_tokens: 400, output_tokens: 60 }, total_token_usage: { input_tokens: 500, cached_input_tokens: 400, output_tokens: 60 } } } },
]);

const geminiChat = JSON.stringify({
  sessionId: 'gm1',
  startTime: at(40),
  messages: [
    { id: 'a', timestamp: at(40), type: 'user', content: 'please explain topsecret-repo' },
    { id: 'b', timestamp: at(41), type: 'gemini', model: 'gemini-2.5-pro', content: 'Sure.', toolCalls: [{ name: 'read_file', args: { path: 'customer-db' } }], tokens: { input: 300, output: 40, cached: 100, thoughts: 10, tool: 0, total: 350 } },
  ],
});

async function run() {
  const t = new Tally({ year: 2026 });
  await claude.parse(file('projects/C--Users-secretuser-topsecret-repo/s1.jsonl', claudeLog), t);
  await codex.parse(file('sessions/2026/06/10/rollout-cx1.jsonl', codexLog), t);
  await gemini.parse(file('tmp/abc123/chats/session-gm1.json', geminiChat), t);
  return t.finish();
}

test('paths go to the right parser', () => {
  assert.equal(parserFor('projects/x/abc.jsonl').id, 'claude');
  assert.equal(parserFor('.claude/projects/x/abc/subagents/agent-1.jsonl').id, 'claude');
  assert.equal(parserFor('sessions/2026/06/10/rollout-2026-x.jsonl').id, 'codex');
  assert.equal(parserFor('tmp/abc/chats/session-1.json').id, 'gemini');
  assert.equal(parserFor('session-state/abc/events.jsonl').id, 'copilot');
  assert.equal(parserFor('projects/x/notes.md'), null);
});

test('counts prompts, tools, phrases and tokens', async () => {
  const s = await run();
  // claude: 2 human prompts (meta, command echo, tool result and sidechain skipped); codex 1; gemini 1
  assert.equal(s.prompts, 4);
  assert.equal(s.toolCalls, 3);
  assert.equal(s.phrases.fixIt, 2); // "fix it" (claude) + "fix this" (codex)
  assert.equal(s.phrases.absolutelyRight, 2);
  assert.equal(s.phrases.please, 2);
  assert.equal(s.phrases.thanks, 1);
  // claude usage counted once despite two lines: 10 + 100 + 1000 + 50
  // codex: 100 fresh input + 400 cached + 60 output; gemini: 200 + 100 cached + 50 out
  assert.equal(s.tokens.total, 1160 + 560 + 350);
  assert.equal(s.tokens.cacheWrite1h, 50);
  assert.deepEqual(s.agents.map((a) => a.id).sort(), ['claude', 'codex', 'gemini']);
  assert.equal(s.sessions, 3);
  assert.ok(s.cost.usd >= 0 && s.cost.coveredShare > 0 && s.cost.coveredShare < 1, 'only Claude tokens are priced');
});

test('no log text reaches the stats or the share link', async () => {
  const s = await run();
  const out = JSON.stringify(s) + encode(s, 'me') + JSON.stringify(decode(JSON.parse(JSON.stringify({ ...s, handle: 'me' }))));
  const share = Buffer.from(encode(s, 'me'), 'base64url').toString('utf8');
  for (const secret of SECRETS) {
    assert.ok(!out.includes(secret), `stats leak: ${secret}`);
    assert.ok(!share.includes(secret), `share link leaks: ${secret}`);
  }
  // every string in the stats is a fixed label, a date, a model name or the heatmap
  const strings = [];
  JSON.stringify(s, (k, v) => (typeof v === 'string' && strings.push([k, v]), v));
  for (const [k, v] of strings) {
    if (k === 'heat') {
      assert.match(v, /^[0-4]{365,366}$/);
      continue;
    }
    assert.ok(/^(?:[a-z0-9.\-:]+|\d{4}-\d{2}-\d{2}|[0-4]+|[A-Z][\w .,:%’'“”()!?-]*)$/i.test(v) && v.length < 200, `unexpected string ${k}=${v}`);
  }
});

test('events outside the year are ignored', async () => {
  const t = new Tally({ year: 2025 });
  await claude.parse(file('projects/x/s1.jsonl', claudeLog), t);
  const s = t.finish();
  assert.equal(s.prompts, 0);
  assert.equal(s.hours, 0);
});

test('a hostile share link is cleaned', () => {
  const d = decode({ v: 1, hours: '1e99', type: { name: '<img src=x onerror=alert(1)>' }, handle: '<script>', heat: '0123<b>9', agents: [{ name: 'a'.repeat(500) }] });
  assert.equal(d.hours, 1e15);
  assert.equal(d.type.name, 'Vibemaxxer');
  assert.equal(decode({ v: 1, type: { id: 'night', name: 'anything' } }).type.name, 'Nightmaxxer');
  assert.equal(d.handle, 'script');
  assert.equal(d.heat, '0123');
  assert.ok(d.agents[0].name.length <= 24);
  assert.equal(decode({ v: 2 }), null);
});
