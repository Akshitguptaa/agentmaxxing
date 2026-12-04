// Runs the parsers on files from a folder the user picked or dropped.
// The files never leave this worker: only the finished stats are posted back.
import { MAX_LINE_CHARS, MAX_STREAM_BYTES, parserFor } from './parsers.js';
import { Tally } from './stats.js';

self.onmessage = async (e) => {
  const { files, year } = e.data;
  const tally = new Tally({ year });
  const found = {};
  let done = 0;
  for (const { file, path } of files) {
    done++;
    const parser = parserFor(path);
    if (!parser || file.size > MAX_STREAM_BYTES) continue;
    tally.file(parser.id);
    found[parser.id] = (found[parser.id] || 0) + 1;
    try {
      await parser.parse({ path, size: file.size, mtime: file.lastModified, text: () => file.text(), lines: () => lines(file) }, tally);
    } catch {
      tally.skip();
    }
    if (done % 5 === 0) self.postMessage({ progress: done / files.length });
  }
  const stats = tally.finish();
  stats.files = found;
  self.postMessage({ stats });
};

async function* lines(file) {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  let dropping = false; // inside a line that was too long
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      if (!dropping && i <= MAX_LINE_CHARS) yield buf.slice(0, i).replace(/\r$/, '');
      dropping = false;
      buf = buf.slice(i + 1);
    }
    // a line with no end in sight: drop it rather than grow forever
    if (buf.length > MAX_LINE_CHARS) {
      buf = '';
      dropping = true;
    }
  }
  if (buf && !dropping) yield buf;
}
