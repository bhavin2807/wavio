/* Bhavin Desktop & iOS PWA Super-App v4.1 — Windows (.exe), MacBook (.dmg) & iPhone/iPad (PWA)
 * Unified Feishin Music + Roon Signal Path + Plexamp FFT Visualizer + TiviMate Live TV/EPG/9x Multiview +
 * Nuvio 4K Cinema/IntroDB + Symfonium 36 AutoEQ WebAudio Hardware DSP + Official Nuvio Cloud Sync
 */
const MA_BASE = "https://ma.bhavin.lat/subsonic";
const NUVIO_API = "https://api.nuvio.tv";
const ACE_M3U = "https://ace.bhavin.lat/play.m3u";
const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

const DSP_PRESETS = [
  { id: "flat", name: "Bit-Perfect Flat", tag: "Pure DAC", bands: [0,0,0,0,0,0,0,0,0,0] },
  { id: "audiophile", name: "Audiophile Hi-Res", tag: "Reference", bands: [1.5,2,1,0,0.5,0.5,1.5,2.5,3,2.5] },
  { id: "bollywood_bass", name: "Bollywood Bass", tag: "Indian", bands: [4.5,5,3.5,1,0,0.5,2,3,2.5,2] },
  { id: "gujarati_vocal", name: "Gujarati & Vocals", tag: "Indian", bands: [-1,0,1,2,3,3.5,3,2,1.5,1] },
  { id: "sufi", name: "Sufi & Unplugged", tag: "Indian", bands: [1,1.5,2,1.5,1,1.5,2.5,2,2.5,3] },
  { id: "classical", name: "Indian Classical", tag: "Indian", bands: [0.5,1,1.5,1,0.5,1,2,3,3.5,3] },
  { id: "harman", name: "Harman Target 2019", tag: "AutoEQ", bands: [3,3.5,2,0.5,-0.5,0,1.5,3,2,1] },
  { id: "xm5", name: "Sony WH-1000XM5", tag: "Sony", bands: [-2,-3,-2.5,-1,0.5,1,2.5,3.5,3,2] },
  { id: "airpods_pro2", name: "AirPods Pro 2", tag: "Apple", bands: [1.5,2,1,0,0,0.5,1.5,2,2.5,2] },
  { id: "airpods_max", name: "AirPods Max", tag: "Apple", bands: [1,0.5,-1,-0.5,0.5,1.5,2.5,3,2,1.5] },
  { id: "bose_qcu", name: "Bose QC Ultra", tag: "Bose", bands: [-1.5,-2.5,-2,-0.5,0.5,1.5,2.5,3,2.5,2] },
  { id: "hd600", name: "Sennheiser HD 600", tag: "Hi-Fi", bands: [4.5,3,1,-0.5,0,0,-0.5,0,1.5,2] },
  { id: "hd650", name: "Sennheiser HD 650", tag: "Hi-Fi", bands: [4.5,2.5,0,-1,0,0.5,1,1.5,2,2.5] },
  { id: "sundara", name: "HiFiMAN Sundara", tag: "Planar", bands: [4,2.5,0.5,0,0,0.5,2,-0.5,-1,0.5] },
  { id: "dt770", name: "Beyerdynamic DT 770", tag: "Studio", bands: [2.5,1.5,0,-1.5,1.5,0.5,1.5,-2,-4,-1] },
  { id: "m50x", name: "Audio-Technica M50x", tag: "Studio", bands: [1.5,0.5,-1.5,-1,1.5,1,0.5,-1,1,1.5] },
  { id: "dolby_cinema", name: "Dolby Cinema 4K", tag: "Movies", bands: [4,3.5,2,0.5,1.5,2.5,3,2.5,2,1.5] },
  { id: "night", name: "Late Night Warm", tag: "Soft", bands: [2.5,2,1.5,0.5,0,-0.5,-1,-1.5,-2,-2] },
];

const state = {
  buildCfg: { edition: "friends", nuvioAnonKey: "", autoUser: "", autoPass: "" },
  auth: JSON.parse(localStorage.getItem("bhavin_auth") || "null"),
  nuvio: JSON.parse(localStorage.getItem("bhavin_nuvio") || "null"),
  prefs: JSON.parse(localStorage.getItem("bhavin_prefs") || "{}"),
  view: "music",
  channels: [],
  groups: [],
  selectedGroup: "ALL",
  tvSearch: "",
  cinemaRows: [],
  cinemaProfile: "p1_india",
  aiData: null,
  queue: [],
  qIdx: 0,
  mvLayout: "6",
  mvSlots: Array(9).fill(null),
  mvAudio: 0,
  mvInstances: [],
  dspBands: [0,0,0,0,0,0,0,0,0,0],
  dspPreset: "flat",
  vidCtx: null,
  vidHls: null,
  vidTs: null,
  skipSegs: null,
};

