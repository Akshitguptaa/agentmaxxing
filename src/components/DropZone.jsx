'use client';

import { useState } from 'react';
import { parserFor } from '../../lib/parsers.js';

export default function DropZone({ onFiles, error }) {
  const [over, setOver] = useState(false);

  function picked(e) {
    onFiles([...e.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name })));
    e.target.value = '';
  }

  async function dropped(e) {
    e.preventDefault();
    setOver(false);
    const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
    const files = [];
    for (const entry of entries) await collect(entry, '', files);
    onFiles(files);
  }

  return (
    <section className="wrap section" id="drop">
      <div className="section-head">
        <p className="eyebrow">No install</p>
        <h2>Or drop your log folder here.</h2>
        <p className="lede">Your browser reads it. Nothing is sent anywhere, not even to us.</p>
      </div>
      <label
        className={'drop' + (over ? ' over' : '')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={dropped}
      >
        <input type="file" multiple webkitdirectory="" directory="" onChange={picked} />
        <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 10v6m-3-3l3-3 3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="drop-title">
          <b>Choose a folder</b> or drag it in
        </span>
        <span className="drop-paths">
          <code>~/.claude</code> <code>~/.config/claude</code> <code>~/.codex</code> <code>~/.gemini</code> <code>~/.copilot</code> <code>~/.cursor</code>
        </span>
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <details className="where">
        <summary>Can&apos;t see those folders?</summary>
        <p>
          They&apos;re hidden. On a Mac press <kbd>Cmd</kbd> <kbd>Shift</kbd> <kbd>.</kbd> in the picker, or <kbd>Cmd</kbd>{' '}
          <kbd>Shift</kbd> <kbd>G</kbd> and type <code>~/.claude</code>. On Linux press <kbd>Ctrl</kbd>{' '}
          <kbd>H</kbd>, or <kbd>Ctrl</kbd> <kbd>L</kbd> and type <code>~/.claude</code> (newer installs may use{' '}
          <code>~/.config/claude</code>). On Windows, type <code>%USERPROFILE%\.claude</code> in the picker&apos;s address bar. Or skip
          the picker and run <code>npx agentmaxxing</code>.
        </p>
      </details>
    </section>
  );
}

// Walk a dropped folder, keeping only files a parser wants.
async function collect(entry, prefix, out) {
  const path = prefix + entry.name;
  if (entry.isFile) {
    if (!parserFor(path)) return;
    out.push({ file: await new Promise((res, rej) => entry.file(res, rej)), path });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const child of batch) await collect(child, path + '/', out);
    }
  }
}
