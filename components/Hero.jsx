'use client';

import { useRef, useState } from 'react';
import { parserFor } from '../lib/parsers.js';

export default function Hero({ onFiles, error }) {
  const [copied, setCopied] = useState('Copy');
  const [over, setOver] = useState(false);
  const input = useRef(null);

  async function copyCmd() {
    try {
      await navigator.clipboard.writeText('npx agentmaxxing');
      setCopied('Copied');
    } catch {
      setCopied('Select it');
    }
    setTimeout(() => setCopied('Copy'), 2000);
  }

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
    <section className="wrap hero">
      <p className="pill">
        <span className="dot" />
        2026 edition · runs 100% on your machine
      </p>
      <h1>Your 2026, agentmaxxed.</h1>
      <p className="lede">
        Claude Code, Codex, Gemini CLI and Copilot CLI already keep logs on your laptop. This turns them into cards worth
        posting. Nothing is uploaded.
      </p>

      <div className="ways">
        <div className="way">
          <h2>Run one command</h2>
          <div className="cmd">
            <code>npx agentmaxxing</code>
            <button type="button" className="btn lime" onClick={copyCmd}>
              {copied}
            </button>
          </div>
          <p className="hint">Finds every agent&apos;s logs and opens your cards in your browser.</p>
        </div>

        <div className="way">
          <h2>Or drop a log folder</h2>
          <label
            className={'drop' + (over ? ' over' : '')}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={dropped}
          >
            <input ref={input} type="file" multiple webkitdirectory="" directory="" onChange={picked} />
            <span>
              <b>Choose folder</b> or drop it here
            </span>
            <span className="hint">Your browser reads it. Nothing is sent anywhere.</span>
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <details className="where">
            <summary>Where are my logs?</summary>
            <ul>
              <li>
                <b>Claude Code</b> <code>~/.claude</code>
              </li>
              <li>
                <b>Codex CLI</b> <code>~/.codex</code>
              </li>
              <li>
                <b>Gemini CLI</b> <code>~/.gemini</code>
              </li>
              <li>
                <b>Copilot CLI</b> <code>~/.copilot</code> <i>(experimental)</i>
              </li>
            </ul>
            <p>
              These folders are hidden. On a Mac press <kbd>Cmd</kbd> <kbd>Shift</kbd> <kbd>.</kbd> in the picker to show
              them. On Windows, type <code>%USERPROFILE%\.claude</code> in the picker&apos;s address bar.
            </p>
          </details>
        </div>
      </div>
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
