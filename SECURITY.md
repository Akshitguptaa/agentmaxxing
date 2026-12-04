# Security

agentmaxxing reads AI-agent logs, which can hold prompts, source code and secrets. The design goal is that **nothing from those logs ever leaves the user's machine**, except the numbers a user chooses to share.

## Reporting a problem

Please don't open a public issue. Use GitHub's private vulnerability reporting (Security → Report a vulnerability), which the maintainer turns on when the repository goes public. You'll get a reply within a few days.

## What protects users

| Risk | Defence | Checked by |
|------|---------|------------|
| Log text leaking into cards or share links | Parsers emit only counts, dates, model names and fixed labels. Prompt text is matched against fixed patterns and dropped. Tool, project, branch and folder names are never output. | `test/parsers.test.js` plants fake keys, paths and repo names and fails if any appear |
| The website sending data anywhere | Making cards needs no backend. Content Security Policy `connect-src 'self'`, no third-party scripts, fonts or analytics. | CI checks the built headers |
| Injected scripts (XSS) | Inline scripts are allowed only by SHA-256 hash, no `unsafe-inline` or `unsafe-eval`. React escapes all text. Cards are drawn on a canvas. | CI; browser test |
| A malicious share link | The `#s=` payload is decoded into a fresh object: numbers are clamped, strings are stripped and length-limited, and type names must be one of the 13 real types. | `test/parsers.test.js` |
| Publishing more than intended | `share` and `publish` print exactly what becomes public and ask first (`--yes` is needed when not run in a terminal). Only the same cleaned numbers a share link holds are sent; your X handle is dropped. | `test/cli-publish.test.js` plants a key in a log and checks it never reaches the server |
| Stolen GitHub login | The device flow asks for no scopes, so the token can only read your public profile. It is saved in your user config folder with owner-only permissions. The site uses it once per request to ask GitHub who you are, and never stores or logs it. `logout` deletes it. | `test/cli-publish.test.js`, `test/api.test.js` |
| Posting as someone else | Your entry is keyed to your GitHub account ID, taken from GitHub, never from the request. | `test/api.test.js` |
| Abuse of the API | JSON only, 16 KB request limit, one publish per 30 seconds per account, stats must pass sanity checks, and accounts can be blocked. Read endpoints are cached at the edge. | `test/api.test.js` |
| SQL injection | Every D1 query uses bound parameters; the sort column comes from a fixed list. | |
| Clickjacking | `frame-ancestors 'none'` and `X-Frame-Options: DENY` | CI |
| Other websites reading the CLI's local server (DNS rebinding) | The server listens on 127.0.0.1 only, refuses any `Host` header but `127.0.0.1:<port>` or `localhost:<port>`, and sends no CORS headers. | `test/serve.test.js` |
| Path traversal on the local server | Requests are confined to `out/`; dotfiles, encoded `..`, null bytes and bad encodings are refused; GET and HEAD only. | `test/serve.test.js` |
| Huge or corrupt log files | Files over 2 GB (256 MB for whole-file formats) and lines over 32 MB are skipped. Symlinks are not followed. | |
| Compromised dependencies | The published CLI has **zero runtime dependencies**: Next.js and React are build-time only, and the package ships the pre-built site. Versions are pinned exactly, `package-lock.json` is committed, CI runs `npm ci --ignore-scripts` and `npm audit`, and Dependabot proposes updates. | CI |
| Compromised CI | GitHub Actions are pinned to commit SHAs, the workflow has read-only permissions, and uses no secrets. | |

## Limits

- Anything running as you on your own machine can read your agent logs directly; agentmaxxing can't protect against that.
- Share links and published profiles contain your numbers (hours, tokens, type). Anyone with the link can read them.
- Leaderboard stats are self-reported. The checks stop mistakes and lazy cheating, not someone who edits the CLI. Report a fake entry and it can be blocked.
- Parsers for Codex, Gemini CLI, Copilot CLI and Cursor are built from documented formats and haven't been checked against every version.
- Cursor's chat database is opened read-only through Node's built-in SQLite, so no extra code is installed for it. A test checks the file is unchanged after reading.

## Before publishing to npm

- Publish from a clean checkout of `main` with `npm publish --provenance` from CI, so the package is linked to the commit that built it.
- Turn on two-factor authentication for the npm account that owns the package.
