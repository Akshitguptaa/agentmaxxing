#!/usr/bin/env node
// npx agentmaxxing: read local agent logs, show the cards in your browser.
// Everything stays on this machine: the server listens on 127.0.0.1 only.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS } from '../lib/stats.js';
import { browserCommand } from './open.js';
import { scan } from './scan.js';
import { createApp, loadHeaders } from './serve.js';
import { logout, publishOrShare, unpublish } from './remote.js';

const HELP = `agentmaxxing: your year with AI coding agents, as cards worth posting

Usage: npx agentmaxxing [command] [options]

Commands:
  (none)                 read your logs and open your cards in the browser
  share                  get a public link to your cards (log in with GitHub)
  publish                join the public leaderboard, and get the link too
  unpublish              take your link and leaderboard entry down
  logout                 forget your saved GitHub login

Options:
  --only claude,codex    only these agents (claude, codex, gemini, copilot, cursor)
  --year 2026|all        which year to count (default: this year)
  --json                 print the stats as JSON and exit (no browser)
  --no-open              start the page but don't open a browser
  --port 4321            port for the local page (default: any free port)
  -h, --help             show this help

  -y, --yes              don't ask before sharing or publishing

Reads logs from ~/.claude (or ~/.config/claude), ~/.codex, ~/.gemini, ~/.copilot,
~/.cursor and the Cursor app's chat database.
Nothing is uploaded unless you run share or publish, which send only the
numbers on your cards. Prompts, code and file names never leave your computer.`;

const COMMANDS = ['share', 'publish', 'unpublish', 'logout'];

function args(argv) {
  const o = { year: new Date().getFullYear(), open: true, port: 0 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = a.includes('=') ? a.split('=').slice(1).join('=') : argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      return v;
    };
    if (i === 0 && COMMANDS.includes(a)) o.command = a;
    else if (a === '-h' || a === '--help') o.help = true;
    else if (a === '-y' || a === '--yes') o.yes = true;
    else if (a === '--json') o.json = true;
    else if (a === '--no-open') o.open = false;
    else if (a.startsWith('--only')) o.only = val().split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (a.startsWith('--year')) {
      const v = val();
      o.year = v === 'all' ? 'all' : Number(v);
      if (o.year !== 'all' && !(o.year > 2000 && o.year < 3000)) fail('--year must be a year like 2026, or all');
    } else if (a.startsWith('--port')) {
      o.port = Number(val());
      if (!Number.isInteger(o.port) || o.port < 0 || o.port > 65535) fail('--port must be 0-65535');
    }
    else fail(`unknown option ${a} (try --help)`);
  }
  if (o.only) for (const id of o.only) if (!AGENTS[id]) fail(`unknown agent "${id}": use ${Object.keys(AGENTS).join(', ')}`);
  return o;
}

function fail(msg) {
  console.error('agentmaxxing: ' + msg);
  process.exit(1);
}

// Network commands: turn errors into one readable line.
async function run(fn) {
  try {
    await fn();
  } catch (e) {
    const offline = e && (e.cause?.code === 'ENOTFOUND' || e.cause?.code === 'ECONNREFUSED' || e.cause?.code === 'ETIMEDOUT');
    fail(offline ? "couldn't reach agentmaxxing.in or github.com. Check your connection." : (e && e.message) || String(e));
  }
}

if (Number(process.versions.node.split('.')[0]) < 20) {
  fail(`needs Node 20 or newer, and this is Node ${process.versions.node}. Get it from https://nodejs.org`);
}

const opts = args(process.argv.slice(2));
if (opts.help) {
  console.log(HELP);
  process.exit(0);
}

const tty = process.stderr.isTTY && !opts.json;
const say = (s) => !opts.json && console.error(s);
const ctx = { yes: opts.yes, say, fail, openBrowser: (url) => opts.open && openBrowser(url) };

if (opts.command === 'logout') {
  await logout(ctx);
  process.exit(0);
}
if (opts.command === 'unpublish') {
  await run(() => unpublish(ctx));
  process.exit(0);
}

say('\n  agentmaxxing · reading your agent logs on this machine\n');

const notes = [];
const stats = await scan({
  only: opts.only,
  year: opts.year,
  onProgress: (p, n) => tty && process.stderr.write(`\r  ${p.name.padEnd(12)} ${n.toLocaleString('en-US')} ${p.unit || 'files'}`),
  onNote: (s) => notes.push(s),
});
if (tty) process.stderr.write('\r' + ' '.repeat(40) + '\r');

if (opts.json) {
  console.log(JSON.stringify(stats, null, 2));
  process.exit(0);
}

const plural = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
for (const [id, n] of Object.entries(stats.files)) say(`  ${AGENTS[id].padEnd(12)} ${id === 'cursor' ? 'found' : plural(n, 'file')}${id === 'copilot' || id === 'cursor' ? ' (experimental)' : ''}`);
for (const n of notes) say(`  Note: ${n}`);
if (!Object.keys(stats.files).length) {
  say('  No agent logs found in ~/.claude, ~/.config/claude, ~/.codex, ~/.gemini, ~/.copilot, ~/.cursor or the Cursor app.\n');
  process.exit(1);
}
say(`\n  ${Math.round(stats.hours)} hrs · ${stats.sessions} sessions · you're a ${stats.type.name}\n`);

if (opts.command === 'share' || opts.command === 'publish') {
  await run(() => publishOrShare(stats, { ...ctx, listed: opts.command === 'publish' }));
  process.exit(0);
}

// ---- local page --------------------------------------------------------------
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');
if (!existsSync(join(OUT, 'index.html'))) {
  fail('the web page is not built. Run "npm run build" first (published packages include it).');
}
const server = createApp({ root: OUT, stats, headers: await loadHeaders(OUT) });

server.listen(opts.port, '127.0.0.1', () => {
  const { port } = server.address();
  server.setPort(port);
  const url = `http://127.0.0.1:${port}/`;
  say(`  Your cards: ${url}`);
  say('  That link only works on this computer. To share yours:');
  say('    npx agentmaxxing share      a public link to your cards');
  say('    npx agentmaxxing publish    the same, plus the leaderboard');
  say('  Press Ctrl+C to stop.\n');
  if (opts.open) openBrowser(url);
});
server.on('error', (e) => fail(e.code === 'EADDRINUSE' ? `port ${opts.port} is in use` : e.message));

function openBrowser(url) {
  const plan = browserCommand(url, process.platform, process.env, isWsl());
  if (!plan) {
    // A Linux box with no screen, usually reached over SSH.
    const { port } = new URL(url);
    say(`  No display found. From your own computer run:
    ssh -N -L ${port}:127.0.0.1:${port} <this-server>
  then open ${url}
`);
    return;
  }
  const [cmd, argv] = plan;
  try {
    spawn(cmd, argv, { stdio: 'ignore', detached: true })
      .on('error', () => say(`  Couldn't start a browser (${cmd}). Open the link above yourself.`))
      .unref();
  } catch {
    /* the URL is printed above */
  }
}

function isWsl() {
  if (process.platform !== 'linux') return false;
  if (process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP) return true;
  try {
    return /microsoft/i.test(readFileSync('/proc/version', 'utf8'));
  } catch {
    return false;
  }
}
