import Leaderboard from '../../components/Leaderboard.jsx';

const title = 'AI coding agent leaderboard 2026';
const description =
  'Who spent the most hours, tokens and API dollars with Claude Code, Codex, Cursor and other AI coding agents in 2026. Add yourself with npx agentmaxxing publish.';
const image = { url: '/og.png?v=2', width: 1200, height: 630, alt: 'agentmaxxing leaderboard' };

export const metadata = {
  title,
  description,
  alternates: { canonical: '/leaderboard' },
  openGraph: { title, description, url: 'https://agentmaxxing.in/leaderboard', siteName: 'agentmaxxing', type: 'website', images: [image] },
  twitter: { card: 'summary_large_image', site: '@SudoIgis', title, description, images: [image.url] },
};

export default function Page() {
  return <Leaderboard />;
}
