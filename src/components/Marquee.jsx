const AGENTS = ['Claude Code', 'Codex CLI', 'Gemini CLI', 'Copilot CLI', 'Cursor · soon', 'Cline · soon', 'OpenCode · soon', 'Aider · soon', 'Roo Code · soon', 'Amp · soon'];

// A band of supported agents that scrolls sideways. Pure CSS; it stops for
// people who ask their system for reduced motion.
export default function Marquee() {
  const row = AGENTS.map((a) => (
    <span key={a} className={a.includes('soon') ? 'soon' : ''}>
      {a}
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M9 1l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="currentColor" />
      </svg>
    </span>
  ));
  return (
    <div className="marquee" aria-label={'Works with ' + AGENTS.filter((a) => !a.includes('soon')).join(', ')}>
      <div className="marquee-track" aria-hidden="true">
        <div>{row}</div>
        <div>{row}</div>
      </div>
    </div>
  );
}
