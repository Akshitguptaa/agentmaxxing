import { GITHUB_URL } from './Social.jsx';

export default function Privacy() {
  return (
    <section id="privacy" className="wrap privacy">
      <div>
        <h2>Your prompts never leave your laptop.</h2>
        <p>
          Agent logs hold prompts, code and sometimes keys, so they are read on your machine and thrown away. What goes up to
          agentmaxxing.in is the numbers on your cards, and only after you&apos;ve seen them and said yes.
        </p>
      </div>
      <dl>
        <div>
          <dt>Uploaded</dt>
          <dd>Counts, hours, tokens, model names, your maxxer type, your GitHub username</dd>
        </div>
        <div>
          <dt>Never uploaded</dt>
          <dd>Prompts, code, file names, folder paths, repo names, keys</dd>
        </div>
        <div>
          <dt>GitHub login</dt>
          <dd>
            Asks for no permissions: it only proves your username. The token stays on your computer;{' '}
            <code>npx agentmaxxing logout</code> deletes it.
          </dd>
        </div>
        <div>
          <dt>Your page</dt>
          <dd>
            agentmaxxing.in/u/you is unlisted. <code>publish</code> adds you to the leaderboard, <code>unpublish</code> deletes it
            all.
          </dd>
        </div>
        <div>
          <dt>No upload at all</dt>
          <dd>Drop your logs folder on this page instead: your browser reads it, and nothing is sent.</dd>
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
