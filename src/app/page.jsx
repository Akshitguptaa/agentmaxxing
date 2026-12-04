'use client';

import { useCallback, useEffect, useState } from 'react';
import { parserFor } from '../../lib/parsers.js';
import { decode, fromHash } from '../../lib/share.js';
import { LOGIN_RE } from '../../lib/publish.js';
import { SAMPLE } from '../../lib/sample.js';
import Hero from '../components/Hero.jsx';
import Marquee from '../components/Marquee.jsx';
import Terminal from '../components/Terminal.jsx';
import DropZone from '../components/DropZone.jsx';
import Types from '../components/Types.jsx';
import Results from '../components/Results.jsx';
import Sponsors from '../components/Sponsors.jsx';
import Privacy from '../components/Privacy.jsx';
import CardCanvas from '../components/CardCanvas.jsx';
import { Footer, Header } from '../components/Chrome.jsx';

const YEAR = new Date().getFullYear();

const CARDS = [
  ['01', 'The total', 'Hours, tokens, sessions and what it would have cost on the API.'],
  ['02', 'Your type', 'One of 13 maxxer types, picked from how you actually work.'],
  ['03', 'Confessions', 'How many times you typed “fix it”, “sorry” and “please”.'],
  ['04', 'The split', 'Which agents and models got your hours.'],
  ['05', 'The heatmap', 'Every day of your year, and your longest streak.'],
  ['06', 'You vs. a friend', 'Open a friend’s link and get a head-to-head card.'],
];

const profileLogin = () => {
  const m = /^\/u\/([^/]+)\/?$/.exec(window.location.pathname);
  return m && LOGIN_RE.test(m[1]) ? m[1] : m ? '' : null;
};

export default function Page() {
  const [stats, setStats] = useState(null); // your own
  const [friend, setFriend] = useState(null); // from a #s= link
  const [viewing, setViewing] = useState(null); // someone else's: { stats, viewer }
  const [missing, setMissing] = useState(''); // a /u/ profile that isn't there
  const [makeOwn, setMakeOwn] = useState(false); // left their cards to make yours
  const [progress, setProgress] = useState(null); // null, or { files, done }
  const [error, setError] = useState('');

  useEffect(() => {
    // agentmaxxing.in/u/<login>: a published profile.
    const login = profileLogin();
    if (login !== null) {
      if (!login) return setMissing('that name');
      fetch(`/api/u/${login}`, { cache: 'no-store', credentials: 'omit' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const s = d && decode(d.stats);
          if (!s) return setMissing('@' + login);
          // The CLI opens your page with #me; remember it so later visits are yours too.
          const key = 'agentmaxxing:me';
          let mine = false;
          try {
            if (window.location.hash === '#me') localStorage.setItem(key, d.login.toLowerCase());
            mine = localStorage.getItem(key) === d.login.toLowerCase();
          } catch {
            mine = window.location.hash === '#me';
          }
          if (window.location.hash === '#me') history.replaceState(null, '', window.location.pathname);
          if (!mine) setFriend(s);
          document.title = mine ? `Your ${s.year}, agentmaxxed · agentmaxxing` : `${d.login} is a ${s.type.name} · agentmaxxing`;
          setViewing({ stats: s, viewer: { login: d.login, rank: d.rank, url: d.url, mine } });
        })
        .catch(() => setMissing('@' + login));
      return;
    }

    // A #s= link: untrusted, cleaned by fromHash() before use. Re-read when
    // a new link is pasted into a tab that is already open.
    const readHash = () => {
      const f = fromHash(window.location.hash);
      setFriend(f);
      setViewing(f ? { stats: f, viewer: { url: window.location.href } } : null);
      setMakeOwn(false);
      if (f) window.scrollTo({ top: 0 });
    };
    readHash();
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, []);

  const run = useCallback((all) => {
    setError('');
    const files = all.filter((f) => parserFor(f.path));
    if (!files.length) {
      setError('No agent logs found in that folder. Try ~/.claude, ~/.codex, ~/.gemini, ~/.copilot or ~/.cursor.');
      return;
    }
    setProgress({ files: files.length, done: 0 });
    window.scrollTo({ top: 0 });
    const worker = new Worker(new URL('../../lib/worker.js', import.meta.url), { type: 'module' });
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

  const makeYours = useCallback(() => {
    setMakeOwn(true);
    setTimeout(() => document.getElementById('drop')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, []);

  // Your own cards win; then someone else's; then the landing page.
  const theirs = !stats && !progress && !makeOwn && viewing;
  const landing = !stats && !progress && !theirs && !missing;

  return (
    <>
      <Header links={landing ? [['#how', 'How it works'], ['#types', 'Types'], ['#privacy', 'Privacy']] : [['#privacy', 'Privacy']]} />

      <main>
        {friend && (stats || landing) && (
          <section className="wrap friend">
            <span className="friend-badge">VS</span>
            <p>
              <b>{friend.handle ? '@' + friend.handle : 'A friend'}</b> is a <b className="hl">{friend.type.name}</b> with{' '}
              <b>{Math.round(friend.hours).toLocaleString('en-US')}</b> hours.{' '}
              {stats ? 'Your last card is the head-to-head.' : 'Make yours and get a head-to-head card.'}
            </p>
          </section>
        )}

        {progress && <Progress {...progress} />}

        {stats && <Results stats={stats} friend={friend} />}

        {theirs && <Results key={viewing.viewer.url} stats={viewing.stats} viewer={viewing.viewer} onMakeYours={makeYours} />}

        {missing && !stats && (
          <section className="wrap results empty">
            <p className="eyebrow">Not found</p>
            <h1>No cards for {missing} yet.</h1>
            <p className="lede">
              They may have taken them down, or not shared them. Make your own with <code>npx agentmaxxing</code>, or see the{' '}
              <a href="/leaderboard">leaderboard</a>.
            </p>
          </section>
        )}

        {landing && (
          <>
            <Hero />
            <Marquee />
            <Sponsors />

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
                    <b>Run it.</b> <code>npx agentmaxxing</code> finds the logs your agents already keep in your home folder, and counts them right there.
                  </li>
                  <li>
                    <b>Log in with GitHub.</b> Only the numbers on your cards go up. Prompts and code never leave your computer.
                  </li>
                  <li>
                    <b>You post.</b> Your cards open at agentmaxxing.in/u/you. Post them on X, or run{' '}
                    <code>npx agentmaxxing publish</code> for a spot on the leaderboard too.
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

      <Footer />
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
