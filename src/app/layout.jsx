import './globals.css';
import { fontVars } from './fonts.js';

const SITE = 'https://agentmaxxing.in';
const title = 'agentmaxxing: your 2026 Wrapped for Claude Code, Codex and Cursor';
const description =
  'Your year with AI coding agents, like Spotify Wrapped: hours, tokens, cost and longest session from Claude Code, Codex, Gemini CLI, Copilot CLI and Cursor. One command, read on your laptop. Prompts and code never leave it.';
const share = 'Your hours, tokens and longest session with Claude Code, Codex, Cursor and more, turned into six cards. Prompts and code never leave your laptop.';

export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: title, template: '%s · agentmaxxing' },
  description,
  applicationName: 'agentmaxxing',
  authors: [{ name: 'Akshit Gupta', url: 'https://x.com/SudoIgis' }],
  creator: 'Akshit Gupta',
  category: 'technology',
  alternates: { canonical: '/' },
  referrer: 'no-referrer',
  icons: { icon: '/favicon.svg' },
  openGraph: {
    title: 'Your 2026, agentmaxxed.',
    description: share,
    url: SITE + '/',
    siteName: 'agentmaxxing',
    locale: 'en_US',
    images: [{ url: '/og.png?v=2', width: 1200, height: 630, alt: 'Your 2026, agentmaxxed. npx agentmaxxing' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    site: '@SudoIgis',
    creator: '@SudoIgis',
    title: 'Your 2026, agentmaxxed.',
    description: share,
    images: ['/og.png?v=2'],
  },
};

// What search engines read about the app (schema.org). Plain data, not a script
// that runs, so the CSP doesn't block it.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': SITE + '/#site',
      name: 'agentmaxxing',
      url: SITE + '/',
      description,
    },
    {
      '@type': 'SoftwareApplication',
      name: 'agentmaxxing',
      url: SITE + '/',
      description,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'macOS, Windows, Linux',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      downloadUrl: 'https://www.npmjs.com/package/agentmaxxing',
      codeRepository: 'https://github.com/Akshitguptaa/agentmaxxing',
      license: 'https://opensource.org/licenses/MIT',
      author: { '@type': 'Person', name: 'Akshit Gupta', url: 'https://x.com/SudoIgis' },
    },
  ],
};

export const viewport = { themeColor: '#0E0E10', colorScheme: 'dark' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={fontVars}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
        {children}
      </body>
    </html>
  );
}
