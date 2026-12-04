'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CARD_COUNT, big } from '../../lib/cards.js';
import { cleanHandle, shareUrl, SITE_URL } from '../../lib/share.js';
import CardCanvas from './CardCanvas.jsx';
import Story from './Story.jsx';

const NAMES = ['The total', 'Your type', 'Confessions', 'The split', 'The heatmap', 'The finale'];
const MAX_ON_X = 4; // X allows four images per post
const DEFAULT_PICK = [0, 1, 2, 4];

const blobOf = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const fileName = (who, i) => `agentmaxxing-${who ? who + '-' : ''}${String(i + 1).padStart(2, '0')}.png`;

// Your own cards (viewer = null, from a folder drop), your own page
// (viewer = { login, rank, url, mine: true }, opened by the CLI), or someone
// else's from a profile link (viewer = { login, rank, url }) or an old-style
// #s= link (viewer = { url }).
export default function Results({ stats, friend, viewer = null, onMakeYours }) {
  const own = !viewer || !!viewer.mine;
  const [handle, setHandle] = useState('');
  const [toast, setToast] = useState('');
  const [story, setStory] = useState(stats.hours > 0);
  const [picked, setPicked] = useState(DEFAULT_PICK);
  const canvases = useRef([]);
  const blobs = useRef(new Map());
  const timer = useRef(0);

  const who = viewer ? viewer.login || stats.handle || '' : cleanHandle(handle);
  // Copy link: your numbers in the link itself when nothing was uploaded.
  const link = viewer ? viewer.url : shareUrl(stats, who);
  // The X post: a short link. A folder drop has no page, so it links the site.
  const postLink = viewer ? viewer.url : SITE_URL;

  const closeStory = useCallback(() => {
    setStory(false);
    window.scrollTo({ top: 0 });
  }, []);

  // Render the picked cards to PNGs ahead of time, so the Post button can
  // hand them over within the click (Safari and share sheets require that).
  useEffect(() => {
    if (story) return;
    let alive = true;
    const id = setTimeout(async () => {
      const next = new Map();
      for (const i of picked) {
        const c = canvases.current[i];
        if (c) next.set(i, await blobOf(c));
      }
      if (alive) blobs.current = next;
    }, 1300); // after the cards finish drawing
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [picked, who, stats, story]);

  function say(msg) {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 7000);
  }

  function toggle(i) {
    setPicked((p) => {
      if (p.includes(i)) return p.filter((x) => x !== i);
      if (p.length >= MAX_ON_X) {
        say(`X allows ${MAX_ON_X} images per post. Untick one first.`);
        return p;
      }
      return [...p, i].sort((a, b) => a - b);
    });
  }

  function saveFile(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function download(i) {
    saveFile(await blobOf(canvases.current[i]), fileName(who, i));
  }

  function postText() {
    const year = stats.year === 'all' ? '' : stats.year + ' ';
    const subject = own ? 'My' : who ? `@${who}'s` : 'Their';
    return `${subject} ${year}agentmaxxed: ${fmt(stats.hours)} hrs with AI agents, ${big(stats.tokens.total)} tokens. ${own ? "I'm" : who ? `@${who} is` : "They're"} a ${stats.type.name}.\n\n${viewer ? (own ? 'My cards:' : 'Their cards:') : 'Make yours:'}`;
  }

  function post() {
    if (!picked.length) return say('Pick at least one card to post.');
    const ready = picked.every((i) => blobs.current.has(i));
    const files = ready ? picked.map((i) => new File([blobs.current.get(i)], fileName(who, i), { type: 'image/png' })) : [];
    const text = postText();

    // Phones: the share sheet attaches the images straight to the X post.
    const phone = window.matchMedia('(pointer: coarse)').matches;
    if (phone && files.length && navigator.canShare && navigator.canShare({ files })) {
      navigator.share({ files, text: `${text} ${postLink}` }).catch(() => {});
      return;
    }

    // Computers: X can't receive images from a link, so save them and open
    // the post ready for you to drag them in.
    const intent = new URL('https://x.com/intent/post');
    intent.searchParams.set('text', text);
    intent.searchParams.set('url', postLink);
    window.open(intent.toString(), '_blank', 'noopener,noreferrer');
    if (files.length) files.forEach((f) => saveFile(f, f.name));
    else picked.forEach((i) => download(i));
    say(`${picked.length} card${picked.length > 1 ? 's' : ''} saved to your Downloads. Drag them into the X post (or click the image icon) before you post.`);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      say(!viewer ? 'Link copied. It holds only your numbers, and opens your cards as a story.' : 'Link copied.');
    } catch {
      say('Could not copy the link.');
    }
  }

  if (!stats.hours) {
    return (
      <section className="wrap results empty">
        <p className="eyebrow">Nothing yet</p>
        <h1>No agent activity found for {String(stats.year)}.</h1>
        <p className="lede">
          Drop a different folder, or try last year with <code>npx agentmaxxing --year {String((Number(stats.year) || new Date().getFullYear()) - 1)}</code>.
        </p>
      </section>
    );
  }

  const range = stats.range ? `${stats.range.from} → ${stats.range.to}` : '';
  const facts = [
    [fmt(stats.hours), 'hours'],
    [big(stats.tokens.total), 'tokens'],
    [fmt(stats.sessions), 'sessions'],
    [fmt(stats.longestStreak), 'day streak'],
  ];

  return (
    <>
      {story && <Story stats={stats} friend={own ? friend : null} handle={who} onDone={closeStory} />}
      <section className="wrap results">
        <div className="results-head">
          <div>
            <p className="eyebrow">
              {own ? `Your ${stats.year === 'all' ? 'all-time' : stats.year}` : `${who ? '@' + who + "'s" : 'Their'} ${stats.year}`}
              {range && ` · ${range}`}
              {viewer && viewer.rank ? ` · #${viewer.rank} on the leaderboard` : ''}
            </p>
            <h1>
              {own ? 'You’re' : who ? `@${who} is` : 'They’re'} a <span className="hl">{stats.type.name}</span>.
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
            ▶ {own ? 'Replay story' : 'Watch the story'}
          </button>
        </div>

        <div className="share-bar">
          {!viewer && (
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
          )}
          <button type="button" className="btn lime big" onClick={post}>
            Post {picked.length} card{picked.length === 1 ? '' : 's'} on X
          </button>
          <button type="button" className="btn big" onClick={copyLink}>
            Copy link
          </button>
          <p className="toast" role="status" aria-live="polite">
            {toast || `Tick up to ${MAX_ON_X} cards to post.`}
          </p>
        </div>

        <div className="cards">
          {Array.from({ length: CARD_COUNT }, (_, i) => {
            const on = picked.includes(i);
            return (
              <figure className={'card' + (on ? ' picked' : '')} key={i}>
                <CardCanvas
                  ref={(el) => (canvases.current[i] = el)}
                  index={i}
                  stats={stats}
                  handle={who}
                  friend={own ? friend : null}
                  label={`Card ${i + 1} of ${CARD_COUNT}: ${NAMES[i]}`}
                />
                <figcaption>
                  <label className="pick">
                    <input type="checkbox" checked={on} onChange={() => toggle(i)} />
                    <span>
                      {String(i + 1).padStart(2, '0')} · {NAMES[i]}
                    </span>
                  </label>
                  <button type="button" className="btn small" onClick={() => download(i)}>
                    Download
                  </button>
                </figcaption>
              </figure>
            );
          })}
        </div>

        {own && viewer ? (
          <div className="next-steps">
            <div>
              <b>{viewer.rank ? `You're #${viewer.rank} on the leaderboard.` : 'Want a spot on the leaderboard?'}</b>
              <p>
                {viewer.rank
                  ? 'Run it again any time to update your numbers. To take your page and entry down:'
                  : 'This page is unlisted: only people with the link see it. To join the board, or take your page down:'}
              </p>
            </div>
            {!viewer.rank && <code>npx agentmaxxing publish</code>}
            <code>npx agentmaxxing unpublish</code>
          </div>
        ) : own ? (
          <div className="next-steps">
            <div>
              <b>Want a short link, or a spot on the leaderboard?</b>
              <p>The link above only works because it carries your numbers. For agentmaxxing.in/u/yourname, log in with GitHub from your terminal:</p>
            </div>
            <code>npx agentmaxxing</code>
            <code>npx agentmaxxing publish</code>
          </div>
        ) : (
          <div className="next-steps">
            <div>
              <b>How agentmaxxed are you?</b>
              <p>Make your own from the logs on your laptop. Prompts and code never leave it.</p>
            </div>
            <code>npx agentmaxxing</code>
            {onMakeYours ? (
              <button type="button" className="btn lime" onClick={onMakeYours}>
                Or drop your logs here
              </button>
            ) : (
              <a className="btn lime" href="/#drop">
                Or drop your logs here
              </a>
            )}
          </div>
        )}
      </section>
    </>
  );
}
