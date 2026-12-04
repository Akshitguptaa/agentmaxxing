#!/usr/bin/env bash
# Run the real CLI against a throwaway home folder, on Linux or macOS:
# it must start from its shebang, find logs in ~/.claude and the XDG
# folder, refuse to upload without a yes, and upload only numbers with one.
# On Linux with no display it must not try to open a browser.
# Used by CI on Ubuntu, Arch Linux and macOS.
# Written for the bash 3.2 that ships with macOS.
set -euxo pipefail

home="$(mktemp -d)"
trap 'kill "${pid:-0}" 2>/dev/null || true; rm -rf "$home"' EXIT

# One Claude Code log in each place: ~/.claude and the XDG folder.
line() {
  printf '{"type":"user","sessionId":"%s","timestamp":"2026-06-10T11:58:00Z","message":{"role":"user","content":"secret-prompt-text"}}\n' "$1"
  printf '{"type":"assistant","sessionId":"%s","timestamp":"2026-06-10T12:00:00Z","message":{"id":"%s","model":"claude-opus-5-5","content":[{"type":"text","text":"ok"}],"usage":{"input_tokens":5,"output_tokens":9}}}\n' "$1" "$1"
}
mkdir -p "$home/.claude/projects/p" "$home/.config/claude/projects/p"
line home > "$home/.claude/projects/p/a.jsonl"
line xdg > "$home/.config/claude/projects/p/b.jsonl"

# A stand-in for agentmaxxing.in that keeps what it's sent.
node -e '
  const fs = require("fs");
  require("http").createServer((req, res) => {
    let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
      fs.appendFileSync(process.argv[1], req.method + " " + req.url + " " + req.headers.authorization + " " + b + "\n");
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ login: "tester", listed: false, rank: null, url: "https://agentmaxxing.in/u/tester" }));
    });
  }).listen(0, "127.0.0.1", function () { fs.writeFileSync(process.argv[2], String(this.address().port)); });
' "$home/sent.log" "$home/port" &
pid=$!
for _ in $(seq 1 30); do [ -s "$home/port" ] && break; sleep 1; done

# A clean environment, like a fresh login: no display, XDG pointing into the fake home.
run() { env -i PATH="$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" AGENTMAXXING_API="http://127.0.0.1:$(cat "$home/port")" ./bin/agentmaxxing.js "$@"; }

test -x bin/agentmaxxing.js
run --year 2026 --json > "$home/stats.json"
node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (s.files.claude !== 2) { console.error(s.files); process.exit(1); }' "$home/stats.json"

# No terminal and no --yes: it must refuse and send nothing.
# (`! cmd` would be ignored by `set -e`, so check explicitly.)
if run --year 2026 --no-open > "$home/cli.log" 2>&1; then echo "uploaded without a yes" >&2; exit 1; fi
grep -q 'Nothing was sent' "$home/cli.log"
test ! -e "$home/sent.log"

# With a saved login and --yes it uploads numbers only, and prints the site link.
mkdir -p "$home/.config/agentmaxxing"
printf '{"token":"tok-smoke"}\n' > "$home/.config/agentmaxxing/auth.json"
case "$(uname -s)" in
  Darwin) open_flag=--no-open ;; # don't launch a browser on the CI machine
  *) open_flag= ;;
esac
run --year 2026 --yes $open_flag > "$home/cli.log" 2>&1
cat "$home/cli.log"
grep -q 'Your cards: https://agentmaxxing.in/u/tester' "$home/cli.log"
grep -q 'POST /api/entry Bearer tok-smoke' "$home/sent.log"
if grep -q 'secret-prompt-text\|projects/p' "$home/sent.log"; then echo "log text was uploaded" >&2; exit 1; fi
# (set -x traces the stand-in API's address into the log too, so skip that line.)
if grep -v AGENTMAXXING_API "$home/cli.log" | grep -q '127\.0\.0\.1'; then echo "the CLI still mentions a local page" >&2; exit 1; fi
if [ "$(uname -s)" = Linux ]; then grep -q 'No display found' "$home/cli.log"; fi
echo "smoke test passed on $(uname -sm)"
