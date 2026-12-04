import { GITHUB_URL } from './Social.jsx';

export default function Privacy() {
  return (
    <section id="privacy" className="wrap privacy">
      <div>
        <h2>Nothing leaves your device.</h2>
        <p>
          Agent logs hold prompts, code and sometimes keys, so they are read on your machine and thrown away. Making your
          cards needs no network: turn off your Wi-Fi and it still works. Only you can choose to share the numbers.
        </p>
      </div>
      <dl>
        <div>
          <dt>On the cards</dt>
          <dd>Counts, hours, model names, your maxxer type</dd>
        </div>
        <div>
          <dt>Never on the cards</dt>
          <dd>Prompts, code, file names, folder paths, repo names, keys</dd>
        </div>
        <div>
          <dt>Share link</dt>
          <dd>Only the numbers, after the # in the URL, which browsers never send to a server</dd>
        </div>
        <div>
          <dt>Leaderboard (optional)</dt>
          <dd>
            <code>npx agentmaxxing publish</code> sends the numbers on your cards and shows your GitHub username. Your GitHub
            login is checked once and never stored. <code>unpublish</code> deletes it all.
          </dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>
            MIT licensed.{' '}
            <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
              Read the parsers
            </a>{' '}
            before you trust them.
          </dd>
        </div>
      </dl>
    </section>
  );
}
