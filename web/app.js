import { CARD_COUNT, drawCard, big } from './lib/cards.js';
import { parserFor } from './lib/parsers.js';
import { cleanHandle, fromHash, shareUrl } from './lib/share.js';

const $ = (id) => document.getElementById(id);
const YEAR = new Date().getFullYear();
const friend = fromHash(location.hash);
let stats = null;
let toastTimer = 0;

function toast(msg) {
  $('toast').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('toast').textContent = ''), 5000);
}

// ---- a friend's share link -------------------------------------------------
if (friend) {
  $('friend').hidden = false;
  $('friend-name').textContent = friend.handle ? '@' + friend.handle : 'A friend';
  $('friend-type').textContent = friend.type.name;
  $('friend-hours').textContent = Math.round(friend.hours).toLocaleString('en-US');
}

// ---- stats from the CLI (only when served by `npx agentmaxxing`) -----------
if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  fetch('./stats.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => s && show(s))
    .catch(() => {});
}

// ---- copy the command ------------------------------------------------------
$('copy-cmd').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('cmd').textContent);
    $('copy-cmd').textContent = 'Copied';
  } catch {
    $('copy-cmd').textContent = 'Select it';
  }
  setTimeout(() => ($('copy-cmd').textContent = 'Copy'), 2000);
});

// ---- picking or dropping a folder ------------------------------------------
$('pick').addEventListener('change', (e) => {
  const files = [...e.target.files].map((file) => ({ file, path: file.webkitRelativePath || file.name }));
  run(files);
});

const drop = $('drop');
drop.addEventListener('dragover', (e) => {
  e.preventDefault();
  drop.classList.add('over');
});
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', async (e) => {
  e.preventDefault();
  drop.classList.remove('over');
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  const files = [];
  for (const entry of entries) await collect(entry, '', files);
  run(files);
});

async function collect(entry, prefix, out) {
  const path = prefix + entry.name;
  if (entry.isFile) {
    if (!parserFor(path)) return; // skip early: only read files a parser wants
    out.push({ file: await new Promise((res, rej) => entry.file(res, rej)), path });
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const child of batch) await collect(child, path + '/', out);
    }
  }
}

function run(all) {
  const files = all.filter((f) => parserFor(f.path));
  if (!files.length) {
    $('intro').hidden = false;
    alert('No agent logs found in that folder. Try ~/.claude, ~/.codex, ~/.gemini or ~/.copilot. "Where are my logs?" has tips for showing hidden folders.');
    return;
  }
  $('progress').hidden = false;
  $('progress-text').textContent = `Reading ${files.length} log files on this device…`;
  const worker = new Worker(new URL('./lib/worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    if (e.data.progress != null) $('progress-bar').style.width = Math.round(e.data.progress * 100) + '%';
    if (e.data.stats) {
      worker.terminate();
      $('progress').hidden = true;
      show(e.data.stats);
    }
  };
  worker.onerror = () => {
    $('progress-text').textContent = 'Something went wrong reading those files. Try the command line instead.';
  };
  worker.postMessage({ files, year: YEAR });
}

// ---- results ----------------------------------------------------------------
function show(s) {
  stats = s;
  $('intro').hidden = true;
  $('results').hidden = false;
  const found = Object.entries(s.files || {})
    .map(([id, n]) => `${(s.agents.find((a) => a.id === id) || {}).name || id}: ${n} files`)
    .join(' · ');
  const range = s.range ? `${s.range.from} to ${s.range.to}` : 'no activity';
  $('r-summary').textContent = `${found || 'no logs'} · ${range}`;
  if (!s.hours) {
    $('r-title').textContent = `No agent activity found for ${s.year}`;
    return;
  }
  $('r-title').textContent = `You're a ${s.type.name}.`;
  const box = $('cards');
  box.replaceChildren();
  for (let i = 0; i < CARD_COUNT; i++) {
    const card = document.createElement('figure');
    card.className = 'card';
    card.style.margin = '0';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Share card ${i + 1} of ${CARD_COUNT}`);
    const row = document.createElement('div');
    row.className = 'row';
    row.append(button('Download PNG', () => download(canvas, i)), button('Copy image', () => copyImage(canvas)));
    card.append(canvas, row);
    box.append(card);
  }
  redraw();
  window.scrollTo({ top: 0 });
}

function redraw() {
  const handle = cleanHandle($('handle').value);
  document.querySelectorAll('#cards canvas').forEach((c, i) => drawCard(c, i, stats, { handle, friend }));
}
$('handle').addEventListener('input', () => stats && redraw());

function button(label, onClick) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

const blobOf = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));

async function download(canvas, i) {
  const url = URL.createObjectURL(await blobOf(canvas));
  const a = document.createElement('a');
  a.href = url;
  a.download = `agentmaxxing-${String(i + 1).padStart(2, '0')}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyImage(canvas) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobOf(canvas) })]);
    toast('Card copied. Paste it into your post.');
    return true;
  } catch {
    toast('Your browser blocked copying images. Use Download PNG instead.');
    return false;
  }
}

$('copy-link').addEventListener('click', async () => {
  if (!stats) return;
  try {
    await navigator.clipboard.writeText(shareUrl(stats, $('handle').value));
    toast('Link copied. It holds only your numbers.');
  } catch {
    toast('Could not copy the link.');
  }
});

$('post').addEventListener('click', async () => {
  if (!stats) return;
  const typeCard = document.querySelectorAll('#cards canvas')[1];
  const copied = typeCard && (await copyImage(typeCard));
  const text = `My ${stats.year === 'all' ? '' : stats.year + ', '}agentmaxxed: ${Math.round(stats.hours).toLocaleString('en-US')} hrs with AI agents, ${big(stats.tokens.total)} tokens. I'm a ${stats.type.name}.\n\nYours:`;
  const url = shareUrl(stats, $('handle').value);
  window.open(`https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
  if (copied) toast('Your type card is copied. Paste it into the post before sending.');
});
