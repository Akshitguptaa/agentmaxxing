import './globals.css';
import { fontVars } from './fonts.js';

const title = 'agentmaxxing: your 2026 with AI agents';
const description =
  'Turn the logs Claude Code, Codex, Gemini CLI, Copilot CLI and Cursor keep on your laptop into cards worth posting. Prompts and code never leave your laptop: only the numbers do.';

export const metadata = {
  metadataBase: new URL('https://agentmaxxing.in'),
  title,
  description,
  referrer: 'no-referrer',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    title: 'Your 2026, agentmaxxed.',
    description,
    url: 'https://agentmaxxing.in/',
    siteName: 'agentmaxxing',
    images: [{ url: '/og.png?v=2', width: 1200, height: 630, alt: 'Your 2026, agentmaxxed. npx agentmaxxing' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Your 2026, agentmaxxed.',
    description,
    images: ['/og.png?v=2'],
  },
};

export const viewport = { themeColor: '#0E0E10', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
