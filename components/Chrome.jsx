import Logo from './Logo.jsx';
import { MadeBy, SocialIcons } from './Social.jsx';

// The site header and footer, shared by every page.
export function Header({ links = [] }) {
  return (
    <header className="top">
      <div className="wrap top-in">
        <a className="logo" href="/">
          <Logo />
          agentmaxxing
        </a>
        <nav>
          {links.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
          <a href="/leaderboard" className="nav-board" aria-label="Leaderboard">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
              <path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8M9 18h6" />
            </svg>
            <span>Leaderboard</span>
          </a>
          <SocialIcons />
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="wrap foot-in">
        <span className="logo small">
          <Logo size={20} />
          agentmaxxing.in
        </span>
        <MadeBy />
        <span>Not affiliated with Anthropic, OpenAI, Google or GitHub.</span>
      </div>
    </footer>
  );
}
