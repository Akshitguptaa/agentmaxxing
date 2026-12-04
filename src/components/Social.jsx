export const GITHUB_URL = 'https://github.com/Akshitguptaa/agentmaxxing';
export const X_URL = 'https://x.com/SudoIgis';
export const COFFEE_URL = 'https://buymeacoffee.com/sudolyf';

const ext = { target: '_blank', rel: 'noopener noreferrer' };

export function GitHubIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}

export function XIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M18.9 1.2h3.7l-8 9.2 9.4 12.4h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9zm-1.3 19.4h2L6.5 3.3H4.3l13.3 17.3z" />
    </svg>
  );
}

export function CoffeeIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9h13v5a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6V9z" />
      <path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17" />
      <path d="M8 2.5v3M12 2.5v3" />
    </svg>
  );
}

// Icon links for the header.
export function SocialIcons() {
  return (
    <span className="social">
      <a href={GITHUB_URL} {...ext} aria-label="agentmaxxing on GitHub" title="Source on GitHub">
        <GitHubIcon />
      </a>
      <a href={X_URL} {...ext} aria-label="@SudoIgis on X" title="@SudoIgis on X">
        <XIcon />
      </a>
      <a href={COFFEE_URL} {...ext} aria-label="Buy me a coffee" title="Buy me a coffee">
        <CoffeeIcon />
      </a>
    </span>
  );
}

// The "made by" line for the footer.
export function MadeBy() {
  return (
    <span className="made-by">
      Made by{' '}
      <a href={X_URL} {...ext}>
        <XIcon size={13} /> @SudoIgis
      </a>{' '}
      ·{' '}
      <a href={GITHUB_URL} {...ext}>
        <GitHubIcon size={14} /> Source on GitHub
      </a>{' '}
      ·{' '}
      <a href={COFFEE_URL} {...ext}>
        <CoffeeIcon size={14} /> Buy me a coffee
      </a>
    </span>
  );
}
