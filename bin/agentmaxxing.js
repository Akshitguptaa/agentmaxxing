#!/usr/bin/env node
// npx agentmaxxing: read your agent logs on this machine, upload only the
// numbers on your cards (after you say yes once), and open your page on
// agentmaxxing.in. Prompts, code and file names never leave your computer.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { AGENTS } from '../lib/stats.js';
import { browserCommand } from './open.js';
import { scan } from './scan.js';
import { logout, publishOrShare, unpublish } from './remote.js';

const HELP = `agentmaxxing: your year with AI coding agents, as cards worth posting

Usage: npx agentmaxxing [command] [options]

Commands:
  (none)                 read your logs, log in with GitHub, and open your
                         cards at agentmaxxing.in/u/<you> (not on the board)
  publish                the same, plus a spot on the public leaderboard
  unpublish              take your page and leaderboard entry down
  logout                 forget your saved GitHub login

Options:
  --only claude,codex    only these agents (claude, codex, gemini, copilot, cursor)
  --year 2026|all        which year to count (default: this year)
  --json                 print the stats as JSON and exit (uploads nothing)
  --no-open              don't open a browser, just print the link
  -y, --yes              don't ask before uploading
  -h, --help             show this help

Reads logs from ~/.claude (or ~/.config/claude), ~/.codex, ~/.gemini, ~/.copilot,
~/.cursor and the Cursor app's chat database.
Only the numbers on your cards are uploaded, and you're asked once first.
Prompts, code and file names never leave your computer. To see your cards
without uploading anything, drop your logs folder on https://agentmaxxing.in`;

const COMMANDS = ['share', 'publish', 'unpublish', 'logout'];

function args(argv) {
  const o = { year: new Date().getFullYear(), open: true };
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
    } else fail(`unknown option ${a} (try --help)`);
  }
  if (o.year === 'all' && !o.json) fail('--year all only works with --json: your page shows one year');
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
    return await fn();
  } catch (e) {
    // fetch() only says "fetch failed"; the reason is in e.cause.
    const net = e instanceof TypeError && /fetch failed/i.test(e.message);
    const why = e && e.cause && (e.cause.code || e.cause.message);
    fail(net ? `couldn't reach agentmaxxing.in or github.com${why ? ` (${why})` : ''}. Check your connection and run it again: nothing was lost.` : (e && e.message) || String(e));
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

// share is the old name of the default run, kept so old instructions work.
const sent = await run(() => publishOrShare(stats, { ...ctx, listed: opts.command === 'publish' }));
process.exit(sent ? 0 : 1);

function openBrowser(url) {
  const plan = browserCommand(url, process.platform, process.env, isWsl());
  if (!plan) {
    // A Linux box with no screen, usually reached over SSH.
    say(`  No display found. Open ${url} on any device.\n`);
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
