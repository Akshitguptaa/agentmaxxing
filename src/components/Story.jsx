'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import CardCanvas from './CardCanvas.jsx';
import { CARD_COUNT } from '../../lib/cards.js';

const TITLES = ['The total', 'Your maxxer type', 'The confessions', 'The split', 'Your year', 'The finale'];
const DURATION = 5200;

// Full-screen, one card at a time, like a year-in-review story. Tap the right
// side or press → for the next card, the left side or ← to go back.
export default function Story({ stats, friend, handle, onDone }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const timer = useRef(0);
  const box = useRef(null);

  const next = useCallback(() => setI((n) => (n + 1 >= CARD_COUNT ? (onDone(), n) : n + 1)), [onDone]);
  const prev = useCallback(() => setI((n) => Math.max(0, n - 1)), []);

  useEffect(() => {
    box.current?.focus();
    document.body.classList.add('no-scroll');
    return () => document.body.classList.remove('no-scroll');
  }, []);

  useEffect(() => {
    if (paused) return;
    timer.current = setTimeout(next, DURATION);
    return () => clearTimeout(timer.current);
  }, [i, paused, next]);

  function key(e) {
    if (e.key === 'ArrowRight' || e.key === ' ') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') prev();
    else if (e.key === 'Escape') onDone();
  }

  return (
    <div className="story" role="dialog" aria-modal="true" aria-label="Your cards, one at a time" tabIndex={-1} ref={box} onKeyDown={key}>
      <div className="story-bars" aria-hidden="true">
        {Array.from({ length: CARD_COUNT }, (_, n) => (
          <span key={n} className={n < i ? 'done' : n === i ? (paused ? 'now paused' : 'now') : ''}>
            <i key={n === i ? 'run-' + i : 'idle'} />
          </span>
        ))}
      </div>
      <div className="story-top">
        <span className="story-count">
          {String(i + 1).padStart(2, '0')} / {String(CARD_COUNT).padStart(2, '0')} · {TITLES[i]}
        </span>
        <button type="button" className="btn ghost" onClick={onDone}>
          Skip to all cards
        </button>
      </div>
      <div className="story-stage" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <button type="button" className="story-hit left" onClick={prev} aria-label="Previous card" />
        <CardCanvas key={i} index={i} stats={stats} handle={handle} friend={friend} animate className="story-card" label={TITLES[i]} />
        <button type="button" className="story-hit right" onClick={next} aria-label="Next card" />
      </div>
      <p className="story-hint">Tap or press → for the next card · hold to pause</p>
    </div>
  );
}
