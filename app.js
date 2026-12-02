// leon.radio — stations loaded live from the AzuraCast API
const BASE = 'https://live.itsdefnotleon.qzz.io';
const REFRESH_MS = 12000;

const el = id => document.getElementById(id);
const audio = el('audio');

let stations = [];
let np = {};        // shortcode -> nowplaying payload
let current = null; // shortcode

init();

/* ---------- boot ---------- */

async function init() {
  startClock();
  try {
    const res = await fetch(`${BASE}/api/stations`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    stations = (await res.json()).filter(s => s.is_public !== false);
    if (!stations.length) throw new Error('the API returned no public stations');

    buildDock();
    await tick();

    current = stations[0].shortcode;
    el('boot').hidden = true;
    el('hero').hidden = false;
    paint();

    setInterval(tick, REFRESH_MS);
  } catch (err) {
    el('boot').hidden = true;
    const box = el('error');
    box.hidden = false;
    box.textContent = `Couldn't reach the station list (${err.message}). It may be a CORS block or the server being down.`;
  }
}

/* ---------- data ---------- */

async function tick() {
  await Promise.all(stations.map(async s => {
    try {
      const res = await fetch(`${BASE}/api/nowplaying/${encodeURIComponent(s.shortcode)}`, { cache: 'no-store' });
      if (res.ok) np[s.shortcode] = await res.json();
    } catch { /* keep the last good payload */ }
  }));
  if (current) paint();
}

const songOf = sc => np[sc]?.now_playing?.song || {};

function bestMount(s) {
  const m = s.mounts || [];
  return m.find(x => x.is_default) || m[0] || null;
}

// Station logo: public media-art endpoint, media_id 1.
function stationArt(s) {
  return `${BASE}/api/station/${encodeURIComponent(s.id ?? s.shortcode)}/art/1`;
}

function streamUrl(s) {
  const m = bestMount(s);
  return (m && m.url) || s.listen_url;
}

/* ---------- dock ---------- */

function buildDock() {
  const dock = el('dock');
  dock.innerHTML = '';
  for (const s of stations) {
    const b = document.createElement('button');
    b.className = 'st';
    b.dataset.sc = s.shortcode;
    b.innerHTML = `<img id="dart-${cssId(s.shortcode)}" alt="" loading="lazy"
                        src="${stationArt(s)}"
                        onerror="this.onerror=null;this.src='${avatar(s.name)}'">
                   <span class="st-name">${esc(s.name)}</span>`;
    b.onclick = () => select(s.shortcode);
    dock.appendChild(b);
  }
}

function markDock() {
  document.querySelectorAll('.st').forEach(b =>
    b.classList.toggle('active', b.dataset.sc === current));
}

/* ---------- hero ---------- */

function paint() {
  const s = stations.find(x => x.shortcode === current);
  if (!s) return;
  const data = np[current] || {};
  const song = songOf(current);
  const live = data.live?.is_live ? data.live.streamer_name : null;
  const online = data.is_online !== false;

  el('station-name').textContent = live ? `${s.name} — ${live}` : s.name;

  const title = online ? (song.title || s.name) : 'Offline';
  const t = el('title');
  if (t.textContent !== title) {
    t.textContent = title;
    t.classList.toggle('roll', title.length > 26);
  }
  el('artist').textContent = online ? (song.artist || '') : (s.description || '');

  const n = data.listeners?.unique ?? data.listeners?.total;
  el('listeners').textContent = typeof n === 'number' ? `${n} listening` : '';

  const art = song.art || stationArt(s);
  if (el('art').src !== art) {
    el('art').src = art;
    el('bg-art').style.backgroundImage = `url("${art}")`;
  }

  const next = data.playing_next?.song;
  el('upnext').innerHTML = next
    ? `<span>Up next</span><b>${esc(next.title)}</b>${next.artist ? ' · ' + esc(next.artist) : ''}`
    : '';

  const m3u = el('chip-m3u');
  if (s.playlist_m3u_url) { m3u.href = s.playlist_m3u_url; m3u.hidden = false; } else m3u.hidden = true;
  const pub = el('chip-player');
  if (s.public_player_url) { pub.href = s.public_player_url; pub.hidden = false; } else pub.hidden = true;

  const onair = el('onair');
  const playing = current && !audio.paused && audio.src;
  onair.classList.toggle('live', !!playing);
  el('bars').classList.toggle('on', !!playing);

  markDock();
  if (!el('history').hidden) renderHistory();
}

/* ---------- playback ---------- */

function select(sc) {
  if (sc === current) { togglePlay(); return; }
  current = sc;
  paint();
  play();
}

function play() {
  const s = stations.find(x => x.shortcode === current);
  if (!s) return;
  const url = streamUrl(s);
  if (!url) return;
  audio.src = url + (url.includes('?') ? '&' : '?') + '_=' + Date.now();
  audio.volume = parseFloat(el('vol').value);
  audio.play().catch(() => {});
}

function togglePlay() {
  if (!audio.src) { play(); return; }
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
}

el('art').onerror = () => {
  const s = stations.find(x => x.shortcode === current);
  el('art').onerror = null;
  el('art').src = avatar(s ? s.name : '?');
};

el('play').onclick = togglePlay;
el('vol').oninput = e => { audio.volume = parseFloat(e.target.value); audio.muted = false; syncVolIcon(); };
el('mute').onclick = () => { audio.muted = !audio.muted; syncVolIcon(); };

function syncVolIcon() {
  el('mute').textContent = (audio.muted || audio.volume === 0) ? '🔇' : '🔊';
}

audio.addEventListener('play', () => { el('play').innerHTML = '<span>❚❚</span>'; paint(); });
audio.addEventListener('pause', () => { el('play').innerHTML = '<span class="ico-play">▶</span>'; paint(); });
audio.addEventListener('error', () => {
  if (audio.src) el('artist').textContent = 'Stream error — try another station';
});

/* ---------- history ---------- */

el('chip-history').onclick = () => {
  const box = el('history');
  box.hidden = !box.hidden;
  el('chip-history').classList.toggle('on', !box.hidden);
  if (!box.hidden) renderHistory();
};

function renderHistory() {
  const items = (np[current]?.song_history || []).slice(0, 8);
  const list = el('history-list');
  list.innerHTML = items.length
    ? items.map(h => `<li>
        <img alt="" src="${esc(h.song?.art || avatar(h.song?.title || '?'))}">
        <span>${esc(h.song?.title || 'Unknown')}</span>
        <span class="h-artist">${esc(h.song?.artist || '')}</span>
      </li>`).join('')
    : '<li>No history yet for this station.</li>';
}

/* ---------- chrome ---------- */

function startClock() {
  const paintClock = () => {
    el('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };
  paintClock();
  setInterval(paintClock, 10000);
}

el('btn-full').onclick = () => {
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
};

document.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea')) return;
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
    const i = stations.findIndex(s => s.shortcode === current);
    const d = e.code === 'ArrowRight' ? 1 : -1;
    select(stations[(i + d + stations.length) % stations.length].shortcode);
  }
});

/* ---------- utils ---------- */

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function cssId(v) { return String(v).replace(/[^a-z0-9_-]/gi, '_'); }

function avatar(name) {
  const letter = esc((name || '?').replace(/^\W+/, '').charAt(0).toUpperCase() || '#');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a1d26"/><stop offset="1" stop-color="#1a1a26"/>
    </linearGradient></defs>
    <rect width="200" height="200" fill="url(#g)"/>
    <text x="50%" y="52%" dy=".35em" text-anchor="middle" fill="#ff4d6d"
      font-family="sans-serif" font-size="96" font-weight="bold">${letter}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
