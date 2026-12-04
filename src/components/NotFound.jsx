'use client';

import { useEffect, useState } from 'react';
import { Footer, Header } from './Chrome.jsx';

// The 404 page. Every missing path lands here (Cloudflare serves out/404.html),
// so the path is only known in the browser.
export default function NotFound() {
  const [path, setPath] = useState('');
  useEffect(() => setPath(decodeURIComponent(window.location.pathname).slice(0, 60)), []);

  return (
    <>
      <Header links={[['/', 'Make your cards']]} />
      <main className="wrap nf">
        <div className="nf-copy">
          <p className="eyebrow">Error 404</p>
          <h1>
            You&apos;re absolutely right.
            <br />
            <span className="hl">This page doesn&apos;t exist.</span>
          </h1>
          <p className="lede">
            The agent looked everywhere, ran 412 tool calls and still came back empty. The link is probably mistyped, or the page
            moved.
          </p>
          <div className="nf-actions">
            <a className="btn lime big" href="/">
              Make your cards
            </a>
            <a className="btn ghost big" href="/leaderboard">
              See the leaderboard
            </a>
          </div>
        </div>
        <div className="term nf-term" aria-hidden="true">
          <div className="term-bar">
            <i />
            <i />
            <i />
            <span>~/agentmaxxing</span>
          </div>
          <pre>
            <b>$</b> open agentmaxxing.in{path || '/…'}
            {'\n'}
            <span className="nf-err">✗ 404: nothing here</span>
            {'\n\n'}
            <b>&gt;</b> fix it
            {'\n'}
            <span className="nf-dim">You&apos;re absolutely right. Try one of the links instead.</span>
            {'\n\n'}
            <b>$</b> npx agentmaxxing
            <span className="nf-caret" />
          </pre>
        </div>
      </main>
      <Footer />
    </>
  );
}
