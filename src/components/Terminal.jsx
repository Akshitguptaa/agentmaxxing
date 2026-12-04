'use client';

import { useEffect, useState } from 'react';

const LINES = [
  { t: 'cmd', s: 'npx agentmaxxing' },
  { t: 'dim', s: 'agentmaxxing · reading your agent logs on this machine' },
  { t: 'row', s: 'Claude Code     1,402 files' },
  { t: 'row', s: 'Codex CLI         388 files' },
  { t: 'row', s: 'Gemini CLI         97 files' },
  { t: 'hi', s: "1,284 hrs · 1,906 sessions · you're a Nightmaxxer" },
  { t: 'dim', s: 'Uploading the numbers on your cards (never prompts or code)...' },
  { t: 'row', s: 'Done, @you.' },
  { t: 'dim', s: 'Your cards: https://agentmaxxing.in/u/you' },
];

// A pretend terminal that types the command and prints what the CLI prints.
export default function Terminal() {
  const [shown, setShown] = useState(LINES.length);
  const [typed, setTyped] = useState(LINES[0].s.length);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let alive = true;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      while (alive) {
        setShown(1);
        for (let i = 0; i <= LINES[0].s.length && alive; i++) {
          setTyped(i);
          await sleep(70);
        }
        for (let n = 2; n <= LINES.length && alive; n++) {
          await sleep(n === 2 ? 500 : 380);
          setShown(n);
        }
        await sleep(5000);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="term" role="img" aria-label="A terminal running npx agentmaxxing and printing a summary">
      <div className="term-bar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span>~ zsh</span>
      </div>
      <pre aria-hidden="true">
        {LINES.slice(0, shown).map((l, i) => (
          <div key={i} className={'term-' + l.t}>
            {l.t === 'cmd' ? (
              <>
                <b>$</b> {l.s.slice(0, typed)}
                {shown === 1 && <span className="caret" />}
              </>
            ) : (
              '  ' + l.s
            )}
          </div>
        ))}
        {shown === LINES.length && (
          <div>
            <b>$</b> <span className="caret" />
          </div>
        )}
      </pre>
    </div>
  );
}
