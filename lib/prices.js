// API list prices in USD per million tokens, used only for the "≈ cost at API
// prices" stat. Subscription users paid less, and the cards say so.
//
// Claude input/output prices and the cache-read prices given for Opus 5.5,
// Sonnet 5.5 and Fable 5.2 come from Anthropic's model table (cached
// 2026-11-03). Other cache prices use the usual multipliers: reads 0.1x input,
// 5-minute writes 1.25x input, 1-hour writes 2x input. Check these against
// https://platform.claude.com/docs/en/about-claude/pricing before launch.
//
// Models not listed here (OpenAI, Google, ...) are left out of the cost total;
// the stats report what share of tokens the estimate covers.

const CLAUDE = [
  // [model id prefix, input, output, cacheRead?]
  ['claude-fable-5-2', 8, 40, 0.2],
  ['claude-mythos-5-2', 8, 40, 0.2],
  ['claude-fable-5-1', 10, 50],
  ['claude-mythos-5-1', 10, 50],
  ['claude-fable-5', 10, 50],
  ['claude-opus-5-5', 4, 20, 0.2],
  ['claude-opus-5', 5, 25],
  ['claude-opus-4-8', 5, 25],
  ['claude-opus-4-7', 5, 25],
  ['claude-opus-4-6', 5, 25],
  ['claude-sonnet-5-5', 2, 10, 0.1],
  ['claude-sonnet-5', 2, 10],
  ['claude-sonnet-4-6', 3, 15],
  ['claude-haiku-5-5', 0.1, 0.5],
  ['claude-haiku-4-5', 1, 5],
];

export function priceFor(model) {
  if (!model) return null;
  // longest matching prefix wins, so claude-opus-5-5 beats claude-opus-5
  let best = null;
  for (const row of CLAUDE) {
    if (model.startsWith(row[0]) && (!best || row[0].length > best[0].length)) best = row;
  }
  if (!best) return null;
  const [, input, output, cacheRead] = best;
  return {
    input,
    output,
    cacheRead: cacheRead ?? input * 0.1,
    cacheWrite5m: input * 1.25,
    cacheWrite1h: input * 2,
  };
}

export function costOf(model, t) {
  const p = priceFor(model);
  if (!p) return null;
  return (
    (t.input * p.input +
      t.output * p.output +
      t.cacheRead * p.cacheRead +
      t.cacheWrite5m * p.cacheWrite5m +
      t.cacheWrite1h * p.cacheWrite1h) /
    1e6
  );
}
