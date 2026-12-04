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
          <a href="/leaderboard" className="nav-board">
            Leaderboard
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
