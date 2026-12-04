'use client';

import { useEffect, useRef, useState } from 'react';
import { collectDropped, withGuessedPaths } from '../../lib/drop.js';

export default function DropZone({ onFiles, error }) {
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(0); // files seen while walking a dropped folder
  const [busy, setBusy] = useState(false);
  const depth = useRef(0); // dragenter/leave fire for every child; count them

  async function picked(e) {
    const list = [...e.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name }));
    e.target.value = '';
    onFiles(await withGuessedPaths(list));
  }

  // A drop anywhere on the page counts: missing the box by a few pixels
  // would otherwise make the browser open the file and leave the page.
  useEffect(() => {
    const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const enter = (e) => {
      if (!has(e)) return;
      e.preventDefault();
      depth.current++;
      setOver(true);
    };
    const overFn = (e) => {
      if (!has(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };
    const leave = (e) => {
      if (!has(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    };
    const drop = async (e) => {
      if (!has(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      setBusy(true);
      setReading(0);
      try {
        onFiles(await collectDropped(e.dataTransfer, (n) => setReading(n)));
      } finally {
        setBusy(false);
      }
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', overFn);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', overFn);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [onFiles]);

  return (
    <section className="wrap section" id="drop">
      <div className="section-head">
        <p className="eyebrow">No install</p>
        <h2>Or drop your log folder here.</h2>
        <p className="lede">Your browser reads it. Nothing is sent anywhere, not even to us.</p>
      </div>
      <label className={'drop' + (over ? ' over' : '')}>
        <input type="file" multiple webkitdirectory="" directory="" onChange={picked} disabled={busy} />
        <svg width="44" height="44" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 10v6m-3-3l3-3 3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="drop-title" aria-live="polite">
          {busy ? (
            <>
              Reading the folder… <b>{reading.toLocaleString('en-US')}</b> files
            </>
          ) : over ? (
            <b>Drop it anywhere</b>
          ) : (
            <>
              <b>Choose a folder</b> or drag it in
            </>
          )}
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
