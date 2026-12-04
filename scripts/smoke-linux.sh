#!/usr/bin/env bash
# Run the real CLI on Linux against a throwaway home folder:
# it must start from its shebang, find logs in the XDG folder,
# serve the page with its CSP on 127.0.0.1, and not try to open a
# browser when there is no display.
# Needs `npm run build` first. Used by CI on Ubuntu and Arch Linux.
set -euxo pipefail

home="$(mktemp -d)"
port=4321
trap 'kill "${pid:-0}" 2>/dev/null || true; rm -rf "$home"' EXIT

mkdir -p "$home/.config/claude/projects/p"
printf '%s\n' '{"type":"assistant","sessionId":"s1","timestamp":"2026-06-10T12:00:00Z","message":{"id":"m1","model":"claude-opus-5-5","content":[{"type":"text","text":"ok"}],"usage":{"input_tokens":5,"output_tokens":9}}}' \
  > "$home/.config/claude/projects/p/a.jsonl"

# A clean environment, like a fresh login: no display, XDG pointing into the fake home.
run() { env -i PATH="$PATH" HOME="$home" XDG_CONFIG_HOME="$home/.config" ./bin/agentmaxxing.js "$@"; }

test -x bin/agentmaxxing.js
run --year 2026 --json > "$home/stats.json"
node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (s.files.claude !== 1) { console.error(s.files); process.exit(1); }' "$home/stats.json"

run --year 2026 --port "$port" > "$home/cli.log" 2>&1 &
pid=$!
for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:$port/stats.json" > /dev/null && break; sleep 1; done
curl -fsI "http://127.0.0.1:$port/" | grep -qi 'content-security-policy'
# A different Host name is refused (DNS rebinding guard).
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: evil.example' "http://127.0.0.1:$port/")" = 421
cat "$home/cli.log"
grep -q 'No display found' "$home/cli.log"
echo 'Linux smoke test passed'
