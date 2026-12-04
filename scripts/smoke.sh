#!/usr/bin/env bash
# Run the real CLI against a throwaway home folder, on Linux or macOS:
# it must start from its shebang, find logs in ~/.claude and the XDG
# folder, and serve the page with its headers on 127.0.0.1 only.
# On Linux with no display it must not try to open a browser.
# Needs `npm run build` first. Used by CI on Ubuntu, Arch Linux and macOS.
# Written for the bash 3.2 that ships with macOS.
set -euxo pipefail

home="$(mktemp -d)"
port=4321
trap 'kill "${pid:-0}" 2>/dev/null || true; rm -rf "$home"' EXIT

# One Claude Code log in each place: ~/.claude and the XDG folder.
line() {
  printf '{"type":"assistant","sessionId":"%s","timestamp":"2026-06-10T12:00:00Z","message":{"id":"%s","model":"claude-opus-5-5","content":[{"type":"text","text":"ok"}],"usage":{"input_tokens":5,"output_tokens":9}}}\n' "$1" "$1"
}
mkdir -p "$home/.claude/projects/p" "$home/.config/claude/projects/p"
line home > "$home/.claude/projects/p/a.jsonl"
line xdg > "$home/.config/claude/projects/p/b.jsonl"

# A clean environment, like a fresh login: no display, XDG pointing into the fake home.
run() { env -i PATH="$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" ./bin/agentmaxxing.js "$@"; }

test -x bin/agentmaxxing.js
run --year 2026 --json > "$home/stats.json"
node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (s.files.claude !== 2) { console.error(s.files); process.exit(1); }' "$home/stats.json"

case "$(uname -s)" in
  Darwin) open_flag=--no-open ;; # don't launch a browser on the CI machine
  *) open_flag= ;;
esac
run --year 2026 --port "$port" $open_flag > "$home/cli.log" 2>&1 &
pid=$!
for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:$port/stats.json" > /dev/null && break; sleep 1; done
curl -fsI "http://127.0.0.1:$port/" | grep -qi 'content-security-policy'
# Not reachable on other interfaces, and other Host names are refused.
ip="$(node -e 'for (const a of Object.values(require("os").networkInterfaces()).flat()) if (a.family === "IPv4" && !a.internal) { console.log(a.address); break }')"
# (`! cmd` would be ignored by `set -e`, so fail explicitly.)
if [ -n "$ip" ] && curl -fs --max-time 3 "http://$ip:$port/" > /dev/null; then
  echo "the page is reachable on $ip: it must listen on 127.0.0.1 only" >&2
  exit 1
fi
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: evil.example' "http://127.0.0.1:$port/")" = 421
cat "$home/cli.log"
grep -q 'Your cards: http://127.0.0.1:' "$home/cli.log"
if [ "$(uname -s)" = Linux ]; then grep -q 'No display found' "$home/cli.log"; fi
echo "smoke test passed on $(uname -sm)"
