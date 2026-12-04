// Which command opens `url` in the user's browser.
// Returns [command, args], or null when there is no screen to open it on.
// `url` is always an https://agentmaxxing.in or github.com link the CLI built.
export function browserCommand(url, platform, env = {}, wsl = false) {
  if (platform === 'win32') return ['cmd', ['/c', 'start', '', url]];
  if (platform === 'darwin') return ['open', [url]];

  // Linux and the BSDs. $BROWSER may list several commands joined by ':'.
  const preferred = (env.BROWSER || '').split(':').map((s) => s.trim()).filter(Boolean)[0];
  if (preferred) return [preferred, [url]];
  // WSL: hand the link to the Windows browser.
  if (wsl) return ['cmd.exe', ['/c', 'start', '', url]];
  // No X11 or Wayland session: a server, usually reached over SSH.
  if (!env.DISPLAY && !env.WAYLAND_DISPLAY) return null;
  return ['xdg-open', [url]];
}
