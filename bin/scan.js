// Node-only: find agent log folders on this machine and run the parsers.
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { MAX_LINE_CHARS, MAX_STREAM_BYTES, PARSERS } from '../lib/parsers.js';
import { Tally } from '../lib/stats.js';

// Where each agent keeps its logs. The last folder name is kept in the
// relative path, because the parsers match on it ("projects/", "sessions/"...).
export function roots(env = process.env, home = homedir()) {
  return {
    claude: [join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects')],
    codex: [join(env.CODEX_HOME || join(home, '.codex'), 'sessions')],
    gemini: [join(home, '.gemini', 'tmp')],
    copilot: [join(home, '.copilot', 'session-state')],
  };
}

async function* walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

function nodeFile(abs, rel, size) {
  return {
    path: rel,
    size,
    lines: async function* () {
      for await (const line of createInterface({ input: createReadStream(abs, { encoding: 'utf8' }), crlfDelay: Infinity })) {
        if (line.length <= MAX_LINE_CHARS) yield line;
      }
    },
    text: () => readFile(abs, 'utf8'),
  };
}

export async function scan({ only, year, onProgress } = {}) {
  const tally = new Tally({ year });
  const found = {};
  const r = roots();
  for (const parser of PARSERS) {
    if (only && !only.includes(parser.id)) continue;
    for (const root of r[parser.id] || []) {
      try {
        if (!(await stat(root)).isDirectory()) continue;
      } catch {
        continue;
      }
      const top = root.split(sep).pop();
      for await (const abs of walk(root)) {
        const rel = (top + '/' + relative(root, abs)).split(sep).join('/');
        if (!parser.match(rel)) continue;
        const { size } = await stat(abs);
        if (size > MAX_STREAM_BYTES) {
          tally.skip();
          continue;
        }
        tally.file(parser.id);
        found[parser.id] = (found[parser.id] || 0) + 1;
        try {
          await parser.parse(nodeFile(abs, rel, size), tally);
        } catch {
          tally.skip();
        }
        onProgress?.(parser, found[parser.id]);
      }
    }
  }
  const stats = tally.finish();
  stats.files = found;
  return stats;
}
