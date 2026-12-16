/* Bhavin Desktop & iOS PWA Super-App v6.1 — Windows (.exe), MacBook (.dmg) & iPhone/iPad (PWA)
 * SmartTube Highlights/Trailers, ERDB Rated Cinema & Actors, Real-LLM AI,
 * Multi-Language Profiles (Gujarati/Hindi/Kannada/Bhojpuri/English),
 * TiviMate 9x + 1+5 Focus + 20 Saved Multiview Setups, EPG Search & Nuvio Cloud Sync!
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
  const sep = path.includes("?") ? "&" : "?";
  const authQs = !state.auth?.maToken && state.auth?.username
    ? `${sep}u=${encodeURIComponent(state.auth.username)}&p=${encodeURIComponent(state.auth.password || "")}`
    : "";
  const r = await fetch(`${base}${path}${authQs}`, { ...opts, headers });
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
function wrapVpnStreamUrl(rawUrl) {
  const clean = (rawUrl || "").trim();
  if (!clean || !clean.startsWith("http://")) return clean;
  if (/^http:\/\/(127\.|10\.|192\.168\.|100\.|localhost)/i.test(clean)) return clean;
  if (clean.includes("bhavin.lat") || clean.includes("/bhavin/vpn-stream")) return clean;
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  const qs = new URLSearchParams({
    url: clean,
    u: state.auth?.username || "",
    p: state.auth?.password || "",
  });
  return `${base}/bhavin/vpn-stream?${qs.toString()}`;
}
function rankCinemaStreams(list) {
  const score = (s) => {
    const langs = (s.languages || []).join(" ").toLowerCase();
    const hay = `${s.name || ""} ${s.label || ""} ${langs} ${(s.audio || []).join(" ")}`.toLowerCase();
    let sc = 0;
    if (/gujarati|\bguj\b/.test(hay)) sc += 320;
    if (/hindi|\bhin\b|bollywood/.test(hay)) sc += 260;
    if (/dual[\s._-]?audio|multi[\s._-]?audio/.test(hay)) sc += 140;
    if (s.cached) sc += 120;
    const res = String(s.resolution || "").toLowerCase();
    if (res.includes("2160") || res.includes("4k")) sc += 95;
    else if (res.includes("1080")) sc += 75;
    else if (res.includes("720")) sc += 45;
    if (/atmos|truehd|dts|dd\+|eac3|5\.1/.test(hay)) sc += 25;
    return sc;
  };
  return [...list].sort((a, b) => score(b) - score(a));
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

// ---- Video Stream Attach Helper (HLS + MPEG-TS + Direct MP4/MKV + PrivadoVPN HTTP Tunnel) ----
function attachStream(videoEl, rawUrl, onError) {
  let hls = null;
  let ts = null;
  const url = wrapVpnStreamUrl(rawUrl);
  const probe = (rawUrl || url || "").toLowerCase();
  const isM3u8 = probe.includes(".m3u8");
  const isTs = probe.includes(".ts") || (!probe.includes(".mp4") && !probe.includes(".mkv") && !isM3u8 && /:\d+\/|^http/.test(probe) && !probe.includes("mediaflow"));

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

const LANG_PRESETS = [
  { id: "gu,hi,en", label: "GU+HI", title: "Gujarati + Hindi + English" },
  { id: "bho,hi,en", label: "BHO+HI", title: "Bihari/Bhojpuri + Hindi + English" },
  { id: "kn,hi,en", label: "KN+HI", title: "Kannada + Hindi + English" },
  { id: "hi,gu,kn,bho,en", label: "ALL IN", title: "All Indian + English" },
];

function getPreferredLangs() {
  try {
    const saved = localStorage.getItem("bhavin_langs");
    if (saved) return saved.split(",").filter(Boolean);
  } catch {}
  const u = (state.auth?.username || "").toLowerCase();
  if (u.includes("sharad")) return ["bho", "hi", "en"];
  if (u.includes("mrugesh")) return ["kn", "hi", "en"];
  return ["gu", "hi", "en"];
}

function setPreferredLangs(arr) {
  try { localStorage.setItem("bhavin_langs", arr.join(",")); } catch {}
  const btn = $("lang-cycle-btn");
  if (btn) btn.textContent = `🌐 ${arr.slice(0, 2).join("+").toUpperCase()}`;
}

function getSavedMvPresets() {
  try { return JSON.parse(localStorage.getItem("bhavin_mv_presets") || "[]"); } catch { return []; }
}
function saveMvPresets(list) {
  try { localStorage.setItem("bhavin_mv_presets", JSON.stringify(list.slice(0, 20))); } catch {}
}

function openSmartTubeInApp({ videoId, highlightQuery, title }) {
  const modal = $("video-modal");
  const vEl = $("video-el");
  try { vEl.pause(); vEl.style.display = "none"; } catch {}
  let frame = $("st-iframe");
  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = "st-iframe";
    frame.style.cssText = "width:100%;height:100%;border:0;background:#000;";
    frame.allow = "autoplay; fullscreen; encrypted-media";
    frame.allowFullscreen = true;
    vEl.parentNode.insertBefore(frame, vEl.nextSibling);
  }
  frame.style.display = "block";
  $("vid-title").textContent = title || "SmartTube In-App Player";
  $("vid-sub").textContent = "SmartTube Engine · SponsorBlock & Zero Ads";
  modal.classList.add("open");
  const playNativeOrEmbed = (vid) => {
    const hlsUrl = `${MA_BASE}/bhavin/yt-hls/master.m3u8?v=${encodeURIComponent(vid)}&max=1`;
    if (frame) frame.style.display = "none";
    vEl.style.display = "block";
    attachStream(vEl, hlsUrl, () => {
      // Seamless fallback to patched SmartTube iframe if native HLS fails
      try { vEl.pause(); vEl.style.display = "none"; } catch {}
      frame.style.display = "block";
      frame.src = `${MA_BASE}/bhavin/smarttube/player?v=${encodeURIComponent(vid)}&q=highres`;
    });
  };
  if (videoId) {
    playNativeOrEmbed(videoId);
  } else if (highlightQuery) {
    $("vid-sub").textContent = "Resolving Official Highlights...";
    bhavinApi(`/bhavin/sports/highlight?q=${encodeURIComponent(highlightQuery)}`).then((res) => {
      const top = res?.videos?.[0];
      if (top?.ytId) {
        $("vid-title").textContent = top.title || title;
        $("vid-sub").textContent = `${top.channel || "Official"} · SmartTube Native 4K/HD`;
        playNativeOrEmbed(top.ytId);
      } else {
        $("vid-sub").textContent = "No official highlights found yet";
      }
    });
  }
}

// ---- Data Loaders ----
async function loadAllData() {
  const langs = getPreferredLangs();
  setPreferredLangs(langs);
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
    const cRes = await bhavinApi(`/bhavin/cinema/home?langs=${encodeURIComponent(langs.join(","))}`);
    state.cinemaRows = cRes?.rows || [];
  } catch {}
  try {
    state.aiData = await bhavinApi(`/bhavin/ai-playlists?langs=${encodeURIComponent(langs.join(","))}`);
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
    root.innerHTML = `<p style="color:#10b981;">Searching Music + Podcasts + Audiobooks + Live TV/EPG + 4K Cinema for "${q}"...</p>`;
    const [mRes, cRes, abRes, podRes] = await Promise.all([
      subsonicGet("search3", { query: q, songCount: "18", albumCount: "6", artistCount: "6" }).catch(() => null),
      bhavinApi(`/bhavin/cinema/search?q=${encodeURIComponent(q)}`).catch(() => null),
      bhavinApi(`/bhavin/audiobooks/search?q=${encodeURIComponent(q)}`).catch(() => null),
      bhavinApi("/bhavin/podcasts/graphql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: "query($term:String){search(term:$term){podcastSeries{uuid name authorName imageUrl} podcastEpisodes{uuid name audioUrl duration}}}",
          variables: { term: q },
        }),
      }).catch(() => null),
    ]);
    const songs = mRes?.searchResult3?.song || [];
    const tvMatches = state.channels.filter((c) => `${c.name} ${c.group} ${c.now?.title || ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 18);
    const movies = [...(cRes?.movies || []), ...(cRes?.series || [])].slice(0, 18);
    const podcasts = (podRes?.data?.search?.podcastSeries || []).slice(0, 12);
    const books = (abRes?.books || []).slice(0, 12);

    root.innerHTML = `
      <h3 class="section-title">🎵 Songs (${songs.length})</h3>
      <div class="channel-list" id="sr-songs"></div>
      <h3 class="section-title">🎙 Podcasts (${podcasts.length})</h3>
      <div class="channel-list" id="sr-pods"></div>
      <h3 class="section-title">📚 Streaming Audiobooks (${books.length})</h3>
      <div class="channel-list" id="sr-books"></div>
      <h3 class="section-title">📺 Live TV &amp; EPG (${tvMatches.length})</h3>
      <div class="channel-list" id="sr-tv"></div>
      <h3 class="section-title">🎬 4K Cinema (${movies.length})</h3>
      <div class="grid-cards" id="sr-cin"></div>
    `;
    $("sr-pods").innerHTML = podcasts.map((p, i) => `
      <div class="channel-row" data-podi="${i}">
        <img src="${p.imageUrl || "../assets/icon.png"}" />
        <div class="info">
          <div style="font-weight:800;font-size:13px;">${p.name}</div>
          <div style="font-size:11px;color:#10b981;">${p.authorName || "Podcast · Live Stream"}</div>
        </div>
        <button class="btn">▶ Latest</button>
      </div>`).join("") || `<div style="color:#6b7280;font-size:12px;">No podcasts found</div>`;
    $("sr-pods").querySelectorAll("[data-podi]").forEach((el) => {
      el.onclick = async () => {
        const p = podcasts[Number(el.dataset.podi)];
        const detail = await bhavinApi("/bhavin/podcasts/graphql", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: "query($uuid:ID){getPodcastSeries(uuid:$uuid){name imageUrl episodes{uuid name audioUrl duration}}}",
            variables: { uuid: p.uuid },
          }),
        }).catch(() => null);
        const eps = detail?.data?.getPodcastSeries?.episodes || [];
        if (eps[0]?.audioUrl) {
          const aEl = $("audio-el");
          ensureWebAudioDsp();
          if (audioCtx?.state === "suspended") audioCtx.resume();
          aEl.src = eps[0].audioUrl;
          aEl.play().catch(() => {});
          $("audio-title").textContent = eps[0].name;
          $("audio-artist").textContent = `${p.name} · Podcast`;
          $("audio-art").src = p.imageUrl || "../assets/icon.png";
          $("audio-play").textContent = "⏸";
        }
      };
    });
    $("sr-books").innerHTML = books.map((b, i) => `
      <div class="channel-row" data-bki="${i}">
        <img src="${b.coverUrl || "../assets/icon.png"}" />
        <div class="info">
          <div style="font-weight:800;font-size:13px;">${b.title}</div>
          <div style="font-size:11px;color:#10b981;">${b.author || "Audiobook"} · Zero-Disk Stream</div>
        </div>
        <button class="btn">▶ Listen</button>
      </div>`).join("") || `<div style="color:#6b7280;font-size:12px;">No audiobooks found</div>`;
    $("sr-books").querySelectorAll("[data-bki]").forEach((el) => {
      el.onclick = async () => {
        const b = books[Number(el.dataset.bki)];
        const det = await bhavinApi(`/bhavin/audiobooks/book?id=${encodeURIComponent(b.id)}`).catch(() => null);
        const f0 = det?.book?.files?.[0];
        if (f0?.streamUrl) {
          const aEl = $("audio-el");
          ensureWebAudioDsp();
          if (audioCtx?.state === "suspended") audioCtx.resume();
          aEl.src = f0.streamUrl;
          aEl.play().catch(() => {});
          $("audio-title").textContent = `${b.title} · ${f0.title || "Ch 1"}`;
          $("audio-artist").textContent = `${b.author || "Audiobook"} · Stream`;
          $("audio-art").src = b.coverUrl || "../assets/icon.png";
          $("audio-play").textContent = "⏸";
        }
      };
    });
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
    const q = (state.tvSearch || "").trim().toLowerCase();
    const list = state.channels.filter((c) => {
      if (q) {
        return `${c.name} ${c.group} ${c.now?.title || ""} ${c.next?.title || ""}`.toLowerCase().includes(q);
      }
      if (state.selectedGroup !== "ALL" && c.group !== state.selectedGroup) return false;
      return true;
    }).slice(0, 220);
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
    const eq = (state.epgSearch || "").trim().toLowerCase();
    const withEpg = state.channels
      .filter((c) => (c.now || c.next) && (!eq || `${c.name} ${c.group} ${c.now?.title || ""} ${c.next?.title || ""}`.toLowerCase().includes(eq)))
      .slice(0, 120);
    root.innerHTML = `
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">
        <h2 class="section-title" style="margin:0;">📅 TiviMate 2D Cable EPG (${withEpg.length} live)</h2>
        <input id="epg-filter" class="field" style="max-width:340px;" placeholder="Search EPG shows, sports, movies or channels..." value="${state.epgSearch || ""}" />
      </div>` + withEpg.map((ch, i) => `
      <div class="epg-row">
        <div class="epg-ch" data-epg="${i}">${ch.name}<div style="font-size:10px;color:#6b7280;margin-top:3px;">${ch.group}</div></div>
        <div class="epg-slots">
          ${ch.now ? `<div class="epg-now" data-epg="${i}"><div style="font-size:10px;color:#10b981;font-weight:800;">● LIVE · ${fmtClock(ch.now.start)}–${fmtClock(ch.now.stop)}</div><div style="font-weight:800;font-size:12.5px;margin-top:3px;">${ch.now.title}</div></div>` : ""}
          ${ch.next ? `<div class="epg-next"><div style="font-size:10px;color:#9ca3af;">UP NEXT · ${fmtClock(ch.next.start)}</div><div style="font-weight:700;font-size:12px;margin-top:3px;">${ch.next.title}</div></div>` : ""}
        </div>
      </div>`).join("");
    $("epg-filter").oninput = (e) => { state.epgSearch = e.target.value; renderView(); };
    root.querySelectorAll("[data-epg]").forEach((el) => {
      el.onclick = () => {
        const ch = withEpg[Number(el.dataset.epg)];
        openVideoModal({ title: ch.name, subtitle: ch.now?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.indexOf(ch) });
      };
    });
  }

  else if (state.view === "multiview") {
    const count = state.mvLayout === "1+5" ? 6 : Number(state.mvLayout);
    const savedPresets = getSavedMvPresets();
    root.innerHTML = `
      <div class="chips">
        ${[["2","2×"],["4","4× (2×2)"],["6","6× Grid"],["1+5","1+5 Focus"],["9","9× Studio (3×3)"]].map(([id,lbl]) => `<button class="chip ${state.mvLayout===id?"active":""}" data-l="${id}">${lbl}</button>`).join("")}
        <button class="btn secondary" id="mv-fill-sports">Fill Sports</button>
        <button class="btn secondary" id="mv-fill-indian">Fill Indian</button>
        <button class="btn" id="mv-save-preset">💾 Save Setup (${savedPresets.length}/20)</button>
      </div>
      ${savedPresets.length ? `<div class="chips" style="margin-bottom:8px;">${savedPresets.map((p, idx) => `<button class="chip" data-mvload="${idx}">★ ${p.name} (${p.layout})</button>`).join("")}</div>` : ""}
      <div class="mv-grid l${state.mvLayout === "1+5" ? "6" : state.mvLayout}" id="mv-grid"></div>
    `;
    root.querySelectorAll("[data-l]").forEach((b) => { b.onclick = () => { state.mvLayout = b.dataset.l; renderView(); }; });
    $("mv-save-preset").onclick = () => {
      const list = getSavedMvPresets();
      const nm = `Setup #${list.length + 1} (${state.mvLayout})`;
      list.unshift({ name: nm, layout: state.mvLayout, ids: state.mvSlots.map((c) => c?.id || "") });
      saveMvPresets(list);
      renderView();
    };
    root.querySelectorAll("[data-mvload]").forEach((b) => {
      b.onclick = () => {
        const pr = savedPresets[Number(b.dataset.mvload)];
        if (!pr) return;
        const byId = new Map(state.channels.map((c) => [c.id, c]));
        state.mvLayout = pr.layout || "6";
        for (let i = 0; i < 9; i++) state.mvSlots[i] = byId.get(pr.ids[i]) || state.mvSlots[i];
        renderView();
      };
    });
    $("mv-fill-sports").onclick = () => {
      const pool = state.channels.filter((c) => /sport|cricket|sky sports|tnt sport|star sports|willow|ace/i.test(`${c.group} ${c.name}`) && !/cinema|news|colors/i.test(c.name));
      for (let i = 0; i < 9; i++) state.mvSlots[i] = pool[i] || state.channels[i];
      renderView();
    };
    $("mv-fill-indian").onclick = () => {
      const pool = state.channels.filter((c) => /indian|hindi|gujarati|kannada|bihari|bhojpuri/i.test(`${c.group} ${c.name}`));
      for (let i = 0; i < 9; i++) state.mvSlots[i] = pool[i] || state.channels[i];
      renderView();
    };
    const grid = $("mv-grid");
    for (let i = 0; i < count; i++) {
      const ch = state.mvSlots[i];
      const tile = document.createElement("div");
      tile.className = `mv-tile ${state.mvAudio === i ? "audio-on" : ""}`;
      if (state.mvLayout === "1+5" && i === 0) tile.style.gridColumn = "span 2";
      tile.innerHTML = `<video autoplay playsinline ${state.mvAudio === i ? "" : "muted"}></video><div class="mv-hud"><span>${i + 1}. ${ch?.name || "Empty"}</span><div style="display:flex;gap:4px;">${i > 0 ? `<button class="btn secondary" style="padding:3px 7px;font-size:10px;background:#f59e0b;color:#000;" data-main="${i}">★Main</button>` : ""}<button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-aud="${i}">${state.mvAudio === i ? "🔊" : "🔇"}</button><button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-nxt="${i}">Next</button></div></div>`;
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
      const mBtn = tile.querySelector(`[data-main="${i}"]`);
      if (mBtn) {
        mBtn.onclick = (e) => {
          e.stopPropagation();
          const tmp = state.mvSlots[0];
          state.mvSlots[0] = state.mvSlots[i];
          state.mvSlots[i] = tmp;
          state.mvAudio = 0;
          renderView();
        };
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

  else if (state.view === "sports") {
    root.innerHTML = `
      <div class="panel-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="color:#10b981;font-size:11px;font-weight:900;">NUVIO+IPTV &amp; MYTVONLINE3 GAME DAY SPORTS HUB</div>
            <h2 style="margin:4px 0 0;">Live Scores, League Tables &amp; Auto-Matched IPTV Channels</h2>
          </div>
          <div style="display:flex;gap:8px;">
            <button id="sp-table-btn" class="btn secondary">🏆 EPL Table</button>
            <button id="sp-refresh-btn" class="btn">↻ Refresh Live</button>
          </div>
        </div>
        <div class="chips" style="margin-top:10px;">
          ${[["all","All Sports"],["cricket","Cricket Live"],["soccer/eng.1","Premier League"],["soccer/uefa.champions","UCL"],["soccer/esp.1","LaLiga"],["basketball/nba","NBA"],["football/nfl","NFL"],["hockey/nhl","NHL"],["racing/f1","F1"],["mma/ufc","UFC"]].map(([id,lbl]) => `<button class="chip ${(state.sportsLeague||"all")===id?"active":""}" data-splg="${id}">${lbl}</button>`).join("")}
        </div>
      </div>
      <div id="sp-body" class="channel-list" style="margin-top:12px;"><div style="color:#9ca3af;">Loading live matches...</div></div>
    `;
    const loadSportsView = async () => {
      const lg = state.sportsLeague || "all";
      const box = $("sp-body");
      if (!box) return;
      const evs = [];
      if (lg === "all" || lg === "cricket") {
        try {
          const cr = await bhavinApi("/bhavin/sports?league=cricket&day=0");
          if (cr?.events) evs.push(...cr.events);
        } catch {}
      }
      const espnMap = [
        ["soccer/eng.1", "Premier League", ["sky sports premier","sky sports main","tnt sports","usa network","peacock","bein","star sports"]],
        ["soccer/uefa.champions", "Champions League", ["tnt sports","cbs sports","paramount","sony ten","sony sports","bein"]],
        ["soccer/esp.1", "LaLiga", ["laliga","premier sports","espn","bein"]],
        ["basketball/nba", "NBA", ["nba","tnt","espn","sky sports arena"]],
        ["football/nfl", "NFL", ["nfl","sky sports nfl","espn","fox","cbs","nbc"]],
        ["hockey/nhl", "NHL", ["nhl","espn","tnt","sportsnet"]],
        ["racing/f1", "Formula 1", ["sky sports f1","f1","espn"]],
        ["mma/ufc", "UFC", ["ufc","tnt sports","espn","sony ten"]],
      ].filter(([id]) => lg === "all" || lg === id);
      await Promise.all(espnMap.map(async ([path, label, kws]) => {
        try {
          const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard`);
          const d = await r.json();
          for (const ev of (d.events || []).slice(0, 12)) {
            const comp = (ev.competitions || [])[0] || {};
            const cs = comp.competitors || [];
            const hm = cs.find((c) => c.homeAway === "home") || cs[0] || {};
            const aw = cs.find((c) => c.homeAway === "away") || cs[1] || {};
            const hName = hm.team?.shortDisplayName || hm.athlete?.displayName || ev.name || "";
            const aName = aw.team?.shortDisplayName || aw.athlete?.displayName || "";
            const st = ev.status?.type?.state || "pre";
            const matched = state.channels.filter((ch) => {
              const nm = (ch.name || "").toLowerCase();
              const gp = (ch.group || "").toLowerCase();
              if (/colors|india today|india tv|dd national|sky cinema|sky news|fox news|bbc news|cnn|star plus|sony max/.test(nm)) return false;
              if (!/sport|cricket|acestream/.test(gp) && !/sky sports|tnt sport|star sports|espn|willow|bein|dazn|ufc|f1/.test(nm)) return false;
              return kws.some((k) => nm.includes(k));
            }).slice(0, 3);
            evs.push({
              leagueName: label,
              status: st,
              statusText: ev.status?.type?.shortDetail || "",
              homeTeam: hName,
              awayTeam: aName,
              homeScore: hm.score || "",
              awayScore: aw.score || "",
              channels: matched,
              highlightQuery: `${hName} vs ${aName} ${label} highlights`,
            });
          }
        } catch {}
      }));
      evs.sort((a, b) => ({ in: 0, pre: 1, post: 2 }[a.status] ?? 1) - ({ in: 0, pre: 1, post: 2 }[b.status] ?? 1));
      if (!evs.length) {
        box.innerHTML = `<div class="panel-box" style="color:#9ca3af;">No matches found for this filter right now.</div>`;
        return;
      }
      box.innerHTML = evs.slice(0, 40).map((ev, idx) => `
        <div class="channel-row" style="align-items:flex-start;flex-direction:column;gap:6px;">
          <div style="display:flex;justify-content:space-between;width:100%;">
            <span style="font-size:11px;font-weight:900;color:${ev.status==="in"?"#ef4444":"#10b981"};">${ev.status==="in"?"● LIVE · ":""}${ev.leagueName} · ${ev.statusText}</span>
            <span style="font-weight:900;font-size:14px;color:#fff;">${ev.homeTeam} ${ev.homeScore}${ev.awayTeam ? ` — ${ev.awayScore} ${ev.awayTeam}` : ""}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${(ev.channels || []).slice(0, 3).map((ch, ci) => `<button class="btn secondary" style="padding:4px 9px;font-size:11px;" data-sp-ev="${idx}" data-sp-ch="${ci}">▶ ${ch.name}</button>`).join("") || `<span style="font-size:11px;color:#6b7280;">Tap Live TV to browse sports networks</span>`}
            <button class="btn" style="padding:4px 9px;font-size:11px;background:#dc2626;" data-sp-hl="${idx}">▶ Official Highlights</button>
          </div>
        </div>`).join("");
      box.querySelectorAll("[data-sp-hl]").forEach((btn) => {
        btn.onclick = () => {
          const ev = evs[Number(btn.dataset.spHl)];
          openSmartTubeInApp({ highlightQuery: ev.highlightQuery || `${ev.homeTeam} ${ev.awayTeam} highlights`, title: `${ev.homeTeam} vs ${ev.awayTeam} · Highlights` });
        };
      });
      box.querySelectorAll("[data-sp-ev]").forEach((btn) => {
        btn.onclick = () => {
          const ev = evs[Number(btn.dataset.spEv)];
          const mch = ev.channels[Number(btn.dataset.spCh)];
          const full = state.channels.find((c) => c.id === mch.id) || mch;
          if (full?.streams?.length) {
            openVideoModal({ title: full.name, subtitle: `${ev.leagueName} · ${ev.homeTeam} vs ${ev.awayTeam}`, isLive: true, sources: full.streams, channelIdx: state.channels.indexOf(full) });
          } else if (mch.streamUrl) {
            openVideoModal({ title: mch.name, subtitle: ev.leagueName, isLive: true, sources: [{ url: mch.streamUrl, label: mch.quality || "HD" }], channelIdx: 0 });
          }
        };
      });
    };
    root.querySelectorAll("[data-splg]").forEach((b) => { b.onclick = () => { state.sportsLeague = b.dataset.splg; renderView(); }; });
    $("sp-refresh-btn").onclick = () => loadSportsView();
    $("sp-table-btn").onclick = async () => {
      const box = $("sp-body");
      box.innerHTML = `<div style="color:#9ca3af;">Loading Premier League Standings...</div>`;
      try {
        const r = await fetch("https://site.api.espn.com/apis/v2/sports/soccer/eng.1/standings");
        const d = await r.json();
        const ents = d?.children?.[0]?.standings?.entries || [];
        box.innerHTML = `<div class="panel-box"><h3 style="margin:0 0 10px;">🏆 ${d.name || "Premier League Standings"}</h3>` + ents.map((e, i) => {
          const st = Object.fromEntries((e.stats || []).map((x) => [x.name, x.displayValue]));
          return `<div style="display:flex;justify-content:space-between;padding:6px 4px;border-bottom:1px solid #232a3b;font-size:12.5px;"><span><b>${st.rank || i+1}.</b> ${e.team?.shortDisplayName}</span><span style="color:#10b981;font-weight:800;">P:${st.gamesPlayed||""} W:${st.wins||""} D:${st.ties||""} L:${st.losses||""} · <b>${st.points||""} pts</b></span></div>`;
        }).join("") + `</div>`;
      } catch {
        box.innerHTML = `<div class="panel-box" style="color:#f87171;">Could not load standings table.</div>`;
      }
    };
    void loadSportsView();
  }

  else if (state.view === "ai") {
    const mixes = state.aiData?.mixes || [];
    root.innerHTML = `
      <div class="panel-box" style="border-color:#10b981;">
        <div style="color:#10b981;font-size:11px;font-weight:900;">🎙️ SPOTIFY AI DJ ("DJ BHAVIN") · HOST A JAM</div>
        <h2 style="margin:4px 0 8px;">${state.aiData?.analytics?.personality || "Personalized Hi-Res Bollywood & Gujarati DJ"}</h2>
        <div class="chips">
          ${[["auto","🎙️ Spin AI DJ"],["upbeat","Bollywood Party"],["bollywood90s","90s Gold"],["gujarati","Gujarati Garba"],["sufi","Sufi Unplugged"],["workout","Workout Bass"],["chill","Late Night Chill"]].map(([v,lbl]) => `<button class="chip" data-dj="${v}">${lbl}</button>`).join("")}
        </div>
        <div id="dj-msg" style="color:#6ee7b7;font-size:12px;min-height:16px;margin-bottom:8px;"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <button id="jam-host-btn" class="btn">🎧 Start Live Jam Room</button>
          <input id="jam-join-code" class="field" style="max-width:190px;" placeholder="Jam Code (BHV...)" />
          <button id="jam-join-btn" class="btn secondary">Join Jam</button>
          <span id="jam-status" style="color:#10b981;font-size:12px;align-self:center;font-weight:800;">${state.jamCode ? `Active Jam: ${state.jamCode}` : ""}</span>
        </div>
        <div style="display:flex;gap:8px;">
          <input id="ai-prompt" class="field" placeholder="Custom AI Prompt: e.g. Rainy drive Arijit, Gujarati Garba, 90s Kumar Sanu..." />
          <button id="ai-gen" class="btn">Generate &amp; Play</button>
        </div>
      </div>
      <div class="channel-list" style="margin-top:10px;">${mixes.map((m, i) => `
        <div class="channel-row" data-mix="${i}">
          <div class="info"><div style="font-weight:800;font-size:14px;">${m.title}</div><div style="font-size:11.5px;color:#9ca3af;">${m.subtitle} (${m.tracks?.length || 0} Hi-Res tracks)</div></div>
          <button class="btn">▶ Play</button>
        </div>`).join("")}
      </div>`;
    root.querySelectorAll("[data-dj]").forEach((btn) => {
      btn.onclick = async () => {
        $("dj-msg").textContent = "🎙️ DJ Bhavin is spinning your Hi-Res set...";
        const res = await bhavinApi("/bhavin/ai-dj", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vibe: btn.dataset.dj }),
        });
        if (res?.mix?.tracks?.length) {
          $("dj-msg").textContent = res.djIntro || "Spinning DJ Bhavin!";
          playTrackList(res.mix.tracks, 0);
        }
      };
    });
    $("jam-host-btn").onclick = async () => {
      const cur = state.queue[state.qIdx] || null;
      const res = await bhavinApi("/bhavin/jam/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ track: cur ? { id: cur.id, title: cur.title, artist: cur.artist } : null, positionMs: 0, isPlaying: true }),
      });
      if (res?.code) {
        state.jamCode = res.code;
        $("jam-status").textContent = `Hosting Jam: ${res.code} (share with friends!)`;
      }
    };
    $("jam-join-btn").onclick = async () => {
      const code = $("jam-join-code").value.trim().toUpperCase();
      if (!code) return;
      const res = await bhavinApi(`/bhavin/jam/${encodeURIComponent(code)}`);
      if (res?.ok) {
        state.jamCode = code;
        $("jam-status").textContent = `Joined ${res.host}'s Jam (${code}) · ${res.listeners?.length || 1} listeners`;
      } else {
        $("jam-status").textContent = `Jam "${code}" not found`;
      }
    };
    root.querySelectorAll("[data-mix]").forEach((el) => {
      el.onclick = () => playTrackList(mixes[Number(el.dataset.mix)].tracks || [], 0);
    });
    $("ai-gen").onclick = async () => {
      const p = $("ai-prompt").value.trim();
      if (!p) return;
      const res = await bhavinApi("/bhavin/ai-playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: p, langs: getPreferredLangs() }),
      });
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
  const langs = getPreferredLangs().join(",");
  const target = card.type === "series" ? `${id}:1:1` : id;
  const [metaRes, streamRes] = await Promise.all([
    bhavinApi(`/bhavin/cinema/meta?type=${card.type}&id=${encodeURIComponent(id)}`).catch(() => null),
    bhavinApi(`/bhavin/cinema/streams?type=${card.type}&id=${encodeURIComponent(target)}&langs=${encodeURIComponent(langs)}`).catch(() => null),
  ]);
  const meta = metaRes?.meta;
  const ranked = rankCinemaStreams(streamRes?.streams || []);
  const streams = ranked.map((s) => ({
    url: s.url,
    label: [
      ...(s.languages || []).map((l) => (/hindi|gujarati|kannada|bhojpuri/i.test(l) ? `🇮🇳 ${l}` : l)),
      s.cached ? "⚡RD" : "",
      s.resolution,
      ...(s.hdr || []),
      ...(s.audio || []).map((a) => `🔊 ${a}`),
      s.size,
    ].filter(Boolean).join(" · "),
  }));

  // Official Nuvio Detail Panel (ERDB Poster + Cast/Actors + Trailer + Streams)
  const root = $("content");
  if (root && meta) {
    const castHtml = (meta.cast || []).slice(0, 12).map((c) => `
      <div style="width:80px;text-align:center;flex-shrink:0;cursor:pointer;" data-actor="${c.name}" data-tmdbid="${c.tmdbId || ""}">
        <img src="${c.photo || "../assets/icon.png"}" style="width:68px;height:68px;border-radius:50%;object-fit:cover;border:2px solid #263147;" />
        <div style="font-size:11px;font-weight:800;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.name}</div>
        <div style="font-size:9.5px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.character || ""}</div>
      </div>`).join("");
    root.innerHTML = `
      <div class="panel-box" style="border-color:#10b981;">
        <div style="display:flex;gap:16px;flex-wrap:wrap;">
          <img src="${meta.poster || card.poster || "../assets/icon.png"}" style="width:150px;height:220px;border-radius:12px;object-fit:cover;" />
          <div style="flex:1;min-width:240px;">
            <div style="color:#10b981;font-size:11px;font-weight:900;">ERDB RATED · ${meta.year || ""} · ${meta.certification || "4K"} · IMDb ★ ${meta.ratings?.imdb || meta.imdbRating || "N/A"}${meta.ratings?.tmdb ? ` · TMDB ${meta.ratings.tmdb}` : ""}</div>
            <h2 style="margin:4px 0 6px;">${meta.name}</h2>
            <p style="color:#d1d5db;font-size:12.5px;line-height:1.5;">${meta.description || ""}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
              ${streams.length ? `<button id="cin-play-best" class="btn">▶ Play Best (${streams[0].label})</button>` : ""}
              ${meta.trailers?.[0]?.ytId ? `<button id="cin-trailer" class="btn" style="background:#dc2626;">▶ Official Trailer (SmartTube)</button>` : ""}
              <button id="cin-back" class="btn secondary">← Back</button>
            </div>
          </div>
        </div>
        ${castHtml ? `<h4 style="color:#9ca3af;margin:16px 0 8px;">CAST &amp; ACTORS (CLICK FOR FILMOGRAPHY)</h4><div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:6px;">${castHtml}</div>` : ""}
        <h4 style="color:#9ca3af;margin:14px 0 8px;">AVAILABLE AIOSTREAMS + MEDIAFLOW SOURCES (${streams.length})</h4>
        <div class="channel-list">${streams.slice(0, 12).map((s, i) => `<div class="channel-row" data-cidx="${i}"><div class="info"><div style="font-weight:800;font-size:12.5px;">${s.label}</div></div><button class="btn">▶</button></div>`).join("") || `<div style="color:#9ca3af;">No streams returned yet.</div>`}</div>
      </div>`;
    $("cin-back").onclick = () => renderView();
    if ($("cin-play-best")) $("cin-play-best").onclick = () => openVideoModal({ title: meta.name, subtitle: streams[0].label, isLive: false, sources: streams, imdbId: meta.imdbId || id });
    if ($("cin-trailer")) $("cin-trailer").onclick = () => openSmartTubeInApp({ videoId: meta.trailers[0].ytId, title: `${meta.name} · Official Trailer` });
    root.querySelectorAll("[data-cidx]").forEach((el) => {
      el.onclick = () => openVideoModal({ title: meta.name, subtitle: streams[Number(el.dataset.cidx)].label, isLive: false, sources: streams.slice(Number(el.dataset.cidx)), imdbId: meta.imdbId || id });
    });
    root.querySelectorAll("[data-actor]").forEach((el) => {
      el.onclick = async () => {
        const pr = await bhavinApi(`/bhavin/cinema/person?name=${encodeURIComponent(el.dataset.actor)}&tmdbId=${encodeURIComponent(el.dataset.tmdbid || "")}`).catch(() => null);
        const person = pr?.person;
        if (!person) return;
        root.innerHTML = `
          <div class="panel-box" style="border-color:#10b981;">
            <div style="display:flex;justify-content:space-between;align-items:center;"><h2 style="margin:0;">${person.name} · Filmography</h2><button id="act-back" class="btn secondary">← Back</button></div>
            <p style="color:#9ca3af;font-size:12px;">${person.biography || ""}</p>
            <div class="grid-cards">${(person.credits || []).slice(0, 20).map((c, idx) => `<div class="media-card" data-ac="${idx}"><img src="${c.poster || "../assets/icon.png"}" /><div class="meta"><div class="title">${c.name}</div><div class="sub">${c.year || ""} ${c.imdbRating ? `· ★ ${c.imdbRating}` : ""}</div></div></div>`).join("")}</div>
          </div>`;
        $("act-back").onclick = () => playCinemaCard(card);
        root.querySelectorAll("[data-ac]").forEach((cEl) => {
          cEl.onclick = () => playCinemaCard(person.credits[Number(cEl.dataset.ac)]);
        });
      };
    });
    return;
  }

  if (streams.length) {
    openVideoModal({
      title: card.name,
      subtitle: streams[0].label || card.year || "",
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
      body: JSON.stringify({ provider_id: "builtin", credentials: { username, password } }),
    });
    const tj = await tr.json();
    maToken = tj?.access_token || tj?.token || "";
  } catch {}
  state.auth = { url: cleanUrl, username, password, maToken };
  localStorage.setItem("bhavin_auth", JSON.stringify(state.auth));
  $("login-overlay").style.display = "none";
  $("user-pill").textContent = `Signed in: ${username}`;
  $("nav-servers").style.display = isAdmin() ? "flex" : "none";
  $("edition-badge").textContent = `v6.1 · ${isAdmin() ? "Personal" : "Super-App"}`;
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
  if ($("voice-search-btn")) {
    $("voice-search-btn").onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { $("global-search").focus(); return; }
      const rec = new SR();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      $("voice-search-btn").textContent = "🔴";
      rec.onresult = (ev) => {
        const txt = ev.results?.[0]?.[0]?.transcript || "";
        if (txt) { $("global-search").value = txt; state.view = "search"; renderView(); }
      };
      rec.onend = () => { $("voice-search-btn").textContent = "🎙"; };
      rec.onerror = () => { $("voice-search-btn").textContent = "🎙"; };
      try { rec.start(); } catch { $("voice-search-btn").textContent = "🎙"; }
    };
  }
  if ($("lang-cycle-btn")) {
    $("lang-cycle-btn").onclick = async () => {
      const cur = getPreferredLangs().join(",");
      const idx = LANG_PRESETS.findIndex((p) => p.id === cur);
      const next = LANG_PRESETS[(idx + 1) % LANG_PRESETS.length];
      setPreferredLangs(next.id.split(","));
      await loadAllData();
    };
  }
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
  if ($("audio-dna")) {
    $("audio-dna").onclick = async () => {
      const tr = state.queue[state.qIdx];
      if (!tr) return;
      const dna = await bhavinApi(`/bhavin/songdna?title=${encodeURIComponent(tr.title || "")}&artist=${encodeURIComponent(tr.artist || "")}&album=${encodeURIComponent(tr.album || "")}`);
      const root = $("content");
      if (root && dna?.ok) {
        root.innerHTML = `
          <div class="panel-box" style="border-color:#10b981;">
            <div style="color:#10b981;font-size:11px;font-weight:900;">🧬 SPOTIFY SONGDNA · QOBUZ LINER NOTES · AMAZON X-RAY</div>
            <h2 style="margin:6px 0 2px;">${dna.title}</h2>
            <div style="color:#9ca3af;font-size:13px;margin-bottom:12px;">${dna.artist}${dna.album ? ` · ${dna.album}` : ""}${dna.releaseDate ? ` · ${dna.releaseDate}` : ""}</div>
            <h4 style="color:#c084fc;margin:10px 0 4px;">Qobuz Digital Liner Notes</h4>
            <p style="color:#e5e7eb;font-size:13px;line-height:1.6;">${dna.linerNotes || ""}</p>
            <h4 style="color:#38bdf8;margin:10px 0 4px;">Amazon Music X-Ray &amp; Track Credits</h4>
            <ul style="color:#d1d5db;font-size:12.5px;line-height:1.7;">${(dna.xrayFacts || []).map((f) => `<li>${f}</li>`).join("")}</ul>
            ${dna.artistBio ? `<h4 style="color:#10b981;margin:10px 0 4px;">About ${dna.artist}</h4><p style="color:#9ca3af;font-size:12.5px;line-height:1.6;">${dna.artistBio}</p>` : ""}
          </div>`;
      }
    };
  }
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
  $("vid-close").onclick = () => {
    const f = $("st-iframe");
    if (f) { f.src = "about:blank"; f.style.display = "none"; }
    vEl.style.display = "block";
    closeVideoModal();
  };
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
  if (state.buildCfg.autoUser && state.buildCfg.autoPass) {
    $("login-user").value = state.buildCfg.autoUser;
    $("login-pass").value = state.buildCfg.autoPass;
    try { await performLogin(MA_BASE, state.buildCfg.autoUser, state.buildCfg.autoPass); } catch {}
  }
});
