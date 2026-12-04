'use client';

import { useState } from 'react';
import Deck from './Deck.jsx';

export default function Hero() {
  const [copied, setCopied] = useState(false);

  async function copyCmd() {
    try {
      await navigator.clipboard.writeText('npx agentmaxxing');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the command is visible to select by hand */
    }
  }

  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <p className="pill">
            <span className="dot" />
            2026 edition · your prompts stay on your machine
          </p>
          <h1>
            Your 2026,
            <br />
            <span className="hl">agentmaxxed.</span>
          </h1>
          <p className="lede">
            Every hour you spent with Claude Code, Codex, Gemini CLI, Copilot CLI and Cursor, turned into six cards worth posting. Read
            from the logs already on your laptop. Prompts and code never leave it: only the numbers on your cards do.
          </p>
          <div className="cta">
            <button type="button" className="cmd" onClick={copyCmd} aria-label="Copy the command npx agentmaxxing">
              <span className="cmd-prompt" aria-hidden="true">
                $
              </span>
              <code>npx agentmaxxing</code>
              <span className="cmd-copy">{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <a className="btn ghost big" href="#drop">
              Drop your logs instead
            </a>
          </div>
          <ul className="trust">
            <li>Prompts and code stay on your laptop</li>
            <li>Log in with GitHub</li>
            <li>No analytics</li>
            <li>macOS · Windows · Linux</li>
            <li>Open source</li>
          </ul>
        </div>
        <Deck />
      </div>
    </section>
  );
}
