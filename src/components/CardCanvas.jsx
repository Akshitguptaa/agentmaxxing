'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { drawCard, setCardFonts, tween } from '../../lib/cards.js';
import { body, mono, sans } from '../app/fonts.js';

setCardFonts({ sans: sans.style.fontFamily, body: body.style.fontFamily, mono: mono.style.fontFamily });

let fontsReady = null;
function whenFonts() {
  if (!fontsReady) {
    fontsReady =
      typeof document === 'undefined'
        ? Promise.resolve()
        : Promise.all([
            document.fonts.load(`700 64px ${sans.style.fontFamily}`),
            document.fonts.load(`400 24px ${body.style.fontFamily}`),
            document.fonts.load(`500 24px ${body.style.fontFamily}`),
            document.fonts.load(`500 20px ${mono.style.fontFamily}`),
          ]).catch(() => {});
  }
  return fontsReady;
}

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// One share card. With `animate`, numbers count up each time `play` changes.
const CardCanvas = forwardRef(function CardCanvas({ index, stats, handle, friend, animate = false, play = 0, label, className }, ref) {
  const canvas = useRef(null);
  useImperativeHandle(ref, () => canvas.current);

  useEffect(() => {
    let raf = 0;
    let cancelled = false;
    whenFonts().then(() => {
      if (cancelled || !canvas.current) return;
      const opts = { handle, friend };
      if (!animate || reduceMotion()) {
        drawCard(canvas.current, index, stats, opts);
        return;
      }
      const start = performance.now();
      const frame = (now) => {
        if (cancelled || !canvas.current) return;
        const t = (now - start) / 1100;
        drawCard(canvas.current, index, t >= 1 ? stats : tween(stats, t), opts);
        if (t < 1) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [index, stats, handle, friend, animate, play]);

  return <canvas ref={canvas} width={1200} height={675} className={className} role="img" aria-label={label || `Share card ${index + 1}`} />;
});

export default CardCanvas;
