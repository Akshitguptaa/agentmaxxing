import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { browserCommand } from '../bin/open.js';
import { roots, scan } from '../bin/scan.js';

const URL = 'http://127.0.0.1:4321/';

const claudeLine = (id, min) =>
  JSON.stringify({
    type: 'assistant',
    sessionId: 's-' + id,
    timestamp: new Date(Date.UTC(2026, 5, 10, 12, min)).toISOString(),
    message: { id: 'm-' + id, model: 'claude-opus-5-5', content: [{ type: 'text', text: 'ok' }], usage: { input_tokens: 10, output_tokens: 20 } },
  });

async function fakeHome() {
  const home = await mkdtemp(join(tmpdir(), 'agentmaxxing-home-'));
  return { home, done: () => rm(home, { recursive: true, force: true }) };
}

async function claudeLog(dir, id) {
  await mkdir(join(dir, 'projects', 'proj'), { recursive: true });
  await writeFile(join(dir, 'projects', 'proj', id + '.jsonl'), claudeLine(id, 0) + '\n' + claudeLine(id + 'b', 20) + '\n');
}

test('roots include the XDG config folder used on Linux', () => {
  const home = '/home/me';
  const r = roots({}, home);
  assert.ok(r.claude.includes(join(home, '.claude', 'projects')));
  assert.ok(r.claude.includes(join(home, '.config', 'claude', 'projects')));
  assert.ok(r.copilot.includes(join(home, '.config', '.copilot', 'session-state')));

  const custom = roots({ XDG_CONFIG_HOME: '/xdg' }, home);
  assert.ok(custom.claude.includes(join('/xdg', 'claude', 'projects')));
  // A relative XDG_CONFIG_HOME is invalid per the spec and ignored.
  assert.ok(roots({ XDG_CONFIG_HOME: 'rel' }, home).claude.includes(join(home, '.config', 'claude', 'projects')));
  // CLAUDE_CONFIG_DIR wins outright.
  assert.deepEqual(roots({ CLAUDE_CONFIG_DIR: '/c' }, home).claude, [join('/c', 'projects')]);
});

test('logs under ~/.config/claude are found', async () => {
  const { home, done } = await fakeHome();
  try {
    await claudeLog(join(home, '.config', 'claude'), 'xdg');
    const stats = await scan({ year: 2026, env: {}, home });
    assert.equal(stats.files.claude, 1);
    assert.equal(stats.sessions, 2);
  } finally {
    await done();
  }
});

test('logs in both ~/.claude and ~/.config/claude are both counted', async () => {
  const { home, done } = await fakeHome();
  try {
    await claudeLog(join(home, '.claude'), 'old');
    await claudeLog(join(home, '.config', 'claude'), 'new');
    const stats = await scan({ year: 2026, env: {}, home });
    assert.equal(stats.files.claude, 2);
  } finally {
    await done();
  }
});

test('a ~/.claude symlink to ~/.config/claude is read once', async (t) => {
  const { home, done } = await fakeHome();
  try {
    const real = join(home, '.config', 'claude');
    await claudeLog(real, 'only');
    try {
      await symlink(real, join(home, '.claude'), 'dir');
    } catch {
      t.skip('this system does not allow symlinks for this user');
      return;
    }
    const stats = await scan({ year: 2026, env: {}, home });
    assert.equal(stats.files.claude, 1);
    assert.equal(stats.sessions, 2);
  } finally {
    await done();
  }
});

test('browser opening on each platform', () => {
  assert.deepEqual(browserCommand(URL, 'darwin'), ['open', [URL]]);
  assert.deepEqual(browserCommand(URL, 'win32'), ['cmd', ['/c', 'start', '', URL]]);
  // Linux desktop
  assert.deepEqual(browserCommand(URL, 'linux', { DISPLAY: ':0' }), ['xdg-open', [URL]]);
  assert.deepEqual(browserCommand(URL, 'linux', { WAYLAND_DISPLAY: 'wayland-0' }), ['xdg-open', [URL]]);
  // $BROWSER wins, first entry of a ':' list
  assert.deepEqual(browserCommand(URL, 'linux', { BROWSER: 'firefox:chromium', DISPLAY: ':0' }), ['firefox', [URL]]);
  // WSL opens the Windows browser, even with no display
  assert.deepEqual(browserCommand(URL, 'linux', {}, true), ['cmd.exe', ['/c', 'start', '', URL]]);
  // Headless server: nothing to open; the CLI prints an SSH tunnel hint
  assert.equal(browserCommand(URL, 'linux', {}), null);
});
