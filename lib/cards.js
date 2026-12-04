// Draws the six share cards onto a 1200x675 canvas (the size X shows in full).
// Pure canvas drawing: no network. The page passes in its self-hosted fonts
// with setCardFonts(); without them the cards fall back to system fonts.

export const W = 1200;
export const H = 675;
export const SITE = 'agentmaxxing.in';

const C = { lime: '#C8F135', orange: '#FF8A3D', ink: '#0E0E10', paper: '#F2F2EE', grey: '#8A8A84', soft: '#B9B9B2', line: '#3A3A36' };
let SANS = '"Space Grotesk", "Segoe UI Variable Display", "Segoe UI", system-ui, -apple-system, sans-serif';
let BODY = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif';
let MONO = '"JetBrains Mono", ui-monospace, Consolas, "SF Mono", monospace';

export function setCardFonts({ sans, body, mono } = {}) {
  if (sans) SANS = sans + ', system-ui, sans-serif';
  if (body) BODY = body + ', system-ui, sans-serif';
  if (mono) MONO = mono + ', ui-monospace, monospace';
}

// Stats with every headline number scaled by t (0..1), for count-up animation.
export function tween(s, t) {
  const e = 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3); // ease-out
  const k = (x) => (typeof x === 'number' ? x * e : x);
  const k1 = (x) => (typeof x === 'number' ? Math.round(x * e * 10) / 10 : x);
  return {
    ...s,
    hours: k(s.hours),
    toolCalls: k(s.toolCalls),
    sessions: k(s.sessions),
    prompts: k(s.prompts),
    tokens: { ...s.tokens, total: k(s.tokens.total) },
    cost: { ...s.cost, usd: k(s.cost.usd) },
    phrases: Object.fromEntries(Object.entries(s.phrases).map(([a, b]) => [a, k(b)])),
    longestStreak: Math.round(k(s.longestStreak)),
    activeDays: Math.round(k(s.activeDays)),
    longestSession: { ...s.longestSession, hours: k1(s.longestSession.hours) },
    heat: e >= 1 ? s.heat : s.heat.slice(0, Math.floor(s.heat.length * e)),
  };
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function big(n) {
  if (n >= 1e9) return trim(n / 1e9) + 'B';
  if (n >= 1e6) return trim(n / 1e6) + 'M';
  if (n >= 1e4) return trim(n / 1e3) + 'K';
  return Math.round(n).toLocaleString('en-US');
}
const trim = (x) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10).toString();
const num = (n) => Math.round(n).toLocaleString('en-US');
const hourLabel = (h) => (h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`);
const yearOf = (s) => (s.year === 'all' ? (s.range ? s.range.to.slice(0, 4) : '') : String(s.year));

function font(ctx, weight, size, family) {
  ctx.font = `${weight} ${size}px ${family}`;
}

function text(ctx, str, x, y, { weight = 400, size = 24, family = BODY, color = C.ink, align = 'left', maxWidth } = {}) {
  font(ctx, weight, size, family);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  // shrink to fit rather than overflow the card
  if (maxWidth) {
    let s = size;
    while (s > 12 && ctx.measureText(str).width > maxWidth) {
      s -= 2;
      font(ctx, weight, s, family);
    }
  }
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, lineHeight, opts) {
  font(ctx, opts.weight || 400, opts.size || 24, opts.family || BODY);
  const words = str.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      text(ctx, line, x, yy, opts);
      line = w;
      yy += lineHeight;
    } else line = test;
  }
  if (line) text(ctx, line, x, yy, opts);
  return yy;
}

function frame(ctx, bg, label, handle, fg) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  text(ctx, label, 64, 84, { family: MONO, size: 22, weight: 500, color: fg });
  text(ctx, handle ? '@' + handle.replace(/^@/, '') : SITE, W - 64, 84, { family: MONO, size: 22, weight: 500, color: fg, align: 'right' });
}

function footer(ctx, str, fg) {
  text(ctx, str, 64, H - 56, { family: MONO, size: 20, weight: 500, color: fg });
  text(ctx, SITE, W - 64, H - 56, { family: MONO, size: 20, weight: 500, color: fg, align: 'right' });
}

const CARDS = [
  // 01 · THE TOTAL
  (ctx, s, o) => {
    frame(ctx, C.lime, '01 · THE TOTAL', o.handle, C.ink);
    text(ctx, `${num(s.hours)} hrs`, 60, 300, { family: SANS, weight: 700, size: 180, maxWidth: W - 120 });
    const days = Math.round(s.hours / 24);
    text(ctx, `agentmaxxing in ${yearOf(s)}.${days >= 1 ? ` That's ${days} full day${days === 1 ? '' : 's'}.` : ''}`, 64, 360, { size: 34 });
    const cells = [
      [big(s.tokens.total), 'tokens'],
      [big(s.toolCalls), 'tool calls'],
      s.cost.usd > 0 && s.cost.coveredShare >= 0.5 ? ['≈$' + num(s.cost.usd), 'at API list prices'] : [num(s.sessions), 'sessions'],
    ];
    cells.forEach(([v, l], i) => {
      const x = 64 + i * 360;
      text(ctx, v, x, 520, { family: SANS, weight: 700, size: 60, maxWidth: 330 });
      text(ctx, l, x, 560, { family: MONO, size: 22, weight: 500 });
    });
    footer(ctx, s.cost.usd > 0 && s.cost.coveredShare >= 0.5 ? 'subscriptions cost less · ' + sessionsLine(s) : sessionsLine(s), C.ink);
  },
  // 02 · YOUR MAXXER TYPE
  (ctx, s, o) => {
    frame(ctx, C.orange, '02 · YOUR MAXXER TYPE', o.handle, C.ink);
    text(ctx, 'You are a', 64, 230, { size: 36, weight: 500 });
    text(ctx, s.type.name, 56, 380, { family: SANS, weight: 700, size: 150, maxWidth: W - 112 });
    wrap(ctx, s.type.line, 64, 470, W - 128, 46, { size: 36 });
    footer(ctx, '1 of 13 types', C.ink);
  },
  // 03 · THE CONFESSIONS
  (ctx, s, o) => {
    frame(ctx, C.ink, '03 · THE CONFESSIONS', o.handle, C.soft);
    const rows = [
      [s.phrases.fixIt, C.lime, 'times you typed “fix it”'],
      [s.phrases.absolutelyRight, C.orange, 'times it said “You’re absolutely right”'],
      [s.phrases.please + s.phrases.thanks, C.paper, 'prompts with please or thanks'],
    ];
    rows.forEach(([n, color, label], i) => {
      const y = 230 + i * 125;
      text(ctx, num(n) + '×', 64, y, { family: SANS, weight: 700, size: 96, color });
      font(ctx, 700, 96, SANS);
      const w = Math.max(ctx.measureText(num(n) + '×').width, 180);
      text(ctx, label, 64 + w + 28, y - 8, { size: 34, color: C.paper, maxWidth: W - 128 - w - 28 });
    });
    footer(ctx, 'counted on-device · no prompt text leaves your laptop', C.grey);
  },
  // 04 · THE SPLIT (agents, or models if you only used one agent)
  (ctx, s, o) => {
    frame(ctx, C.paper, s.agents.length > 1 ? '04 · AGENT SPLIT' : '04 · MODEL SPLIT', o.handle, C.ink);
    const palette = [C.ink, C.orange, '#6F6F69', C.lime, '#B4B4AC'];
    let parts;
    let title;
    if (s.agents.length > 1) {
      parts = s.agents.slice(0, 5).map((a) => [a.name, a.share]);
      title = `${s.agents[0].name} was your main.`;
    } else {
      const tot = s.models.reduce((x, m) => x + m.tokens, 0) || 1;
      parts = s.models.slice(0, 5).map((m) => [prettyModel(m.id), m.tokens / tot]);
      title = parts.length ? `${parts[0][0]} did the heavy lifting.` : 'No model data found.';
    }
    wrap(ctx, title, 64, 220, W - 128, 76, { family: SANS, weight: 700, size: 68 });
    let x = 64;
    const barW = W - 128;
    parts.forEach(([, share], i) => {
      const w = Math.max(barW * share, share > 0 ? 6 : 0);
      ctx.fillStyle = palette[i];
      ctx.fillRect(x, 400, Math.min(w, 64 + barW - x), 72);
      x += w;
    });
    let lx = 64;
    let ly = 530;
    parts.forEach(([name, share], i) => {
      const label = `${name} ${Math.round(share * 100)}%`;
      font(ctx, 500, 22, MONO);
      const w = ctx.measureText(label).width + 30;
      if (lx + w > W - 64) {
        lx = 64;
        ly += 36;
      }
      ctx.fillStyle = palette[i];
      ctx.fillRect(lx, ly - 17, 16, 16);
      if (palette[i] === C.lime) {
        ctx.strokeStyle = C.ink;
        ctx.strokeRect(lx, ly - 17, 16, 16);
      }
      text(ctx, label, lx + 24, ly, { family: MONO, size: 22, weight: 500 });
      lx += w + 20;
    });
    footer(ctx, s.agents.length > 1 ? 'by hours' : 'by tokens', C.ink);
  },
  // 05 · THE HEATMAP
  (ctx, s, o) => {
    frame(ctx, C.ink, '05 · THE HEATMAP', o.handle, C.soft);
    const shades = ['#232320', '#3F4D16', '#6E8A1F', '#9FC52A', C.lime];
    const y0 = 130;
    const first = new Date(Number(yearOf(s)) || new Date().getFullYear(), 0, 1).getDay();
    const cell = 17;
    const gap = 4;
    const cols = Math.ceil((s.heat.length + first) / 7);
    const x0 = (W - cols * (cell + gap)) / 2;
    for (let i = 0; i < s.heat.length; i++) {
      const k = i + first;
      ctx.fillStyle = shades[Number(s.heat[i]) || 0];
      ctx.fillRect(x0 + Math.floor(k / 7) * (cell + gap), y0 + (k % 7) * (cell + gap), cell, cell);
    }
    text(ctx, `Longest streak: ${s.longestStreak} day${s.longestStreak === 1 ? '' : 's'}`, 64, 420, { family: SANS, weight: 700, size: 76, color: C.paper, maxWidth: W - 128 });
    text(ctx, `${s.activeDays} active days · busiest: ${DAYS[s.busiest.weekday]} ${hourLabel(s.busiest.hour)}`, 64, 490, { size: 34, color: C.soft });
    footer(ctx, yearOf(s), C.grey);
  },
  // 06 · YOU VS A FRIEND, or THE MARATHON
  (ctx, s, o) => {
    const f = o.friend;
    if (f) {
      frame(ctx, C.lime, '06 · YOU VS A FRIEND', null, C.ink);
      const col = (who, st, x) => {
        text(ctx, who, x, 200, { size: 32, weight: 500, maxWidth: 480 });
        text(ctx, `${num(st.hours)}h`, x - 4, 350, { family: SANS, weight: 700, size: 140, maxWidth: 500 });
        text(ctx, st.type.name, x, 410, { family: MONO, size: 28, weight: 500, maxWidth: 480 });
        text(ctx, `${big(st.tokens.total)} tokens · ${big(st.toolCalls)} tool calls`, x, 455, { family: MONO, size: 22, weight: 500, maxWidth: 480 });
      };
      col(o.handle ? '@' + o.handle.replace(/^@/, '') : 'you', s, 64);
      col(f.handle ? '@' + f.handle.replace(/^@/, '') : 'your friend', f, 640);
      text(ctx, 'Your turn → npx agentmaxxing', 64, 560, { family: SANS, weight: 700, size: 44 });
      footer(ctx, '', C.ink);
      return;
    }
    frame(ctx, C.ink, '06 · THE MARATHON', o.handle, C.soft);
    text(ctx, `${s.longestSession.hours} hours`, 56, 330, { family: SANS, weight: 700, size: 170, color: C.lime, maxWidth: W - 112 });
    const who = s.longestSession.model ? `with ${prettyModel(s.longestSession.model)}` : s.longestSession.agent ? `in ${agentName(s, s.longestSession.agent)}` : '';
    text(ctx, `Your longest session${who ? ', ' + who : ''}.`, 64, 410, { size: 38, color: C.paper, maxWidth: W - 128 });
    text(ctx, 'Your turn → npx agentmaxxing', 64, 540, { family: SANS, weight: 700, size: 44, color: C.paper });
    footer(ctx, 'idle gaps over 15 min not counted', C.grey);
  },
];

function sessionsLine(s) {
  return `${num(s.sessions)} sessions · ${num(s.prompts)} prompts`;
}
function agentName(s, id) {
  return (s.agents.find((a) => a.id === id) || {}).name || id;
}
export function prettyModel(id) {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(id || '');
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] && m[3].length <= 2 ? '.' + m[3] : ''}`;
  return id;
}

export const CARD_COUNT = CARDS.length;

export function drawCard(canvas, i, stats, opts = {}) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  CARDS[i](ctx, stats, opts);
}
