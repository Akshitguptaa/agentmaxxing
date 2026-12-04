import { MIN_TILES, POWERED_BY, SPONSOR_CONTACT, SPONSORS } from '../sponsors.js';
import { XIcon } from './Social.jsx';

const ext = { target: '_blank', rel: 'sponsored noopener noreferrer' };
const contact = { target: '_blank', rel: 'noopener noreferrer' };

const Arrow = () => (
  <svg className="sp-arrow" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

function Tile({ s, big }) {
  if (!s) {
    return (
      <a className={'sp-tile open' + (big ? ' big' : '')} href={SPONSOR_CONTACT.url} {...contact}>
        <span className="sp-logo plus" aria-hidden="true">
          +
        </span>
        <span className="sp-text">
          <b>{big ? 'This top slot is open' : 'Your brand here'}</b>
          <span>{big ? 'Seen by everyone who makes their cards.' : 'Reach developers who live in their agents.'}</span>
        </span>
        <Arrow />
      </a>
    );
  }
  return (
    <a className={'sp-tile' + (big ? ' big' : '')} href={s.url} {...ext}>
      <img className="sp-logo" src={s.logo} alt="" width="56" height="56" loading="lazy" />
      <span className="sp-text">
        <b>{s.name}</b>
        <span>{s.tagline}</span>
      </span>
      <Arrow />
    </a>
  );
}

// "Powered by" + "Sponsored by" + how to get a slot.
export default function Sponsors() {
  const tiles = [...SPONSORS, ...Array(Math.max(0, MIN_TILES - SPONSORS.length)).fill(null)];
  return (
    <section className="wrap section sponsors" id="sponsors" aria-label="Sponsors">
      <div className="sp-main">
        <p className="sp-label">Powered by</p>
        <Tile s={POWERED_BY} big />
        <p className="sp-label">Sponsored by</p>
        <div className="sp-grid">
          {tiles.map((s, i) => (
            <Tile key={s ? s.name : 'open-' + i} s={s} />
          ))}
        </div>
      </div>
      <aside className="sp-cta">
        <p className="sp-label">Sponsor slots</p>
        <a className="sp-cta-card" href={SPONSOR_CONTACT.url} {...contact}>
          <span className="sp-cta-icon" aria-hidden="true">
            <XIcon size={30} />
          </span>
          <span className="sp-cta-kicker">Want one of these slots?</span>
          <b>{SPONSOR_CONTACT.label}</b>
          <span className="sp-cta-handle">
            {SPONSOR_CONTACT.handle} <Arrow />
          </span>
          <span className="sp-cta-note">Your logo in front of developers who just counted their hours with AI agents.</span>
        </a>
      </aside>
    </section>
  );
}
