# agentmaxxing

**Your 2026 with AI coding agents, as six cards worth posting.**

Claude Code, Codex CLI, Gemini CLI and Copilot CLI already keep logs on your laptop. agentmaxxing reads them on your machine and turns them into share cards sized for X: hours, tokens, tool calls, your maxxer type, your confessions ("fix it" ×412), and a heatmap of your year.

Nothing is uploaded. There is no server, no account and no analytics.

```sh
npx agentmaxxing
```

Or open [maxxing.sudolife.in](https://maxxing.sudolife.in) and drop your log folder onto the page. Your browser reads it.

## The six cards

| # | Card | What it shows |
|---|------|---------------|
| 01 | The total | Hours with agents, tokens, tool calls, and the cost at API list prices |
| 02 | Your maxxer type | One of 13 types, picked from your habits |
| 03 | The confessions | "fix it" count, "You're absolutely right" count, please and thanks |
| 04 | The split | Hours by agent, or tokens by model if you use one agent |
| 05 | The heatmap | Every day of the year, longest streak, busiest hour |
| 06 | The marathon / you vs a friend | Your longest session, or a side-by-side when you open a friend's link |

## Supported agents

| Agent | Logs read from | Status |
|-------|----------------|--------|
| Claude Code | `~/.claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) | Checked against real logs |
| Codex CLI | `~/.codex/sessions` (or `$CODEX_HOME/sessions`) | Built from the documented rollout format; needs a check against a fresh install |
| Gemini CLI | `~/.gemini/tmp/*/chats` | Built from the saved-chat format; needs a check against a fresh install |
| Copilot CLI | `~/.copilot/session-state` | Experimental: the format is not confirmed |

Next up: Cursor, Cline / Roo Code, OpenCode, Aider.

## Options

```
npx agentmaxxing [options]

  --only claude,codex    only these agents (claude, codex, gemini, copilot)
  --year 2026|all        which year to count (default: this year)
  --json                 print the stats as JSON and exit (no browser)
  --no-open              start the page but don't open a browser
  --port 4321            port for the local page (default: any free port)
```

## Privacy

Agent logs hold prompts, code and sometimes secrets, so the design keeps them on your machine:

- **Parsing happens locally**: in Node for the CLI, in a Web Worker for folder drops.
- **The stats hold only numbers, dates, model names and fixed labels.** Prompt and reply text is matched against a fixed list of phrases as it is read, then dropped. Folder paths, project names, branch names and tool names are never output.
- **The page makes no network requests after it loads.** Its Content Security Policy blocks them.
- **The CLI's page listens on 127.0.0.1 only.**
- **Share links put the numbers after the `#`.** Browsers never send that part of a URL to a server. A friend's link is treated as untrusted input and rebuilt field by field before it is drawn.
- `test/parsers.test.js` plants fake keys, paths and repo names in sample logs and fails if any of them reach the stats or a share link.

## How the numbers are counted

- **Hours**: minutes with any agent activity. A gap of up to 15 minutes between events counts in full; longer gaps count as one minute. Parallel sessions are not double-counted.
- **Tokens**: input, output, cache reads and cache writes. Claude Code logs the same message on several lines, so usage is counted once per message id.
- **Cost**: Claude models only, at API list prices (`web/lib/prices.js`). If you pay for a subscription you paid less, and the card says so.
- **Prompts**: things you typed. Tool results, slash-command echoes, system reminders and subagent prompts are skipped.

## Development

```sh
npm test                       # parser and privacy tests
node bin/agentmaxxing.js       # run against your own logs
```

No dependencies and no build step: `web/` is a static site, and the CLI imports the same parser and stats files from `web/lib/`.

- `web/lib/parsers.js`: one parser per agent
- `web/lib/stats.js`: counting and the maxxer types
- `web/lib/cards.js`: the six cards, drawn on a 1200×675 canvas
- `web/lib/share.js`: share links and friend comparisons
- `bin/`: the CLI and the folder scanner

## License

MIT. Not affiliated with Anthropic, OpenAI, Google or GitHub.
