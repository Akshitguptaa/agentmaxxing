'use client';

import { useEffect, useState } from 'react';
import { big } from '../../lib/cards.js';
import { BOARDS } from '../../lib/publish.js';
import { Footer, Header } from './Chrome.jsx';

const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: Math.max(1, THIS_YEAR - 2025 + 1) }, (_, i) => THIS_YEAR - i);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const SHOW = {
  hours: (r) => `${fmt(r.hours)} hrs`,
  tokens: (r) => big(r.tokens),
  cost: (r) => `$${fmt(r.cost)}`,
};

export default function Leaderboard() {
  const [by, setBy] = useState('hours');
  const [year, setYear] = useState(THIS_YEAR);
  const [state, setState] = useState({ status: 'loading', rows: [] });

  // Keep the tab in the URL, so /leaderboard?by=tokens can be shared.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (BOARDS[q.get('by')]) setBy(q.get('by'));
    const y = Number(q.get('year'));
    if (YEARS.includes(y)) setYear(y);
  }, []);

  useEffect(() => {
    const q = new URLSearchParams({ by, year: String(year) });
    window.history.replaceState(null, '', `/leaderboard?${q}`);
    let alive = true;
    setState((s) => ({ ...s, status: 'loading' }));
    fetch(`/api/leaderboard?${q}`, { cache: 'no-store', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => alive && setState({ status: 'ok', rows: Array.isArray(d.rows) ? d.rows : [] }))
      .catch(() => alive && setState({ status: 'error', rows: [] }));
    return () => {
      alive = false;
    };
  }, [by, year]);

  const { status, rows } = state;

  return (
    <>
      <Header links={[['/', 'Make your cards']]} />
      <main className="wrap board">
        <div className="board-head">
          <div>
            <p className="eyebrow">Leaderboard · {year}</p>
            <h1>
              The most <span className="hl">agentmaxxed</span>.
            </h1>
            <p className="lede">
              Hours, tokens and API cost, as counted from each person&apos;s own logs and published with{' '}
              <code>npx agentmaxxing publish</code>. Self-reported, so take the top spots with a grain of salt.
            </p>
          </div>
          <div className="board-controls">
            <div className="tabs" role="tablist" aria-label="Rank by">
              {Object.entries(BOARDS).map(([id, b]) => (
                <button key={id} type="button" role="tab" aria-selected={by === id} className={by === id ? 'on' : ''} onClick={() => setBy(id)}>
                  {b.label}
                </button>
              ))}
            </div>
            {YEARS.length > 1 && (
              <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {status === 'error' && (
          <p className="board-note">
            The leaderboard couldn&apos;t load. {typeof window !== 'undefined' && window.location.hostname === '127.0.0.1' ? 'It only runs on agentmaxxing.in.' : 'Try again in a minute.'}
          </p>
        )}
        {status === 'ok' && !rows.length && (
          <p className="board-note">
            Nobody has published for {year} yet. Be first: <code>npx agentmaxxing publish</code>
          </p>
        )}

        {rows.length > 0 && (
          <ol className={'board-list' + (status === 'loading' ? ' dim' : '')}>
            {rows.map((r) => (
              <li key={r.login}>
                <a href={`/u/${encodeURIComponent(r.login)}`}>
                  <span className="board-rank">{r.rank}</span>
                  <span className="board-who">
                    <b>@{r.login}</b>
                    <span>{r.type}</span>
                  </span>
                  <span className="board-other">
                    {Object.keys(BOARDS)
                      .filter((id) => id !== by)
                      .map((id) => SHOW[id](r))
                      .join(' · ')}
                  </span>
                  <span className="board-value">{SHOW[by](r)}</span>
                </a>
              </li>
            ))}
          </ol>
        )}

        <div className="next-steps">
          <div>
            <b>Get on the board</b>
            <p>
              Logs in with GitHub only to show your username. Sends the numbers on your cards, never prompts, code or file
              names. <code>npx agentmaxxing unpublish</code> takes you off.
            </p>
          </div>
          <code>npx agentmaxxing publish</code>
        </div>
      </main>
      <Footer />
    </>
  );
}
