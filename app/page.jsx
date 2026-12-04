'use client';

import { useCallback, useEffect, useState } from 'react';
import { parserFor } from '../lib/parsers.js';
import { fromHash } from '../lib/share.js';
import { SAMPLE } from '../lib/sample.js';
import Hero from '../components/Hero.jsx';
import Marquee from '../components/Marquee.jsx';
import Terminal from '../components/Terminal.jsx';
import DropZone from '../components/DropZone.jsx';
import Types from '../components/Types.jsx';
import Results from '../components/Results.jsx';
import Privacy from '../components/Privacy.jsx';
import CardCanvas from '../components/CardCanvas.jsx';
import Logo from '../components/Logo.jsx';
import { MadeBy, SocialIcons } from '../components/Social.jsx';

const YEAR = new Date().getFullYear();

const CARDS = [
  ['01', 'The total', 'Hours, tokens, sessions and what it would have cost on the API.'],
  ['02', 'Your type', 'One of 13 maxxer types, picked from how you actually work.'],
  ['03', 'Confessions', 'How many times you typed “fix it”, “sorry” and “please”.'],
  ['04', 'The split', 'Which agents and models got your hours.'],
  ['05', 'The heatmap', 'Every day of your year, and your longest streak.'],
  ['06', 'You vs. a friend', 'Open a friend’s link and get a head-to-head card.'],
];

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
    window.scrollTo({ top: 0 });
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

  const landing = !stats && !progress;

  return (
    <>
      <header className="top">
        <div className="wrap top-in">
          <a className="logo" href="/">
            <Logo />
            agentmaxxing
          </a>
          <nav>
            {landing && <a href="#how">How it works</a>}
            {landing && <a href="#types">Types</a>}
            <a href="#privacy">Privacy</a>
            <SocialIcons />
          </nav>
        </div>
      </header>

      <main>
        {friend && (
          <section className="wrap friend">
            <span className="friend-badge">VS</span>
            <p>
              <b>{friend.handle ? '@' + friend.handle : 'A friend'}</b> is a <b className="hl">{friend.type.name}</b> with{' '}
              <b>{Math.round(friend.hours).toLocaleString('en-US')}</b> hours. Make yours and get a head-to-head card.
            </p>
          </section>
        )}

        {progress && <Progress {...progress} />}

        {stats && <Results stats={stats} friend={friend} />}

        {landing && (
          <>
            <Hero />
            <Marquee />

            <section className="wrap section">
              <div className="section-head">
                <p className="eyebrow">What you get</p>
                <h2>Six cards. One year of you and your agents.</h2>
              </div>
              <ol className="strip">
                {CARDS.map(([n, t, d], i) => (
                  <li key={n}>
                    <CardCanvas index={i} stats={SAMPLE} handle="example" label={`Example: ${t}`} />
                    <span className="strip-n">{n}</span>
                    <b>{t}</b>
                    <span>{d}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="wrap section how" id="how">
              <div className="how-copy">
                <p className="eyebrow">How it works</p>
                <h2>One command. Ten seconds.</h2>
                <ol className="steps">
                  <li>
                    <b>Run it.</b> <code>npx agentmaxxing</code> finds the logs your agents already keep in your home folder.
                  </li>
                  <li>
                    <b>It counts.</b> Hours, tokens, tool calls, streaks. Prompts are read once for a few phrases, then thrown away.
                  </li>
                  <li>
                    <b>You post.</b> Your cards open on <code>127.0.0.1</code>. Pick one and share it, or don&apos;t.
                  </li>
                </ol>
              </div>
              <Terminal />
            </section>

            <DropZone onFiles={run} error={error} />
            <Types />
          </>
        )}

        <Privacy />

        {landing && (
          <section className="wrap final">
            <h2>
              How agentmaxxed
              <br />
              <span className="hl">were you?</span>
            </h2>
            <a className="btn lime big" href="#drop">
              Make my cards
            </a>
            <code className="final-cmd">npx agentmaxxing</code>
          </section>
        )}
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <span className="logo small">
            <Logo size={20} />
            agentmaxxing.in
          </span>
          <MadeBy />
          <span>Not affiliated with Anthropic, OpenAI, Google or GitHub.</span>
        </div>
      </footer>
    </>
  );
}

function Progress({ files, done }) {
  const pct = Math.round(done * 100);
  return (
    <section className="wrap progress" aria-live="polite">
      <p className="eyebrow">On this device</p>
      <h1>
        Reading {files.toLocaleString('en-US')} log files<span className="dots" aria-hidden="true" />
      </h1>
      <progress max={100} value={pct} aria-label="Progress" />
      <p className="hint">{pct}% · nothing is uploaded</p>
    </section>
  );
}
