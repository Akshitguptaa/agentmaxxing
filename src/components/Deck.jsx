'use client';

import { useEffect, useState } from 'react';
import CardCanvas from './CardCanvas.jsx';
import { SAMPLE } from '../../lib/sample.js';

// The hero's fanned stack of example cards. The front card changes every few
// seconds; hovering spreads the stack.
const ORDER = [1, 0, 2, 4];

export default function Deck() {
  const [front, setFront] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setFront((f) => (f + 1) % ORDER.length), 3200);
    return () => clearInterval(id);
  }, [paused]);

  return (
    <div className="deck" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      {ORDER.map((card, i) => {
        const pos = (i - front + ORDER.length) % ORDER.length; // 0 = front
        return (
          <button
            type="button"
            key={card}
            className={`deck-card pos-${pos}`}
            onClick={() => setFront(i)}
            aria-label={`Show example card ${card + 1}`}
            tabIndex={pos === 0 ? -1 : 0}
          >
            <CardCanvas index={card} stats={SAMPLE} handle="example" animate={pos === 0} play={front} label={`Example card ${card + 1}`} />
          </button>
        );
      })}
      <span className="deck-tag">example cards</span>
    </div>
  );
}
