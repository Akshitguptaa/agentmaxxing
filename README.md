# agentmaxxing

**Your 2026 with AI coding agents, as six cards worth posting.**

[![The six agentmaxxing cards: total hours, maxxer type, confessions, agent split, heatmap and longest session](https://raw.githubusercontent.com/Akshitguptaa/agentmaxxing/main/docs/cards.png)](https://agentmaxxing.in)

<sub>Sample cards (@example). Yours come from your own logs.</sub>

Claude Code, Codex CLI, Gemini CLI, Copilot CLI and Cursor already keep logs on your laptop. agentmaxxing reads them on your machine and turns them into share cards sized for X: hours, tokens, tool calls, your maxxer type, your confessions ("fix it" ×412), and a heatmap of your year.

Prompts and code never leave your computer: only the numbers on your cards are uploaded, and you're asked once first. No analytics.

```sh
npx agentmaxxing
```

It reads your logs, logs you in with GitHub, and opens your cards at `agentmaxxing.in/u/<your GitHub username>`. That page is unlisted until you join the leaderboard.

Don't want to upload anything? Open [agentmaxxing.in](https://agentmaxxing.in) and drop your log folder onto the page. Your browser reads it and nothing is sent.

## Commands

```sh
npx agentmaxxing             # your cards at agentmaxxing.in/u/<you> (unlisted)
npx agentmaxxing publish     # the same, plus a spot on agentmaxxing.in/leaderboard
npx agentmaxxing unpublish   # take your page and leaderboard entry down
npx agentmaxxing logout      # forget the GitHub login (and your yes) saved on this computer
```

The first time, you log in with GitHub in your browser (a one-time code, no password typed in the terminal). It asks for no permissions: it only proves your username. Before the first upload, the CLI prints exactly what will be public and asks you to confirm. Your yes is remembered (separately for your page and the leaderboard), so later runs go straight through. `logout` forgets it.

What is sent: the numbers on your cards (hours, tokens, cost, sessions, streaks, the heatmap, phrase counts, agent and model names, your type). Never sent: prompts, code, file names, folder paths, repo names. Your GitHub token is checked with GitHub once per request and never stored by the site.

The leaderboard ranks one calendar year by hours, tokens or API cost. Stats are self-reported, so the site checks they are possible (no more hours than the year has, for example) but can't prove them.

On the cards page, tick up to four cards and press **Post on X**. On a phone the cards are attached to the post; on a computer they are saved and X opens so you can drag them in.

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
| Claude Code | `~/.claude/projects` and `~/.config/claude/projects` (or `$CLAUDE_CONFIG_DIR/projects`) | Checked against real logs |
| Codex CLI | `~/.codex/sessions` (or `$CODEX_HOME/sessions`) | Built from the documented rollout format; needs a check against a fresh install |
| Gemini CLI | `~/.gemini/tmp/*/chats` | Built from the saved-chat format; needs a check against a fresh install |
| Copilot CLI | `~/.copilot/session-state` (or under `$XDG_CONFIG_HOME/.copilot`) | Experimental: the format is not confirmed |
| Cursor | The app's chat database (`state.vscdb` in Cursor's `User/globalStorage` folder) and agent transcripts in `~/.cursor/projects/*/agent-transcripts` | Experimental: built from a published description of the format, not yet checked against a real install. Reading the app's database needs Node 22.13 or newer; on older Node only the transcripts are read |

Cursor's database is opened read-only. Recent Cursor versions often record no token counts, so Cursor's tokens and cost can be low. Transcripts only stamp each prompt with its minute, so Cursor hours from transcripts alone are an estimate. Folder drops on the site read Cursor transcripts but not the app's database.

Next up: Cline / Roo Code, OpenCode, Aider.

## macOS

Works on macOS with Node 20 or newer, on Apple Silicon and Intel.

- **Install Node** with `brew install node`, or the installer from nodejs.org. Then run `npx agentmaxxing` in Terminal.
- **Your cards open in your default browser** (Safari, Chrome, Arc...) via `open`.
- **Hidden folders.** To drop `~/.claude` into the page instead, press `Cmd` `Shift` `.` in the file picker, or `Cmd` `Shift` `G` and type `~/.claude`.
- **Safari.** Post on X copies your card and opens the post in one click, which Safari only allows when both start straight from the click. If Safari still blocks the copy, use Download and attach the image.

CI runs the tests on `macos-latest` and runs the real CLI end to end there with the bash 3.2 macOS ships.

## Linux

Works on any Linux with Node 20 or newer, on x86-64 and ARM. CI runs the tests on Ubuntu (Intel and ARM), Arch Linux, macOS and Windows, and runs the real CLI end to end on Ubuntu, Arch and macOS (`scripts/smoke.sh`).

- **Arch.** `sudo pacman -S nodejs npm`, then `npx agentmaxxing`. Install `xdg-utils` if you want your cards to open by themselves.

- **Log folders.** `$XDG_CONFIG_HOME` (default `~/.config`) is searched as well as the home folder. A `~/.claude` that is a symlink to `~/.config/claude` is read once, not twice.
- **Opening your cards.** The CLI uses `$BROWSER` if you set it, otherwise `xdg-open`.
- **WSL.** Your cards open in your Windows browser. Logs from agents you run inside WSL are read from the WSL home folder. For agents you run on the Windows side, run `npx agentmaxxing` from Windows instead.
- **Servers over SSH.** With no display, the CLI doesn't try to open a browser. It prints the GitHub login code and your cards' link: open them on any device.

## Options

```
npx agentmaxxing [command] [options]

  commands: publish, unpublish, logout (see above)

  --only claude,codex    only these agents (claude, codex, gemini, copilot, cursor)
  --year 2026|all        which year to count (default: this year; all needs --json)
  --json                 print the stats as JSON and exit (uploads nothing, no login)
  --no-open              don't open a browser, just print the link
  -y, --yes              don't ask before uploading
```

## Privacy

Agent logs hold prompts, code and sometimes secrets, so the design keeps them on your machine:

- **Parsing happens locally**: in Node for the CLI, in a Web Worker for folder drops. Only the finished numbers are uploaded, and folder drops upload nothing.
- **The stats hold only numbers, dates, model names and fixed labels.** Prompt and reply text is matched against a fixed list of phrases as it is read, then dropped. Folder paths, project names, branch names and tool names are never output.
- **The page talks to its own site only.** Its Content Security Policy allows requests to agentmaxxing.in and nothing else, used just for the leaderboard and profiles.
- **Share links put the numbers after the `#`.** Browsers never send that part of a URL to a server. A friend's link is treated as untrusted input and rebuilt field by field before it is drawn.
- `test/parsers.test.js` and `test/cursor.test.js` plant fake keys, paths and repo names in sample logs and fail if any of them reach the stats or a share link.

See [SECURITY.md](SECURITY.md) for the full list of defences and how to report a problem.

## How the numbers are counted

- **Hours**: minutes with any agent activity. A gap of up to 15 minutes between events counts in full; longer gaps count as one minute. Parallel sessions are not double-counted.
- **Tokens**: input, output, cache reads and cache writes. Claude Code logs the same message on several lines, so usage is counted once per message id.
- **Cost**: Claude models only, at API list prices (`lib/prices.js`). If you pay for a subscription you paid less, and the card says so.
- **Prompts**: things you typed. Tool results, slash-command echoes, system reminders and subagent prompts are skipped.

## Development

Needs Node 20.9 or newer to build (the published CLI runs on Node 20+).

```sh
npm install
npm test                       # parser, privacy, API and CLI tests
npm run build                  # Next.js static export to out/, then locks it down (scripts/postbuild.mjs)
npm start                      # the CLI, against your own logs
npm run dev                    # Next.js dev server for working on the UI
```

The UI is a Next.js app built as a static export: plain HTML, JS and CSS in `out/`. The only server code is the small Worker in `worker/`. The CLI and the browser share the same plain-JS logic in `lib/`.

- `lib/parsers.js`: one parser per agent
- `lib/stats.js`: counting and the maxxer types
- `lib/cards.js`: the six cards, drawn on a 1200×675 canvas
- `lib/share.js`: share links and friend comparisons
- `lib/publish.js`: what a published profile holds, and the checks it must pass
- `worker/`: the Cloudflare Worker behind `/api/*` and `/u/<name>` (D1 database)
- `lib/worker.js`: runs the parsers in the browser for folder drops
- `src/app/`, `src/components/`: the Next.js website
- `bin/`: the CLI, the folder scanner, and the GitHub login and upload (`github.js`, `remote.js`)
- `scripts/postbuild.mjs`: hashes inline scripts into a strict Content Security Policy and writes `out/_headers`
- `scripts/make-og.py`: draws `public/og.png`, the link preview image

## Hosting

Cloudflare Workers, set up by `wrangler.jsonc`: build with `npm run build`, deploy with `npx wrangler deploy`. Static files are served directly (free, no daily limit). The Worker runs only for `/api/*` and `/u/<name>`, and stores published profiles in a D1 database whose ID goes in `wrangler.jsonc`. The CLI's GitHub login uses an OAuth App with Device Flow turned on; its client ID is in `bin/github.js`.

## License

MIT.
