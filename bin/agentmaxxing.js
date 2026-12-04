#!/usr/bin/env node
// npx agentmaxxing: read local agent logs, show the cards in your browser.
// Everything stays on this machine: the server listens on 127.0.0.1 only.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS } from '../web/lib/stats.js';
import { scan } from './scan.js';

const HELP = `agentmaxxing: your year with AI coding agents, as cards worth posting

Usage: npx agentmaxxing [options]

  --only claude,codex    only these agents (claude, codex, gemini, copilot)
  --year 2026|all        which year to count (default: this year)
  --json                 print the stats as JSON and exit (no browser)
  --no-open              start the page but don't open a browser
  --port 4321            port for the local page (default: any free port)
  -h, --help             show this help

Reads logs from ~/.claude, ~/.codex, ~/.gemini and ~/.copilot.
Nothing is uploaded. The stats hold only counts and model names.`;

function args(argv) {
  const o = { year: new Date().getFullYear(), open: true, port: 0 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => {
      const v = a.includes('=') ? a.split('=').slice(1).join('=') : argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      return v;
    };
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--json') o.json = true;
    else if (a === '--no-open') o.open = false;
    else if (a.startsWith('--only')) o.only = val().split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (a.startsWith('--year')) {
      const v = val();
      o.year = v === 'all' ? 'all' : Number(v);
      if (o.year !== 'all' && !(o.year > 2000 && o.year < 3000)) fail('--year must be a year like 2026, or all');
    } else if (a.startsWith('--port')) o.port = Number(val());
    else fail(`unknown option ${a} (try --help)`);
  }
  if (o.only) for (const id of o.only) if (!AGENTS[id]) fail(`unknown agent "${id}": use ${Object.keys(AGENTS).join(', ')}`);
  return o;
}

function fail(msg) {
  console.error('agentmaxxing: ' + msg);
  process.exit(1);
}

const opts = args(process.argv.slice(2));
if (opts.help) {
  console.log(HELP);
  process.exit(0);
}

const tty = process.stderr.isTTY && !opts.json;
const say = (s) => !opts.json && console.error(s);
say('\n  agentmaxxing · reading your agent logs on this machine\n');

const stats = await scan({
  only: opts.only,
  year: opts.year,
  onProgress: (p, n) => tty && process.stderr.write(`\r  ${p.name.padEnd(12)} ${n} files`),
});
if (tty) process.stderr.write('\r' + ' '.repeat(40) + '\r');

if (opts.json) {
  console.log(JSON.stringify(stats, null, 2));
  process.exit(0);
}

for (const [id, n] of Object.entries(stats.files)) say(`  ${AGENTS[id].padEnd(12)} ${n} files${id === 'copilot' ? ' (experimental)' : ''}`);
if (!Object.keys(stats.files).length) {
  say('  No agent logs found in ~/.claude, ~/.codex, ~/.gemini or ~/.copilot.\n');
  process.exit(1);
}
say(`\n  ${Math.round(stats.hours)} hrs · ${stats.sessions} sessions · you're a ${stats.type.name}\n`);

// ---- local page --------------------------------------------------------------
const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const body = JSON.stringify(stats);

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/stats.json') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(body);
  }
  const file = normalize(join(WEB, path === '/' ? 'index.html' : path));
  if (!file.startsWith(WEB + sep)) {
    res.writeHead(403);
    return res.end();
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

server.listen(opts.port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  say(`  Your cards: ${url}`);
  say('  Press Ctrl+C to stop.\n');
  if (opts.open) openBrowser(url);
});

function openBrowser(url) {
  const [cmd, argv] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    spawn(cmd, argv, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  } catch {
    /* the URL is printed above */
  }
}
