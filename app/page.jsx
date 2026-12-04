'use client';

import { useCallback, useEffect, useState } from 'react';
import { parserFor } from '../lib/parsers.js';
import { fromHash } from '../lib/share.js';
import Hero from '../components/Hero.jsx';
import Results from '../components/Results.jsx';
import Privacy from '../components/Privacy.jsx';
import Logo from '../components/Logo.jsx';

const YEAR = new Date().getFullYear();

export default function Page() {
  const [stats, setStats] = useState(null);
  const [friend, setFriend] = useState(null);
  const [progress, setProgress] = useState(null); // null, or { files, done }
  const [error, setError] = useState('');

  useEffect(() => {
    // A friend's share link: untrusted, cleaned by fromHash() before use.
    setFriend(fromHash(window.location.hash));
    // Stats from the CLI, only when the page is served by `npx agentmaxxing`.
    const h = window.location.hostname;
    if (h === '127.0.0.1' || h === 'localhost') {
      fetch('/stats.json', { cache: 'no-store', credentials: 'omit' })
        .then((r) => (r.ok ? r.json() : null))
        .then((s) => s && setStats(s))
        .catch(() => {});
    }
  }, []);

  const run = useCallback((all) => {
    setError('');
    const files = all.filter((f) => parserFor(f.path));
    if (!files.length) {
      setError('No agent logs found in that folder. Try ~/.claude, ~/.codex, ~/.gemini or ~/.copilot.');
      return;
    }
    setProgress({ files: files.length, done: 0 });
    const worker = new Worker(new URL('../lib/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      if (e.data.progress != null) setProgress({ files: files.length, done: e.data.progress });
      if (e.data.stats) {
        worker.terminate();
        setProgress(null);
        setStats(e.data.stats);
        window.scrollTo({ top: 0 });
      }
    };
    worker.onerror = () => {
      worker.terminate();
      setProgress(null);
      setError('Something went wrong reading those files. Try the command line instead.');
    };
    worker.postMessage({ files, year: YEAR });
  }, []);

  return (
    <>
      <header className="wrap top">
        <a className="logo" href="/">
          <Logo />
          agentmaxxing
        </a>
        <nav>
          <a href="#privacy">Privacy</a>
        </nav>
      </header>

      <main>
        {friend && (
          <section className="wrap friend">
            <p>
              {friend.handle ? '@' + friend.handle : 'A friend'} is a <b>{friend.type.name}</b> with{' '}
              <b>{Math.round(friend.hours).toLocaleString('en-US')}</b> hours. How agentmaxxed are you?
            </p>
          </section>
        )}

        {!stats && !progress && <Hero onFiles={run} error={error} />}

        {progress && (
          <section className="wrap progress" aria-live="polite">
            <p>Reading {progress.files} log files on this device…</p>
            <div className="bar">
              <div style={{ width: Math.round(progress.done * 100) + '%' }} />
            </div>
          </section>
        )}

        {stats && <Results stats={stats} friend={friend} />}

        <Privacy />
      </main>

      <footer className="wrap foot">
        <span>agentmaxxing.in</span>
        <span>Not affiliated with Anthropic, OpenAI, Google or GitHub.</span>
      </footer>
    </>
  );
}
