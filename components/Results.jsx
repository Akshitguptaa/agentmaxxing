'use client';

import { useEffect, useRef, useState } from 'react';
import { CARD_COUNT, big, drawCard } from '../lib/cards.js';
import { cleanHandle, shareUrl } from '../lib/share.js';

const blobOf = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));

export default function Results({ stats, friend }) {
  const [handle, setHandle] = useState('');
  const [toast, setToast] = useState('');
  const canvases = useRef([]);
  const timer = useRef(0);

  const clean = cleanHandle(handle);

  useEffect(() => {
    canvases.current.forEach((c, i) => c && drawCard(c, i, stats, { handle: clean, friend }));
  }, [stats, friend, clean]);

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
      say('Your browser blocked copying images. Use Download PNG instead.');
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
    const copied = await copyImage(1);
    const year = stats.year === 'all' ? '' : stats.year + ', ';
    const text = `My ${year}agentmaxxed: ${Math.round(stats.hours).toLocaleString('en-US')} hrs with AI agents, ${big(stats.tokens.total)} tokens. I'm a ${stats.type.name}.\n\nYours:`;
    const intent = new URL('https://x.com/intent/post');
    intent.searchParams.set('text', text);
    intent.searchParams.set('url', shareUrl(stats, clean));
    window.open(intent.toString(), '_blank', 'noopener,noreferrer');
    if (copied) say('Your type card is copied. Paste it into the post before sending.');
  }

  const found = Object.entries(stats.files || {})
    .map(([id, n]) => `${(stats.agents.find((a) => a.id === id) || {}).name || id}: ${n} files`)
    .join(' · ');
  const range = stats.range ? `${stats.range.from} to ${stats.range.to}` : 'no activity';

  if (!stats.hours) {
    return (
      <section className="wrap results">
        <h1>No agent activity found for {String(stats.year)}</h1>
        <p className="hint">
          {found || 'no logs'} · {range}
        </p>
      </section>
    );
  }

  return (
    <section className="wrap results">
      <div className="results-head">
        <div>
          <h1>You&apos;re a {stats.type.name}.</h1>
          <p className="hint">
            {found || 'no logs'} · {range}
          </p>
        </div>
        <div className="actions">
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
          <button type="button" className="btn lime" onClick={post}>
            Post on X
          </button>
          <button type="button" className="btn" onClick={copyLink}>
            Copy share link
          </button>
        </div>
      </div>
      <p className="toast" role="status" aria-live="polite">
        {toast}
      </p>
      <div className="cards">
        {Array.from({ length: CARD_COUNT }, (_, i) => (
          <figure className="card" key={i}>
            <canvas ref={(el) => (canvases.current[i] = el)} role="img" aria-label={`Share card ${i + 1} of ${CARD_COUNT}`} />
            <div className="row">
              <button type="button" className="btn" onClick={() => download(i)}>
                Download PNG
              </button>
              <button type="button" className="btn" onClick={() => copyImage(i)}>
                Copy image
              </button>
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
