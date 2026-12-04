// Browser-only: turn a folder dropped on the page into [{ file, path }] for
// the parsers. Plain JS, so it can be tested in Node with fake entries.

import { parserFor } from './parsers.js';

// Folders that never hold agent logs but can hold tens of thousands of files
// (~/.cursor/extensions, a repo's node_modules...). Walking them makes a drop
// look stuck.
const SKIP = new Set(['node_modules', '.git', 'extensions', 'Cache', 'CachedData', 'GPUCache', 'Code Cache', '.venv', '__pycache__']);
const MAX_ENTRIES = 500000;

// Reads everything that was dropped. One unreadable file or folder is
// skipped; it never stops the rest.
export async function collectDropped(dataTransfer, onCount = () => {}) {
  const items = [...(dataTransfer.items || [])];
  const entries = items.map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  // No folder support (or loose files only): use the files as they are.
  if (!entries.length) return withGuessedPaths([...(dataTransfer.files || [])].map((file) => ({ file, path: file.name })));

  const all = [];
  const seen = { n: 0 };
  for (const entry of entries) await walk(entry, '', all, seen, onCount);
  return withGuessedPaths(all);
}

async function walk(entry, prefix, out, seen, onCount) {
  if (++seen.n > MAX_ENTRIES) return;
  if (seen.n % 250 === 0) onCount(seen.n);
  const path = prefix + entry.name;
  try {
    if (entry.isFile) {
      if (!couldBeLog(path)) return;
      out.push({ entry, path });
    } else if (entry.isDirectory) {
      if (SKIP.has(entry.name)) return;
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const child of batch) await walk(child, path + '/', out, seen, onCount);
      }
    }
  } catch {
    /* unreadable: skip it */
  }
}

// Keep files a parser wants, or that could be one once its path is guessed.
const couldBeLog = (path) => !!parserFor(path) || /\.(jsonl|json|txt)$/i.test(path);

// A drop of one project folder, or of loose log files, has lost the part of
// the path that says which agent wrote it (".claude/projects/..."). When
// nothing in the drop matches as it is, guess it back from the file names.
export function guessPath(path) {
  const name = path.split('/').pop();
  if (/^rollout-.*\.jsonl$/i.test(name)) return 'sessions/' + path;
  if (/^session-.*\.json$/i.test(name)) return 'chats/' + path;
  if (/\.jsonl$/i.test(name)) return 'projects/' + path;
  return path;
}

export function withGuessedPaths(list) {
  const known = list.filter((f) => parserFor(f.path));
  const chosen = known.length ? known : list.map((f) => ({ ...f, path: guessPath(f.path) })).filter((f) => parserFor(f.path));
  return Promise.all(
    chosen.map(async (f) => {
      if (f.file) return f;
      try {
        return { file: await new Promise((res, rej) => f.entry.file(res, rej)), path: f.path };
      } catch {
        return null;
      }
    }),
  ).then((all) => all.filter(Boolean));
}
