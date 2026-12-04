'use client';

import { useCallback, useRef, useState } from 'react';
import { CARD_COUNT, big } from '../lib/cards.js';
import { cleanHandle, shareUrl } from '../lib/share.js';
import CardCanvas from './CardCanvas.jsx';
import Story from './Story.jsx';

const blobOf = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export default function Results({ stats, friend }) {
  const [handle, setHandle] = useState('');
  const [toast, setToast] = useState('');
  const [story, setStory] = useState(stats.hours > 0);
  const canvases = useRef([]);
  const timer = useRef(0);

  const clean = cleanHandle(handle);
  const closeStory = useCallback(() => {
    setStory(false);
    window.scrollTo({ top: 0 });
  }, []);

  function say(msg) {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 5000);
  }

  async function download(i) {
    const url = URL.createObjectURL(await blobOf(canvases.current[i]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `agentmaxxing-${String(i + 1).padStart(2, '0')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyImage(i) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobOf(canvases.current[i]) })]);
      say('Card copied. Paste it into your post.');
      return true;
    } catch {
      say('Your browser blocked copying images. Use Download instead.');
      return false;
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl(stats, clean));
      say('Link copied. It holds only your numbers.');
    } catch {
      say('Could not copy the link.');
    }
  }

  async function post() {
    // Safari only allows a popup and a clipboard write straight from the
    // click, before any await. So start the copy, open X, then wait.
    const copying = copyImage(1);
    const year = stats.year === 'all' ? '' : stats.year + ', ';
    const text = `My ${year}agentmaxxed: ${fmt(stats.hours)} hrs with AI agents, ${big(stats.tokens.total)} tokens. I'm a ${stats.type.name}.\n\nYours:`;
    const intent = new URL('https://x.com/intent/post');
    intent.searchParams.set('text', text);
    intent.searchParams.set('url', shareUrl(stats, clean));
    window.open(intent.toString(), '_blank', 'noopener,noreferrer');
    if (await copying) say('Your type card is copied. Paste it into the post before sending.');
  }

  const found = Object.entries(stats.files || {})
    .map(([id, n]) => `${(stats.agents.find((a) => a.id === id) || {}).name || id} ${fmt(n)} files`)
    .join(' · ');
  const range = stats.range ? `${stats.range.from} → ${stats.range.to}` : 'no activity';

  if (!stats.hours) {
    return (
      <section className="wrap results empty">
        <p className="eyebrow">Nothing yet</p>
        <h1>No agent activity found for {String(stats.year)}.</h1>
        <p className="lede">
          {found || 'No logs'} · {range}. Try <code>npx agentmaxxing --year all</code>, or drop a different folder.
        </p>
      </section>
    );
  }

  const facts = [
    [fmt(stats.hours), 'hours'],
    [big(stats.tokens.total), 'tokens'],
    [fmt(stats.sessions), 'sessions'],
    [fmt(stats.longestStreak), 'day streak'],
  ];

  return (
    <>
      {story && <Story stats={stats} friend={friend} onDone={closeStory} />}
      <section className="wrap results">
        <div className="results-head">
          <div>
            <p className="eyebrow">Your {stats.year === 'all' ? 'all-time' : stats.year} · {range}</p>
            <h1>
              You&apos;re a <span className="hl">{stats.type.name}</span>.
            </h1>
            <ul className="facts">
              {facts.map(([n, l]) => (
                <li key={l}>
                  <b>{n}</b>
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" className="btn ghost" onClick={() => setStory(true)}>
            ▶ Replay story
          </button>
        </div>

        <div className="share-bar">
          <label className="handle">
            <span>@</span>
            <input
              type="text"
              placeholder="yourhandle"
              maxLength={30}
              autoComplete="off"
              aria-label="Your X handle, shown on the cards"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
          </label>
          <button type="button" className="btn lime big" onClick={post}>
            Post on X
          </button>
          <button type="button" className="btn big" onClick={copyLink}>
            Copy share link
          </button>
          <p className="toast" role="status" aria-live="polite">
            {toast}
          </p>
        </div>

        <div className="cards">
          {Array.from({ length: CARD_COUNT }, (_, i) => (
            <figure className="card" key={i}>
              <CardCanvas ref={(el) => (canvases.current[i] = el)} index={i} stats={stats} handle={clean} friend={friend} label={`Share card ${i + 1} of ${CARD_COUNT}`} />
              <figcaption>
                <span>{String(i + 1).padStart(2, '0')}</span>
                <button type="button" className="btn small" onClick={() => copyImage(i)}>
                  Copy
                </button>
                <button type="button" className="btn small" onClick={() => download(i)}>
                  Download
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="hint">Read from {found || 'no logs'}. Nothing was uploaded.</p>
      </section>
    </>
  );
}