const $ = (id) => document.getElementById(id);
function savePrefs() {
  localStorage.setItem("bhavin_prefs", JSON.stringify(state.prefs));
}
function isAdmin() {
  return state.buildCfg.edition === "personal" && (state.auth?.username || "").toLowerCase() === "bhavin2807";
}
function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}
function fmtClock(unixSec) {
  const off = Number(state.prefs.epgOffsetHours || 0);
  return new Date((unixSec + off * 3600) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ---- WebAudio 10-Band Symfonium DSP Engine + Live Plexamp FFT Visualizer ----
let audioCtx = null;
let eqNodes = [];
let analyserNode = null;
let specLoopActive = false;

function updateSignalPill() {
  const pill = $("signal-pill");
  if (!pill) return;
  const activeDsp = state.dspBands.some((b) => Math.abs(b) > 0.1);
  if (activeDsp) {
    pill.textContent = "◆ AutoEQ DSP";
    pill.style.background = "#12352c";
    pill.style.color = "#6ee7b7";
    pill.style.borderColor = "#10b981";
  } else {
    pill.textContent = "★ Bit-Perfect";
    pill.style.background = "#1f1530";
    pill.style.color = "#c084fc";
    pill.style.borderColor = "#a855f7";
  }
}

function startSpectrumLoop() {
  if (specLoopActive || !analyserNode) return;
  const canvas = $("spec-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  specLoopActive = true;
  const buf = new Uint8Array(analyserNode.frequencyBinCount);
  const draw = () => {
    requestAnimationFrame(draw);
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    analyserNode.getByteFrequencyData(buf);
    const bars = 16;
    const gap = 2;
    const bw = Math.max(2, (w - gap * (bars + 1)) / bars);
    const isDsp = state.dspBands.some((b) => Math.abs(b) > 0.1);
    for (let i = 0; i < bars; i++) {
      const v = (buf[i] || 0) / 255;
      const bh = Math.max(3, Math.round(v * (h - 4)));
      ctx.fillStyle = isDsp ? "#10b981" : "#a855f7";
      ctx.fillRect(gap + i * (bw + gap), h - bh - 2, bw, bh);
    }
  };
  requestAnimationFrame(draw);
}

function ensureWebAudioDsp() {
  if (audioCtx) return;
  try {
    const el = $("audio-el");
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const src = audioCtx.createMediaElementSource(el);
    let prev = src;
    eqNodes = EQ_FREQS.map((freq, idx) => {
      const f = audioCtx.createBiquadFilter();
      f.type = idx === 0 ? "lowshelf" : idx === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
      f.frequency.value = freq;
      f.Q.value = 1.4;
      f.gain.value = state.dspBands[idx] || 0;
      prev.connect(f);
      prev = f;
      return f;
    });
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 64;
    analyserNode.smoothingTimeConstant = 0.8;
    prev.connect(analyserNode);
    analyserNode.connect(audioCtx.destination);
    startSpectrumLoop();
    updateSignalPill();
  } catch {}
}
function applyWebAudioBands(bands) {
  state.dspBands = [...bands];
  eqNodes.forEach((n, i) => { n.gain.value = bands[i] || 0; });
  updateSignalPill();
}

// ---- OpenSubsonic / Bhavin Bridge Helpers ----
function subsonicParams(extra = {}) {
  const p = new URLSearchParams({
    u: state.auth?.username || "",
    p: state.auth?.password || "",
    v: "1.16.1",
    c: "bhavin-desktop",
    f: "json",
    ...extra,
  });
  return p.toString();
}
async function subsonicGet(ep, extra = {}) {
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  const r = await fetch(`${base}/rest/${ep}?${subsonicParams(extra)}`);
  const j = await r.json();
  return j["subsonic-response"];
}
async function bhavinApi(path, opts = {}) {
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  const headers = { ...(opts.headers || {}) };
  if (state.auth?.maToken) headers.Authorization = `Bearer ${state.auth.maToken}`;
  const r = await fetch(`${base}${path}`, { ...opts, headers });
  return r.json();
}
function coverUrl(id) {
  if (!id) return "../assets/icon.png";
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  return `${base}/rest/getCoverArt?${subsonicParams({ id, size: "300" })}`;
}
function streamUrl(id) {
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  return `${base}/rest/stream?${subsonicParams({ id, format: "raw", maxBitRate: "0" })}`;
}

// ---- Official Nuvio Cloud Sync (api.nuvio.tv — 100% shared with Android, TV & iOS!) ----
async function nuvioSignIn(email, password) {
  const key = state.buildCfg.nuvioAnonKey || "";
  if (!key) return { ok: false, msg: "Missing Nuvio public key in build" };
  const r = await fetch(`${NUVIO_API}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const d = await r.json();
  if (!d.access_token) return { ok: false, msg: d.error_description || d.msg || "Login failed" };
  state.nuvio = { email: d.user?.email || email, accessToken: d.access_token, refreshToken: d.refresh_token, profileId: 1 };
  localStorage.setItem("bhavin_nuvio", JSON.stringify(state.nuvio));
  return nuvioSyncNow();
}
async function nuvioRpc(fn, body) {
  const key = state.buildCfg.nuvioAnonKey || "";
  const r = await fetch(`${NUVIO_API}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      Authorization: `Bearer ${state.nuvio?.accessToken || key}`,
    },
    body: JSON.stringify(body),
  });
  return r.ok ? r.json() : null;
}
async function nuvioSyncNow() {
  if (!state.nuvio?.accessToken) return { ok: false, msg: "Sign in to Nuvio Cloud first" };
  const key = state.buildCfg.nuvioAnonKey || "";
  if (state.nuvio.refreshToken) {
    try {
      const rr = await fetch(`${NUVIO_API}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
        body: JSON.stringify({ refresh_token: state.nuvio.refreshToken }),
      });
      const rd = await rr.json();
      if (rd.access_token) {
        state.nuvio.accessToken = rd.access_token;
        state.nuvio.refreshToken = rd.refresh_token || state.nuvio.refreshToken;
        localStorage.setItem("bhavin_nuvio", JSON.stringify(state.nuvio));
      }
    } catch {}
  }
  const pid = state.nuvio.profileId || 1;
  const profiles = await nuvioRpc("sync_pull_profiles", {});
  const progress = await nuvioRpc("sync_pull_watch_progress", { p_profile_id: pid });
  const blobRes = await nuvioRpc("sync_pull_profile_settings_blob", { p_profile_id: pid, p_platform: "bhavin" });
  const blob = Array.isArray(blobRes) ? blobRes[0]?.settings_json : blobRes?.settings_json;
  if (blob && typeof blob === "object") {
    state.prefs = { ...state.prefs, ...blob };
    savePrefs();
  }
  if (Array.isArray(progress)) {
    state.prefs.continueWatching = progress.slice(0, 30);
    savePrefs();
  }
  await nuvioRpc("sync_push_profile_settings_blob", {
    p_profile_id: pid,
    p_platform: "bhavin",
    p_settings_json: {
      version: 4,
      updatedAt: Date.now(),
      iptvFavoriteIds: state.prefs.iptvFavoriteIds || [],
      iptvHiddenChannelNames: state.prefs.iptvHiddenChannelNames || [],
      multiviewLayout: state.mvLayout,
      dspPresetId: state.dspPreset,
    },
  });
  state.nuvio.profiles = Array.isArray(profiles) ? profiles : [];
  state.nuvio.lastSync = Date.now();
  localStorage.setItem("bhavin_nuvio", JSON.stringify(state.nuvio));
  return { ok: true, msg: `Synced Nuvio Cloud (${Array.isArray(progress) ? progress.length : 0} watch items)` };
}

// ---- Music Playback Engine ----
function playTrackList(tracks, idx = 0) {
  if (!tracks.length) return;
  state.queue = tracks;
  state.qIdx = idx;
  const tr = tracks[idx];
  const el = $("audio-el");
  ensureWebAudioDsp();
  if (audioCtx?.state === "suspended") audioCtx.resume();
  el.src = streamUrl(tr.id);
  el.play().catch(() => {});
  $("audio-title").textContent = tr.title || "Track";
  $("audio-artist").textContent = `${tr.artist || ""} ${tr.suffix ? `· ${tr.suffix.toUpperCase()}` : ""} ${tr.bitRate ? `${tr.bitRate}k` : ""}`;
  $("audio-art").src = coverUrl(tr.coverArt || tr.id);
  $("audio-play").textContent = "⏸";
}

// ---- Video Stream Attach Helper (HLS + MPEG-TS + Direct MP4/MKV) ----
function attachStream(videoEl, url, onError) {
  let hls = null;
  let ts = null;
  const lower = (url || "").toLowerCase();
  const isM3u8 = lower.includes(".m3u8");
  const isTs = lower.includes(".ts") || (!lower.includes(".mp4") && !lower.includes(".mkv") && !isM3u8 && /:\d+\/|^http/.test(lower) && !lower.includes("mediaflow"));

  if (isM3u8 && videoEl.canPlayType && videoEl.canPlayType("application/vnd.apple.mpegurl")) {
    // Native Apple iOS/iPadOS/macOS Safari HLS engine (supports AirPlay & iOS PiP!)
    videoEl.src = url;
    videoEl.play().catch(() => {});
    videoEl.onerror = () => onError?.("Safari HLS error");
  } else if (isM3u8 && window.Hls && window.Hls.isSupported()) {
    hls = new window.Hls({ lowLatencyMode: true, maxBufferLength: 12, backBufferLength: 120 });
    hls.loadSource(url);
    hls.attachMedia(videoEl);
    hls.on(window.Hls.Events.ERROR, (_e, d) => { if (d.fatal) onError?.(d.response?.code || d.details || "HLS error"); });
  } else if (isTs && window.mpegts && window.mpegts.isSupported()) {
    ts = window.mpegts.createPlayer({ type: "mpegts", isLive: true, url }, { enableStashBuffer: false, liveBufferLatencyChasing: true });
    ts.attachMediaElement(videoEl);
    ts.load();
    ts.play().catch(() => {});
    ts.on(window.mpegts.Events.ERROR, (t, d) => onError?.(d || t || "TS error"));
  } else {
    videoEl.src = url;
    videoEl.play().catch(() => {});
    videoEl.onerror = () => onError?.("Video stream error");
  }
  return () => {
    try { hls?.destroy(); } catch {}
    try { ts?.destroy(); } catch {}
    try { videoEl.pause(); videoEl.removeAttribute("src"); videoEl.load(); } catch {}
  };
}

// ---- Fullscreen Video Modal + Instant 401/Error Auto-Failover + IntroDB Auto-Skip ----
let detachMainVideo = null;
async function openVideoModal({ title, subtitle, isLive, sources, imdbId, season, episode, channelIdx }) {
  $("audio-el").pause();
  state.vidCtx = { title, subtitle, isLive, sources, idx: 0, failCount: 0, imdbId, season, episode, channelIdx };
  state.skipSegs = null;
  $("skip-intro-btn").style.display = "none";
  $("vid-title").textContent = title;
  $("vid-sub").textContent = subtitle || "";
  $("vid-live").style.display = isLive ? "inline-block" : "none";
  $("video-modal").classList.add("open");

  if (!isLive && imdbId && imdbId.startsWith("tt")) {
    try {
      const qs = new URLSearchParams({ imdb_id: imdbId });
      if (season && episode) { qs.set("season", season); qs.set("episode", episode); }
      const r = await fetch(`https://api.introdb.app/segments?${qs}`);
      if (r.ok) state.skipSegs = await r.json();
    } catch {}
  }
  startMainSource(0);
}
function startMainSource(idx, toast = "") {
  const ctx = state.vidCtx;
  if (!ctx || !ctx.sources[idx]) return;
  ctx.idx = idx;
  if (detachMainVideo) detachMainVideo();
  $("vid-toast").textContent = toast || `${ctx.sources[idx].label || `Source #${idx + 1}`}`;
  const vel = $("video-el");
  detachMainVideo = attachStream(vel, ctx.sources[idx].url, (err) => {
    if (ctx.failCount < ctx.sources.length - 1) {
      ctx.failCount += 1;
      const next = (ctx.idx + 1) % ctx.sources.length;
      startMainSource(next, `${err} → Auto-backup #${next + 1}`);
    } else if (ctx.isLive && typeof ctx.channelIdx === "number" && state.channels.length > 1) {
      const nextCh = state.channels[(ctx.channelIdx + 1) % state.channels.length];
      openVideoModal({
        title: nextCh.name,
        subtitle: nextCh.now?.title || nextCh.group,
        isLive: true,
        sources: nextCh.streams,
        channelIdx: (ctx.channelIdx + 1) % state.channels.length,
      });
    }
  });
}
function closeVideoModal() {
  if (detachMainVideo) { detachMainVideo(); detachMainVideo = null; }
  $("video-modal").classList.remove("open");
  state.vidCtx = null;
}

// ---- Data Loaders ----
async function loadAllData() {
  try {
    const chRes = await bhavinApi("/bhavin/iptv/channels");
    let merged = chRes?.channels || [];
    try {
      const aceRes = await bhavinApi(`/bhavin/iptv/parse-m3u?url=${encodeURIComponent(ACE_M3U)}`);
      if (aceRes?.channels?.length) merged = [...merged, ...aceRes.channels];
    } catch {}
    const hidden = new Set(state.prefs.iptvHiddenChannelNames || []);
    state.channels = merged.filter((c) => !hidden.has(c.name));
    state.groups = chRes?.groups || [];
    for (let i = 0; i < 9; i++) {
      if (!state.mvSlots[i] && state.channels[i]) state.mvSlots[i] = state.channels[i];
    }
  } catch {}
  try {
    const cRes = await bhavinApi("/bhavin/cinema/home");
    state.cinemaRows = cRes?.rows || [];
  } catch {}
  try {
    state.aiData = await bhavinApi("/bhavin/ai-playlists");
  } catch {}
  renderView();
}

// ---- View Renderers ----
function cleanupMultiview() {
  state.mvInstances.forEach((fn) => { try { fn(); } catch {} });
  state.mvInstances = [];
}

async function renderView() {
  cleanupMultiview();
  const root = $("content");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));

  if (state.view === "music") {
    root.innerHTML = `<h2 class="section-title">🇮🇳 Indian Music &amp; 32-bit Hi-Res Library</h2><div id="music-grid" class="grid-cards">Loading...</div>`;
    try {
      const [recent, newest] = await Promise.all([
        subsonicGet("getAlbumList2", { type: "recent", size: "24" }),
        subsonicGet("getAlbumList2", { type: "newest", size: "24" }),
      ]);
      const albums = [...(recent?.albumList2?.album || []), ...(newest?.albumList2?.album || [])];
      const seen = new Set();
      const uniq = albums.filter((a) => !seen.has(a.id) && seen.add(a.id));
      $("music-grid").innerHTML = uniq.map((a) => `
        <div class="media-card square" data-album="${a.id}">
          <img src="${coverUrl(a.coverArt || a.id)}" loading="lazy" />
          <div class="meta">
            <div class="title">${a.name || a.title}</div>
            <div class="sub">${a.artist || ""}</div>
          </div>
        </div>`).join("");
      $("music-grid").querySelectorAll("[data-album]").forEach((el) => {
        el.onclick = async () => {
          const alb = await subsonicGet("getAlbum", { id: el.dataset.album });
          const songs = alb?.album?.song || [];
          if (songs.length) playTrackList(songs, 0);
        };
      });
    } catch { $("music-grid").textContent = "Could not load library."; }
  }

  else if (state.view === "search") {
    const q = $("global-search").value.trim();
    if (!q) {
      root.innerHTML = `<div class="panel-box"><h3>MyTVOnline+ Universal Global Search</h3><p style="color:#9ca3af;font-size:13px;">Type any song, artist, TV channel, sports match, movie, or web series in the top bar to search Music (Spotify/Tidal/Qobuz/FLAC), Live TV/EPG, and 4K Cinema at once.</p></div>`;
      return;
    }
    root.innerHTML = `<p style="color:#10b981;">Searching Music + Live TV/EPG + 4K Cinema for "${q}"...</p>`;
    const [mRes, cRes] = await Promise.all([
      subsonicGet("search3", { query: q, songCount: "18", albumCount: "6", artistCount: "6" }).catch(() => null),
      bhavinApi(`/bhavin/cinema/search?q=${encodeURIComponent(q)}`).catch(() => null),
    ]);
    const songs = mRes?.searchResult3?.song || [];
    const tvMatches = state.channels.filter((c) => `${c.name} ${c.group} ${c.now?.title || ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 18);
    const movies = [...(cRes?.movies || []), ...(cRes?.series || [])].slice(0, 18);

    root.innerHTML = `
      <h3 class="section-title">🎵 Songs (${songs.length})</h3>
      <div class="channel-list" id="sr-songs"></div>
      <h3 class="section-title">📺 Live TV &amp; EPG (${tvMatches.length})</h3>
      <div class="channel-list" id="sr-tv"></div>
      <h3 class="section-title">🎬 4K Cinema (${movies.length})</h3>
      <div class="grid-cards" id="sr-cin"></div>
    `;
    $("sr-songs").innerHTML = songs.map((s, i) => `
      <div class="channel-row" data-si="${i}">
        <img src="${coverUrl(s.coverArt || s.id)}" />
        <div class="info">
          <div class="title" style="font-weight:800;font-size:13px;">${s.title}</div>
          <div style="font-size:11px;color:#9ca3af;">${s.artist || ""} ${s.comment ? `<span class="badge">${s.comment}</span>` : ""}</div>
        </div>
        <button class="btn">▶</button>
      </div>`).join("");
    $("sr-songs").querySelectorAll("[data-si]").forEach((el) => { el.onclick = () => playTrackList(songs, Number(el.dataset.si)); });

    $("sr-tv").innerHTML = tvMatches.map((ch, i) => `
      <div class="channel-row" data-ti="${i}">
        <img src="${ch.logo || "../assets/icon.png"}" />
        <div class="info">
          <div style="font-weight:800;font-size:13px;">${ch.name}</div>
          <div style="font-size:11px;color:#10b981;">${ch.now?.title || ch.group}</div>
        </div>
        <button class="btn">Live</button>
      </div>`).join("");
    $("sr-tv").querySelectorAll("[data-ti]").forEach((el) => {
      el.onclick = () => {
        const ch = tvMatches[Number(el.dataset.ti)];
        openVideoModal({ title: ch.name, subtitle: ch.now?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.indexOf(ch) });
      };
    });

    $("sr-cin").innerHTML = movies.map((m, i) => `
      <div class="media-card" data-ci="${i}">
        <img src="${m.poster || "../assets/icon.png"}" />
        <div class="meta"><div class="title">${m.name}</div><div class="sub">${m.type.toUpperCase()} · ${m.year || ""}</div></div>
      </div>`).join("");
    $("sr-cin").querySelectorAll("[data-ci]").forEach((el) => {
      el.onclick = () => playCinemaCard(movies[Number(el.dataset.ci)]);
    });
  }

  else if (state.view === "livetv") {
    const groups = ["ALL", ...state.groups.map((g) => g.name)];
    const list = state.channels.filter((c) => {
      if (state.selectedGroup !== "ALL" && c.group !== state.selectedGroup) return false;
      if (state.tvSearch && !`${c.name} ${c.group} ${c.now?.title || ""}`.toLowerCase().includes(state.tvSearch.toLowerCase())) return false;
      return true;
    }).slice(0, 200);
    root.innerHTML = `
      <div style="display:flex;gap:10px;margin-bottom:10px;">
        <input id="tv-filter" class="field" style="max-width:380px;" placeholder="Filter ${state.channels.length} channels or shows..." value="${state.tvSearch}" />
      </div>
      <div class="chips" id="tv-chips">${groups.slice(0, 22).map((g) => `<button class="chip ${g === state.selectedGroup ? "active" : ""}" data-g="${g}">${g}</button>`).join("")}</div>
      <div class="channel-list" id="tv-list"></div>
    `;
    $("tv-filter").oninput = (e) => { state.tvSearch = e.target.value; renderView(); };
    $("tv-chips").querySelectorAll("[data-g]").forEach((b) => { b.onclick = () => { state.selectedGroup = b.dataset.g; renderView(); }; });
    $("tv-list").innerHTML = list.map((ch, idx) => `
      <div class="channel-row" data-idx="${idx}">
        <img src="${ch.logo || "../assets/icon.png"}" />
        <div class="info">
          <div style="font-weight:800;font-size:13px;">${ch.name} <span class="badge">${ch.quality || "HD"}</span>${ch.backupCount ? `<span class="badge">+${ch.backupCount} bkp</span>` : ""}</div>
          <div style="font-size:11px;color:#10b981;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${ch.now?.title || ch.group}</div>
        </div>
        <button class="btn">▶</button>
      </div>`).join("");
    $("tv-list").querySelectorAll("[data-idx]").forEach((el) => {
      el.onclick = () => {
        const ch = list[Number(el.dataset.idx)];
        openVideoModal({ title: ch.name, subtitle: ch.now?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.indexOf(ch) });
      };
    });
  }

  else if (state.view === "epg") {
    const withEpg = state.channels.filter((c) => c.now || c.next).slice(0, 90);
    root.innerHTML = `<h2 class="section-title">📅 TiviMate 2D Cable EPG Timeline (${withEpg.length} live channels)</h2>` + withEpg.map((ch, i) => `
      <div class="epg-row">
        <div class="epg-ch" data-epg="${i}">${ch.name}<div style="font-size:10px;color:#6b7280;margin-top:3px;">${ch.group}</div></div>
        <div class="epg-slots">
          ${ch.now ? `<div class="epg-now" data-epg="${i}"><div style="font-size:10px;color:#10b981;font-weight:800;">● LIVE · ${fmtClock(ch.now.start)}–${fmtClock(ch.now.stop)}</div><div style="font-weight:800;font-size:12.5px;margin-top:3px;">${ch.now.title}</div></div>` : ""}
          ${ch.next ? `<div class="epg-next"><div style="font-size:10px;color:#9ca3af;">UP NEXT · ${fmtClock(ch.next.start)}</div><div style="font-weight:700;font-size:12px;margin-top:3px;">${ch.next.title}</div></div>` : ""}
        </div>
      </div>`).join("");
    root.querySelectorAll("[data-epg]").forEach((el) => {
      el.onclick = () => {
        const ch = withEpg[Number(el.dataset.epg)];
        openVideoModal({ title: ch.name, subtitle: ch.now?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.indexOf(ch) });
      };
    });
  }

  else if (state.view === "multiview") {
    const count = Number(state.mvLayout);
    root.innerHTML = `
      <div class="chips">
        ${[["2","2×"],["4","4× (2×2)"],["6","6× Grid"],["9","9× Studio (3×3)"]].map(([id,lbl]) => `<button class="chip ${state.mvLayout===id?"active":""}" data-l="${id}">${lbl}</button>`).join("")}
        <button class="btn secondary" id="mv-fill-sports">Fill Sports</button>
        <button class="btn secondary" id="mv-fill-indian">Fill Hindi / Gujarati</button>
      </div>
      <div class="mv-grid l${state.mvLayout}" id="mv-grid"></div>
    `;
    root.querySelectorAll("[data-l]").forEach((b) => { b.onclick = () => { state.mvLayout = b.dataset.l; renderView(); }; });
    $("mv-fill-sports").onclick = () => {
      const pool = state.channels.filter((c) => /sport|cricket|sky|tnt|star|willow|ace/i.test(`${c.group} ${c.name}`));
      for (let i = 0; i < 9; i++) state.mvSlots[i] = pool[i] || state.channels[i];
      renderView();
    };
    $("mv-fill-indian").onclick = () => {
      const pool = state.channels.filter((c) => /indian|hindi|gujarati/i.test(`${c.group} ${c.name}`));
      for (let i = 0; i < 9; i++) state.mvSlots[i] = pool[i] || state.channels[i];
      renderView();
    };
    const grid = $("mv-grid");
    for (let i = 0; i < count; i++) {
      const ch = state.mvSlots[i];
      const tile = document.createElement("div");
      tile.className = `mv-tile ${state.mvAudio === i ? "audio-on" : ""}`;
      tile.innerHTML = `<video autoplay playsinline ${state.mvAudio === i ? "" : "muted"}></video><div class="mv-hud"><span>${i + 1}. ${ch?.name || "Empty"}</span><div style="display:flex;gap:4px;"><button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-aud="${i}">${state.mvAudio === i ? "🔊" : "🔇"}</button><button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-nxt="${i}">Next</button></div></div>`;
      grid.appendChild(tile);
      const vid = tile.querySelector("video");
      if (ch?.streams?.[0]?.url) {
        let sIdx = 0;
        const bind = () => {
          const detach = attachStream(vid, ch.streams[sIdx].url, () => {
            if (sIdx + 1 < ch.streams.length) { sIdx += 1; bind(); }
          });
          state.mvInstances.push(detach);
        };
        bind();
      }
      tile.querySelector(`[data-aud="${i}"]`).onclick = (e) => { e.stopPropagation(); state.mvAudio = i; renderView(); };
      tile.querySelector(`[data-nxt="${i}"]`).onclick = (e) => {
        e.stopPropagation();
        const curIdx = state.channels.indexOf(ch);
        state.mvSlots[i] = state.channels[(curIdx + 1 + state.channels.length) % state.channels.length];
        renderView();
      };
    }
  }

  else if (state.view === "cinema") {
    root.innerHTML = `
      <div class="chips">
        ${[["p1_india","Indian Cinema"],["p2_hindi","Desi Hindi"],["p3_gujarati","Gujarati"],["p4_sports","Global &amp; Sports"]].map(([id,lbl]) => `<button class="chip ${state.cinemaProfile===id?"active":""}" data-p="${id}">${lbl}</button>`).join("")}
      </div>
      ${state.cinemaRows.map((row, rIdx) => `
        <h3 class="section-title">${row.title}</h3>
        <div class="grid-cards">${row.items.slice(0, 12).map((it, cIdx) => `
          <div class="media-card" data-r="${rIdx}" data-c="${cIdx}">
            <img src="${it.poster || "../assets/icon.png"}" loading="lazy" />
            <div class="meta"><div class="title">${it.name}</div><div class="sub">${it.year || ""} ${it.imdbRating ? `· ★ ${it.imdbRating}` : ""}</div></div>
          </div>`).join("")}
        </div>`).join("")}
    `;
    root.querySelectorAll("[data-p]").forEach((b) => { b.onclick = () => { state.cinemaProfile = b.dataset.p; renderView(); }; });
    root.querySelectorAll("[data-r]").forEach((el) => {
      el.onclick = () => playCinemaCard(state.cinemaRows[Number(el.dataset.r)].items[Number(el.dataset.c)]);
    });
  }

  else if (state.view === "ai") {
    const mixes = state.aiData?.mixes || [];
    root.innerHTML = `
      <div class="panel-box">
        <div style="color:#10b981;font-size:11px;font-weight:800;">AI TASTE DNA</div>
        <h2 style="margin:4px 0 8px;">${state.aiData?.analytics?.personality || "Personalized Hi-Res Bollywood & Gujarati Mixes"}</h2>
        <div style="display:flex;gap:8px;">
          <input id="ai-prompt" class="field" placeholder="e.g. Rainy drive Arijit, Gujarati Garba, 90s Kumar Sanu..." />
          <button id="ai-gen" class="btn">Generate &amp; Play</button>
        </div>
      </div>
      <div class="channel-list">${mixes.map((m, i) => `
        <div class="channel-row" data-mix="${i}">
          <div class="info"><div style="font-weight:800;font-size:14px;">${m.title}</div><div style="font-size:11.5px;color:#9ca3af;">${m.subtitle} (${m.tracks?.length || 0} Hi-Res tracks)</div></div>
          <button class="btn">▶ Play</button>
        </div>`).join("")}
      </div>`;
    root.querySelectorAll("[data-mix]").forEach((el) => {
      el.onclick = () => playTrackList(mixes[Number(el.dataset.mix)].tracks || [], 0);
    });
    $("ai-gen").onclick = async () => {
      const p = $("ai-prompt").value.trim();
      if (!p) return;
      const res = await bhavinApi(`/bhavin/ai-playlists?prompt=${encodeURIComponent(p)}`);
      if (res?.mix?.tracks?.length) playTrackList(res.mix.tracks, 0);
    };
  }

  else if (state.view === "dsp") {
    root.innerHTML = `
      <div class="panel-box">
        <div style="color:#10b981;font-size:11px;font-weight:800;">SYMFONIUM 10-BAND WEBAUDIO HARDWARE DSP</div>
        <h2 style="margin:4px 0 10px;">Live Desktop Equalizer &amp; AutoEQ Headphone Profiles</h2>
        <div class="chips" id="dsp-chips">${DSP_PRESETS.map((p) => `<button class="chip ${state.dspPreset===p.id?"active":""}" data-pid="${p.id}">${p.name} (${p.tag})</button>`).join("")}</div>
        <div class="dsp-rack">${EQ_FREQS.map((f, i) => `
          <div class="dsp-band">
            <div style="font-size:11px;color:#10b981;font-weight:800;" id="db-${i}">${state.dspBands[i] > 0 ? "+" : ""}${state.dspBands[i]} dB</div>
            <input type="range" min="-12" max="12" step="0.5" value="${state.dspBands[i]}" data-bi="${i}" />
            <div style="font-size:10px;color:#9ca3af;">${f >= 1000 ? `${f/1000}k` : f}Hz</div>
          </div>`).join("")}
        </div>
      </div>`;
    root.querySelectorAll("[data-pid]").forEach((b) => {
      b.onclick = () => {
        const p = DSP_PRESETS.find((x) => x.id === b.dataset.pid);
        if (p) { state.dspPreset = p.id; applyWebAudioBands(p.bands); renderView(); }
      };
    });
    root.querySelectorAll("[data-bi]").forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.bi);
        const v = Number(inp.value);
        state.dspBands[idx] = v;
        state.dspPreset = "custom";
        applyWebAudioBands(state.dspBands);
        $(`db-${idx}`).textContent = `${v > 0 ? "+" : ""}${v} dB`;
      };
    });
  }

  else if (state.view === "sync") {
    const signed = Boolean(state.nuvio?.accessToken);
    root.innerHTML = `
      <div class="panel-box">
        <div style="color:#10b981;font-size:11px;font-weight:800;">OFFICIAL NUVIO CLOUD SYNC (api.nuvio.tv)</div>
        <h2 style="margin:4px 0 8px;">${signed ? `Connected · ${state.nuvio.email}` : "Sign In with Your Nuvio Account"}</h2>
        <p style="color:#9ca3af;font-size:12.5px;">Syncs Watch Progress, Watchlist, Profiles, IPTV Favorites, Hidden Channels, 9× Multiview &amp; DSP seamlessly across Android Phone, Android TV, iPhone/iPad, Windows PC &amp; MacBook.</p>
        ${signed ? `
          <div style="display:flex;gap:10px;margin-top:10px;">
            <button id="nuv-sync-now" class="btn">Sync Now (2-Way)</button>
            <button id="nuv-out" class="btn danger">Sign Out Nuvio</button>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:8px;max-width:420px;margin-top:10px;">
            <input id="nuv-email" class="field" placeholder="Nuvio email" />
            <input id="nuv-pass" class="field" type="password" placeholder="Nuvio password" />
            <button id="nuv-in" class="btn">Sign In &amp; Sync All Devices</button>
          </div>
        `}
        <div id="nuv-status" style="color:#10b981;font-size:12px;margin-top:10px;"></div>
      </div>`;
    if (signed) {
      $("nuv-sync-now").onclick = async () => { const r = await nuvioSyncNow(); $("nuv-status").textContent = r.msg; };
      $("nuv-out").onclick = () => { state.nuvio = null; localStorage.removeItem("bhavin_nuvio"); renderView(); };
    } else {
      $("nuv-in").onclick = async () => {
        $("nuv-status").textContent = "Signing into api.nuvio.tv...";
        const r = await nuvioSignIn($("nuv-email").value, $("nuv-pass").value);
        $("nuv-status").textContent = r.msg;
        if (r.ok) renderView();
      };
    }
  }

  else if (state.view === "servers" && isAdmin()) {
    const apps = [
      ["Music Assistant", "https://ma.bhavin.lat"],
      ["Navidrome FLAC", "https://music.bhavin.lat"],
      ["Audiobookshelf", "https://audiobookshelf.bhavin.lat"],
      ["AudioMuse-AI", "https://audiomuse.bhavin.lat"],
      ["Lidarr", "https://lidarr.bhavin.lat"],
      ["SoulSync", "https://soulsync.bhavin.lat"],
      ["Home Assistant", "https://ha.bhavin.lat"],
      ["Immich Photos", "https://immich.bhavin.lat"],
    ];
    root.innerHTML = `<h2 class="section-title">🖥 Admin 3-VPS Launcher (Personal Edition)</h2><div class="channel-list">${apps.map(([n, u]) => `<div class="channel-row" data-ext="${u}"><div class="info"><div style="font-weight:800;">${n}</div><div style="font-size:11px;color:#9ca3af;">${u}</div></div><button class="btn secondary">Open ↗</button></div>`).join("")}</div>`;
    root.querySelectorAll("[data-ext]").forEach((el) => { el.onclick = () => window.bhavinDesktop.openExternal(el.dataset.ext); });
  }
}

async function playCinemaCard(card) {
  const id = card.imdbId || card.id;
  const target = card.type === "series" ? `${id}:1:1` : id;
  const res = await bhavinApi(`/bhavin/cinema/streams?type=${card.type}&id=${encodeURIComponent(target)}`);
  const streams = (res?.streams || []).map((s) => ({
    url: s.url,
    label: [s.resolution, ...(s.hdr || []), ...(s.audio || []), s.size].filter(Boolean).join(" · "),
  }));
  if (streams.length) {
    openVideoModal({
      title: card.name,
      subtitle: card.year || "",
      isLive: false,
      sources: streams,
      imdbId: id,
      season: card.type === "series" ? 1 : undefined,
      episode: card.type === "series" ? 1 : undefined,
    });
  }
}

// ---- Login & Bootstrap ----
async function performLogin(url, username, password) {
  const cleanUrl = (url || MA_BASE).replace(/\/+$/, "");
  const r = await fetch(`${cleanUrl}/rest/ping.view?u=${encodeURIComponent(username)}&p=${encodeURIComponent(password)}&v=1.16.1&c=bhavin-desktop&f=json`);
  const j = await r.json();
  if (j?.["subsonic-response"]?.status !== "ok") {
    throw new Error(j?.["subsonic-response"]?.error?.message || "Invalid username or password");
  }
  let maToken = "";
  try {
    const tr = await fetch("https://ma.bhavin.lat/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credentials: { username, password } }),
    });
    const tj = await tr.json();
    maToken = tj?.access_token || "";
  } catch {}
  state.auth = { url: cleanUrl, username, password, maToken };
  localStorage.setItem("bhavin_auth", JSON.stringify(state.auth));
  $("login-overlay").style.display = "none";
  $("user-pill").textContent = `Signed in: ${username}`;
  $("nav-servers").style.display = isAdmin() ? "flex" : "none";
  $("edition-badge").textContent = `v4.1 · ${isAdmin() ? "Personal" : "Super-App"}`;
  await loadAllData();
}

// ---- Wire Controls & Boot ----
window.addEventListener("DOMContentLoaded", async () => {
  try {
    if (window.bhavinDesktop?.getBuildConfig) {
      state.buildCfg = await window.bhavinDesktop.getBuildConfig();
    } else if (window.BHAVIN_PWA_CONFIG) {
      state.buildCfg = window.BHAVIN_PWA_CONFIG;
    }
  } catch {}
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.onclick = () => { state.view = b.dataset.view; renderView(); };
  });
  $("global-search-btn").onclick = () => { state.view = "search"; renderView(); };
  $("global-search").onkeydown = (e) => { if (e.key === "Enter") { state.view = "search"; renderView(); } };
  $("quick-sync-btn").onclick = async () => {
    if (!state.nuvio?.accessToken) { state.view = "sync"; renderView(); return; }
    await nuvioSyncNow();
  };
  $("logout-btn").onclick = () => {
    localStorage.removeItem("bhavin_auth");
    state.auth = null;
    $("login-overlay").style.display = "flex";
  };

  // Audio bar controls
  const aEl = $("audio-el");
  $("audio-play").onclick = () => { if (aEl.paused) { aEl.play(); $("audio-play").textContent = "⏸"; } else { aEl.pause(); $("audio-play").textContent = "▶"; } };
  $("audio-prev").onclick = () => { if (state.queue.length) playTrackList(state.queue, (state.qIdx - 1 + state.queue.length) % state.queue.length); };
  $("audio-next").onclick = () => { if (state.queue.length) playTrackList(state.queue, (state.qIdx + 1) % state.queue.length); };
  aEl.ontimeupdate = () => {
    if (aEl.duration) {
      $("audio-seek").value = String(Math.round((aEl.currentTime / aEl.duration) * 100));
      $("audio-time").textContent = `${fmtTime(aEl.currentTime)} / ${fmtTime(aEl.duration)}`;
    }
  };
  $("audio-seek").oninput = () => { if (aEl.duration) aEl.currentTime = (Number($("audio-seek").value) / 100) * aEl.duration; };
  aEl.onended = () => { if (state.qIdx + 1 < state.queue.length) playTrackList(state.queue, state.qIdx + 1); };

  // Video modal controls + IntroDB Auto-Skip check
  const vEl = $("video-el");
  $("vid-close").onclick = closeVideoModal;
  $("vid-toggle").onclick = () => { if (vEl.paused) { vEl.play(); $("vid-toggle").textContent = "Pause"; } else { vEl.pause(); $("vid-toggle").textContent = "Play"; } };
  $("vid-rew").onclick = () => { vEl.currentTime = Math.max(0, vEl.currentTime - 10); };
  $("vid-fwd").onclick = () => { vEl.currentTime = vEl.currentTime + 10; };
  $("vid-live").onclick = () => { if (vEl.seekable.length) vEl.currentTime = vEl.seekable.end(vEl.seekable.length - 1); };
  $("vid-next-src").onclick = () => { if (state.vidCtx) startMainSource((state.vidCtx.idx + 1) % state.vidCtx.sources.length, "Switched backup"); };
  $("vid-pip").onclick = () => { try { vEl.requestPictureInPicture(); } catch {} };
  $("vid-fs").onclick = () => { try { $("video-modal").requestFullscreen(); } catch {} };
  vEl.ontimeupdate = () => {
    if (!state.vidCtx?.isLive && vEl.duration) {
      $("vid-seek").value = String(Math.round((vEl.currentTime / vEl.duration) * 100));
      $("vid-time").textContent = `${fmtTime(vEl.currentTime)} / ${fmtTime(vEl.duration)}`;
      const ms = vEl.currentTime * 1000;
      const seg = state.skipSegs?.intro || state.skipSegs?.recap || state.skipSegs?.outro;
      const btn = $("skip-intro-btn");
      if (seg && ms >= (seg.start_ms || 0) && ms < (seg.end_ms || 0) - 1000) {
        btn.style.display = "block";
        btn.onclick = () => { vEl.currentTime = (seg.end_ms || 0) / 1000; btn.style.display = "none"; };
      } else {
        btn.style.display = "none";
      }
    }
  };
  $("vid-seek").oninput = () => { if (!state.vidCtx?.isLive && vEl.duration) vEl.currentTime = (Number($("vid-seek").value) / 100) * vEl.duration; };

  // Login submit
  $("login-btn").onclick = async () => {
    $("login-err").textContent = "";
    try {
      await performLogin($("login-url").value, $("login-user").value.trim(), $("login-pass").value);
    } catch (e) {
      $("login-err").textContent = e.message || "Sign in failed";
    }
  };

  if (state.auth?.username && state.auth?.password) {
    try { await performLogin(state.auth.url, state.auth.username, state.auth.password); return; } catch {}
  }
  if (state.buildCfg.edition === "personal" && state.buildCfg.autoUser && state.buildCfg.autoPass) {
    $("login-user").value = state.buildCfg.autoUser;
    $("login-pass").value = state.buildCfg.autoPass;
    try { await performLogin(MA_BASE, state.buildCfg.autoUser, state.buildCfg.autoPass); } catch {}
  }
});
