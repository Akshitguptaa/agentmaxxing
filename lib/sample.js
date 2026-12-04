// Example stats for the landing page's demo cards. Made up, and drawn with the
// handle "@example" so nobody mistakes them for a real person's numbers.

function heat() {
  let out = '';
  for (let i = 0; i < 365; i++) {
    const weekday = (i + 4) % 7; // 2026 starts on a Thursday
    const ramp = i < 60 ? 0.25 : i < 180 ? 0.6 : 0.9;
    const v = ((i * 37 + weekday * 11) % 13) / 13;
    out += v > ramp ? '0' : v > ramp * 0.66 ? '1' : v > ramp * 0.4 ? '2' : v > ramp * 0.2 ? '3' : '4';
  }
  return out;
}

export const SAMPLE = {
  v: 1,
  year: 2026,
  range: { from: '2026-01-04', to: '2026-12-02' },
  hours: 1284,
  sessions: 1906,
  prompts: 21430,
  toolCalls: 38140,
  tokens: { total: 412_000_000 },
  cost: { usd: 1920, coveredShare: 0.8 },
  activeDays: 287,
  longestStreak: 41,
  busiest: { weekday: 2, hour: 23 },
  longestSession: { hours: 9.5, agent: 'claude', model: 'claude-opus-5-5' },
  agents: [
    { id: 'claude', name: 'Claude Code', share: 0.58, hours: 745 },
    { id: 'codex', name: 'Codex CLI', share: 0.27, hours: 347 },
    { id: 'gemini', name: 'Gemini CLI', share: 0.09, hours: 115 },
    { id: 'copilot', name: 'Copilot CLI', share: 0.06, hours: 77 },
  ],
  models: [],
  phrases: { fixIt: 412, absolutelyRight: 89, sorry: 40, please: 23, thanks: 18 },
  type: { id: 'night', name: 'Nightmaxxer', line: '61% of your sessions started after 10 pm.' },
  heat: heat(),
};
