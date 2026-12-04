import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectDropped, guessPath } from '../lib/drop.js';

// Stand-ins for the browser's FileSystemEntry objects.
const file = (name, { broken = false } = {}) => ({
  name,
  isFile: true,
  isDirectory: false,
  file: (res, rej) => (broken ? rej(new Error('locked')) : res({ name })),
});
const dir = (name, children, { broken = false } = {}) => ({
  name,
  isFile: false,
  isDirectory: true,
  createReader() {
    // Browsers hand out entries in batches (100 at a time in Chrome).
    const left = [...children];
    return { readEntries: (res, rej) => (broken ? rej(new Error('denied')) : res(left.splice(0, 2))) };
  },
});
const dropOf = (...entries) => ({ items: entries.map((e) => ({ webkitGetAsEntry: () => e })), files: [] });
const paths = (list) => list.map((f) => f.path).sort();

test('a dropped ~/.claude is read whole, skipping heavy and unreadable folders', async () => {
  const claude = dir('.claude', [
    dir('projects', [dir('p1', [file('a.jsonl'), file('b.jsonl'), file('c.jsonl')]), dir('p2', [file('d.jsonl', { broken: true })])]),
    dir('node_modules', [file('x.jsonl')]),
    dir('locked', [file('y.jsonl')], { broken: true }),
    file('settings.json'),
  ]);
  const got = await collectDropped(dropOf(claude));
  assert.deepEqual(paths(got), ['.claude/projects/p1/a.jsonl', '.claude/projects/p1/b.jsonl', '.claude/projects/p1/c.jsonl']);
  assert.ok(got.every((f) => f.file && f.file.name), 'each has its File');
});

test('one project folder, or loose files, still count', async () => {
  let got = await collectDropped(dropOf(dir('C--Users-me-app', [file('s1.jsonl'), file('notes.txt')])));
  assert.deepEqual(paths(got), ['projects/C--Users-me-app/s1.jsonl']);

  got = await collectDropped(dropOf(file('s1.jsonl'), file('rollout-2026-01-01.jsonl'), file('session-abc.json')));
  assert.deepEqual(paths(got), ['chats/session-abc.json', 'projects/s1.jsonl', 'sessions/rollout-2026-01-01.jsonl']);
});

test('real paths win over guesses', async () => {
  const got = await collectDropped(dropOf(dir('.codex', [dir('sessions', [file('rollout-1.jsonl')]), file('history.jsonl')])));
  assert.deepEqual(paths(got), ['.codex/sessions/rollout-1.jsonl']);
});

test('browsers without folder support use the plain file list', async () => {
  const got = await collectDropped({ items: [], files: [{ name: 's1.jsonl' }] });
  assert.deepEqual(paths(got), ['projects/s1.jsonl']);
  assert.equal(guessPath('x/readme.md'), 'x/readme.md');
});
