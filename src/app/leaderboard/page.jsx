import Leaderboard from '../../components/Leaderboard.jsx';

const title = 'Leaderboard · agentmaxxing';
const description = 'Who spent the most hours, tokens and API dollars with AI coding agents this year.';

export const metadata = {
  title,
  description,
  alternates: { canonical: '/leaderboard' },
  openGraph: { title, description, url: 'https://agentmaxxing.in/leaderboard', images: [{ url: '/og.png', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
};

export default function Page() {
  return <Leaderboard />;
}
