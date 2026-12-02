// itsdefnotleon radio — stations loaded live from AzuraCast
const BASE = 'https://live.itsdefnotleon.qzz.io';
const REFRESH_MS = 15000;

const el = id => document.getElementById(id);
const grid = el('grid');
const statusBox = el('status');
const audio = el('audio');
const player = el('player');

let stations = [];
let current = null; // shortcode

/* ---------- boot ---------- */

init();

async function init() {
  try {
    const res = await fetch(`${BASE}/api/stations`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    stations = (await res.json()).filter(s => s.is_public !== false);
    if (!stations.length) throw new Error('no public stations returned');
    render();
    statusBox.textContent = `${stations.length} station${stations.length > 1 ? 's' : ''} online`;
    tick();
    setInterval(tick, REFRESH_MS);
  } catch (err) {
    statusBox.className = 'status error';
    statusBox.textContent = `Couldn't load the station list (${err.message}).`;
  }
}

/* ---------- render ---------- */

function render() {
  grid.innerHTML = '';
  for (const s of stations) {
    const card = document.createElement('article');
    card.className = 'card';
    card.id = `card-${s.shortcode}`;

    const best = bestMount(s);
    const quality = best ? `${best.format?.toUpperCase() || ''} ${best.bitrate || ''}kbps`.trim() : '';

    card.innerHTML = `
      <div class="card-head">
        <img class="art" id="art-${s.shortcode}" alt="" src="${placeholder(s.name)}">
        <div>
          <h2 class="card-name">${esc(s.name)}</h2>
          <p class="card-desc">${esc(s.description || quality || 'Live stream')}</p>
        </div>
      </div>
      <div class="np" id="np-${s.shortcode}">
        <div class="np-label">Now playing</div>
        <div class="np-title">…</div>
      </div>
      <div class="card-foot">
        <button class="btn" data-play="${esc(s.shortcode)}">▶ Listen</button>
        <span class="listeners" id="li-${s.shortcode}"></span>
      </div>
      <div class="links">
        ${s.playlist_m3u_url ? `<a href="${esc(s.playlist_m3u_url)}">M3U</a>` : ''}
        ${s.playlist_pls_url ? `<a href="${esc(s.playlist_pls_url)}">PLS</a>` : ''}
        ${s.public_player_url ? `<a href="${esc(s.public_player_url)}" target="_blank" rel="noopener">Web player</a>` : ''}
      </div>`;
    grid.appendChild(card);
  }

  grid.addEventListener('click', e => {
    const btn = e.target.closest('[data-play]');
    if (btn) toggle(btn.dataset.play);
  });
}

function bestMount(s) {
  const mounts = s.mounts || [];
  if (!mounts.length) return null;
  return mounts.find(m => m.is_default) || mounts[0];
}

function streamUrl(s) {
  const m = bestMount(s);
  return (m && m.url) || s.listen_url;
}

/* ---------- now playing ---------- */

async function tick() {
  await Promise.all(stations.map(async s => {
    try {
      const res = await fetch(`${BASE}/api/nowplaying/${encodeURIComponent(s.shortcode)}`, { cache: 'no-store' });
      if (!res.ok) return;
      paint(s, await res.json());
    } catch { /* keep last known state */ }
  }));
}

function paint(s, data) {
  const np = data.now_playing?.song || {};
  const box = el(`np-${s.shortcode}`);
  const live = data.live?.is_live ? data.live.streamer_name : null;

  if (box) {
    if (!data.is_online) {
      box.innerHTML = `<div class="offline">Offline</div>`;
    } else {
      box.innerHTML = `
        <div class="np-label">${live ? `Live — ${esc(live)}` : 'Now playing'}</div>
        <div class="np-title">${esc(np.title || 'Unknown track')}</div>
        <div class="np-artist">${esc(np.artist || '')}</div>`;
    }
  }

  const art = el(`art-${s.shortcode}`);
  if (art && np.art) art.src = np.art;

  const li = el(`li-${s.shortcode}`);
  const n = data.listeners?.unique ?? data.listeners?.total;
  if (li) li.textContent = (typeof n === 'number') ? `${n} listening` : '';

  if (current === s.shortcode) paintPlayer(s, np);
}

/* ---------- player ---------- */

function toggle(shortcode) {
  if (current === shortcode) {
    audio.paused ? audio.play() : audio.pause();
    return;
  }
  const s = stations.find(x => x.shortcode === shortcode);
  if (!s) return;

  current = shortcode;
  audio.src = streamUrl(s) + (streamUrl(s).includes('?') ? '&' : '?') + 'cache=' + Date.now();
  audio.volume = parseFloat(el('p-vol').value);
  audio.play().catch(() => {});

  player.hidden = false;
  el('p-station').textContent = s.name;
  el('p-title').textContent = 'Connecting…';
  el('p-artist').textContent = '';
  el('p-art').hidden = true;
  markButtons();
  tick();
}

function paintPlayer(s, np) {
  el('p-station').textContent = s.name;
  el('p-title').textContent = np.title || s.name;
  el('p-artist').textContent = np.artist || '';
  const pa = el('p-art');
  if (np.art) { pa.src = np.art; pa.hidden = false; }
}

function markButtons() {
  document.querySelectorAll('[data-play]').forEach(b => {
    const on = b.dataset.play === current && !audio.paused;
    b.classList.toggle('playing', on);
    b.textContent = on ? '❚❚ Playing' : '▶ Listen';
    b.closest('.card')?.classList.toggle('active', b.dataset.play === current);
  });
  el('p-toggle').textContent = audio.paused ? '▶' : '❚❚';
}

el('p-toggle').onclick = () => { audio.paused ? audio.play() : audio.pause(); };
el('p-vol').oninput = e => { audio.volume = parseFloat(e.target.value); };
el('p-close').onclick = () => {
  audio.pause(); audio.removeAttribute('src'); audio.load();
  current = null; player.hidden = true; markButtons();
};
audio.addEventListener('play', markButtons);
audio.addEventListener('pause', markButtons);
audio.addEventListener('error', () => {
  if (current) el('p-title').textContent = 'Stream error — try again';
});

/* ---------- utils ---------- */

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function placeholder(name) {
  const letter = esc((name || '?').replace(/^\W+/, '').charAt(0).toUpperCase() || '#');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">
    <rect width="120" height="120" fill="#1c1c28"/>
    <text x="50%" y="50%" dy=".35em" text-anchor="middle" fill="#ff3d7f"
      font-family="sans-serif" font-size="56" font-weight="bold">${letter}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
