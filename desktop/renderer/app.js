/* Bhavin Desktop & iOS PWA Super-App v6.5 — Windows (.exe + Bundled VLC), MacBook (.dmg) & iPhone/iPad (PWA)
 * Bundled Hardware VLC Engine, Auto-Scrolling Synced Lyrics, Instant -10s/+10s Music & Video Seek,
 * Direct 210ms YouTube 4K/1080p Engine, Zero-Freeze IPTV & 9x Multiview, Instant ERDB Cinema & Voxtral Mic STT!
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

// Corrupt/truncated persisted JSON must not kill the renderer at boot:
// fall back to signed-out / default prefs instead of throwing here.
function parseStoredJson(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "null");
    return parsed ?? fallback;
  } catch { return fallback; }
}
const state = {
  buildCfg: { edition: "friends", nuvioAnonKey: "", autoUser: "", autoPass: "" },
  auth: parseStoredJson("bhavin_auth", null),
  nuvio: parseStoredJson("bhavin_nuvio", null),
  prefs: parseStoredJson("bhavin_prefs", {}),
  view: "music",
  channels: [],
  groups: [],
  selectedGroup: "ALL",
  selectedChannelId: "",
  tvSearch: "",
  cinemaRows: [],
  cinemaProfile: "p1_india",
  aiData: null,
  queue: [],
  qIdx: 0,
  audioOffsetSec: 0,
  audioDurationSec: 0,
  audioIsDirect: false,
  audioDragging: false,
  audioSeekPending: null, // {target, until} — stop timeupdate snapping the thumb back after a seek
  lyricsUserScrollUntil: 0,
  lyricsTrackId: "",
  lyricsLines: [],
  lyricsSynced: false,
  activeLyricIdx: -1,
  hasVlc: false,
  useVlcDefault: localStorage.getItem("bhavin_vlc_default") === "1",
  vpnMode: (() => {
    try {
      // One-time migration: the old default wrapped only http://, so https
      // streams silently skipped the VPN ("VPN not working"). Default now ALL.
      if (!localStorage.getItem("bhavin_vpn_migrated_v2")) {
        const cur = localStorage.getItem("bhavin_vpn_mode");
        if (!cur || cur === "http_only") localStorage.setItem("bhavin_vpn_mode", "all");
        localStorage.setItem("bhavin_vpn_migrated_v2", "1");
      }
      return localStorage.getItem("bhavin_vpn_mode") || "all";
    } catch {
      return "all";
    }
  })(),
  playlists: [],
  epgGrid24h: null,
  epgGridTs: 0,
  mvLayout: "4",
  mvSlots: Array(9).fill(null),
  mvAudio: 0,
  mvInstances: [],
  mvTimers: [],
  dspBands: [0,0,0,0,0,0,0,0,0,0],
  dspPreset: "flat",
  vidCtx: null,
  vidHls: null,
  vidTs: null,
  skipSegs: null,
};

const $ = (id) => document.getElementById(id);

// ---- Premium TiviMate-style channel list picker (live player overlay + multiview tiles) ----
const chPicker = { open: false, group: "ALL", q: "", onPick: null, currentId: "", subtitle: "" };
function closeChannelPicker() {
  const el = $("ch-picker");
  if (el) el.style.display = "none";
  chPicker.open = false;
  chPicker.onPick = null;
}
function openChannelPicker(opts = {}) {
  const el = $("ch-picker");
  if (!el || !state.channels?.length) return;
  chPicker.open = true;
  chPicker.group = opts.group || "ALL";
  chPicker.q = "";
  chPicker.onPick = opts.onPick || null;
  chPicker.currentId = opts.currentId || "";
  const sub = $("ch-picker-sub");
  if (sub) sub.textContent = opts.subtitle || `${state.channels.length} channels · pick a category or search, click to switch`;
  const qEl = $("ch-picker-q");
  if (qEl) qEl.value = "";
  el.style.display = "flex";
  renderChannelPicker();
  try { qEl?.focus(); } catch {}
}
function renderChannelPicker() {
  if (!chPicker.open) return;
  const favIds = new Set((state.prefs.iptvFavoriteIds || []).map(String));
  const recentIds = (state.prefs.iptvRecentIds || []).slice(0, 200).map(String);
  const groups = ["ALL", "★ Favourites", "Recent", ...state.groups.map((g) => g.name).filter((g) => g && g !== "ALL")];
  const q = (chPicker.q || "").trim();
  let list = state.channels.filter((c) => {
    if (q) return fuzzyMatch(`${c.name} ${c.group} ${c.now?.title || ""}`, q);
    if (chPicker.group === "★ Favourites") return [...favIds].some((id) => channelMatchesId(c, id));
    if (chPicker.group === "Recent") return recentIds.some((id) => channelMatchesId(c, id));
    if (chPicker.group !== "ALL" && c.group !== chPicker.group) return false;
    return true;
  });
  if (q) list = sortChannelsByWorkingProviders(list);
  else if (chPicker.group !== "ALL") list = boostMultiProviderChannels(list);
  list = list.slice(0, 400);
  const cats = $("ch-picker-cats");
  if (cats) {
    cats.innerHTML = groups.map((g) => {
      const n = g === "ALL" ? state.channels.length
        : g === "★ Favourites" ? favIds.size
        : g === "Recent" ? recentIds.length
        : state.channels.filter((c) => c.group === g).length;
      return `<button class="ch-picker-cat ${g === chPicker.group ? "active" : ""}" data-cg="${esc(g)}"><span>${esc(g === "ALL" ? "All Channels" : g)}</span><span>${n}</span></button>`;
    }).join("");
    cats.querySelectorAll("[data-cg]").forEach((b) => {
      b.onclick = () => { chPicker.group = b.dataset.cg; renderChannelPicker(); };
    });
  }
  const rows = $("ch-picker-rows");
  if (!rows) return;
  rows.innerHTML = list.map((ch, i) => `
    <div class="ch-picker-row ${channelKey(ch) === chPicker.currentId ? "current" : ""}" data-cpi="${i}" tabindex="0">
      <span class="ch-picker-num">${i + 1}</span>
      <img src="${esc(ch.logo || "../assets/icon.png")}" onerror="this.src='../assets/icon.png'" />
      <div class="ch-picker-info">
        <div class="ch-picker-name">${esc(ch.name)} <span class="badge">${esc(ch.quality || "HD")}</span>${backupBadge(ch)}</div>
        <div class="ch-picker-now">${esc(ch.now?.title || ch.group || "")}</div>
      </div>
      ${channelKey(ch) === chPicker.currentId ? `<span class="badge">▶ NOW</span>` : ""}
    </div>`).join("") || `<div style="color:#9ca3af;padding:18px;">No channels match.</div>`;
  rows.querySelectorAll("[data-cpi]").forEach((el) => {
    el.onclick = () => {
      const ch = list[Number(el.dataset.cpi)];
      const cb = chPicker.onPick;
      closeChannelPicker();
      if (ch && cb) cb(ch);
    };
  });
  const cur = rows.querySelector(".current");
  if (cur?.scrollIntoView) { try { cur.scrollIntoView({ block: "center" }); } catch {} }
}

function savePrefs() {
  localStorage.setItem("bhavin_prefs", JSON.stringify(state.prefs));
}

// ---- Cloud storage: Google Drive is MAIN/default, TeleDrive secondary ----
// Bhavin's decision 2026-12-18: Google Drive stays main everywhere (and
// Navidrome stays on Drive), despite its ~15 GB limit. TeleDrive remains an
// explicit secondary choice; DVR archives still land on TeleDrive
// server-side (/bhavin/dvr/* on ma.bhavin.lat) regardless of provider label.
// Old Drive/TeleDrive backup files still restore via "Restore from file".
// Nothing here deletes anything from either provider.
const CLOUD_PROVIDERS = [
  { id: "google-drive", label: "Google Drive (Main)", short: "Google Drive", note: "Main/default cloud. Desktop has no Drive sign-in, so Drive uploads are save-the-file-manually; existing Drive backups restore from file." },
  { id: "teledrive", label: "TeleDrive (Secondary)", short: "TeleDrive", note: "Optional secondary cloud on ma.bhavin.lat — pick it explicitly for backup/restore; DVR archives land here server-side." },
];
const CLOUD_PURPOSE_KEYS = { dvr: "dvrStorageProvider", backup: "backupStorageProvider", download: "downloadStorageProvider" };
function normalizeCloudProvider(v) {
  const t = String(v || "").trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (["teledrive", "tele-drive", "telegram"].includes(t)) return "teledrive";
  if (["google-drive", "gdrive", "drive", "google"].includes(t)) return "google-drive";
  return "";
}
function cloudProviderLabel(id) {
  return CLOUD_PROVIDERS.find((c) => c.id === normalizeCloudProvider(id))?.label || "Google Drive (Main)";
}
// Migration: default to Google Drive (Main) unless the user explicitly
// chose TeleDrive. An explicit flag wins; a legacy stored Drive value is
// treated as explicit and preserved. A non-explicit TeleDrive value (from
// the brief TeleDrive-main default) flips back to Drive.
function migrateCloudProviderPrefs() {
  if (!state.prefs || typeof state.prefs !== "object" || Array.isArray(state.prefs)) state.prefs = {};
  const legacy = normalizeCloudProvider(
    state.prefs.cloudProvider || state.prefs.storageProvider || state.prefs.backupProvider ||
    state.prefs.downloadProvider || state.prefs.dvrProvider || "");
  if (state.prefs.cloudProviderExplicit === true && legacy) {
    state.prefs.cloudProvider = legacy;
  } else if (legacy === "google-drive") {
    state.prefs.cloudProvider = "google-drive";
    state.prefs.cloudProviderExplicit = true;
  } else {
    state.prefs.cloudProvider = "google-drive";
    if (state.prefs.cloudProviderExplicit !== true) state.prefs.cloudProviderExplicit = false;
  }
  for (const key of Object.values(CLOUD_PURPOSE_KEYS)) {
    const v = normalizeCloudProvider(state.prefs[key]);
    if (v) state.prefs[key] = v; else delete state.prefs[key];
  }
  savePrefs();
  return state.prefs.cloudProvider;
}
function effectiveCloudProvider(purpose) {
  const key = CLOUD_PURPOSE_KEYS[purpose];
  return (key && normalizeCloudProvider(state.prefs?.[key])) ||
    normalizeCloudProvider(state.prefs?.cloudProvider) || "google-drive";
}
function setMainCloudProvider(id) {
  const provider = normalizeCloudProvider(id) || "google-drive";
  state.prefs.cloudProvider = provider;
  state.prefs.cloudProviderExplicit = true;
  // Per-purpose overrides inherit the new main choice again.
  for (const key of Object.values(CLOUD_PURPOSE_KEYS)) delete state.prefs[key];
  savePrefs();
  return provider;
}
function setPurposeCloudProvider(purpose, id) {
  const key = CLOUD_PURPOSE_KEYS[purpose];
  if (!key) return effectiveCloudProvider(purpose);
  state.prefs[key] = normalizeCloudProvider(id) || "google-drive";
  savePrefs();
  return state.prefs[key];
}
migrateCloudProviderPrefs();

// Backup payload: prefs only, secrets stripped (same rule as mobile backup:
// never a password/token/API key; auth + Nuvio sessions never leave device,
// so a Friends restore can never carry Personal credentials).
function sanitizeForDesktopBackup(value, key = "") {
  if (/pass(word)?|token|secret|credential|api[-_]?key|auth/i.test(key)) return undefined;
  if (Array.isArray(value)) return value.map((v) => sanitizeForDesktopBackup(v)).filter((v) => v !== undefined);
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const clean = sanitizeForDesktopBackup(v, k);
      if (clean !== undefined) out[k] = clean;
    }
    return out;
  }
  if (typeof value === "string" && /^https?:\/\//i.test(value)) {
    try { const u = new URL(value); u.username = ""; u.password = ""; u.search = ""; return u.toString(); } catch { return value; }
  }
  return value;
}
function buildDesktopBackup() {
  return {
    format: "bhavin-desktop-backup", version: 1, exportedAt: new Date().toISOString(),
    edition: state.buildCfg?.edition || "friends",
    cloudProvider: effectiveCloudProvider("backup"),
    prefs: sanitizeForDesktopBackup(state.prefs || {}),
  };
}
function downloadTextFile(filename, text, type = "application/json") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Restore merges prefs only: current sign-in/Nuvio session are untouched and
// nothing is deleted from TeleDrive or Google Drive. Accepts this app's
// backup shape and a bare prefs object (e.g. an older Drive-exported file).
function restoreDesktopBackupObject(obj) {
  const prefs = obj?.format === "bhavin-desktop-backup" ? obj.prefs
    : (obj?.prefs && typeof obj.prefs === "object" ? obj.prefs
    : (obj && typeof obj === "object" && !Array.isArray(obj) ? obj : null));
  if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) {
    return { ok: false, msg: "That file is not a Bhavin desktop backup (no prefs found). Nothing was changed." };
  }
  // A full backup replaces prefs (so a provider absent from the file falls
  // back to TeleDrive (Secondary), not a stale local choice); a bare/partial
  // prefs file merges, preserving a current explicit Drive choice.
  state.prefs = obj?.format === "bhavin-desktop-backup"
    ? sanitizeForDesktopBackup(prefs)
    : { ...state.prefs, ...sanitizeForDesktopBackup(prefs) };
  migrateCloudProviderPrefs(); // explicit TeleDrive choice in the file is kept; otherwise Google Drive (Main)
  savePrefs();
  return { ok: true, msg: `Restored. Cloud default is now ${cloudProviderLabel(effectiveCloudProvider())}. Sign-in was not changed.` };
}
function cloudApiError(r, fallback) {
  if (r?.status === 401 || r?.status === 403) return "Server rejected sign-in (401/403) — sign out and back in, then retry.";
  if (r?.status === 404) return "Server endpoint not available yet (404) — see the local-file fallback; nothing was deleted.";
  return r?.msg || r?.error || fallback;
}
function resolveCloudUrl(url) {
  const clean = String(url || "").trim();
  if (!clean || /^https?:\/\//i.test(clean)) return clean;
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  return clean.startsWith("/") ? `${new URL(base).origin}${clean}` : `${base}/${clean}`;
}
function fmtBytes(n) {
  const b = Number(n || 0);
  if (!b) return "0 MB";
  if (b >= 1024 ** 3) return `${(b / 1024 ** 3).toFixed(2)} GB`;
  return `${(b / 1024 ** 2).toFixed(1)} MB`;
}
function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function channelKey(ch) { return String(ch?.id || ch?.name || ""); }
function isChannelFavourite(ch) { return (state.prefs.iptvFavoriteIds || []).some((id) => channelMatchesId(ch, id)); }
function toggleChannelFavourite(ch) {
  const key = channelKey(ch); if (!key) return;
  const cur = (state.prefs.iptvFavoriteIds || []).map(String);
  state.prefs.iptvFavoriteIds = isChannelFavourite(ch) ? cur.filter((x) => !channelMatchesId(ch, x)) : [key, ...cur].slice(0, 500);
  savePrefs();
}
function rememberChannel(ch) {
  const key = channelKey(ch); if (!key) return;
  state.prefs.iptvLastChannelId = key;
  state.prefs.iptvRecentIds = [key, ...(state.prefs.iptvRecentIds || []).map(String).filter((x) => x !== key)].slice(0, 80);
  savePrefs();
}
// ---- IPTV provider redundancy (mirror of mobile bhavinStreamRedundancy) ----
// Duplicate channels from several playlists merge into one channel carrying
// every distinct link; per-stream health (decayed success/failure, keyed by
// URL hash so credentials in Xtream URLs are never persisted) orders links
// working-provider-first with provider diversity; multi-provider channels
// get a gentle list boost. One provider down never kills the channel.
const STREAM_DEAD_WINDOW_MS = 6 * 60 * 60 * 1000;
function streamHealthKey(url) {
  const raw = String(url || "").trim();
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}.${h2.toString(36)}`;
}
function streamProviderId(url) {
  let raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const inner = parsed.searchParams.get("url");
    if (inner && /vpn-stream|mediaflow|proxy/i.test(parsed.pathname)) raw = inner;
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
    if (host) return host;
  } catch {}
  const m = raw.match(/^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]+@)?([^/:?#]+)/i);
  return (m?.[1] || "").toLowerCase().replace(/^www\./, "");
}
function streamHealthMap() {
  if (!state.prefs.iptvStreamHealth || typeof state.prefs.iptvStreamHealth !== "object") state.prefs.iptvStreamHealth = {};
  return state.prefs.iptvStreamHealth;
}
function recordStreamHealth(url, ok) {
  if (!url) return;
  const health = streamHealthMap();
  const key = streamHealthKey(url);
  const now = Date.now();
  const prev = health[key];
  const decay = prev?.lastAt ? Math.pow(0.5, Math.max(0, now - prev.lastAt) / (7 * 24 * 3600 * 1000)) : 1;
  health[key] = {
    ok: (prev?.ok || 0) * decay + (ok ? 1 : 0),
    fail: (prev?.fail || 0) * decay + (ok ? 0 : 1),
    lastOkAt: ok ? now : (prev?.lastOkAt || 0),
    lastFailAt: ok ? (prev?.lastFailAt || 0) : now,
    lastAt: now,
  };
  const keys = Object.keys(health);
  if (keys.length > 800) {
    keys.sort((a, b) => (health[a]?.lastAt || 0) - (health[b]?.lastAt || 0))
      .slice(0, keys.length - 800).forEach((k) => delete health[k]);
  }
  savePrefs();
}
function streamHealthScore(url, now = Date.now()) {
  const e = streamHealthMap()[streamHealthKey(url)];
  if (!e) return 0;
  const decay = Math.pow(0.5, Math.max(0, now - e.lastAt) / (7 * 24 * 3600 * 1000));
  const ok = e.ok * decay, fail = e.fail * decay;
  let score = (ok - fail * 1.5) / (ok + fail + 1);
  if (e.lastOkAt > e.lastFailAt && e.lastOkAt > 0) score += 0.6 * Math.pow(0.5, Math.max(0, now - e.lastOkAt) / (24 * 3600 * 1000));
  else if (e.lastFailAt > e.lastOkAt && e.lastFailAt > 0) score -= (now - e.lastFailAt < STREAM_DEAD_WINDOW_MS) ? 1 : 0.3 * decay;
  return score;
}
function isStreamCurrentlyDead(url, now = Date.now()) {
  const e = streamHealthMap()[streamHealthKey(url)];
  return Boolean(e && e.lastFailAt > e.lastOkAt && now - e.lastFailAt < STREAM_DEAD_WINDOW_MS);
}
function orderStreamsByHealth(streams) {
  const list = [...(streams || [])];
  if (list.length < 2) return list;
  const now = Date.now();
  // Auto-Best: among similarly healthy links, favour the best quality one.
  const qBonus = (url, label, quality) => {
    const s = `${url || ""} ${label || ""} ${quality || ""}`.toLowerCase();
    if (/2160|4k|uhd/.test(s)) return 0.18;
    if (/1080|fhd/.test(s)) return 0.12;
    if (/720/.test(s)) return 0.06;
    if (/\b(480p?|360p?|sd)\b/.test(s)) return -0.04;
    return 0;
  };
  const remaining = list.map((stream, index) => ({ stream, index, score: streamHealthScore(stream.url, now), provider: streamProviderId(stream.url) }));
  const out = [];
  let lastProvider = "";
  while (remaining.length) {
    let bestIdx = 0, bestValue = -Infinity;
    remaining.forEach((cand, i) => {
      const penalty = out.length && cand.provider && cand.provider === lastProvider ? 0.45 : 0;
      const value = cand.score + qBonus(cand.stream?.url, cand.stream?.label, cand.stream?.quality) - penalty - cand.index * 0.001;
      if (value > bestValue) { bestValue = value; bestIdx = i; }
    });
    const [picked] = remaining.splice(bestIdx, 1);
    out.push(picked.stream);
    lastProvider = picked.provider;
  }
  return out;
}
const QUALITY_TOKENS = new Set(["hd","fhd","uhd","sd","4k","8k","720p","1080p","2160p","480p","360p","hevc","h265","h264","x265","x264","50fps","60fps","25fps","30fps"]);
function normaliseChannelName(name) {
  const cleaned = String(name || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/^\s*\d{1,5}\s*[|:\-.)]\s*/, " ")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, (tag) => {
      const inner = tag.slice(1, -1).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return inner.length && inner.every((t) => QUALITY_TOKENS.has(t)) ? " " : ` ${inner.join(" ")} `;
    })
    .replace(/[^a-z0-9]+/g, " ").trim();
  return cleaned.split(" ").filter((t) => t && !QUALITY_TOKENS.has(t)).join(" ");
}
function usableTvgId(tvgId) {
  const id = String(tvgId || "").trim().toLowerCase().split(".").filter((s) => s && !QUALITY_TOKENS.has(s)).join(".");
  return id.length < 3 || /^\d+$/.test(id) ? "" : id;
}
function isSameChannel(a, b) {
  const aTvg = usableTvgId(a.tvgId), bTvg = usableTvgId(b.tvgId);
  if (aTvg && bTvg) return aTvg === bTvg;
  const aName = normaliseChannelName(a.name), bName = normaliseChannelName(b.name);
  return aName.length >= 2 && aName === bName;
}
function mergeDuplicateChannels(channels) {
  const merged = [], byTvg = new Map(), byName = new Map();
  const indexChannel = (ch) => {
    const tvg = usableTvgId(ch.tvgId);
    if (tvg && !byTvg.has(tvg)) byTvg.set(tvg, ch);
    const name = normaliseChannelName(ch.name);
    if (name) {
      const list = byName.get(name) || [];
      if (!list.includes(ch)) list.push(ch);
      byName.set(name, list);
    }
  };
  const dedupe = (streams) => {
    const seen = new Set(), out = [];
    for (const s of streams || []) {
      const url = String(s?.url || "").trim();
      if (!url || seen.has(url)) continue;
      seen.add(url); out.push(s);
    }
    return out;
  };
  for (const raw of channels || []) {
    if (!raw?.name) continue;
    const tvg = usableTvgId(raw.tvgId);
    let target = tvg ? byTvg.get(tvg) : undefined;
    if (!target) target = (byName.get(normaliseChannelName(raw.name)) || []).find((c) => isSameChannel(c, raw));
    if (!target) {
      const ch = { ...raw, streams: dedupe(raw.streams), aliasIds: [...(raw.aliasIds || [])] };
      merged.push(ch); indexChannel(ch); continue;
    }
    target.streams = dedupe([...target.streams, ...(raw.streams || [])]);
    if (raw.id && raw.id !== target.id) target.aliasIds = [...new Set([...(target.aliasIds || []), raw.id])];
    if (!target.logo && raw.logo) target.logo = raw.logo;
    if (!target.tvgId && raw.tvgId) target.tvgId = raw.tvgId;
    if (!target.now && raw.now) target.now = raw.now;
    if (!target.next && raw.next) target.next = raw.next;
    indexChannel(target);
  }
  for (const ch of merged) {
    ch.streams = orderStreamsByHealth(ch.streams).map((s, i) => ({ ...s, isPrimary: i === 0 }));
    ch.backupCount = Math.max(0, ch.streams.length - 1);
    ch.providerCount = new Set(ch.streams.map((s) => streamProviderId(s.url)).filter(Boolean)).size;
  }
  return merged;
}
function channelMatchesId(ch, id) { return channelKey(ch) === String(id) || (ch?.aliasIds || []).map(String).includes(String(id)); }
function channelWorkingProviderCount(ch) {
  const now = Date.now(), working = new Set();
  for (const s of ch?.streams || []) {
    const p = streamProviderId(s.url);
    if (p && !isStreamCurrentlyDead(s.url, now)) working.add(p);
  }
  return working.size;
}
function boostMultiProviderChannels(list) {
  return list.map((ch, index) => ({ ch, index, boost: Math.min(Math.max(channelWorkingProviderCount(ch), 1), 4) - 1 }))
    .sort((a, b) => (a.index - a.boost * 6) - (b.index - b.boost * 6) || a.index - b.index)
    .map((x) => x.ch);
}
function sortChannelsByWorkingProviders(list) {
  return list.map((ch, index) => ({ ch, index, providers: channelWorkingProviderCount(ch) }))
    .sort((a, b) => b.providers - a.providers || a.index - b.index)
    .map((x) => x.ch);
}
function backupBadge(ch) {
  return ch.backupCount ? `<span class="badge">+${ch.backupCount} bkp${(ch.providerCount || 0) > 1 ? ` · ${ch.providerCount}P` : ""}</span>` : "";
}
function epgProgress(slot) {
  const start = Number(slot?.start || 0), stop = Number(slot?.stop || 0), now = Date.now() / 1000;
  if (!start || !stop || stop <= start) return 0;
  return Math.max(0, Math.min(100, ((now - start) / (stop - start)) * 100));
}
function openChannel(ch) {
  if (!ch) return;
  rememberChannel(ch);
  state.selectedChannelId = channelKey(ch);
  openVideoModal({ title: ch.name, subtitle: ch.now?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.indexOf(ch) });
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

function editDistAtMost(a, b, maxD) {
  if (Math.abs(a.length - b.length) > maxD) return false;
  if (a === b) return true;
  const n = a.length, m = b.length;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  let curr = new Array(m + 1);
  for (let i = 1; i <= n; i++) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxD) return false;
    [prev, curr] = [curr, prev];
  }
  return prev[m] <= maxD;
}

function fuzzyMatch(haystack, rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return true;
  const h = String(haystack || "").toLowerCase();
  if (h.includes(q)) return true;
  const qc = q.replace(/[^a-z0-9]+/g, "");
  const hc = h.replace(/[^a-z0-9]+/g, "");
  if (qc.length >= 3 && hc.includes(qc)) return true;
  const toks = q.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
  if (!toks.length) return false;
  const words = h.split(/[^a-z0-9]+/).filter(Boolean);
  return toks.every((tok) => {
    if (h.includes(tok)) return true;
    const maxErr = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;
    if (!maxErr) return false;
    return words.some((w) => editDistAtMost(tok, w, maxErr) || (w.startsWith(tok.slice(0, 3)) && editDistAtMost(tok, w.slice(0, tok.length + maxErr), maxErr)));
  });
}

let _voiceActiveRec = null;
let _voiceActiveStream = null;
let _voiceAutoStopTimer = null;

function bindVoiceButton(btnEl, inputEl, onResult) {
  if (!btnEl || !inputEl) return;
  const defaultPlaceholder = inputEl.placeholder || "";
  const resetUi = (hint = "") => {
    btnEl.textContent = "🎙";
    inputEl.placeholder = hint || defaultPlaceholder;
    if (_voiceAutoStopTimer) { clearTimeout(_voiceAutoStopTimer); _voiceAutoStopTimer = null; }
    if (_voiceActiveStream) {
      try { _voiceActiveStream.getTracks().forEach((t) => t.stop()); } catch {}
      _voiceActiveStream = null;
    }
    _voiceActiveRec = null;
  };
  btnEl.onclick = async () => {
    if (_voiceActiveRec && _voiceActiveRec.state === "recording") {
      try { _voiceActiveRec.stop(); } catch {}
      return;
    }
    if (navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== "undefined") {
      try {
        stopAllMedia("");
        btnEl.textContent = "🔴";
        inputEl.placeholder = "🎙 Listening... speak now (tap 🔴 to finish)";
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        _voiceActiveStream = stream;
        const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]
          .find((m) => MediaRecorder.isTypeSupported(m)) || "";
        const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        _voiceActiveRec = rec;
        const chunks = [];
        rec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
        rec.onstop = async () => {
          const blob = new Blob(chunks, { type: mime || "audio/webm" });
          if (_voiceActiveStream) {
            try { _voiceActiveStream.getTracks().forEach((t) => t.stop()); } catch {}
            _voiceActiveStream = null;
          }
          _voiceActiveRec = null;
          if (_voiceAutoStopTimer) { clearTimeout(_voiceAutoStopTimer); _voiceAutoStopTimer = null; }
          if (blob.size < 400) {
            resetUi("No voice heard — tap 🎙 and speak clearly");
            setTimeout(() => { inputEl.placeholder = defaultPlaceholder; }, 3000);
            return;
          }
          btnEl.textContent = "⏳";
          inputEl.placeholder = "Transcribing with Voxtral AI...";
          try {
            const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
            const qs = new URLSearchParams({ u: state.auth?.username || "", p: state.auth?.password || "" });
            const headers = { "Content-Type": blob.type || "audio/webm" };
            if (state.auth?.maToken) headers.Authorization = `Bearer ${state.auth.maToken}`;
            const r = await fetch(`${base}/bhavin/stt?${qs.toString()}`, { method: "POST", headers, body: blob });
            const d = await r.json();
            const txt = (d?.text || "").trim();
            resetUi();
            if (txt) {
              inputEl.value = txt;
              onResult(txt);
            } else {
              inputEl.placeholder = "Could not hear clearly — try again";
              setTimeout(() => { inputEl.placeholder = defaultPlaceholder; }, 3000);
            }
          } catch {
            resetUi("Voice transcription unavailable — type instead");
            setTimeout(() => { inputEl.placeholder = defaultPlaceholder; }, 3000);
          }
        };
        rec.start();
        _voiceAutoStopTimer = setTimeout(() => {
          if (rec.state === "recording") { try { rec.stop(); } catch {} }
        }, 5500);
        return;
      } catch {
        resetUi("Allow microphone access in OS settings");
        setTimeout(() => { inputEl.placeholder = defaultPlaceholder; }, 4000);
      }
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { inputEl.focus(); return; }
    const rec = new SR();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    btnEl.textContent = "🔴";
    rec.onresult = (ev) => {
      const txt = (ev.results?.[0]?.[0]?.transcript || "").trim();
      if (txt) { inputEl.value = txt; onResult(txt); }
    };
    rec.onend = () => { btnEl.textContent = "🎙"; };
    rec.onerror = () => { btnEl.textContent = "🎙"; };
    try { rec.start(); } catch { btnEl.textContent = "🎙"; }
  };
}

async function scheduleCloudDvrDesktop(ch, title, startTs, stopTs, series = false) {
  const nowSec = Math.floor(Date.now() / 1000);
  const provider = effectiveCloudProvider("dvr"); // Google Drive (Main) label unless explicitly changed; archive is TeleDrive server-side
  const r = await bhavinApi("/bhavin/dvr/schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: title || ch.now?.title || ch.name,
      channelId: ch.id,
      channelName: ch.name,
      startTs: startTs || nowSec,
      stopTs: stopTs || ((startTs || nowSec) + 3600),
      paddingMin: 3,
      series: Boolean(series),
      streams: ch.streams || [],
      // Server archives to TeleDrive today; sending the choice explicitly
      // lets it honour an explicit Drive pick later instead of guessing.
      storageProvider: provider,
      cloudProvider: provider,
    }),
  });
  if (!r || r.ok === false) return { ok: false, msg: cloudApiError(r, "DVR failed — server did not confirm the recording.") };
  return r;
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
  let r;
  try {
    const signal = opts.signal || (typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(opts.timeoutMs || 120000) : undefined);
    r = await fetch(`${base}${path}${authQs}`, { ...opts, headers, ...(signal ? { signal } : {}) });
  } catch (e) {
    return { ok: false, status: 0, error: e?.name === "TimeoutError" ? "Server timed out — check connection and retry." : "Could not reach ma.bhavin.lat — check connection and retry." };
  }
  const text = await r.text().catch(() => "");
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!r.ok) {
    return { ...(body && typeof body === "object" ? body : {}), ok: false, status: r.status,
      error: body?.error || body?.msg || `Server error ${r.status}` };
  }
  if (body === null) return { ok: false, status: r.status, error: "Server returned a non-JSON response." };
  return body;
}
function coverUrl(id) {
  if (!id) return "../assets/icon.png";
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  return `${base}/rest/getCoverArt?${subsonicParams({ id, size: "300" })}`;
}
function streamUrl(id, seekSec = 0) {
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  const extra = { id, format: "raw", maxBitRate: "0" };
  // Server timeOffset is whole seconds only; seekMusicTo stores the same
  // floored value in state.audioOffsetSec so reported position == actual.
  if (seekSec >= 1) extra.timeOffset = String(Math.floor(seekSec));
  return `${base}/rest/stream?${subsonicParams(extra)}`;
}
function vpnMode() {
  const raw = String(state.vpnMode || "http_only");
  // Accept the mobile spellings too, in case a pref is ever synced across.
  if (raw === "all_streams") return "all";
  if (raw === "mediaflow_proxy") return "off";
  return raw === "all" || raw === "off" ? raw : "http_only";
}
function wrapVpnStreamUrl(rawUrl) {
  const clean = (rawUrl || "").trim();
  if (!clean) return clean;
  const mode = vpnMode();
  if (mode === "off") return clean;
  if (mode === "http_only" && !clean.startsWith("http://")) return clean;
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) return clean;
  if (/^https?:\/\/(127\.|10\.|192\.168\.|100\.|localhost)/i.test(clean)) return clean;
  if (clean.includes("bhavin.lat") || clean.includes("/bhavin/vpn-stream") || clean.includes("googlevideo.com")) return clean;
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  const qs = new URLSearchParams({ url: clean });
  // The bridge authenticates /bhavin/vpn-stream with the MA token and/or
  // u/p. Send both when available, never build the URL with empty
  // credentials (the server 401s it and the stream fails with no reason).
  if (state.auth?.username && state.auth?.password) {
    qs.set("u", state.auth.username);
    qs.set("p", state.auth.password);
  }
  if (state.auth?.maToken) qs.set("token", state.auth.maToken);
  if (!state.auth?.maToken && !(state.auth?.username && state.auth?.password)) {
    return clean;
  }
  qs.set("v", "1.16.1");
  qs.set("c", "bhavin-desktop");
  qs.set("f", "json");
  return `${base}/bhavin/vpn-stream?${qs.toString()}`;
}
function rankCinemaStreams(list) {
  const prefLangs = getPreferredLangs();
  const score = (s) => {
    const langs = (s.languages || []).join(" ").toLowerCase();
    const hay = `${s.name || ""} ${s.label || ""} ${langs} ${(s.audio || []).join(" ")} ${s.url || ""}`.toLowerCase();
    let sc = 0;
    if (prefLangs.includes("gu") && /gujarati|\bguj\b/.test(hay)) sc += 320;
    if (prefLangs.includes("kn") && /kannada|\bkan\b/.test(hay)) sc += 320;
    if (prefLangs.includes("bho") && /bhojpuri|bihari|\bbho\b/.test(hay)) sc += 320;
    if (/hindi|\bhin\b|bollywood/.test(hay)) sc += 260;
    if (/dual[\s._-]?audio|multi[\s._-]?audio/.test(hay)) sc += 140;
    if (s.cached) sc += 120;
    const res = String(s.resolution || "").toLowerCase();
    if (res.includes("1080")) sc += 95;
    else if (res.includes("2160") || res.includes("4k")) sc += 90;
    else if (res.includes("720")) sc += 55;
    // Prefer Chromium hardware-smooth MP4/H.264/WebDL + AAC/EAC3/DD+ over stuttering TrueHD/DTS/Remux MKVs
    if (/\.mp4|web[\s._-]?dl|webrip|h\.?264|x264|avc/.test(hay)) sc += 45;
    if (/aac|eac3|dd\+|ddp|ac3/.test(hay)) sc += 25;
    if (/remux|truehd|dts[\s._-]?hd|dts:x|\bdts\b/.test(hay)) sc -= 90;
    if (/hevc|h\.?265|x265/.test(hay) && (res.includes("2160") || res.includes("4k"))) sc -= 15;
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
    migrateCloudProviderPrefs(); // Google Drive (Main) unless an explicit TeleDrive choice synced in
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
      cloudProvider: effectiveCloudProvider(),
      cloudProviderExplicit: state.prefs.cloudProviderExplicit === true,
      dvrStorageProvider: effectiveCloudProvider("dvr"),
      backupStorageProvider: effectiveCloudProvider("backup"),
      downloadStorageProvider: effectiveCloudProvider("download"),
    },
  });
  state.nuvio.profiles = Array.isArray(profiles) ? profiles : [];
  state.nuvio.lastSync = Date.now();
  localStorage.setItem("bhavin_nuvio", JSON.stringify(state.nuvio));
  return { ok: true, msg: `Synced Nuvio Cloud (${Array.isArray(progress) ? progress.length : 0} watch items)` };
}

// ---- Central Audio/Video Focus Manager (Guarantees ONLY 1 media source plays at a time) ----
let detachMainVideo = null;

function stopYtAudio() {
  const ya = $("yt-audio-el");
  if (!ya) return;
  try {
    ya.onplay = null;
    ya.onpause = null;
    ya.onerror = null;
    ya.pause();
    ya.removeAttribute("src");
    ya.load();
  } catch {}
}

function stopMainVideoOnly() {
  if (detachMainVideo) {
    try { detachMainVideo(); } catch {}
    detachMainVideo = null;
  }
  stopYtAudio();
  const f = $("st-iframe");
  if (f) {
    try { f.src = "about:blank"; f.style.display = "none"; } catch {}
  }
  const vEl = $("video-el");
  if (vEl) {
    try {
      vEl.onplay = null;
      vEl.onpause = null;
      vEl.onseeking = null;
      vEl.onwaiting = null;
      vEl.onplaying = null;
      vEl.onerror = null;
      vEl.pause();
      vEl.removeAttribute("src");
      vEl.load();
      vEl.style.display = "block";
    } catch {}
  }
}

function stopAllMedia(except = "") {
  if (except !== "music") {
    const aEl = $("audio-el");
    if (aEl && !aEl.paused) {
      try { aEl.pause(); } catch {}
    }
    if ($("audio-play")) $("audio-play").textContent = "▶";
  }
  if (except !== "video") {
    stopMainVideoOnly();
    $("video-modal")?.classList.remove("open");
    state.vidCtx = null;
  }
  if (except !== "multiview") {
    cleanupMultiview();
  }
}

// ---- Music Playback Engine (with Instant -10s/+10s Server-Seek & Auto-Scrolling Synced Lyrics) ----
function getMusicCurrentSec() {
  const el = $("audio-el");
  return Math.max(0, (state.audioOffsetSec || 0) + Number(el?.currentTime || 0));
}

// Interpolated FLAC clock for video sync (mirrors mobile BhavinVideoModal):
// Chromium currentTime can step coarsely while a FLAC stream buffers, which
// made the sync loop chase steps. Extrapolate briefly between real samples.
let _flacClockSample = { pos: 0, ts: 0 };
function getMusicCurrentSecInterpolated() {
  const el = $("audio-el");
  const raw = getMusicCurrentSec();
  const now = Date.now();
  const playing = Boolean(el && !el.paused && !el.ended && el.readyState >= 2);
  if (!playing || Math.abs(raw - _flacClockSample.pos) > 0.005) {
    _flacClockSample = { pos: raw, ts: now };
    return raw;
  }
  const elapsed = Math.min(0.35, Math.max(0, (now - _flacClockSample.ts) / 1000));
  return _flacClockSample.pos + elapsed;
}

function getMusicDurationSec() {
  const el = $("audio-el");
  const nativeDur = Number(el?.duration || 0);
  if (state.audioIsDirect && Number.isFinite(nativeDur) && nativeDur > 1) return nativeDur;
  if (state.audioDurationSec > 0) return state.audioDurationSec;
  if (Number.isFinite(nativeDur) && nativeDur > 1) return (state.audioOffsetSec || 0) + nativeDur;
  return 0;
}

function seekMusicTo(targetSec) {
  const el = $("audio-el");
  if (!el) return;
  const dur = getMusicDurationSec();
  const clamped = Math.max(0, dur > 2 ? Math.min(targetSec, dur - 1) : targetSec);
  const tr = state.queue[state.qIdx];

  if (state.audioIsDirect || !tr?.id) {
    state.audioSeekPending = { target: clamped, until: Date.now() + 4000 };
    try {
      el.currentTime = clamped;
      if (el.paused) {
        el.play().catch(() => {});
        $("audio-play").textContent = "⏸";
      }
    } catch {}
    return;
  }

  // Chunked Hi-Res FLAC stream from MA: seek natively on VPS 1 via OpenSubsonic
  // timeOffset. That offset is whole seconds, so store the FLOORED value —
  // storing the fractional target made getMusicCurrentSec() run up to ~1s
  // ahead of the audio actually playing (lyrics + video sync both drifted).
  const serverOffset = clamped >= 1 ? Math.floor(clamped) : 0;
  state.audioOffsetSec = serverOffset;
  _flacClockSample = { pos: serverOffset, ts: Date.now() };
  state.audioSeekPending = { target: serverOffset, until: Date.now() + 4000 };
  ensureWebAudioDsp();
  if (audioCtx?.state === "suspended") audioCtx.resume();
  el.src = streamUrl(tr.id, serverOffset);
  el.play().catch(() => {});
  $("audio-play").textContent = "⏸";
  if (dur > 0) {
    $("audio-seek").value = String(Math.min(1000, Math.round((serverOffset / dur) * 1000)));
    $("audio-time").textContent = `${fmtTime(serverOffset)} / ${fmtTime(dur)}`;
  }
  syncScrollingLyrics(serverOffset, dur);
}

async function loadLyricsForTrack(tr) {
  if (!tr?.id) return;
  if (state.lyricsTrackId === tr.id && state.lyricsLines.length) return;
  state.lyricsTrackId = tr.id;
  state.lyricsLines = [];
  state.lyricsSynced = false;
  state.activeLyricIdx = -1;
  if (state.view === "lyrics") renderLyricsStage();
  try {
    const res = await subsonicGet("getLyricsBySongId", { id: tr.id });
    if (state.lyricsTrackId !== tr.id) return;
    const list = res?.lyricsList?.structuredLyrics || [];
    const best = list.find((l) => l.synced && l.line?.length) || list.find((l) => l.line?.length);
    if (best?.line?.length) {
      state.lyricsSynced = Boolean(best.synced);
      state.lyricsLines = best.line
        .map((ln) => ({
          startSec: typeof ln.start === "number" ? ln.start / 1000 : null,
          text: String(ln.value || "").trim(),
        }))
        .filter((x) => x.text.length > 0);
    }
  } catch {}
  if (state.view === "lyrics") renderLyricsStage();
}

function renderLyricsStage() {
  const stage = $("lyrics-stage");
  if (!stage) return;
  const tr = state.queue[state.qIdx];
  if (!tr) {
    stage.innerHTML = `<div class="panel-box" style="text-align:center;color:#9ca3af;">Play any song to view live auto-scrolling synced lyrics.</div>`;
    return;
  }
  if (!state.lyricsLines.length) {
    stage.innerHTML = `<div class="panel-box" style="text-align:center;color:#9ca3af;">Loading synced lyrics for <b>${tr.title}</b>...</div>`;
    return;
  }
  stage.innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px;padding:12px 16px;background:#131722;border:1px solid #232a3b;border-radius:14px;">
      <img src="${coverUrl(tr.coverArt || tr.id)}" style="width:56px;height:56px;border-radius:10px;object-fit:cover;" />
      <div style="min-width:0;flex:1;">
        <div style="font-size:16px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${tr.title}</div>
        <div style="font-size:12px;color:#10b981;font-weight:700;">${tr.artist || ""} · ${state.lyricsSynced ? "Synced Time-Locked Lyrics (click any line to jump)" : "Auto-Scrolling Lyrics"}</div>
      </div>
    </div>
    ${state.lyricsLines.map((ln, idx) => `<div class="lyric-line" data-lidx="${idx}">${ln.text}</div>`).join("")}
  `;
  stage.querySelectorAll("[data-lidx]").forEach((el) => {
    el.onclick = () => {
      const idx = Number(el.dataset.lidx);
      const ln = state.lyricsLines[idx];
      if (!ln) return;
      if (typeof ln.startSec === "number") {
        seekMusicTo(ln.startSec);
      } else {
        const dur = getMusicDurationSec();
        if (dur > 0) seekMusicTo((idx / Math.max(1, state.lyricsLines.length)) * dur);
      }
    };
  });
  state.activeLyricIdx = -1;
  syncScrollingLyrics(getMusicCurrentSec(), getMusicDurationSec());
}

function syncScrollingLyrics(curSec, durSec) {
  if (state.view !== "lyrics" || !state.lyricsLines.length) return;
  let active = -1;
  if (state.lyricsSynced) {
    for (let i = 0; i < state.lyricsLines.length; i++) {
      const st = state.lyricsLines[i].startSec;
      if (typeof st === "number" && curSec >= st - 0.15) active = i;
    }
  } else if (durSec > 0) {
    // Proportional auto-scroll even for plain lyrics!
    const frac = Math.min(0.999, Math.max(0, curSec / durSec));
    active = Math.floor(frac * state.lyricsLines.length);
  }
  if (active === state.activeLyricIdx) return;
  state.activeLyricIdx = active;
  const stage = $("lyrics-stage");
  if (!stage) return;
  const nodes = stage.querySelectorAll("[data-lidx]");
  nodes.forEach((n, idx) => {
    n.classList.toggle("active", idx === active);
    n.classList.toggle("past", idx < active);
  });
  if (active >= 0 && nodes[active] && Date.now() > (state.lyricsUserScrollUntil || 0)) {
    try { nodes[active].scrollIntoView({ behavior: "smooth", block: "center" }); } catch {}
  }
}

function playTrackList(tracks, idx = 0) {
  if (!tracks.length) return;
  const keepMusicVid = Boolean(state.vidCtx?.isMusicVideo && $("video-modal")?.classList.contains("open"));
  if (!keepMusicVid) stopAllMedia("music");
  else {
    cleanupMultiview();
    stopYtAudio();
  }
  state.queue = tracks;
  state.qIdx = idx;
  const tr = tracks[idx];
  state.audioOffsetSec = 0;
  state.audioDurationSec = Number(tr.duration || 0);
  state.audioIsDirect = false;
  const el = $("audio-el");
  ensureWebAudioDsp();
  if (audioCtx?.state === "suspended") audioCtx.resume();
  el.src = streamUrl(tr.id, 0);
  el.play().catch(() => {});
  $("audio-title").textContent = tr.title || "Track";
  $("audio-artist").textContent = `${tr.artist || ""} ${tr.suffix ? `· ${tr.suffix.toUpperCase()}` : ""} ${tr.bitRate ? `${tr.bitRate}k` : ""}`;
  $("audio-art").src = coverUrl(tr.coverArt || tr.id);
  $("audio-play").textContent = "⏸";
  $("audio-seek").value = "0";
  $("audio-time").textContent = `0:00 / ${fmtTime(state.audioDurationSec)}`;
  void loadLyricsForTrack(tr);
  if (keepMusicVid) void openMusicVideoForCurrentTrack();
}

// ---- Zero-Freeze Video Stream Attach Helper (HLS + MPEG-TS + Direct MP4/MKV + Direct-First/VPN Fallback) ----
function attachStream(videoEl, rawUrl, onError, opts = {}) {
  const { isLive = false, isMultiview = false, directFirst = false, watchdogMs = 0, noWatchdogNudge = false, onStall = null, stallNotifyMs = 6000, bufferSeconds = 0, onReconnect = null } = opts;
  const isElectron = Boolean(window.bhavinDesktop);
  const canTryDirect =
    isElectron &&
    state.vpnMode === "off" &&
    directFirst &&
    typeof rawUrl === "string" &&
    rawUrl.startsWith("http://") &&
    !rawUrl.includes("bhavin.lat") &&
    !/^http:\/\/(127\.|10\.|192\.168\.|100\.|localhost)/i.test(rawUrl);

  let destroyed = false;
  let activeCleanup = () => {};
  // Route-level failover: a failed VPN-wrapped route retries the same provider
  // directly once, and a failed direct route retries via VPN once. Shared
  // across attempts so the two never ping-pong forever.
  let routeFallbackTried = false;
  const vpnRouteDiffers = wrapVpnStreamUrl(rawUrl) !== rawUrl;

  const startAttempt = (useDirect) => {
    if (destroyed) return;
    let hls = null;
    let ts = null;
    let watchdog = null;
    let failed = false;
    let mediaRecoveries = 0;
    let netRetries = 0;

    const url = useDirect ? rawUrl : wrapVpnStreamUrl(rawUrl);
    const probe = (rawUrl || url || "").toLowerCase();
    const isM3u8 = probe.includes(".m3u8");
    const isDirectVod =
      probe.includes("googlevideo.com") ||
      probe.includes("mediaflow") ||
      /\.(mp4|mkv|webm|mov|m4v)(\?|$)/.test(probe);
    const isTs = !isM3u8 && !isDirectVod && (probe.includes(".ts") || isLive);

    const cleanupLocal = () => {
      if (watchdog) { clearInterval(watchdog); watchdog = null; }
      if (!isMultiview && state.vidHls === hls) state.vidHls = null;
      try { hls?.destroy(); } catch {}
      try { ts?.destroy(); } catch {}
      hls = null;
      ts = null;
      try {
        videoEl.onerror = null;
        videoEl.pause();
        videoEl.removeAttribute("src");
        videoEl.load();
      } catch {}
    };
    activeCleanup = cleanupLocal;

    const failOnce = (reason) => {
      if (destroyed || failed) return;
      failed = true;
      cleanupLocal();
      if (useDirect) {
        // Direct failed: retry over the VPN tunnel once when that changes the URL.
        if (vpnRouteDiffers && !routeFallbackTried) {
          routeFallbackTried = true;
          try { onReconnect?.("via VPN tunnel"); } catch {}
          startAttempt(false);
          return;
        }
        onError?.(reason);
      } else if (vpnRouteDiffers && !routeFallbackTried) {
        // VPN route failed: retry the provider directly once before moving on
        // (bad tunnel must not dead-end live TV or cinema).
        routeFallbackTried = true;
        try { onReconnect?.("trying direct"); } catch {}
        startAttempt(true);
      } else {
        onError?.(reason);
      }
    };

    videoEl.preload = "auto";

    if (isM3u8 && !isElectron && !(window.Hls && window.Hls.isSupported()) && videoEl.canPlayType && videoEl.canPlayType("application/vnd.apple.mpegurl")) {
      // Native Apple iOS/iPadOS/macOS Safari HLS engine (AirPlay & iOS PiP)
      videoEl.src = url;
      videoEl.play().catch((e) => { if (e?.name !== "AbortError") failOnce("Playback blocked"); });
      videoEl.onerror = () => failOnce("Safari HLS error");
    } else if (isM3u8 && window.Hls && window.Hls.isSupported()) {
      hls = new window.Hls({
        lowLatencyMode: false,
        enableWorker: true,
        maxBufferLength: isMultiview ? 6 : Math.max(isLive ? 60 : 30, bufferSeconds || 0),
        maxMaxBufferLength: isMultiview ? 12 : Math.max(60, (bufferSeconds || 0) * 2),
        maxBufferSize: isMultiview ? 30 * 1000 * 1000 : 160 * 1000 * 1000,
        backBufferLength: isMultiview ? 6 : 60,
        capLevelToPlayerSize: isMultiview,
        maxStarvationDelay: isMultiview ? 8 : 4,
        manifestLoadingTimeOut: 10000,
        fragLoadingTimeOut: 12000,
        levelLoadingTimeOut: 10000,
        xhrSetup: (xhr, reqUrl) => {
          try {
            if (String(reqUrl).includes("bhavin.lat") && state.auth?.maToken) xhr.setRequestHeader("Authorization", `Bearer ${state.auth.maToken}`);
          } catch {}
        },
      });
      if (!isMultiview) state.vidHls = hls;
      hls.loadSource(url);
      hls.attachMedia(videoEl);
      hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
        if (!isMultiview) applyTrackLanguagePrefs();
        if (!destroyed) videoEl.play().catch(() => {});
      });
      hls.on(window.Hls.Events.ERROR, (_e, d) => {
        if (destroyed || !d.fatal) return;
        const code = Number(d.response?.code || 0);
        if (code === 401 || code === 403 || code === 404 || code === 410 || code === 451 || code >= 500) {
          failOnce(`HTTP ${code}`);
          return;
        }
        if (d.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
          mediaRecoveries += 1;
          try { onReconnect?.(); } catch {}
          try { hls.recoverMediaError(); return; } catch {}
        }
        if (d.type === window.Hls.ErrorTypes.NETWORK_ERROR && netRetries < 1) {
          netRetries += 1;
          try { onReconnect?.(); } catch {}
          try { hls.startLoad(); return; } catch {}
        }
        failOnce(code || d.details || "HLS error");
      });
    } else if (isTs && window.mpegts && window.mpegts.isSupported()) {
      ts = window.mpegts.createPlayer(
        { type: "mpegts", isLive: true, url },
        {
          enableWorker: true,
          enableStashBuffer: true,
          stashInitialSize: isMultiview ? 128 : 384,
          autoCleanupSourceBuffer: true,
          autoCleanupMaxBackwardDuration: isMultiview ? 12 : 90,
          autoCleanupMinBackwardDuration: isMultiview ? 4 : 60,
          // Latency chasing seeks to the live edge whenever >4.5s behind,
          // which undoes every pause/rewind (timeshift). Off for the main
          // player; the LIVE button rejoins the edge manually.
          liveBufferLatencyChasing: false,
          liveMaxLatencyChasing: 4.5,
          fixAudioTimestampGap: true,
        },
      );
      ts.attachMediaElement(videoEl);
      ts.load();
      try {
        const p = ts.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch {}
      ts.on(window.mpegts.Events.ERROR, (t, d) => failOnce(d || t || "TS error"));
    } else {
      videoEl.src = url;
      videoEl.play().catch((e) => { if (e?.name !== "AbortError") failOnce("Playback blocked"); });
      videoEl.onerror = () => failOnce("Video stream error");
    }

    // Stall watchdog: live/multiview nudges first; VOD/YouTube fails over to the next candidate.
    if (isLive || isMultiview || watchdogMs > 0) {
      let lastTime = -1;
      let hasPlayed = false;
      let stuckMs = 0;
      let nudges = 0;
      let stallNotified = false;
      const maxStuck = watchdogMs > 0 ? watchdogMs : isMultiview ? 16000 : 8000;
      watchdog = setInterval(() => {
        if (destroyed || failed) return;
        if (videoEl.ended) { stuckMs = 0; return; }
        if (videoEl.paused && (isLive || hasPlayed)) { stuckMs = 0; return; }
        const cur = Number(videoEl.currentTime || 0);
        if (cur > 0 && Math.abs(cur - lastTime) > 0.04) {
          hasPlayed = true;
          lastTime = cur;
          stuckMs = 0;
          nudges = 0;
          stallNotified = false;
        } else {
          stuckMs += 1500;
          // Give the caller a chance to recover more cheaply than failing
          // over (music video: drop one quality step) before the watchdog
          // kills this stream. If it handles the stall, restart the clock.
          if (onStall && hasPlayed && !stallNotified && stuckMs >= stallNotifyMs) {
            stallNotified = true;
            try {
              if (onStall()) { stuckMs = 0; return; }
            } catch {}
          }
          // Never nudge a FLAC-synced music video to the buffered edge: that
          // jump is exactly what threw lip-sync out. The sync loop re-seeks
          // to the FLAC target instead; watchdog still fails over if stuck.
          if (!noWatchdogNudge && stuckMs >= 4500 && nudges < 2 && videoEl.buffered && videoEl.buffered.length) {
            try {
              const edge = videoEl.buffered.end(videoEl.buffered.length - 1);
              // Only nudge a stall near the live edge. Far behind = user
              // timeshifted (paused/rewound); jumping to edge-0.35 would
              // throw away their position.
              if (edge - cur > 0.4 && edge - cur <= 12) {
                videoEl.currentTime = Math.max(0, edge - 0.35);
                videoEl.play().catch(() => {});
                nudges += 1;
                return;
              }
            } catch {}
          }
          // Timeshifted playback gets longer to recover before failover
          // discards the position.
          let behindSec = 0;
          try {
            if (videoEl.buffered?.length) behindSec = videoEl.buffered.end(videoEl.buffered.length - 1) - cur;
          } catch {}
          if (stuckMs >= (isLive && behindSec > 15 ? 20000 : maxStuck)) {
            failOnce("Stalled");
          }
        }
      }, 1500);
    }
  };

  startAttempt(canTryDirect);

  return () => {
    destroyed = true;
    activeCleanup();
  };
}

// ---- Fullscreen Video Modal + Instant 401/Error Auto-Failover + IntroDB Auto-Skip + Bundled VLC ----
async function openVideoModal({ title, subtitle, isLive, sources, imdbId, season, episode, channelIdx, forceInApp = false }) {
  stopAllMedia("video");
  stopMainVideoOnly();
  // Working provider first, including for the external VLC hand-off (VPN-wrapped too).
  if (isLive) sources = orderStreamsByHealth(sources || []);
  if (!forceInApp && state.hasVlc && state.useVlcDefault && sources?.[0]?.url) {
    openStreamExternal(wrapVpnStreamUrl(sources[0].url), title);
    return;
  }
  state.vidCtx = { title, subtitle, isLive, sources, idx: 0, failCount: 0, healthRecorded: new Set(), imdbId, season, episode, channelIdx };
  state.skipSegs = null;
  $("skip-intro-btn").style.display = "none";
  $("vid-title").textContent = title;
  $("vid-sub").textContent = subtitle || "";
  $("vid-live").style.display = isLive ? "inline-block" : "none";
  $("vid-time").textContent = isLive ? "LIVE" : "0:00 / 0:00";
  $("vid-next-src").style.display = (sources?.length || 0) > 1 ? "inline-block" : "none";
  // Channel list button: live TV only (double-click on the video opens it too).
  if ($("vid-ch-btn")) $("vid-ch-btn").style.display = isLive && state.channels.length ? "inline-block" : "none";
  closeChannelPicker();
  if ($("vid-audio-mode")) $("vid-audio-mode").style.display = "none";
  if ($("vid-ver-btn")) $("vid-ver-btn").style.display = "none";
  hideMusicSyncHud();
  $("vid-toggle").textContent = "Pause";
  $("video-modal").classList.add("open");
  resetStreamHealth(streamRouteLabel(sources?.[0]?.url));
  applyRememberedPlayerSettings();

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
  stopMainVideoOnly();
  const srcLabel = String(ctx.sources[idx].label || "");
  const resMatch = srcLabel.match(/2160|1080|720|480|360|4K/i);
  setStreamHealth("Connecting…", { route: streamRouteLabel(ctx.sources[idx].url), quality: resMatch ? (/4k/i.test(resMatch[0]) ? "4K" : `${resMatch[0]}p`) : (state.streamHealth?.quality || "") });
  $("vid-toast").textContent = toast || `${ctx.sources[idx].label || `Source #${idx + 1}`}`;
  const vel = $("video-el");
  detachMainVideo = attachStream(
    vel,
    ctx.sources[idx].url,
    (err) => {
      if (state.streamHealth) state.streamHealth.reconnects += 1;
      // Demote the dead link so a working stream leads next time (live + cinema).
      const deadUrl = ctx.sources[ctx.idx]?.url;
      if (deadUrl && !ctx.isMusicVideo && !ctx.healthRecorded?.has(`fail:${deadUrl}`)) {
        ctx.healthRecorded?.add(`fail:${deadUrl}`);
        recordStreamHealth(deadUrl, false);
      }
      setStreamHealth("Stream problem — switching to a backup…");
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
      } else {
        $("vid-toast").textContent = `${err} — Tap ↗ VLC to play externally`;
      }
    },
    { isLive: Boolean(ctx.isLive), isMultiview: false, directFirst: Boolean(ctx.isLive),
      // Cinema / VOD: a silent stall (frozen picture, no error event) must
      // fail over to the next ranked source automatically, like live TV.
      watchdogMs: ctx.isLive ? 0 : (ctx.isMusicVideo ? 22000 : 18000),
      onReconnect: (route) => {
        if (state.streamHealth) state.streamHealth.reconnects += 1;
        setStreamHealth("Reconnecting…", route ? { route } : {});
      } },
  );
  applyRememberedPlayerSettings();
}
function hideStreamMenu() {
  const m = $("vid-stream-menu");
  if (m) m.style.display = "none";
}
function hideMusicSyncHud() {
  hideStreamMenu();
  if ($("vid-stream-btn")) $("vid-stream-btn").style.display = "none";
  const c = $("vid-sync-controls");
  if (c) c.style.display = "none";
  for (const id of ["vid-sync-minus", "vid-sync-plus", "vid-sync-resync"]) {
    if ($(id)) $(id).onclick = null;
  }
}
function closeVideoModal() {
  closeChannelPicker();
  stopMainVideoOnly();
  $("video-modal").classList.remove("open");
  if ($("vid-ch-btn")) $("vid-ch-btn").style.display = "none";
  if ($("vid-audio-mode")) $("vid-audio-mode").style.display = "none";
  if ($("vid-ver-btn")) $("vid-ver-btn").style.display = "none";
  hideMusicSyncHud();
  const vEl = $("video-el");
  if (vEl) { vEl.muted = false; vEl.playbackRate = 1.0; }
  state.vidCtx = null;
  state.vidHls = null;
  state.streamHealth = null;
  if ($("vid-health")) $("vid-health").textContent = "";
}

// ---- Synced 4K/1080p Music Video + Bit-Perfect Hi-Res FLAC Audio Engine (Desktop & PWA!) ----
let _musicVidSeq = 0;
async function openMusicVideoForCurrentTrack() {
  const tr = state.queue[state.qIdx];
  if (!tr) return;
  const seq = ++_musicVidSeq;
  stopMainVideoOnly();
  const modal = $("video-modal");
  const vEl = $("video-el");
  const yaEl = $("yt-audio-el");
  const aEl = $("audio-el");
  const frame = $("st-iframe");
  if (frame) { try { frame.src = "about:blank"; frame.style.display = "none"; } catch {} }
  vEl.style.display = "block";
  $("skip-intro-btn").style.display = "none";
  $("vid-live").style.display = "none";
  $("vid-next-src").style.display = "none";
  if ($("vid-ch-btn")) $("vid-ch-btn").style.display = "none";
  $("vid-title").textContent = tr.title || "Music Video";
  $("vid-sub").textContent = `${tr.artist || ""} · Syncing 4K/1080p Video with Hi-Res FLAC...`;
  $("vid-toast").textContent = "Matching official video...";
  modal.classList.add("open");

  let videos = [];
  try {
    const q = `${tr.title || ""} ${tr.artist || ""}`.trim();
    const artists = (tr.artist || "").split(/,|&|feat\.|ft\./i).map((x) => x.trim()).filter(Boolean).join("|");
    const hdrs = state.auth?.maToken ? { Authorization: `Bearer ${state.auth.maToken}` } : {};
    const enr = await fetch(`https://ma.bhavin.lat/sp-panel/api/enrich?title=${encodeURIComponent(tr.title || "")}&artists=${encodeURIComponent(artists)}&album=${encodeURIComponent(tr.album || "")}&duration=${Math.round(tr.duration || 0)}`, { headers: hdrs }).then((r) => r.ok ? r.json() : null).catch(() => null);
    if (enr?.videos?.length) videos = enr.videos;
    if (!videos.length) {
      const hl = await bhavinApi(`/bhavin/sports/highlight?q=${encodeURIComponent(`${q} official music video`)}`).catch(() => null);
      if (hl?.videos?.length) videos = hl.videos;
    }
  } catch {}
  if (seq !== _musicVidSeq) return;
  if (!videos.length) {
    $("vid-toast").textContent = "No matching YouTube video found for this track.";
    return;
  }

  let verIdx = 0;
  let audioSource = "flac"; // "flac" (MA Hi-Res FLAC!) | "yt" (YouTube audio)
  let loadGen = 0; // invalidates stale async work when version/track changes
  let userPickedVersion = false;
  let autoSwitchedOnce = false;
  const acousticAttemptedFor = new Set();
  const acousticCache = new Map(); // vid -> {offset, confidence}

  const videoIdOf = (v) => v?.ytId || v?.videoId || v?.id || "";
  const clampOffset = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(-180, Math.min(180, n)) : 0;
  };
  // Manual lip-sync trim, remembered per track+video.
  const trimKey = (vid) => `${tr.id || tr.title || ""}:${vid}`;
  const getTrim = (vid) => clampOffset(state.prefs.mvSyncTrim?.[trimKey(vid)] || 0);
  const setTrim = (vid, sec) => {
    state.prefs.mvSyncTrim = { ...(state.prefs.mvSyncTrim || {}), [trimKey(vid)]: Math.round(sec * 1000) / 1000 };
    savePrefs();
  };

  const updateMusicVidHud = () => {
    const ab = $("vid-audio-mode");
    const vb = $("vid-ver-btn");
    if (ab) {
      ab.style.display = "inline-block";
      ab.textContent = audioSource === "flac" ? "🔊 Audio: Hi-Res FLAC" : "🎬 Audio: YouTube";
      ab.className = audioSource === "flac" ? "btn" : "btn secondary";
    }
    if (vb) {
      vb.style.display = videos.length > 1 ? "inline-block" : "none";
      vb.textContent = `Video ${verIdx + 1}/${videos.length}`;
    }
    const sc = $("vid-sync-controls");
    if (sc) sc.style.display = audioSource === "flac" ? "inline-flex" : "none";
    if ($("vid-stream-btn")) $("vid-stream-btn").style.display = "inline-block";
  };

  const loadVersion = async (idx, carried = null) => {
    if (seq !== _musicVidSeq) return;
    const gen = ++loadGen;
    verIdx = ((idx % videos.length) + videos.length) % videos.length;
    updateMusicVidHud();
    const item = videos[verIdx];
    const vid = videoIdOf(item);
    if (!vid) return;

    // Sync offset state for this video. Priority (same as mobile):
    // acoustic fingerprint offset > enrich auto_offset, plus manual trim.
    // Target video time = FLAC position + offset + trim. Music videos often
    // have intros / different edits, so offset is NOT zero — ignoring it was
    // the main "sync lost on PC" bug.
    const autoOffset = clampOffset(item.auto_offset ?? item.autoOffset ?? 0);
    const cachedAcoustic = acousticCache.get(vid);
    let acousticOffset = carried && Number.isFinite(carried.offset) ? clampOffset(carried.offset)
      : cachedAcoustic ? cachedAcoustic.offset : null;
    let acousticConf = carried && Number.isFinite(carried.confidence) ? carried.confidence
      : cachedAcoustic ? cachedAcoustic.confidence : null;
    let manualTrim = getTrim(vid);
    const effectiveOffset = () => (acousticOffset != null ? acousticOffset : autoOffset) + manualTrim;
    const syncTargetSec = () => Math.max(0, getMusicCurrentSecInterpolated() + effectiveOffset());
    let lastDriftMs = null;
    const renderSyncStatus = () => {
      const el = $("vid-sync-status");
      if (!el) return;
      const off = effectiveOffset();
      const src = acousticOffset != null
        ? `acoustic${acousticConf != null ? ` ${Math.round(acousticConf * 100)}%` : ""}`
        : autoOffset ? "auto" : "none";
      const drift = lastDriftMs == null ? "" : ` · drift ${lastDriftMs >= 0 ? "+" : ""}${Math.round(lastDriftMs)}ms`;
      el.textContent = `Sync ${off >= 0 ? "+" : ""}${off.toFixed(2)}s (${src})${drift}`;
    };
    const forceResync = (label = "Re-synced video to FLAC") => {
      if (audioSource !== "flac" || vEl.readyState < 1) return;
      const target = syncTargetSec();
      try { vEl.currentTime = target; vEl.playbackRate = 1.0; } catch {}
      $("vid-toast").textContent = `${label} (offset ${effectiveOffset() >= 0 ? "+" : ""}${effectiveOffset().toFixed(2)}s)`;
      renderSyncStatus();
    };
    renderSyncStatus();

    // HUD sync controls (bound per version so they act on this video/offset).
    if ($("vid-sync-resync")) $("vid-sync-resync").onclick = () => forceResync();
    if ($("vid-sync-minus")) $("vid-sync-minus").onclick = () => {
      manualTrim = Math.round((manualTrim - 0.1) * 1000) / 1000;
      setTrim(vid, manualTrim); renderSyncStatus(); forceResync("Video 100ms earlier");
    };
    if ($("vid-sync-plus")) $("vid-sync-plus").onclick = () => {
      manualTrim = Math.round((manualTrim + 0.1) * 1000) / 1000;
      setTrim(vid, manualTrim); renderSyncStatus(); forceResync("Video 100ms later");
    };

    // Acoustic fingerprint sync — same endpoint/threshold as mobile.
    // Runs in parallel; playback starts immediately on auto_offset.
    if (tr.id && !acousticAttemptedFor.has(vid)) {
      acousticAttemptedFor.add(vid);
      const alts = videos.map(videoIdOf).filter((x) => x && x !== vid).slice(0, 2);
      const qs = new URLSearchParams({ track_id: String(tr.id), video_id: vid, alt_video_ids: alts.join(",") });
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const killer = ctl ? setTimeout(() => ctl.abort(), 30000) : null;
      bhavinApi(`/bhavin/sync-offset?${qs.toString()}`, ctl ? { signal: ctl.signal } : {})
        .then((sync) => {
          if (killer) clearTimeout(killer);
          if (seq !== _musicVidSeq || gen !== loadGen || !sync?.ok) return;
          if (!(Number(sync.confidence) >= 0.22) || !Number.isFinite(Number(sync.offset_sec))) return;
          const bestId = sync.best_video_id || "";
          if (bestId && bestId !== vid && !userPickedVersion && !autoSwitchedOnce) {
            const betterIdx = videos.findIndex((v) => videoIdOf(v) === bestId);
            if (betterIdx >= 0) {
              autoSwitchedOnce = true;
              acousticCache.set(bestId, { offset: clampOffset(sync.offset_sec), confidence: Number(sync.confidence) });
              $("vid-toast").textContent = "Better-matching video version found — switching for sync…";
              void loadVersion(betterIdx, { offset: Number(sync.offset_sec), confidence: Number(sync.confidence) });
              return;
            }
          }
          acousticOffset = clampOffset(sync.offset_sec);
          acousticConf = Number(sync.confidence);
          acousticCache.set(vid, { offset: acousticOffset, confidence: acousticConf });
          renderSyncStatus();
          if (audioSource === "flac" && Math.abs(syncTargetSec() - (vEl.currentTime || 0)) > 0.25) {
            forceResync("Acoustic sync locked to FLAC");
          } else {
            $("vid-toast").textContent = `Acoustic sync offset ${acousticOffset >= 0 ? "+" : ""}${acousticOffset.toFixed(2)}s (${Math.round(acousticConf * 100)}%)`;
          }
        })
        .catch(() => { if (killer) clearTimeout(killer); });
    }

    $("vid-toast").textContent = `Loading ${item.title || "video"}...`;
    stopMainVideoOnly();
    const direct = await resolveDirectYouTubeDesktop(vid);
    if (seq !== _musicVidSeq || gen !== loadGen) return;
    const candidates = [
      ...(direct?.candidates || []),
      { kind: "vps-hls", videoUrl: authenticatedBhavinUrl(`/bhavin/yt-hls/master.m3u8?v=${encodeURIComponent(vid)}&max=1`), audioUrl: "", height: 0, fps: 0, bitrate: 0, codec: "", qualityLabel: "Server HLS" },
    ];
    // Stream quality preference, persisted. "auto" = Auto-Best: starts at the
    // BEST available stream (highest resolution; resolver already prefers
    // H.264 and 30fps) and only steps down when the stall handler detects
    // real stutter — the session cap lowers without overwriting the pref.
    const qualityPref = () => String(state.prefs.mvQuality || "auto");
    let sessionCapHeight = null;
    const pickCandidateIdx = () => {
      const pref = qualityPref();
      const cap = sessionCapHeight != null ? sessionCapHeight
        : pref === "auto" ? Infinity : Number(pref) || 1080;
      let idx = candidates.findIndex((c) => c.height > 0 && c.height <= cap);
      if (idx < 0) {
        // Everything is above the cap: take the lowest real stream.
        const heights = candidates.filter((c) => c.height > 0);
        idx = heights.length ? candidates.indexOf(heights[heights.length - 1]) : 0;
      }
      return idx;
    };
    let candidateIdx = pickCandidateIdx();
    let videoSrc = candidates[candidateIdx].videoUrl;
    let ytAudioSrc = candidates[candidateIdx].audioUrl || "";

    state.vidCtx = {
      title: tr.title,
      subtitle: `${tr.artist || ""} · ${audioSource === "flac" ? "Bit-Perfect Hi-Res FLAC Audio" : "YouTube Audio"}`,
      isLive: false,
      isMusicVideo: true,
      musicFlac: audioSource === "flac",
      // Scrubbing the video in FLAC mode must move the SONG (video follows),
      // otherwise the sync loop instantly pulls the video back.
      seekSongToVideoSec: (videoSec) => seekMusicTo(Math.max(0, videoSec - effectiveOffset())),
      sources: candidates.map((c) => ({ url: c.videoUrl, label: c.qualityLabel })),
      idx: candidateIdx,
      ytId: vid,
    };
    $("vid-sub").textContent = state.vidCtx.subtitle;
    resetStreamHealth("direct from YouTube", candidates[candidateIdx].qualityLabel || "");
    applyRememberedPlayerSettings();
    $("vid-toast").textContent = direct?.error ? `${direct.error} — trying server HLS…` : `${candidates[candidateIdx].qualityLabel} · Locked to Hi-Res FLAC`;

    let tornDown = false;
    let innerDetach = null;
    let syncTimer = null;
    let renderStreamMenu = () => {};
    const startCandidate = (preserveSec = null) => {
      if (tornDown || seq !== _musicVidSeq || gen !== loadGen) return;
      const cand = candidates[candidateIdx];
      if (!cand) {
        // Last resort: official embed (YouTube audio, not FLAC-synced) instead of a black player.
        stopMainVideoOnly();
        const frame = $("st-iframe") || document.createElement("iframe");
        frame.id = "st-iframe";
        frame.style.cssText = "width:100%;height:100%;border:0;background:#000;";
        frame.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
        frame.allowFullscreen = true;
        if (!frame.parentNode) vEl.parentNode.insertBefore(frame, vEl.nextSibling);
        vEl.style.display = "none"; frame.style.display = "block"; frame.src = youtubeEmbedUrl(vid);
        $("vid-toast").textContent = "Official YouTube player fallback";
        detachMainVideo = () => { tornDown = true; if (syncTimer) clearInterval(syncTimer); try { frame.src = "about:blank"; frame.style.display = "none"; } catch {} vEl.style.display = "block"; };
        return;
      }
      if (innerDetach) { try { innerDetach(); } catch {} innerDetach = null; }
      // Recover from the embed fallback if the user picks a stream there.
      vEl.style.display = "block";
      const embedFrame = $("st-iframe");
      if (embedFrame) { try { embedFrame.src = "about:blank"; embedFrame.style.display = "none"; } catch {} }
      videoSrc = cand.videoUrl; ytAudioSrc = cand.audioUrl || "";
      if (state.vidCtx) state.vidCtx.idx = candidateIdx;
      vEl.muted = audioSource === "flac" || Boolean(ytAudioSrc);
      vEl.playbackRate = 1.0;
      // Position preservation: FLAC mode always re-seeks to the sync
      // target (offset+trim intact); YouTube-audio mode resumes where the
      // previous stream left off.
      const seekToTarget = () => {
        if (tornDown || seq !== _musicVidSeq || gen !== loadGen) return;
        const target = audioSource === "flac" ? syncTargetSec() : preserveSec;
        if (target != null && target > 0.5 && Math.abs(target - (vEl.currentTime || 0)) > 0.35) {
          try { vEl.currentTime = target; } catch {}
        }
        if (audioSource === "yt" && preserveSec != null && yaEl && Math.abs(preserveSec - (yaEl.currentTime || 0)) > 0.35) {
          try { yaEl.currentTime = preserveSec; } catch {}
        }
      };
      vEl.addEventListener("loadedmetadata", seekToTarget, { once: true });
      vEl.addEventListener("canplay", seekToTarget, { once: true });
      $("vid-toast").textContent = `Trying ${cand.qualityLabel}…`;
      innerDetach = attachStream(vEl, videoSrc, (err) => {
        invalidateYouTubeCache(vid);
        candidateIdx += 1;
        $("vid-toast").textContent = `${err} — trying backup ${candidateIdx + 1}/${candidates.length + 1}…`;
        startCandidate(vEl.currentTime || preserveSec);
      }, {
        isLive: false, isMultiview: false, directFirst: false,
        watchdogMs: 22000, noWatchdogNudge: audioSource === "flac",
        bufferSeconds: 60,
        // Stall recovery before failover: drop one quality step and keep
        // playing from the same position instead of freezing, then
        // restarting on a backup after the 22s watchdog.
        stallNotifyMs: 6000,
        onStall: () => {
          const cur = candidates[candidateIdx];
          const nextIdx = candidates.findIndex((c, i) => i > candidateIdx && c.height > 0 && c.height < (cur?.height || Infinity));
          if (nextIdx < 0) return false;
          sessionCapHeight = candidates[nextIdx].height;
          candidateIdx = nextIdx;
          $("vid-toast").textContent = `Stutter detected — dropping to ${candidates[nextIdx].qualityLabel} for smooth playback`;
          startCandidate(vEl.currentTime || null);
          return true;
        },
      });
      if (audioSource === "yt" && ytAudioSrc && yaEl) {
        try { aEl.pause(); $("audio-play").textContent = "▶"; } catch {}
        yaEl.src = ytAudioSrc;
        if (preserveSec != null && preserveSec > 0.5) {
          yaEl.addEventListener("canplay", seekToTarget, { once: true });
        }
        yaEl.play().catch(() => {});
      }
      renderStreamMenu();
    };

    // Stream selector menu: quality rows (like picking a stream on the
    // phone) + video version rows with titles. Switching preserves
    // position and the FLAC sync offset/trim.
    const switchToCandidate = (idx, { savePref = true } = {}) => {
      if (idx < 0 || idx >= candidates.length) return;
      const cand = candidates[idx];
      if (savePref && cand.height > 0) {
        state.prefs.mvQuality = String(cand.height);
        savePrefs();
      }
      sessionCapHeight = null;
      candidateIdx = idx;
      hideStreamMenu();
      $("vid-toast").textContent = `Switching to ${cand.qualityLabel}…`;
      startCandidate(vEl.currentTime || null);
    };
    renderStreamMenu = () => {
      const btn = $("vid-stream-btn");
      const menu = $("vid-stream-menu");
      const cur = candidates[candidateIdx];
      if (btn) {
        btn.style.display = "inline-block";
        btn.textContent = `⚙ ${qualityPref() === "auto" ? "Auto-Best" : `${qualityPref()}p`}${cur ? ` · ${cur.qualityLabel}` : ""}`;
      }
      if (!menu) return;
      const escHtml = (s) => String(s || "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
      const mbps = (c) => c.bitrate ? `${(c.bitrate / 1000000).toFixed(1)} Mbps` : "";
      let html = `<h4>Stream quality</h4>`;
      html += `<button class="vid-stream-row${qualityPref() === "auto" ? " active" : ""}" data-q="auto"><span>Auto-Best (recommended)<span class="sub">Best available quality first, drops a step only if it stutters</span></span><small>${qualityPref() === "auto" && cur ? escHtml(cur.qualityLabel) : ""}</small></button>`;
      candidates.forEach((c, i) => {
        const detail = [c.codec, c.kind === "adaptive" ? "video only" : c.kind, mbps(c)].filter(Boolean).join(" · ");
        html += `<button class="vid-stream-row${i === candidateIdx ? " active" : ""}" data-cand="${i}"><span>${escHtml(c.qualityLabel)}<span class="sub">${escHtml(detail)}</span></span><small>${i === candidateIdx ? "▶ playing" : ""}</small></button>`;
      });
      if (videos.length > 1) {
        html += `<h4>Video version (${videos.length})</h4>`;
        videos.slice(0, 5).forEach((v, i) => {
          html += `<button class="vid-stream-row${i === verIdx ? " active" : ""}" data-ver="${i}"><span>${escHtml(v.title || `Video ${i + 1}`)}<span class="sub">${escHtml([v.channel, v.duration ? String(v.duration) : null].filter(Boolean).join(" · "))}</span></span><small>${i === verIdx ? "▶ playing" : ""}</small></button>`;
        });
      }
      menu.innerHTML = html;
      menu.querySelectorAll("[data-q]").forEach((el) => {
        el.onclick = () => {
          state.prefs.mvQuality = "auto";
          savePrefs();
          sessionCapHeight = null;
          candidateIdx = pickCandidateIdx();
          hideStreamMenu();
          startCandidate(vEl.currentTime || null);
        };
      });
      menu.querySelectorAll("[data-cand]").forEach((el) => {
        el.onclick = () => switchToCandidate(Number(el.dataset.cand));
      });
      menu.querySelectorAll("[data-ver]").forEach((el) => {
        el.onclick = () => {
          userPickedVersion = true;
          hideStreamMenu();
          void loadVersion(Number(el.dataset.ver));
        };
      });
    };
    if ($("vid-stream-btn")) {
      $("vid-stream-btn").onclick = (e) => {
        e.stopPropagation();
        const menu = $("vid-stream-menu");
        if (!menu) return;
        const opening = menu.style.display === "none";
        renderStreamMenu();
        menu.style.display = opening ? "block" : "none";
      };
    }
    modal.onclick = (e) => {
      if (!e.target.closest?.("#vid-stream-menu") && !e.target.closest?.("#vid-stream-btn")) hideStreamMenu();
    };
    startCandidate();
    if (audioSource === "flac") {
      stopYtAudio();
      if (aEl.paused) { aEl.play().catch(() => {}); $("audio-play").textContent = "⏸"; }
    }

    // PLL drift sync locking video to the FLAC clock + acoustic/auto offset.
    let lastHardSeekAt = 0;
    syncTimer = setInterval(() => {
      if (tornDown || gen !== loadGen) return;
      if (audioSource === "flac") {
        vEl.muted = true;
        if (aEl.paused) {
          if (!vEl.paused) vEl.pause();
          vEl.playbackRate = 1.0;
          $("vid-toggle").textContent = "Play";
          return;
        }
        $("vid-toggle").textContent = "Pause";
        // While buffering/seeking, leave it alone: repeated seeks caused
        // the freeze + sync-loss loop on PC.
        if (vEl.seeking || vEl.readyState < 2) return;
        if (vEl.paused) vEl.play().catch(() => {});
        const target = syncTargetSec();
        const drift = target - (vEl.currentTime || 0);
        lastDriftMs = drift * 1000;
        renderSyncStatus();
        // Buffer-aware correction: speeding up (rate > 1) or hard-seeking
        // into unbuffered data drains a thin buffer and IS the stutter.
        // With < 2.5s buffered ahead, only slow down / wait for buffer;
        // the stall handler drops quality if it doesn't recover.
        let bufferedAhead = 0;
        let targetBuffered = false;
        try {
          for (let i = 0; i < vEl.buffered.length; i++) {
            const s = vEl.buffered.start(i);
            const e = vEl.buffered.end(i);
            if (vEl.currentTime >= s - 0.25 && vEl.currentTime <= e) bufferedAhead = Math.max(bufferedAhead, e - vEl.currentTime);
            if (target >= s && target <= e - 0.25) targetBuffered = true;
          }
        } catch {}
        const now = Date.now();
        if (Math.abs(drift) > 0.9 && now - lastHardSeekAt > 2500 && (targetBuffered || Math.abs(drift) > 3)) {
          lastHardSeekAt = now;
          try { vEl.currentTime = target; vEl.playbackRate = 1.0; } catch {}
          $("vid-toast").textContent = `Re-synced video to FLAC (${drift > 0 ? "+" : ""}${drift.toFixed(1)}s)`;
        } else if (Math.abs(drift) > 0.06) {
          // Muted video: rate correction is inaudible, so correct firmly —
          // but never speed up into a near-empty buffer.
          const gain = Math.abs(drift) > 0.35 ? 0.25 : 0.12;
          let rate = Math.max(0.92, Math.min(1.08, 1.0 + drift * gain));
          if (rate > 1 && bufferedAhead < 2.5) rate = 1.0;
          vEl.playbackRate = rate;
        } else {
          vEl.playbackRate = 1.0;
        }
      } else if (ytAudioSrc && yaEl) {
        vEl.muted = true;
        const drift = Math.abs((yaEl.currentTime || 0) - (vEl.currentTime || 0));
        if (drift > 0.18) { try { yaEl.currentTime = vEl.currentTime; } catch {} }
        if (!vEl.paused && yaEl.paused && yaEl.readyState >= 2) yaEl.play().catch(() => {});
        if (vEl.paused && !yaEl.paused) yaEl.pause();
      } else {
        vEl.muted = false;
        vEl.playbackRate = 1.0;
      }
    }, 250);

    detachMainVideo = () => {
      tornDown = true;
      if (syncTimer) clearInterval(syncTimer);
      stopYtAudio();
      if (innerDetach) { try { innerDetach(); } catch {} }
      try { vEl.playbackRate = 1.0; vEl.pause(); vEl.removeAttribute("src"); vEl.load(); } catch {}
    };
  };

  if ($("vid-audio-mode")) {
    $("vid-audio-mode").onclick = () => {
      audioSource = audioSource === "flac" ? "yt" : "flac";
      void loadVersion(verIdx);
    };
  }
  if ($("vid-ver-btn")) {
    $("vid-ver-btn").onclick = () => {
      userPickedVersion = true;
      void loadVersion((verIdx + 1) % videos.length);
    };
  }

  await loadVersion(0);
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

// ---- Direct ~210ms Client-Side YouTube 4K/1080p InnerTube Resolver (Zero Bot-Blocks, Zero Freezing) ----
const _ytDirectCache = new Map();

async function resolveDirectYouTubeDesktop(videoId) {
  const safeId = String(videoId || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (safeId.length < 8) return null;
  const cached = _ytDirectCache.get(safeId);
  if (cached && Date.now() - cached.ts < 45 * 60 * 1000) return cached.data;
  if (!window.bhavinDesktop) return null;

  const clients = [
    { clientName: "IOS", clientVersion: "20.10.4", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.2.22D82", hl: "en", gl: "GB" },
    { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 35, osName: "Android", osVersion: "15", hl: "en", gl: "GB" },
    { clientName: "TVHTML5", clientVersion: "7.20250205.16.00", hl: "en", gl: "GB" },
  ];
  const probe = document.createElement("video");
  const playable = (f) => {
    const mime = String(f.mimeType || "").split(";")[0];
    if (!mime) return true;
    try { return probe.canPlayType(mime) !== ""; } catch { return true; }
  };
  let lastError = "";
  for (const client of clients) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 6500);
      const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId: safeId, context: { client }, contentCheckOk: true, racyCheckOk: true }),
      });
      clearTimeout(t);
      if (!r.ok) { lastError = `HTTP ${r.status}`; continue; }
      const d = await r.json();
      if (d?.playabilityStatus?.status !== "OK" || !d?.streamingData) {
        lastError = d?.playabilityStatus?.reason || d?.playabilityStatus?.status || "Not playable";
        continue;
      }
      const sd = d.streamingData;
      const afmts = (sd.adaptiveFormats || []).filter((f) => f.url && playable(f));
      const codecOf = (f) => /avc1/i.test(f.mimeType || "") ? "H.264" : /vp09|vp9/i.test(f.mimeType || "") ? "VP9" : /av01/i.test(f.mimeType || "") ? "AV1" : "";
      // Best format per height. Prefer H.264 (hardware decode everywhere)
      // and 30fps over 60fps at the same height: half the bitrate, far
      // less stutter, and the muted FLAC-synced video gains nothing from 60.
      const bestPerHeight = (fmts) => {
        const byHeight = new Map();
        for (const f of fmts) {
          const h = Number(f.height || 0);
          if (!h) continue;
          const score = (/avc1/i.test(f.mimeType || "") ? 100000 : 0)
            - Math.max(0, (f.fps || 30) - 30) * 2000
            - (f.bitrate || 0) / 1000;
          const prev = byHeight.get(h);
          if (!prev || score > prev.score) byHeight.set(h, { f, score });
        }
        return [...byHeight.values()].map((x) => x.f).sort((a, b) => (b.height || 0) - (a.height || 0));
      };
      const videos = bestPerHeight(afmts.filter((f) => String(f.mimeType || "").startsWith("video/") && (f.height || 0) <= 1080));
      const muxed = bestPerHeight((sd.formats || []).filter((f) => f.url && playable(f)));
      const audios = afmts.filter((f) => String(f.mimeType || "").startsWith("audio/"))
        .sort((a, b) => (/audio\/mp4/i.test(b.mimeType || "") ? 1 : 0) - (/audio\/mp4/i.test(a.mimeType || "") ? 1 : 0) || (b.bitrate || 0) - (a.bitrate || 0));
      const bestAud = audios.find((f) => f.itag === 140) || audios[0];
      const labelOf = (f) => `${f.height}p${(f.fps || 30) > 30 ? Math.round(f.fps) : ""}`;
      const candidates = [];
      for (const v of videos) {
        if (bestAud?.url) candidates.push({ kind: "adaptive", videoUrl: v.url, audioUrl: bestAud.url, height: v.height || 0, fps: v.fps || 30, bitrate: v.bitrate || 0, codec: codecOf(v), qualityLabel: labelOf(v) });
      }
      for (const m of muxed) candidates.push({ kind: "muxed", videoUrl: m.url, audioUrl: "", height: m.height || 0, fps: m.fps || 30, bitrate: m.bitrate || 0, codec: codecOf(m), qualityLabel: `${labelOf(m)} muxed` });
      // Highest first, adaptive before muxed at the same height, so both
      // the selector menu and failover walk down in quality order.
      candidates.sort((a, b) => (b.height - a.height) || ((a.kind === "adaptive" ? 0 : 1) - (b.kind === "adaptive" ? 0 : 1)));
      if (sd.hlsManifestUrl) candidates.push({ kind: "hls", videoUrl: sd.hlsManifestUrl, audioUrl: "", height: 0, fps: 0, bitrate: 0, codec: "", qualityLabel: "HLS HD" });
      if (!candidates.length) { lastError = "No playable formats"; continue; }
      const data = { ...candidates[0], candidates, hlsUrl: sd.hlsManifestUrl || "", client: client.clientName };
      _ytDirectCache.set(safeId, { ts: Date.now(), data });
      return data;
    } catch (e) {
      lastError = e?.name === "AbortError" ? "Resolver timed out" : "Resolver failed";
    }
  }
  return { candidates: [], error: lastError || "YouTube resolver failed" };
}
function invalidateYouTubeCache(videoId) { _ytDirectCache.delete(String(videoId || "")); }
function youtubeEmbedUrl(videoId) {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1`;
}
function authenticatedBhavinUrl(path) {
  const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
  const sep = path.includes("?") ? "&" : "?";
  const auth = state.auth?.maToken
    ? `${sep}token=${encodeURIComponent(state.auth.maToken)}`
    : state.auth?.username ? `${sep}u=${encodeURIComponent(state.auth.username)}&p=${encodeURIComponent(state.auth.password || "")}` : "";
  return `${base}${path}${auth}`;
}

let smartTubeSeq = 0;
function openSmartTubeInApp({ videoId, highlightQuery, title }) {
  const seq = ++smartTubeSeq;
  stopAllMedia("video");
  stopMainVideoOnly();
  const modal = $("video-modal");
  const vEl = $("video-el");
  const yaEl = $("yt-audio-el");

  let frame = $("st-iframe");
  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = "st-iframe";
    frame.style.cssText = "width:100%;height:100%;border:0;background:#000;";
    frame.allow = "autoplay; fullscreen; encrypted-media";
    frame.allowFullscreen = true;
    vEl.parentNode.insertBefore(frame, vEl.nextSibling);
  }
  frame.style.display = "none";
  vEl.style.display = "block";
  $("skip-intro-btn").style.display = "none";
  $("vid-live").style.display = "none";
  $("vid-next-src").style.display = "none";
  if ($("vid-ch-btn")) $("vid-ch-btn").style.display = "none";
  if ($("vid-audio-mode")) $("vid-audio-mode").style.display = "none";
  if ($("vid-ver-btn")) $("vid-ver-btn").style.display = "none";
  hideMusicSyncHud();
  $("vid-toggle").textContent = "Pause";
  $("vid-title").textContent = title || "SmartTube In-App Player";
  $("vid-sub").textContent = "SmartTube Engine · Direct 4K/HD · Zero Ads";
  $("vid-toast").textContent = "Resolving direct stream...";
  modal.classList.add("open");

  const startIframeFallback = (vid) => {
    if (seq !== smartTubeSeq) return;
    stopMainVideoOnly();
    vEl.style.display = "none";
    frame.style.display = "block";
    $("vid-toast").textContent = "Official YouTube player fallback";
    frame.src = youtubeEmbedUrl(vid);
    detachMainVideo = () => {
      try { frame.src = "about:blank"; frame.style.display = "none"; } catch {}
      vEl.style.display = "block";
    };
  };

  const startVpsHlsFallback = (vid) => {
    if (seq !== smartTubeSeq) return;
    stopMainVideoOnly();
    frame.style.display = "none";
    vEl.style.display = "block";
    $("vid-toast").textContent = "VPS HLS 4K/HD";
    const hlsUrl = authenticatedBhavinUrl(`/bhavin/yt-hls/master.m3u8?v=${encodeURIComponent(vid)}&max=1`);
    detachMainVideo = attachStream(
      vEl,
      hlsUrl,
      () => startIframeFallback(vid),
      { isLive: false, isMultiview: false, directFirst: false },
    );
  };

  const playNativeOrEmbed = async (vid) => {
    if (seq !== smartTubeSeq) return;
    state.vidCtx = {
      title: $("vid-title").textContent,
      subtitle: $("vid-sub").textContent,
      isLive: false,
      sources: [{ url: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`, label: "YouTube" }],
      idx: 0,
      ytId: vid,
    };

    const direct = await resolveDirectYouTubeDesktop(vid);
    if (seq !== smartTubeSeq) return;

    if (direct?.videoUrl) {
      stopMainVideoOnly();
      frame.style.display = "none";
      vEl.style.display = "block";
      $("vid-toast").textContent = `Direct ${direct.qualityLabel} · Zero Freeze`;

      if (direct.audioUrl && yaEl && !direct.videoUrl.includes(".m3u8")) {
        let tornDown = false;
        vEl.preload = "auto";
        yaEl.preload = "auto";
        vEl.src = direct.videoUrl;
        yaEl.src = direct.audioUrl;

        const syncAudio = (force = false) => {
          if (tornDown) return;
          const drift = Math.abs((yaEl.currentTime || 0) - (vEl.currentTime || 0));
          if (force || drift > 0.18) {
            try { yaEl.currentTime = vEl.currentTime; } catch {}
          }
        };
        vEl.onplay = () => { if (!tornDown) { syncAudio(true); yaEl.play().catch(() => {}); } };
        vEl.onpause = () => { try { yaEl.pause(); } catch {} };
        vEl.onseeking = () => syncAudio(true);
        vEl.onwaiting = () => { try { yaEl.pause(); } catch {} };
        vEl.onplaying = () => { if (!tornDown) { syncAudio(true); yaEl.play().catch(() => {}); } };
        const driftTimer = setInterval(() => {
          if (!tornDown && !vEl.paused && !vEl.ended) {
            syncAudio(false);
            if (yaEl.paused && yaEl.readyState >= 2) yaEl.play().catch(() => {});
          }
        }, 400);

        let lastProgressAt = Date.now(); let lastPos = -1;
        const stallTimer = setInterval(() => {
          if (tornDown) return;
          const pos = Number(vEl.currentTime || 0);
          if (!vEl.paused && pos > lastPos + 0.05) { lastPos = pos; lastProgressAt = Date.now(); }
          else if (Date.now() - lastProgressAt > 9000) onErr();
        }, 1500);
        const onErr = () => {
          if (tornDown) return;
          tornDown = true;
          clearInterval(driftTimer); clearInterval(stallTimer);
          invalidateYouTubeCache(vid);
          startVpsHlsFallback(vid);
        };
        vEl.onerror = onErr;
        yaEl.onerror = onErr;

        vEl.play().catch(() => {});
        yaEl.play().catch(() => {});

        detachMainVideo = () => {
          tornDown = true;
          clearInterval(driftTimer); clearInterval(stallTimer);
          stopYtAudio();
          try {
            vEl.onplay = null;
            vEl.onpause = null;
            vEl.onseeking = null;
            vEl.onwaiting = null;
            vEl.onplaying = null;
            vEl.onerror = null;
            vEl.pause();
            vEl.removeAttribute("src");
            vEl.load();
          } catch {}
        };
        return;
      }

      // Single muxed MP4 or direct HLS
      detachMainVideo = attachStream(
        vEl,
        direct.videoUrl,
        () => { invalidateYouTubeCache(vid); startVpsHlsFallback(vid); },
        { isLive: false, isMultiview: false, directFirst: false, watchdogMs: 9000 },
      );
      return;
    }

    startVpsHlsFallback(vid);
  };

  if (videoId) {
    void playNativeOrEmbed(videoId);
  } else if (highlightQuery) {
    $("vid-sub").textContent = "Resolving Official Highlights...";
    bhavinApi(`/bhavin/sports/highlight?q=${encodeURIComponent(highlightQuery)}`).then((res) => {
      if (seq !== smartTubeSeq) return;
      const top = res?.videos?.[0];
      if (top?.ytId) {
        $("vid-title").textContent = top.title || title;
        $("vid-sub").textContent = `${top.channel || "Official"} · SmartTube Native 4K/HD`;
        void playNativeOrEmbed(top.ytId);
      } else {
        $("vid-sub").textContent = "No official highlights found yet";
        $("vid-toast").textContent = "";
      }
    }).catch(() => {
      if (seq === smartTubeSeq) $("vid-sub").textContent = "Could not load highlights";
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
    for (const prof of state.prefs.iptvProfiles || []) {
      if (!prof?.url) continue;
      try {
        const pr = await bhavinApi(`/bhavin/iptv/parse-m3u?url=${encodeURIComponent(prof.url)}`);
        if (pr?.channels?.length) merged = [...merged, ...pr.channels.map((c) => ({ ...c, group: c.group || prof.name || "My Playlist", profile: prof.name || "My Playlist" }))];
      } catch {}
    }
    const hidden = new Set(state.prefs.iptvHiddenChannelNames || []);
    // Provider redundancy: duplicates across playlists become backup links
    // on one channel; multi-provider channels float up gently.
    state.channels = boostMultiProviderChannels(mergeDuplicateChannels(merged)).filter((c) => !hidden.has(c.name));
    const groupNames = [...new Set(state.channels.map((c) => c.group).filter(Boolean))];
    state.groups = groupNames.map((name) => ({ name }));
    if (!state.selectedChannelId) state.selectedChannelId = state.prefs.iptvLastChannelId || channelKey(state.channels[0]);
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
  (state.mvTimers || []).forEach((t) => clearTimeout(t));
  state.mvTimers = [];
  state.mvInstances.forEach((fn) => { try { fn(); } catch {} });
  state.mvInstances = [];
}

async function renderView() {
  cleanupMultiview();
  closeChannelPicker();
  const root = $("content");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));

  if (state.view === "tonight") {
    const favs = favouriteChannels();
    const recents = recentChannels();
    const reminders = tonightReminders();
    const cont = continueWatchingItems();
    const nowNext = (favs.length ? favs : recents.length ? recents : state.channels.filter((c) => c.now)).slice(0, 12);
    const nowNextLabel = favs.length ? "★ Favourite channels — now & next" : recents.length ? "Recent channels — now & next" : "Live now";
    root.innerHTML = `
      <div class="panel-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="color:#10b981;font-size:11px;font-weight:900;">🌙 TONIGHT</div>
            <h2 style="margin:4px 0 0;">Your evening at a glance</h2>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <span id="tonight-msg" style="font-size:11.5px;color:#6ee7b7;font-weight:700;"></span>
            <button id="tonight-spoiler" class="btn secondary" title="Hide sports scores">${spoilerSafe() ? "🙈 Spoiler-safe: On" : "👀 Spoiler-safe: Off"}</button>
            <button id="tonight-refresh" class="btn secondary">↻ Refresh</button>
          </div>
        </div>
        <div class="tonight-stats">
          <span class="tonight-stat">★ <b>${favs.length}</b> favourites</span>
          <span class="tonight-stat">↩ <b>${recents.length}</b> recent channels</span>
          <span class="tonight-stat">📺 <b>${state.channels.length}</b> channels</span>
          <span class="tonight-stat">🔔 <b>${reminders.length}</b> reminders</span>
          <span class="tonight-stat">🎬 <b>${cont.length}</b> to continue</span>
        </div>
      </div>
      ${favs.length ? `<h3 class="section-title">📌 Pinned favourites</h3>
      <div class="tonight-pins">${favs.slice(0, 16).map((ch, i) => `
        <button class="tonight-pin" data-tn-pin="${i}">
          <img src="${esc(ch.logo || "../assets/icon.png")}" onerror="this.src='../assets/icon.png'" />
          <span style="text-align:left;">${esc(ch.name)}<small>${esc(ch.now?.title || ch.group || "Live")}</small></span>
        </button>`).join("")}</div>` : ""}
      ${reminders.length ? `<h3 class="section-title">🔔 Reminders</h3>
      <div class="channel-list">${reminders.map((r) => {
        const ch = state.channels.find((c) => channelKey(c) === r.channelKey);
        return `<div class="channel-row" data-tn-rem="${esc(r.id)}">
          <div class="info">
            <div style="font-weight:800;font-size:13px;">${esc(r.title)}</div>
            <div style="font-size:11px;color:#9ca3af;">${esc(r.channelName || "")}${r.start ? ` · ${esc(fmtClock(r.start))}` : ""}</div>
          </div>
          <div class="tonight-actions">
            ${ch ? `<button class="btn" data-tn-rem-watch="${esc(r.id)}">▶ Watch</button>` : ""}
            <button class="btn secondary" data-tn-rem-del="${esc(r.id)}">✕</button>
          </div>
        </div>`;
      }).join("")}</div>` : ""}
      <h3 class="section-title">${esc(nowNextLabel)}</h3>
      <div class="channel-list">${nowNext.map((ch, i) => `
        <div class="channel-row" data-tn-ch="${i}" style="align-items:flex-start;flex-direction:column;gap:6px;">
          <div style="display:flex;gap:10px;align-items:center;width:100%;">
            <img src="${esc(ch.logo || "../assets/icon.png")}" onerror="this.src='../assets/icon.png'" />
            <div class="info">
              <div style="font-weight:800;font-size:13px;">${esc(ch.name)} <span class="badge">${esc(ch.quality || "HD")}</span></div>
              <div style="font-size:11.5px;color:#10b981;">● ${esc(ch.now?.title || "Live programme")}${ch.now ? ` · ${esc(fmtClock(ch.now.start))}–${esc(fmtClock(ch.now.stop))}` : ""}</div>
              <div style="font-size:11px;color:#9ca3af;">Next: ${esc(ch.next?.title || "—")}${ch.next ? ` · ${esc(fmtClock(ch.next.start))}` : ""}</div>
              <div class="istb-progress small"><span style="width:${epgProgress(ch.now)}%"></span></div>
            </div>
          </div>
          <div class="tonight-actions">
            <button class="btn" data-tn-watch="${i}">▶ Watch</button>
            <button class="btn secondary" data-tn-multi="${i}">⊞ Multiview</button>
            <button class="btn secondary" style="color:#f87171;" data-tn-rec="${i}">⏺ Record</button>
            ${ch.next ? `<button class="btn secondary" data-tn-remind="${i}">🔔 Remind me</button>` : ""}
          </div>
        </div>`).join("") || `<div class="panel-box" style="color:#9ca3af;">No channels loaded yet — open Live TV and refresh, then star favourites to pin them here.</div>`}
      </div>
      <h3 class="section-title">🏆 Sport today</h3>
      <div id="tonight-sports" class="channel-list"><div style="color:#9ca3af;">Loading today's fixtures…</div></div>
      ${cont.length ? `<h3 class="section-title">🎬 Continue watching</h3>
      <div class="grid-cards">${cont.map((it, i) => `
        <div class="media-card" data-tn-cont="${i}">
          <img src="${esc(it.poster || "../assets/icon.png")}" loading="lazy" onerror="this.src='../assets/icon.png'" />
          <div class="meta">
            <div class="title">${esc(it.title)}</div>
            <div class="sub">${it.season && it.episode ? `S${esc(it.season)} E${esc(it.episode)} · ` : ""}${it.pct ? `${it.pct}% watched` : "Resume"}</div>
            ${it.pct ? `<div class="istb-progress small"><span style="width:${it.pct}%"></span></div>` : ""}
          </div>
        </div>`).join("")}</div>` : ""}
    `;
    const msg = (t) => { const el = $("tonight-msg"); if (el) el.textContent = t; };
    $("tonight-refresh").onclick = () => renderView();
    $("tonight-spoiler").onclick = () => { setSpoilerSafe(!spoilerSafe()); renderView(); };
    root.querySelectorAll("[data-tn-pin]").forEach((el) => { el.onclick = () => openChannel(favs[Number(el.dataset.tnPin)]); });
    root.querySelectorAll("[data-tn-rem-watch]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const r = reminders.find((x) => x.id === btn.dataset.tnRemWatch);
        const ch = r && state.channels.find((c) => channelKey(c) === r.channelKey);
        if (ch) openChannel(ch);
      };
    });
    root.querySelectorAll("[data-tn-rem-del]").forEach((btn) => {
      btn.onclick = (e) => { e.stopPropagation(); removeReminder(btn.dataset.tnRemDel); renderView(); };
    });
    root.querySelectorAll("[data-tn-ch]").forEach((el) => { el.onclick = () => openChannel(nowNext[Number(el.dataset.tnCh)]); });
    root.querySelectorAll("[data-tn-watch]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); openChannel(nowNext[Number(btn.dataset.tnWatch)]); }; });
    root.querySelectorAll("[data-tn-multi]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); addChannelToMultiview(nowNext[Number(btn.dataset.tnMulti)]); }; });
    root.querySelectorAll("[data-tn-rec]").forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const ch = nowNext[Number(btn.dataset.tnRec)];
        const r = await recordChannel(ch);
        msg(r?.ok ? `⏺ Recording "${ch.now?.title || ch.name}"` : (r?.msg || r?.error || "DVR failed"));
      };
    });
    root.querySelectorAll("[data-tn-remind]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const ch = nowNext[Number(btn.dataset.tnRemind)];
        addReminder({ title: ch.next?.title || ch.name, ch, start: ch.next?.start || 0 });
        msg(`🔔 Reminder set for "${ch.next?.title || ch.name}"`);
      };
    });
    root.querySelectorAll("[data-tn-cont]").forEach((el) => {
      el.onclick = () => {
        const it = cont[Number(el.dataset.tnCont)];
        if (it?.id) playCinemaCard({ id: it.id, imdbId: it.id.startsWith("tt") ? it.id : undefined, name: it.title, poster: it.poster, type: it.type, season: it.season, episode: it.episode });
        else { state.view = "cinema"; renderView(); }
      };
    });
    // Fixtures load async so the rest of Tonight paints instantly.
    fetchSportsFixtures("all").then((evs) => {
      const box = $("tonight-sports");
      if (!box || state.view !== "tonight") return;
      const today = evs.slice(0, 12);
      if (!today.length) {
        box.innerHTML = `<div class="panel-box" style="color:#9ca3af;">No fixtures found for today right now.</div>`;
        return;
      }
      box.innerHTML = today.map((ev, idx) => {
        const best = (ev.channels || [])[0];
        const start = fixtureStartSec(ev);
        return `<div class="channel-row" data-tn-ev="${idx}" style="align-items:flex-start;flex-direction:column;gap:6px;">
          <div style="display:flex;justify-content:space-between;width:100%;gap:10px;">
            <span style="font-size:11px;font-weight:900;color:${ev.status === "in" ? "#ef4444" : "#10b981"};">${esc(ev.leagueName || "Sport")} · ${esc(fixtureStatusText(ev))}${start && ev.status === "pre" ? ` · ${esc(fmtClock(start))}` : ""}</span>
            <span style="font-weight:900;font-size:13.5px;color:#fff;text-align:right;">${esc(fixtureScoreText(ev))}</span>
          </div>
          <div class="tonight-actions">
            ${best ? `<button class="btn" data-tn-ev-watch="${idx}">▶ Watch on ${esc(best.name)}</button>
            <button class="btn secondary" data-tn-ev-multi="${idx}">⊞ Multiview</button>
            <button class="btn secondary" style="color:#f87171;" data-tn-ev-rec="${idx}">⏺ Record</button>` : `<span style="font-size:11px;color:#6b7280;">No matching channel found</span>`}
            <button class="btn secondary" data-tn-ev-remind="${idx}">🔔 Remind me</button>
          </div>
        </div>`;
      }).join("");
      box.querySelectorAll("[data-tn-ev]").forEach((el) => {
        el.onclick = () => { if (!watchFixture(today[Number(el.dataset.tnEv)])) msg("No matching channel for that fixture"); };
      });
      box.querySelectorAll("[data-tn-ev-watch]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); watchFixture(today[Number(btn.dataset.tnEvWatch)]); }; });
      box.querySelectorAll("[data-tn-ev-multi]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const ev = today[Number(btn.dataset.tnEvMulti)];
          const best = (ev.channels || [])[0];
          const full = best && (state.channels.find((c) => channelKey(c) === channelKey(best)) || best);
          if (full?.streams?.length) addChannelToMultiview(full);
          else msg("That channel can't go in multiview");
        };
      });
      box.querySelectorAll("[data-tn-ev-rec]").forEach((btn) => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const ev = today[Number(btn.dataset.tnEvRec)];
          const best = (ev.channels || [])[0];
          const full = best && (state.channels.find((c) => channelKey(c) === channelKey(best)) || best);
          if (!full) { msg("No channel to record"); return; }
          const start = fixtureStartSec(ev);
          const r = await recordChannel(full, fixtureTitle(ev), start || undefined, start ? start + 3 * 3600 : undefined);
          msg(r?.ok ? `⏺ Recording "${fixtureTitle(ev)}"` : (r?.msg || r?.error || "DVR failed"));
        };
      });
      box.querySelectorAll("[data-tn-ev-remind]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const ev = today[Number(btn.dataset.tnEvRemind)];
          const best = (ev.channels || [])[0] || null;
          const full = best && (state.channels.find((c) => channelKey(c) === channelKey(best)) || best);
          addReminder({ title: fixtureTitle(ev), ch: full, start: fixtureStartSec(ev) });
          msg(`🔔 Reminder set for "${fixtureTitle(ev)}"`);
        };
      });
    }).catch(() => {
      const box = $("tonight-sports");
      if (box && state.view === "tonight") box.innerHTML = `<div class="panel-box" style="color:#9ca3af;">Could not load fixtures right now.</div>`;
    });
  }

  else if (state.view === "music") {
    root.innerHTML = `
      <div class="music-pin-head">
        <h2 class="section-title" style="margin:4px 0 8px;">🎶 Your Playlists <span style="font-weight:600;color:#9ca3af;font-size:11px;">· pinned on top</span></h2>
        <button id="see-all-pl" class="btn secondary" style="font-size:11px;padding:5px 10px;">Open Playlists →</button>
      </div>
      <div id="music-playlists" class="pl-strip">Loading playlists...</div>
      <div class="bolly-head" style="margin-top:6px;">
        <h2 class="section-title" style="margin:0;">🔥 Latest Bollywood 50 <span style="font-weight:600;color:#9ca3af;font-size:11px;">· Spotify Hot Hits Hindi chart</span></h2>
        <span id="bolly-hint" style="font-size:11px;color:#6ee7b7;font-weight:700;"></span>
        <button id="bolly-play-all" class="btn" style="display:none;">▶ Play All 50</button>
      </div>
      <div id="music-bollywood" class="grid-cards" style="margin:8px 0 18px;">Loading Latest Bollywood 50...</div>
      <h2 class="section-title">🇮🇳 Indian Music &amp; 32-bit Hi-Res Library</h2>
      <div id="music-grid" class="grid-cards">Loading...</div>
    `;
    $("see-all-pl").onclick = () => { state.view = "playlists"; renderView(); };
    try {
      const plRes = await subsonicGet("getPlaylists").catch(() => null);
      const pls = plRes?.playlists?.playlist || [];
      state.playlists = pls;
      $("music-playlists").innerHTML = pls.length
        ? pls.slice(0, 30).map((pl, idx) => `
          <div class="pl-chip" data-plidx="${idx}" title="${esc(pl.name)}">
            <img src="${coverUrl(pl.coverArt || pl.id)}" loading="lazy" />
            <div style="min-width:0;"><div class="pl-chip-name">${esc(pl.name)}</div><small>${pl.songCount || 0} tracks · Hi-Res</small></div>
          </div>`).join("")
        : `<div style="color:#9ca3af;font-size:12px;">No playlists yet — create one in AI DJ or Music Assistant!</div>`;
      $("music-playlists").querySelectorAll("[data-plidx]").forEach((el) => {
        el.onclick = () => openPlaylistDetail(pls[Number(el.dataset.plidx)]);
      });
    } catch {}
    // Latest Bollywood 50: prefers the weekly Spotify chart playlist on the
    // server (Bollywood_Weekly_Top_50 / Hot Hits Hindi), then falls back to
    // library search so the section is never empty for long.
    try {
      const res = await loadLatestBollywood50(state.playlists || []);
      const tracks = res.tracks;
      const box = $("music-bollywood");
      if (box) {
        if (tracks.length) {
          if ($("bolly-hint")) $("bolly-hint").textContent = res.source ? `from ${res.source}` : "";
          const playAllBtn = $("bolly-play-all");
          if (playAllBtn) { playAllBtn.style.display = "inline-block"; playAllBtn.onclick = () => playTrackList(tracks, 0); }
          box.innerHTML = tracks.slice(0, 12).map((s, i) => `
            <div class="media-card square" data-bidx="${i}">
              <img src="${coverUrl(s.coverArt || s.albumId || s.id)}" loading="lazy" />
              <div class="meta">
                <div class="title">${i + 1}. ${esc(s.title || s.name || "Track")}</div>
                <div class="sub">${esc(s.artist || s.album || "")}</div>
              </div>
            </div>`).join("");
          box.querySelectorAll("[data-bidx]").forEach((el) => {
            el.onclick = () => playTrackList(tracks, Number(el.dataset.bidx));
          });
        } else {
          box.innerHTML = `<div style="color:#9ca3af;font-size:12px;">Latest Bollywood 50 is not available yet — it fills after the next weekly chart sync.</div>`;
        }
      }
    } catch {
      if ($("music-bollywood")) $("music-bollywood").innerHTML = `<div style="color:#9ca3af;font-size:12px;">Could not load Latest Bollywood 50 right now.</div>`;
    }
    try {
      const [recent, newest] = await Promise.all([
        subsonicGet("getAlbumList2", { type: "recent", size: "24" }).catch(() => null),
        subsonicGet("getAlbumList2", { type: "newest", size: "24" }).catch(() => null),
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
    } catch { if ($("music-grid")) $("music-grid").textContent = "Could not load library."; }
  }

  else if (state.view === "playlists") {
    root.innerHTML = `<h2 class="section-title">🎶 All Playlists (Spotify · Qobuz · Tidal · Navidrome · MA)</h2><div id="pl-grid" class="grid-cards">Loading playlists...</div>`;
    try {
      const plRes = await subsonicGet("getPlaylists");
      const pls = plRes?.playlists?.playlist || [];
      state.playlists = pls;
      $("pl-grid").innerHTML = pls.length
        ? pls.map((pl, idx) => `
          <div class="media-card square" data-plidx="${idx}">
            <img src="${coverUrl(pl.coverArt || pl.id)}" loading="lazy" />
            <div class="meta">
              <div class="title">${pl.name}</div>
              <div class="sub">${pl.songCount || 0} songs${pl.comment ? ` · ${pl.comment}` : ""}</div>
            </div>
          </div>`).join("")
        : `<div style="color:#9ca3af;">No playlists found on server yet.</div>`;
      $("pl-grid").querySelectorAll("[data-plidx]").forEach((el) => {
        el.onclick = () => openPlaylistDetail(pls[Number(el.dataset.plidx)]);
      });
    } catch { $("pl-grid").textContent = "Could not load playlists."; }
  }

  else if (state.view === "lyrics") {
    root.innerHTML = `<div id="lyrics-stage" class="lyrics-stage"></div>`;
    const tr = state.queue[state.qIdx];
    if (tr) void loadLyricsForTrack(tr);
    renderLyricsStage();
  }

  else if (state.view === "search") {
    const q = $("global-search").value.trim();
    if (!q) {
      root.innerHTML = `<div class="panel-box"><h3>MyTVOnline+ Universal Global Search</h3><p style="color:#9ca3af;font-size:13px;">Type any song, artist, TV channel, sports match, movie, or web series in the top bar to search Music (Spotify/Tidal/Qobuz/FLAC), Live TV/EPG, and 4K Cinema at once.</p></div>`;
      return;
    }
    root.innerHTML = `<p style="color:#10b981;">Searching Live TV/EPG + Music + Podcasts + Audiobooks + 4K Cinema for "${q}"...</p>`;
    if (!state.channels.length) {
      try {
        const chRes = await bhavinApi("/bhavin/iptv/channels");
        state.channels = chRes?.channels || [];
        const groupNames = [...new Set(state.channels.map((c) => c.group).filter(Boolean))];
    state.groups = groupNames.map((name) => ({ name }));
    if (!state.selectedChannelId) state.selectedChannelId = state.prefs.iptvLastChannelId || channelKey(state.channels[0]);
      } catch {}
    }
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
    const tvMatches = sortChannelsByWorkingProviders(state.channels.filter((c) => fuzzyMatch(`${c.name} ${c.group} ${c.now?.title || ""} ${c.next?.title || ""}`, q))).slice(0, 24);
    const movies = [...(cRes?.movies || []), ...(cRes?.series || [])].slice(0, 18);
    const podcasts = (podRes?.data?.search?.podcastSeries || []).slice(0, 12);
    const books = (abRes?.books || []).slice(0, 12);

    root.innerHTML = `
      ${tvMatches.length ? `<h3 class="section-title" style="color:#10b981;">📺 Live TV &amp; EPG (${tvMatches.length} matched)</h3><div class="channel-list" id="sr-tv"></div>` : ""}
      <h3 class="section-title">🎵 Songs (${songs.length})</h3>
      <div class="channel-list" id="sr-songs"></div>
      <h3 class="section-title">🎬 4K Cinema (${movies.length})</h3>
      <div class="grid-cards" id="sr-cin"></div>
      <h3 class="section-title">🎙 Podcasts (${podcasts.length})</h3>
      <div class="channel-list" id="sr-pods"></div>
      <h3 class="section-title">📚 Streaming Audiobooks (${books.length})</h3>
      <div class="channel-list" id="sr-books"></div>
      ${!tvMatches.length ? `<h3 class="section-title">📺 Live TV &amp; EPG (0)</h3><div class="channel-list" id="sr-tv"><div style="color:#6b7280;font-size:12px;">No Live TV channel matched "${q}"</div></div>` : ""}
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
          stopAllMedia("music");
          state.audioIsDirect = true;
          state.audioOffsetSec = 0;
          state.audioDurationSec = Number(eps[0].duration || 0);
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
          stopAllMedia("music");
          state.audioIsDirect = true;
          state.audioOffsetSec = 0;
          state.audioDurationSec = Number(f0.duration || 0);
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

    if (tvMatches.length) {
      $("sr-tv").innerHTML = tvMatches.map((ch, i) => `
        <div class="channel-row" data-ti="${i}">
          <img src="${ch.logo || "../assets/icon.png"}" />
          <div class="info">
            <div style="font-weight:800;font-size:13px;">${ch.name} <span class="badge">${ch.quality || "HD"}</span>${backupBadge(ch)}</div>
            <div style="font-size:11px;color:#10b981;">${ch.now?.title || ch.group}</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn secondary" data-tvsr-rec="${i}" style="color:#f87171;">⏺ Rec</button>
            <button class="btn secondary" data-tvsr-vlc="${i}">↗ VLC</button>
            <button class="btn">▶ Live</button>
          </div>
        </div>`).join("");
      $("sr-tv").querySelectorAll("[data-tvsr-rec]").forEach((b) => {
        b.onclick = async (e) => {
          e.stopPropagation();
          const ch = tvMatches[Number(b.dataset.tvsrRec)];
          await scheduleCloudDvrDesktop(ch, ch.now?.title || ch.name, ch.now?.start, ch.now?.stop, false);
          b.textContent = "✓ DVR";
        };
      });
      $("sr-tv").querySelectorAll("[data-tvsr-vlc]").forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const ch = tvMatches[Number(b.dataset.tvsrVlc)];
          if (ch?.streams?.[0]?.url) openStreamExternal(wrapVpnStreamUrl(ch.streams[0].url), ch.name);
        };
      });
      $("sr-tv").querySelectorAll("[data-ti]").forEach((el) => {
        el.onclick = () => {
          const ch = tvMatches[Number(el.dataset.ti)];
          openVideoModal({ title: ch.name, subtitle: ch.now?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.indexOf(ch) });
        };
      });
    }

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
    const favIds = new Set((state.prefs.iptvFavoriteIds || []).map(String));
    const recentIds = (state.prefs.iptvRecentIds || []).map(String);
    const groups = ["ALL", "★ Favourites", "Recent", ...state.groups.map((g) => g.name).filter((g) => g && g !== "ALL")];
    const q = (state.tvSearch || "").trim();
    let list = state.channels.filter((c) => {
      if (q) return fuzzyMatch(`${c.name} ${c.group} ${c.now?.title || ""} ${c.next?.title || ""}`, q);
      if (state.selectedGroup === "★ Favourites") return [...favIds].some((id) => channelMatchesId(c, id));
      if (state.selectedGroup === "Recent") return recentIds.some((id) => channelMatchesId(c, id));
      if (state.selectedGroup !== "ALL" && c.group !== state.selectedGroup) return false;
      return true;
    });
    if (q) list = sortChannelsByWorkingProviders(list);
    else if (state.selectedGroup === "Recent") list.sort((a, b) => recentIds.findIndex((id) => channelMatchesId(a, id)) - recentIds.findIndex((id) => channelMatchesId(b, id)));
    else if (state.selectedGroup !== "ALL") list = boostMultiProviderChannels(list);
    const total = list.length;
    list = list.slice(0, 500);
    const selected = state.channels.find((c) => channelKey(c) === state.selectedChannelId) || list[0] || state.channels[0];
    if (selected) state.selectedChannelId = channelKey(selected);
    const lastCh = state.channels.find((c) => channelKey(c) === state.prefs.iptvLastChannelId);
    const profiles = state.prefs.iptvProfiles || [];
    root.innerHTML = `
      <div class="istb-shell">
        <aside class="istb-cats">
          <div class="istb-profile">
            <div class="istb-kicker">PROFILE</div>
            <div class="istb-profile-name">${esc(state.auth?.username || "Bhavin")}</div>
            <div class="istb-muted">${state.channels.length} channels · ${profiles.length + 1} playlist${profiles.length ? "s" : ""}</div>
            ${lastCh ? `<button id="tv-last" class="btn secondary istb-wide">↩ Last: ${esc(lastCh.name)}</button>` : ""}
          </div>
          <div class="istb-cat-list">${groups.map((g) => `<button class="istb-cat ${g === state.selectedGroup ? "active" : ""}" data-g="${esc(g)}"><span>${esc(g === "ALL" ? "All Channels" : g)}</span><span>${g === "ALL" ? state.channels.length : g === "★ Favourites" ? favIds.size : g === "Recent" ? recentIds.length : state.channels.filter((c) => c.group === g).length}</span></button>`).join("")}</div>
          <div class="istb-add-profile">
            <div class="istb-kicker">ADD M3U PROFILE</div>
            <input id="tv-profile-name" class="field" placeholder="Profile name" />
            <input id="tv-profile-url" class="field" placeholder="https://…/playlist.m3u" />
            <button id="tv-profile-add" class="btn istb-wide">＋ Add profile</button>
            ${profiles.map((pr, i) => `<div class="istb-profile-row"><span>${esc(pr.name || "Playlist")}</span><button class="btn secondary" data-del-profile="${i}">Delete</button></div>`).join("")}
          </div>
        </aside>
        <section class="istb-channels">
          <div class="istb-toolbar">
            <input id="tv-filter" class="field" placeholder="Search ${state.channels.length} channels or shows…" value="${esc(state.tvSearch)}" />
            <button id="tv-filter-mic" class="btn secondary" title="Voice search Live TV">🎙</button>
            <button id="tv-refresh" class="btn secondary" title="Refresh channels and EPG">↻</button>
          </div>
          <div class="istb-muted" style="margin:6px 2px;">${esc(state.selectedGroup)} · showing ${list.length} of ${total} <span id="tv-dvr-msg" style="color:#6ee7b7;font-weight:700;"></span></div>
          <div class="channel-list istb-list" id="tv-list"></div>
        </section>
        <aside class="istb-detail">
          ${selected ? `
            <img class="istb-detail-logo" src="${esc(selected.logo || "../assets/icon.png")}" onerror="this.src='../assets/icon.png'" />
            <h2>${esc(selected.name)}</h2>
            <div class="istb-muted">${esc(selected.group || "Live TV")} · ${esc(selected.quality || "HD")}${selected.backupCount ? ` · +${selected.backupCount} backups${(selected.providerCount || 0) > 1 ? ` · ${selected.providerCount} providers` : ""}` : ""}</div>
            <div class="istb-now">
              <div class="istb-kicker">● NOW ${selected.now ? `${fmtClock(selected.now.start)}–${fmtClock(selected.now.stop)}` : ""}</div>
              <div class="istb-programme">${esc(selected.now?.title || "Live programme")}</div>
              <div class="istb-progress"><span style="width:${epgProgress(selected.now)}%"></span></div>
              <div class="istb-kicker" style="margin-top:14px;">NEXT ${selected.next ? fmtClock(selected.next.start) : ""}</div>
              <div>${esc(selected.next?.title || "—")}</div>
              ${selected.now?.desc ? `<p class="istb-muted">${esc(selected.now.desc)}</p>` : ""}
            </div>
            <div class="istb-actions">
              <button id="tv-watch" class="btn">▶ Watch</button>
              <button id="tv-fav" class="btn secondary">${isChannelFavourite(selected) ? "★ Favourite" : "☆ Favourite"}</button>
              <button id="tv-rec" class="btn secondary" style="color:#f87171;">⏺ Record</button>
              <button id="tv-multi" class="btn secondary">⊞ Multiview</button>
              <button id="tv-epg" class="btn secondary">📅 EPG</button>
              <button id="tv-hide" class="btn secondary">Hide channel</button>
            </div>` : `<div class="istb-muted">No channels loaded yet. Check the server connection, then refresh.</div>`}
        </aside>
      </div>`;
    $("tv-filter").oninput = (e) => {
      const pos = e.target.selectionStart ?? e.target.value.length;
      state.tvSearch = e.target.value;
      renderView();
      const inp = $("tv-filter");
      if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch {} }
    };
    bindVoiceButton($("tv-filter-mic"), $("tv-filter"), (txt) => { state.tvSearch = txt; renderView(); });
    $("tv-refresh").onclick = () => void loadAllData();
    if ($("tv-last")) $("tv-last").onclick = () => openChannel(lastCh);
    root.querySelectorAll("[data-g]").forEach((b) => { b.onclick = () => { state.selectedGroup = b.dataset.g; renderView(); }; });
    $("tv-profile-add").onclick = () => {
      const name = $("tv-profile-name").value.trim() || "My Playlist";
      const url = $("tv-profile-url").value.trim();
      if (!/^https?:\/\//i.test(url)) { $("tv-dvr-msg").textContent = "Enter a valid M3U URL"; return; }
      state.prefs.iptvProfiles = [...(state.prefs.iptvProfiles || []), { name, url }].slice(0, 20);
      savePrefs(); void loadAllData();
    };
    root.querySelectorAll("[data-del-profile]").forEach((b) => { b.onclick = () => {
      state.prefs.iptvProfiles = (state.prefs.iptvProfiles || []).filter((_, i) => i !== Number(b.dataset.delProfile));
      savePrefs(); void loadAllData();
    }; });
    if (selected) {
      $("tv-watch").onclick = () => openChannel(selected);
      $("tv-fav").onclick = () => { toggleChannelFavourite(selected); renderView(); };
      $("tv-rec").onclick = async () => {
        const r = await scheduleCloudDvrDesktop(selected, selected.now?.title || selected.name, selected.now?.start, selected.now?.stop, false);
        $("tv-dvr-msg").textContent = r?.ok ? `⏺ Recording scheduled → ${cloudProviderLabel(effectiveCloudProvider("dvr"))}` : (r?.msg || r?.error || "DVR failed");
      };
      $("tv-multi").onclick = () => {
        const empty = state.mvSlots.findIndex((x) => !x);
        state.mvSlots[empty >= 0 ? empty : 0] = selected;
        state.view = "multiview"; renderView();
      };
      $("tv-epg").onclick = () => { state.epgSearch = selected.name; state.view = "epg"; renderView(); };
      $("tv-hide").onclick = () => {
        state.prefs.iptvHiddenChannelNames = [...new Set([...(state.prefs.iptvHiddenChannelNames || []), selected.name])];
        savePrefs(); state.channels = state.channels.filter((c) => c !== selected); renderView();
      };
    }
    $("tv-list").innerHTML = list.map((ch, idx) => `
      <div class="channel-row istb-row ${channelKey(ch) === state.selectedChannelId ? "selected" : ""}" data-idx="${idx}">
        <div class="istb-number">${idx + 1}</div>
        <img src="${esc(ch.logo || "../assets/icon.png")}" onerror="this.src='../assets/icon.png'" />
        <div class="info">
          <div style="font-weight:800;font-size:13px;">${esc(ch.name)} <span class="badge">${esc(ch.quality || "HD")}</span>${backupBadge(ch)}</div>
          <div style="font-size:11px;color:#10b981;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ch.now?.title || ch.group || "")}</div>
          <div style="font-size:10.5px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Next: ${esc(ch.next?.title || "—")}</div>
          <div class="istb-progress small"><span style="width:${epgProgress(ch.now)}%"></span></div>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn secondary" data-tvfav="${idx}" title="Favourite">${isChannelFavourite(ch) ? "★" : "☆"}</button>
          <button class="btn secondary" data-tvrec="${idx}" title="Record on Server Cloud DVR" style="color:#f87171;">⏺</button>
          <button class="btn" data-tvwatch="${idx}">▶</button>
        </div>
      </div>`).join("") || `<div class="istb-muted" style="padding:16px;">No channels in this category yet.</div>`;
    $("tv-list").querySelectorAll("[data-tvfav]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); toggleChannelFavourite(list[Number(btn.dataset.tvfav)]); renderView(); }; });
    $("tv-list").querySelectorAll("[data-tvrec]").forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const ch = list[Number(btn.dataset.tvrec)];
        const r = await scheduleCloudDvrDesktop(ch, ch.now?.title || ch.name, ch.now?.start, ch.now?.stop, false);
        $("tv-dvr-msg").textContent = r?.ok ? `⏺ Recording "${ch.now?.title || ch.name}"` : (r?.msg || r?.error || "DVR failed");
      };
    });
    $("tv-list").querySelectorAll("[data-tvwatch]").forEach((btn) => { btn.onclick = (e) => { e.stopPropagation(); openChannel(list[Number(btn.dataset.tvwatch)]); }; });
    $("tv-list").querySelectorAll("[data-idx]").forEach((el) => {
      el.onclick = () => { state.selectedChannelId = channelKey(list[Number(el.dataset.idx)]); renderView(); };
      el.ondblclick = () => openChannel(list[Number(el.dataset.idx)]);
    });
  }

  else if (state.view === "epg") {
    const eq = (state.epgSearch || "").trim();
    if (!state.epgGrid24h || Date.now() - state.epgGridTs > 5 * 60 * 1000) {
      root.innerHTML = `<div class="panel-box"><div style="color:#10b981;font-weight:800;">Loading Full 24-Hour Cable EPG Grid...</div></div>`;
      try {
        const gRes = await bhavinApi("/bhavin/iptv/epg-grid?hours=24&limit=160");
        state.epgGrid24h = gRes?.channels || [];
        state.epgGridTs = Date.now();
      } catch {
        state.epgGrid24h = [];
      }
    }
    const gridSource = state.epgGrid24h?.length
      ? state.epgGrid24h
      : state.channels.filter((c) => c.now || c.next).map((c) => ({
          ...c,
          schedule: [c.now, c.next].filter(Boolean),
        }));
    const withEpg = gridSource
      .filter((c) => !eq || fuzzyMatch(`${c.name} ${c.group} ${(c.schedule || []).slice(0, 16).map((s) => s.title).join(" ")}`, eq))
      .slice(0, 140);
    root.innerHTML = `
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap;">
        <h2 class="section-title" style="margin:0;">📅 24-Hour Cable EPG (${withEpg.length} channels)</h2>
        <input id="epg-filter" class="field" style="max-width:340px;" placeholder="Search 24h EPG shows, sports, movies (typos ok)..." value="${state.epgSearch || ""}" />
        <button id="epg-filter-mic" class="btn secondary" title="Voice search EPG">🎙</button>
        <span id="epg-dvr-msg" style="font-size:11.5px;color:#6ee7b7;font-weight:700;"></span>
      </div>` + withEpg.map((ch, i) => `
      <div class="epg-row">
        <div class="epg-ch" data-epg="${i}">${ch.name}<div style="font-size:10px;color:#6b7280;margin-top:3px;">${ch.group}</div></div>
        <div class="epg-slots" style="overflow-x:auto;flex-wrap:nowrap;">
          ${(ch.schedule || []).slice(0, 24).map((slot, si) => `
            <div class="${slot.isLive ? "epg-now" : "epg-next"}" style="min-width:210px;flex-shrink:0;" ${slot.isLive ? `data-epg="${i}"` : ""}>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
                <span style="font-size:10px;color:${slot.isLive ? "#10b981" : "#9ca3af"};font-weight:800;">${slot.isLive ? "● LIVE · " : ""}${fmtClock(slot.start)}–${fmtClock(slot.stop)}</span>
                <span style="display:flex;gap:4px;">
                  <button class="btn secondary" style="padding:2px 6px;font-size:10px;color:#f87171;" data-epgrec="${i}:${si}">⏺ Rec</button>
                  ${!slot.isLive ? `<button class="btn secondary" style="padding:2px 6px;font-size:10px;color:#6ee7b7;" data-epgser="${i}:${si}">🔁</button>` : ""}
                </span>
              </div>
              <div style="font-weight:${slot.isLive ? "800" : "700"};font-size:12px;margin-top:3px;">${slot.title}</div>
            </div>`).join("")}
        </div>
      </div>`).join("");
    $("epg-filter").oninput = (e) => {
      const pos = e.target.selectionStart ?? e.target.value.length;
      state.epgSearch = e.target.value;
      renderView();
      const inp = $("epg-filter");
      if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch {} }
    };
    bindVoiceButton($("epg-filter-mic"), $("epg-filter"), (txt) => { state.epgSearch = txt; renderView(); });
    root.querySelectorAll("[data-epgrec]").forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const [ci, si] = btn.dataset.epgrec.split(":").map(Number);
        const ch = withEpg[ci];
        const slot = ch?.schedule?.[si];
        if (!ch || !slot) return;
        const r = await scheduleCloudDvrDesktop(ch, slot.title, slot.start, slot.stop, false);
        $("epg-dvr-msg").textContent = r?.ok ? `⏺ Queued "${slot.title}" to ${cloudProviderLabel(effectiveCloudProvider("dvr"))} Cloud DVR!` : (r?.msg || r?.error || "DVR error");
      };
    });
    root.querySelectorAll("[data-epgser]").forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const [ci, si] = btn.dataset.epgser.split(":").map(Number);
        const ch = withEpg[ci];
        const slot = ch?.schedule?.[si];
        if (!ch || !slot) return;
        const r = await scheduleCloudDvrDesktop(ch, slot.title, slot.start, slot.stop, true);
        $("epg-dvr-msg").textContent = r?.ok ? `🔁 Series Auto-Record → ${cloudProviderLabel(effectiveCloudProvider("dvr"))} set for "${slot.title}"!` : (r?.msg || r?.error || "DVR error");
      };
    });
    root.querySelectorAll("[data-epg]").forEach((el) => {
      el.onclick = () => {
        const ch = withEpg[Number(el.dataset.epg)];
        openVideoModal({ title: ch.name, subtitle: ch.schedule?.[0]?.title || ch.group, isLive: true, sources: ch.streams, channelIdx: state.channels.findIndex((x) => x.id === ch.id) });
      };
    });
  }

  else if (state.view === "dvr") {
    root.innerHTML = `<div class="panel-box"><div style="color:#10b981;font-weight:800;">Loading Cloud DVR Library &amp; Series Rules...</div></div>`;
    const dvr = await bhavinApi("/bhavin/dvr/list");
    const dvrError = (!dvr || dvr.ok === false) ? cloudApiError(dvr, "Could not load DVR list.") : "";
    const recs = dvr?.recordings || [];
    const rules = dvr?.seriesRules || [];
    const activeRecs = recs.filter((r) => r.status === "recording" || r.status === "scheduled");
    const doneRecs = recs.filter((r) => r.status === "completed" || r.status === "failed");
    root.innerHTML = `
      <div class="panel-box" style="border-color:#ef4444;margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="color:#f87171;font-size:11px;font-weight:900;">TIVIMATE PREMIUM + TELEDRIVE CLOUD DVR</div>
            <h2 style="margin:4px 0 4px;">Scheduled Recordings, Series Auto-Record &amp; TeleDrive Vault</h2>
            <div style="font-size:12px;color:#9ca3af;">Click ⏺ Rec or 🔁 Series in Live TV or 24h Cable EPG. DVR default: <b>${esc(cloudProviderLabel(effectiveCloudProvider("dvr")))}</b> — auto-archives to TeleDrive Storage (/Bhavin-DVR) server-side. Google Drive is the main cloud for backup/downloads; change providers in Cloud Storage. Known DVR usage: ${fmtBytes(recs.reduce((a, r) => a + Number(r.bytes || 0), 0))} (server quota not reported yet).</div>
            <div id="dvr-msg" style="font-size:12px;color:#f87171;font-weight:700;margin-top:6px;">${esc(dvrError)}</div>
          </div>
          <button id="dvr-refresh" class="btn secondary">🔄 Refresh</button>
        </div>
      </div>
      <h3 class="section-title" style="color:#f87171;">Active &amp; Scheduled (${activeRecs.length})</h3>
      <div class="channel-list" style="margin-bottom:14px;">${
        activeRecs.length ? activeRecs.map((r) => {
          const mb = ((r.bytes || 0) / (1024 * 1024)).toFixed(1);
          const live = r.status === "recording";
          return `<div class="channel-row" style="border-color:${live ? "#ef4444" : "#f59e0b"};">
            <div class="info">
              <div style="font-weight:800;font-size:13px;">${live ? `● RECORDING (${mb} MB)` : `⏰ ${fmtClock(r.start_ts)}–${fmtClock(r.stop_ts)}`} · ${esc(r.title)}</div>
              <div style="font-size:11px;color:#9ca3af;">${esc(r.channel_name)}${r.series_rule_id ? " · 🔁 Auto-Series" : ""}</div>
            </div>
            ${live ? `<button class="btn danger" data-dvrstop="${r.id}">⏹ Stop</button>` : `<button class="btn secondary" data-dvrdel="${r.id}">🗑 Cancel</button>`}
          </div>`;
        }).join("") : `<div style="color:#9ca3af;font-size:12.5px;">No active or scheduled recordings. Click ⏺ Rec on any channel or EPG show!</div>`
      }</div>
      <h3 class="section-title" style="color:#10b981;">Series Auto-Record Rules (${rules.length})</h3>
      <div class="channel-list" style="margin-bottom:14px;">${
        rules.length ? rules.map((ru) => `
          <div class="channel-row" style="border-color:#10b981;">
            <div class="info">
              <div style="font-weight:800;font-size:13px;">🔁 ${esc(ru.keyword)}</div>
              <div style="font-size:11px;color:#a7f3d0;">${esc(ru.channel_name || "Any matching channel")} · ±${ru.padding_min || 5}m pad</div>
            </div>
            <button class="btn secondary" data-dvrdel="${ru.id}">🗑 Remove</button>
          </div>`).join("") : `<div style="color:#9ca3af;font-size:12.5px;">No series auto-record rules yet — click 🔁 Series on any upcoming EPG show!</div>`
      }</div>
      <h3 class="section-title" style="color:#38bdf8;">Completed Recordings (${doneRecs.length})</h3>
      <div class="channel-list">${
        doneRecs.length ? doneRecs.map((r, i) => {
          const mb = ((r.bytes || 0) / (1024 * 1024)).toFixed(1);
          const ok = r.status === "completed" && r.playUrl;
          return `<div class="channel-row">
            <div class="info">
              <div style="font-weight:800;font-size:13px;">${esc(r.title)} <span class="badge">${mb} MB</span></div>
              <div style="font-size:11px;color:#9ca3af;">${esc(r.channel_name)} · ${r.storage === "teledrive" ? "☁️ Saved on TeleDrive (Secondary) (/Bhavin-DVR)" : r.storage === "uploading_teledrive" ? "⬆ Uploading to TeleDrive (Secondary)..." : r.storage === "google-drive" || r.storage === "drive" ? "Saved on Google Drive (Main)" : ok ? "Ready to Play" : esc(r.error_msg || "Failed")}</div>
            </div>
            <div style="display:flex;gap:6px;">
              ${ok ? `<button class="btn secondary" data-dvrdownload="${i}" title="Download this recording (source: ${esc(cloudProviderLabel(effectiveCloudProvider("download")))} DVR)">⬇ Download</button><button class="btn secondary" data-dvrvlc="${i}">↗ VLC</button><button class="btn" data-dvrplay="${i}">▶ Play</button>` : ""}
              <button class="btn secondary" data-dvrdel="${r.id}">🗑</button>
            </div>
          </div>`;
        }).join("") : `<div style="color:#9ca3af;font-size:12.5px;">Completed recordings appear here and play across Windows, Mac, Android, TV &amp; iPhone!</div>`
      }</div>`;
    $("dvr-refresh").onclick = () => renderView();
    root.querySelectorAll("[data-dvrstop]").forEach((b) => {
      b.onclick = async () => {
        const r = await bhavinApi("/bhavin/dvr/stop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.dataset.dvrstop }) });
        if (r?.ok === false) { $("dvr-msg").textContent = cloudApiError(r, "Could not stop recording."); return; }
        setTimeout(() => renderView(), 900);
      };
    });
    root.querySelectorAll("[data-dvrdel]").forEach((b) => {
      b.onclick = async () => {
        if (!window.confirm("Delete this recording/rule from TeleDrive (Secondary)? This cannot be undone.")) return;
        const r = await bhavinApi(`/bhavin/dvr/${encodeURIComponent(b.dataset.dvrdel)}`, { method: "DELETE" });
        if (r?.ok === false) { $("dvr-msg").textContent = cloudApiError(r, "Delete failed — item kept."); return; }
        renderView();
      };
    });
    root.querySelectorAll("[data-dvrdownload]").forEach((b) => {
      b.onclick = () => {
        const r = doneRecs[Number(b.dataset.dvrdownload)];
        if (!r?.playUrl) return;
        const a = document.createElement("a");
        a.href = resolveCloudUrl(r.playUrl);
        a.download = `${String(r.title || "recording").replace(/[^\w\- ]+/g, "").trim() || "recording"}.mp4`;
        document.body.appendChild(a); a.click(); a.remove();
      };
    });
    root.querySelectorAll("[data-dvrplay]").forEach((b) => {
      b.onclick = () => {
        const r = doneRecs[Number(b.dataset.dvrplay)];
        if (r?.playUrl) openVideoModal({ title: r.title, subtitle: `TeleDrive (Secondary) Cloud DVR · ${r.channel_name}`, isLive: false, sources: [{ url: resolveCloudUrl(r.playUrl), label: "TeleDrive (Secondary) DVR" }] });
      };
    });
    root.querySelectorAll("[data-dvrvlc]").forEach((b) => {
      b.onclick = () => {
        const r = doneRecs[Number(b.dataset.dvrvlc)];
        if (r?.playUrl) openStreamExternal(resolveCloudUrl(r.playUrl), r.title);
      };
    });
  }

  else if (state.view === "multiview") {
    stopAllMedia("multiview");
    const count = state.mvLayout === "1+5" ? 6 : Number(state.mvLayout);
    if (state.mvAudio >= count) state.mvAudio = 0;
    const savedPresets = getSavedMvPresets();
    root.innerHTML = `
      <div class="chips">
        ${[["2","2×"],["4","4× (2×2)"],["6","6× Grid"],["1+5","1+5 Focus"],["9","9× Studio (3×3)"]].map(([id,lbl]) => `<button class="chip ${state.mvLayout===id?"active":""}" data-l="${id}">${lbl}</button>`).join("")}
        <button class="btn secondary" id="mv-fill-sports">Fill Sports</button>
        <button class="btn secondary" id="mv-fill-indian">Fill Indian</button>
        <button class="btn" id="mv-save-preset">💾 Save Setup (${savedPresets.length}/20)</button>
        ${state.hasVlc ? `<button class="btn" id="mv-vlc-wall" style="background:#7c3aed;color:#fff;">⊞ Hardware VLC Wall (${count}×)</button><button class="btn danger" id="mv-vlc-close">⏹ Close VLC Wall</button>` : ""}
      </div>
      ${savedPresets.length ? `<div class="chips" style="margin-bottom:8px;">${savedPresets.map((p, idx) => `<button class="chip" data-mvload="${idx}">★ ${p.name} (${p.layout})</button>`).join("")}</div>` : ""}
      <div id="mv-max-bar" style="display:none;margin-bottom:8px;"><button class="btn" id="mv-back-btn" style="background:#10b981;color:#04120c;font-weight:900;">← Back to Multiscreen</button> <span style="color:#9ca3af;font-size:12px;">Double-click a tile to maximise · Esc to go back</span></div>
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
    const tileDetaches = Array(count).fill(null);
    const tileEls = [];
    let mvMaximised = -1;
    const setMaximised = (idx) => {
      mvMaximised = idx;
      grid.classList.toggle("has-max", idx >= 0);
      tileEls.forEach(({ tile, vid }, k) => {
        tile.classList.toggle("maximised", k === idx);
        if (idx >= 0 && k !== idx) {
          // Pause hidden tiles so one maximised stream gets the decoder/CPU.
          try { vid.pause(); } catch {}
        } else if (idx < 0) {
          // Back to multiscreen: resume and jump to the live edge.
          try {
            if (vid.buffered?.length) {
              const edge = vid.buffered.end(vid.buffered.length - 1);
              if (edge - vid.currentTime > 3) vid.currentTime = Math.max(0, edge - 1);
            }
            vid.play().catch(() => {});
          } catch {}
        }
      });
      const bar = $("mv-max-bar");
      if (bar) bar.style.display = idx >= 0 ? "block" : "none";
      if (idx >= 0) updateAudioFocusInPlace(idx);
    };
    if ($("mv-back-btn")) $("mv-back-btn").onclick = () => setMaximised(-1);
    grid.onkeydown = null;
    document.onkeydown = (e) => {
      if (state.view === "multiview" && e.key === "Escape" && mvMaximised >= 0) setMaximised(-1);
    };

    const updateAudioFocusInPlace = (newIdx) => {
      state.mvAudio = newIdx;
      tileEls.forEach(({ tile, vid, audBtn }, idx) => {
        const active = idx === newIdx;
        tile.classList.toggle("audio-on", active);
        vid.muted = !active;
        if (audBtn) audBtn.textContent = active ? "🔊" : "🔇";
      });
    };

    const usedPortalHosts = new Set();
    const getHostOf = (u) => { try { return new URL(u).host.toLowerCase(); } catch { return ""; } };
    const pickUniqueStreamIdx = (ch) => {
      const list = ch?.streams || [];
      for (let k = 0; k < list.length; k++) {
        const h = getHostOf(list[k]?.url);
        if (h && !usedPortalHosts.has(h)) {
          usedPortalHosts.add(h);
          return k;
        }
      }
      return 0;
    };

    if ($("mv-vlc-wall")) {
      $("mv-vlc-wall").onclick = () => {
        cleanupMultiview();
        const wallHosts = new Set();
        const items = [];
        for (let i = 0; i < count; i++) {
          const ch = state.mvSlots[i];
          if (!ch?.streams?.length) continue;
          let picked = ch.streams[0];
          for (const st of ch.streams) {
            const h = getHostOf(st.url);
            if (h && !wallHosts.has(h)) { wallHosts.add(h); picked = st; break; }
          }
          items.push({ url: wrapVpnStreamUrl(picked.url), title: ch.name, muted: i !== state.mvAudio });
        }
        window.bhavinDesktop?.openVlcWall?.(items, state.mvLayout);
      };
    }
    if ($("mv-vlc-close")) {
      $("mv-vlc-close").onclick = () => { window.bhavinDesktop?.closeVlcWall?.(); };
    }

    const startTileStream = (i, vid, labelEl) => {
      if (tileDetaches[i]) {
        try { tileDetaches[i](); } catch {}
        tileDetaches[i] = null;
      }
      const ch = state.mvSlots[i];
      if (labelEl) labelEl.textContent = `${i + 1}. ${ch?.name || "Empty"}`;
      if (!ch?.streams?.[0]?.url) return;
      let sIdx = pickUniqueStreamIdx(ch);
      let tries = 0;
      const bind = () => {
        if (tileDetaches[i]) {
          try { tileDetaches[i](); } catch {}
        }
        const stUrl = ch.streams[sIdx]?.url;
        if (!stUrl) return;
        const detach = attachStream(
          vid,
          stUrl,
          () => {
            if (stUrl) recordStreamHealth(stUrl, false);
            tries += 1;
            if (tries < ch.streams.length) {
              sIdx = (sIdx + 1) % ch.streams.length;
              bind();
            }
          },
          { isLive: true, isMultiview: true, directFirst: state.vpnMode === "off" },
        );
        tileDetaches[i] = detach;
        state.mvInstances.push(detach);
      };
      bind();
    };

    for (let i = 0; i < count; i++) {
      const ch = state.mvSlots[i];
      const tile = document.createElement("div");
      tile.className = `mv-tile ${state.mvAudio === i ? "audio-on" : ""}`;
      if (state.mvLayout === "1+5" && i === 0) tile.style.gridColumn = "span 2";
      tile.innerHTML = `<video autoplay playsinline ${state.mvAudio === i ? "" : "muted"}></video><div class="mv-hud"><span data-lbl="${i}">${i + 1}. ${ch?.name || "Empty"}</span><div style="display:flex;gap:4px;">${i > 0 ? `<button class="btn secondary" style="padding:3px 7px;font-size:10px;background:#f59e0b;color:#000;" data-main="${i}">★Main</button>` : ""}<button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-aud="${i}">${state.mvAudio === i ? "🔊" : "🔇"}</button><button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-chpick="${i}" title="Channel list for this tile">☰</button><button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-nxt="${i}">Next</button><button class="btn secondary" style="padding:3px 7px;font-size:10px;" data-max="${i}" title="Maximise (double-click tile)">⛶</button></div></div>`;
      grid.appendChild(tile);
      const vid = tile.querySelector("video");
      const audBtn = tile.querySelector(`[data-aud="${i}"]`);
      const lblEl = tile.querySelector(`[data-lbl="${i}"]`);
      tileEls.push({ tile, vid, audBtn, lblEl });

      // Stagger startup by 300ms per tile so GPU decoder & network stack stay butter-smooth even at 9x
      const timer = setTimeout(() => startTileStream(i, vid, lblEl), i * 450);
      state.mvTimers.push(timer);

      tile.onclick = () => updateAudioFocusInPlace(i);
      tile.ondblclick = (e) => {
        e.preventDefault();
        setMaximised(mvMaximised === i ? -1 : i);
      };
      const maxBtn = tile.querySelector(`[data-max="${i}"]`);
      if (maxBtn) maxBtn.onclick = (e) => { e.stopPropagation(); setMaximised(mvMaximised === i ? -1 : i); };
      const mBtn = tile.querySelector(`[data-main="${i}"]`);
      if (mBtn) {
        mBtn.onclick = (e) => {
          e.stopPropagation();
          const tmp = state.mvSlots[0];
          state.mvSlots[0] = state.mvSlots[i];
          state.mvSlots[i] = tmp;
          startTileStream(0, tileEls[0].vid, tileEls[0].lblEl);
          startTileStream(i, vid, lblEl);
          updateAudioFocusInPlace(0);
        };
      }
      audBtn.onclick = (e) => {
        e.stopPropagation();
        updateAudioFocusInPlace(i);
      };
      tile.querySelector(`[data-chpick="${i}"]`).onclick = (e) => {
        e.stopPropagation();
        const slotIdx = i;
        openChannelPicker({
          currentId: channelKey(state.mvSlots[slotIdx]),
          subtitle: `Pick a channel for tile ${slotIdx + 1}`,
          onPick: (picked) => {
            state.mvSlots[slotIdx] = picked;
            startTileStream(slotIdx, vid, lblEl);
          },
        });
      };
      tile.querySelector(`[data-nxt="${i}"]`).onclick = (e) => {
        e.stopPropagation();
        const curCh = state.mvSlots[i];
        const curIdx = state.channels.indexOf(curCh);
        state.mvSlots[i] = state.channels[(curIdx + 1 + state.channels.length) % state.channels.length];
        startTileStream(i, vid, lblEl);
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
            <span id="sp-msg" style="font-size:11.5px;color:#6ee7b7;font-weight:700;align-self:center;"></span>
            <button id="sp-spoiler-btn" class="btn secondary" title="Hide scores">${spoilerSafe() ? "🙈 Spoiler-safe: On" : "👀 Spoiler-safe: Off"}</button>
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
    const loadSportsView = async (force = false) => {
      const lg = state.sportsLeague || "all";
      const box = $("sp-body");
      if (!box) return;
      const evs = await fetchSportsFixtures(lg, force);
      if (state.view !== "sports" || !$("sp-body")) return;
      if (!evs.length) {
        box.innerHTML = `<div class="panel-box" style="color:#9ca3af;">No matches found for this filter right now.</div>`;
        return;
      }
      const msg = (t) => { const el = $("sp-msg"); if (el) el.textContent = t; };
      box.innerHTML = evs.slice(0, 40).map((ev, idx) => {
        const best = (ev.channels || [])[0];
        const start = fixtureStartSec(ev);
        return `
        <div class="channel-row" data-sp-row="${idx}" style="align-items:flex-start;flex-direction:column;gap:6px;">
          <div style="display:flex;justify-content:space-between;width:100%;gap:10px;">
            <span style="font-size:11px;font-weight:900;color:${ev.status === "in" ? "#ef4444" : "#10b981"};">${esc(ev.leagueName || "Sport")} · ${esc(fixtureStatusText(ev))}${start && ev.status === "pre" ? ` · ${esc(fmtClock(start))}` : ""}</span>
            <span style="font-weight:900;font-size:14px;color:#fff;text-align:right;">${esc(fixtureScoreText(ev))}</span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${(ev.channels || []).slice(0, 3).map((ch, ci) => `<button class="btn secondary" style="padding:4px 9px;font-size:11px;" data-sp-ev="${idx}" data-sp-ch="${ci}">▶ ${esc(ch.name)}</button>`).join("") || `<span style="font-size:11px;color:#6b7280;">No matching channel — tap Live TV to browse sports networks</span>`}
            ${best ? `<button class="btn secondary" style="padding:4px 9px;font-size:11px;" data-sp-multi="${idx}">⊞ Multiview</button>
            <button class="btn secondary" style="padding:4px 9px;font-size:11px;color:#f87171;" data-sp-rec="${idx}">⏺ Record</button>` : ""}
            <button class="btn secondary" style="padding:4px 9px;font-size:11px;" data-sp-remind="${idx}">🔔 Remind me</button>
            <button class="btn" style="padding:4px 9px;font-size:11px;background:#dc2626;" data-sp-hl="${idx}">▶ Official Highlights</button>
          </div>
        </div>`;
      }).join("");
      const bestChannel = (ev) => {
        const best = (ev.channels || [])[0];
        return best ? (state.channels.find((c) => channelKey(c) === channelKey(best)) || best) : null;
      };
      box.querySelectorAll("[data-sp-row]").forEach((el) => {
        el.onclick = () => { if (!watchFixture(evs[Number(el.dataset.spRow)])) msg("No matching channel for that fixture"); };
      });
      box.querySelectorAll("[data-sp-hl]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const ev = evs[Number(btn.dataset.spHl)];
          openSmartTubeInApp({ highlightQuery: ev.highlightQuery || `${ev.homeTeam} ${ev.awayTeam} highlights`, title: `${fixtureTitle(ev)} · Highlights` });
        };
      });
      box.querySelectorAll("[data-sp-ev]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const ev = evs[Number(btn.dataset.spEv)];
          watchFixture(ev, ev.channels[Number(btn.dataset.spCh)]);
        };
      });
      box.querySelectorAll("[data-sp-multi]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const full = bestChannel(evs[Number(btn.dataset.spMulti)]);
          if (full?.streams?.length) addChannelToMultiview(full);
          else msg("That channel can't go in multiview");
        };
      });
      box.querySelectorAll("[data-sp-rec]").forEach((btn) => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const ev = evs[Number(btn.dataset.spRec)];
          const full = bestChannel(ev);
          if (!full) { msg("No channel to record"); return; }
          const start = fixtureStartSec(ev);
          const r = await recordChannel(full, fixtureTitle(ev), start || undefined, start ? start + 3 * 3600 : undefined);
          msg(r?.ok ? `⏺ Recording "${fixtureTitle(ev)}"` : (r?.msg || r?.error || "DVR failed"));
        };
      });
      box.querySelectorAll("[data-sp-remind]").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const ev = evs[Number(btn.dataset.spRemind)];
          addReminder({ title: fixtureTitle(ev), ch: bestChannel(ev), start: fixtureStartSec(ev) });
          msg(`🔔 Reminder set for "${fixtureTitle(ev)}" — see Tonight`);
        };
      });
    };
    root.querySelectorAll("[data-splg]").forEach((b) => { b.onclick = () => { state.sportsLeague = b.dataset.splg; renderView(); }; });
    $("sp-refresh-btn").onclick = () => loadSportsView(true);
    $("sp-spoiler-btn").onclick = () => { setSpoilerSafe(!spoilerSafe()); renderView(); };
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

  else if (state.view === "ai-playlist") {
    const mixes = state.aiData?.mixes || [];
    root.innerHTML = `
      <div class="panel-box" style="border-color:#a855f7;">
        <div style="color:#c084fc;font-size:11px;font-weight:900;">✨ AI PLAYLIST GENERATOR</div>
        <h2 style="margin:4px 0 6px;">Describe it. AI builds it from your Hi-Res library.</h2>
        <p style="color:#9ca3af;font-size:12.5px;margin:0 0 12px;">Try a mood, artist, era, language or occasion — then play it, shuffle it, or save it as a real playlist.</p>
        <div class="chips">
          ${["Rainy drive Arijit Singh","90s Kumar Sanu romance","Gujarati Garba party","Bollywood workout hits","Sufi late night chill","Old Hindi Kishore Kumar","Punjabi party bangers","Romantic Hindi duets"].map((t) => `<button class="chip" data-aipreset="${t}">${t}</button>`).join("")}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="aip-prompt" class="field" style="flex:1;min-width:260px;" placeholder="e.g. 30 upbeat Gujarati + Hindi songs for a road trip..." />
          <select id="aip-count" class="field" style="max-width:110px;">
            <option value="20">20 tracks</option><option value="30" selected>30 tracks</option><option value="50">50 tracks</option>
          </select>
          <button id="aip-mic" class="btn secondary" title="Speak your prompt">🎙</button>
          <button id="aip-gen" class="btn" style="background:#a855f7;color:#fff;font-weight:900;">✨ Generate Playlist</button>
        </div>
        <div id="aip-msg" style="color:#d8b4fe;font-size:12.5px;min-height:18px;margin-top:10px;"></div>
        <div id="aip-actions" style="display:none;gap:8px;flex-wrap:wrap;margin-top:6px;">
          <button id="aip-play" class="btn">▶ Play Playlist</button>
          <button id="aip-shuffle" class="btn secondary">🔀 Shuffle Play</button>
          <button id="aip-save" class="btn secondary">💾 Save as Playlist</button>
          <button id="aip-regen" class="btn secondary">↻ Regenerate</button>
        </div>
      </div>
      <div id="aip-tracks" class="channel-list" style="margin-top:10px;"></div>
      ${mixes.length ? `<h2 class="section-title" style="margin-top:16px;">🤖 Ready-made AI Mixes For You</h2><div class="channel-list">${mixes.map((m, i) => `<div class="channel-row" data-aipmix="${i}"><div class="info"><div style="font-weight:800;font-size:14px;">${esc(m.title || "AI Mix")}</div><div style="font-size:11.5px;color:#9ca3af;">${esc(m.subtitle || "")} (${m.tracks?.length || 0} Hi-Res tracks)</div></div><button class="btn">▶ Play</button></div>`).join("")}</div>` : ""}`;
    let generated = null;
    const showGenerated = (mix) => {
      generated = mix;
      const tracks = mix?.tracks || [];
      $("aip-actions").style.display = tracks.length ? "flex" : "none";
      $("aip-tracks").innerHTML = tracks.length
        ? `<div style="font-weight:900;font-size:15px;margin:4px 0 8px;">${esc(mix.title || "AI Playlist")} <span style="color:#9ca3af;font-size:12px;">· ${tracks.length} tracks</span></div>` +
          tracks.map((t, i) => `<div class="channel-row" data-aiptrack="${i}"><div class="info"><div style="font-weight:700;font-size:13.5px;">${i + 1}. ${esc(t.title || t.name || "Track")}</div><div style="font-size:11.5px;color:#9ca3af;">${esc(t.artist || "")}${t.album ? ` · ${esc(t.album)}` : ""}</div></div><button class="btn secondary">▶</button></div>`).join("")
        : "";
      $("aip-tracks").querySelectorAll("[data-aiptrack]").forEach((el) => {
        el.onclick = () => playTrackList(tracks, Number(el.dataset.aiptrack));
      });
    };
    const generate = async () => {
      const prompt = $("aip-prompt").value.trim();
      if (!prompt) { $("aip-msg").textContent = "Type or tap a prompt first — e.g. “90s Bollywood romance”. "; return; }
      const btn = $("aip-gen");
      btn.disabled = true; btn.textContent = "✨ Generating…";
      $("aip-msg").textContent = `AI is curating “${prompt}” from your library…`;
      try {
        const res = await bhavinApi("/bhavin/ai-playlists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt, langs: getPreferredLangs(), mode: "playlist", count: Number($("aip-count").value || 30) }),
        });
        const mix = res?.mix || (res?.tracks?.length ? res : null);
        if (mix?.tracks?.length) {
          showGenerated(mix);
          $("aip-msg").textContent = `✅ Generated ${mix.tracks.length} tracks. Press Play, or Save as Playlist to keep it.`;
        } else {
          $("aip-msg").textContent = "⚠️ AI returned no tracks for that prompt. Try adding an artist, language or mood.";
        }
      } catch (e) {
        $("aip-msg").textContent = `⚠️ Generator failed: ${e?.message || "server unreachable"}. Check you are signed in, then retry.`;
      } finally {
        btn.disabled = false; btn.textContent = "✨ Generate Playlist";
      }
    };
    $("aip-gen").onclick = generate;
    $("aip-regen").onclick = generate;
    $("aip-prompt").onkeydown = (e) => { if (e.key === "Enter") void generate(); };
    root.querySelectorAll("[data-aipreset]").forEach((b) => {
      b.onclick = () => { $("aip-prompt").value = b.dataset.aipreset; void generate(); };
    });
    bindVoiceButton($("aip-mic"), $("aip-prompt"), () => { void generate(); });
    $("aip-play").onclick = () => { if (generated?.tracks?.length) playTrackList(generated.tracks, 0); };
    $("aip-shuffle").onclick = () => {
      if (!generated?.tracks?.length) return;
      playTrackList([...generated.tracks].sort(() => Math.random() - 0.5), 0);
    };
    $("aip-save").onclick = async () => {
      const tracks = generated?.tracks || [];
      if (!tracks.length) return;
      const name = generated.title || $("aip-prompt").value.trim() || "AI Playlist";
      $("aip-msg").textContent = `Saving “${name}”…`;
      try {
        const base = (state.auth?.url || MA_BASE).replace(/\/+$/, "");
        const qs = new URLSearchParams({ name });
        tracks.forEach((t) => { if (t.id) qs.append("songId", t.id); });
        const r = await fetch(`${base}/rest/createPlaylist?${subsonicParams()}&${qs.toString()}`);
        const j = await r.json();
        const resp = j["subsonic-response"];
        if (resp?.status === "ok") {
          $("aip-msg").textContent = `✅ Saved “${name}” (${tracks.length} tracks) — find it under 🎶 Playlists.`;
        } else {
          $("aip-msg").textContent = `⚠️ Save failed: ${resp?.error?.message || "server rejected it"}. The generated list above still plays.`;
        }
      } catch (e) {
        $("aip-msg").textContent = `⚠️ Save failed: ${e?.message || "server unreachable"}.`;
      }
    };
    root.querySelectorAll("[data-aipmix]").forEach((el) => {
      el.onclick = () => playTrackList(mixes[Number(el.dataset.aipmix)]?.tracks || [], 0);
    });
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
          <input id="ai-prompt" class="field" placeholder="Speak or type AI Prompt: e.g. Rainy drive Arijit, Gujarati Garba, 90s Kumar Sanu..." />
          <button id="ai-prompt-mic" class="btn secondary" title="Speak AI Playlist Prompt">🎙</button>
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
    const runAiPromptGen = async () => {
      const p = $("ai-prompt").value.trim();
      if (!p) return;
      $("dj-msg").textContent = `✨ DeepSeek-V3.2 curating "${p}"...`;
      const res = await bhavinApi("/bhavin/ai-playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: p, langs: getPreferredLangs() }),
      });
      if (res?.mix?.tracks?.length) {
        $("dj-msg").textContent = `▶ Playing ${res.mix.title || p} (${res.mix.tracks.length} Hi-Res tracks)`;
        playTrackList(res.mix.tracks, 0);
      }
    };
    $("ai-gen").onclick = runAiPromptGen;
    bindVoiceButton($("ai-prompt-mic"), $("ai-prompt"), () => { void runAiPromptGen(); });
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

  else if (state.view === "cloud") {
    // Google Drive (Main) first, TeleDrive (Secondary) second — always.
    // Server contract (ma.bhavin.lat, same auth as /bhavin/dvr/*; identical
    // to mobile services/teleDrive.ts so one server deploy serves both):
    //   GET    /bhavin/teledrive/quota         -> {ok, usedBytes, totalBytes|null, fileCount}
    //   GET    /bhavin/teledrive/files?kind=backup -> {ok, files:[{id,name,bytes,createdAt}]}
    //   POST   /bhavin/teledrive/backup        multipart file + kind=backup -> {ok,id,name,bytes}
    //   GET    /bhavin/teledrive/backup/latest -> backup JSON itself (404 = none yet)
    //   DELETE /bhavin/teledrive/files/:id     -> {ok}
    // Until the server implements these, every action falls back to a local
    // file (download / restore-from-file) so a backup is never lost and an
    // existing Google Drive backup file still restores.
    const main = effectiveCloudProvider();
    const purposeRow = (purpose, label) => `
      <div class="cloud-purpose"><span>${label}</span>
        <select class="field cloud-purpose-select" data-cloud-purpose="${purpose}">
          ${CLOUD_PROVIDERS.map((c) => `<option value="${c.id}" ${effectiveCloudProvider(purpose) === c.id ? "selected" : ""}>${c.label}</option>`).join("")}
        </select></div>`;
    root.innerHTML = `
      <div class="panel-box">
        <div style="color:#10b981;font-size:11px;font-weight:800;">CLOUD STORAGE — GOOGLE DRIVE IS MAIN</div>
        <h2 style="margin:4px 0 6px;">Google Drive (Main) · TeleDrive (Secondary)</h2>
        <p style="color:#9ca3af;font-size:12.5px;margin:0;">Backup/restore and downloads default to <b>Google Drive (Main)</b>. TeleDrive on ma.bhavin.lat is optional secondary — pick it explicitly below if you want it (DVR archives land there server-side either way); existing backup files from either provider still restore, and nothing is deleted.</p>
        <div id="cloud-status" style="color:#a7f3d0;font-size:12px;margin-top:8px;">Checking TeleDrive (Secondary) status…</div>
      </div>
      <div class="cloud-provider-grid">
        ${CLOUD_PROVIDERS.map((c) => `
          <div class="panel-box cloud-provider-card ${c.id === "google-drive" ? "main" : ""} ${main === c.id ? "active" : ""}">
            <div style="font-weight:900;font-size:15px;">${c.id === "teledrive" ? "☁️" : "📁"} ${c.label}${main === c.id ? ' <span class="badge">Default</span>' : ""}</div>
            <p style="color:#9ca3af;font-size:12px;">${c.note}</p>
            <button class="btn ${main === c.id ? "" : "secondary"}" data-cloud-main="${c.id}" ${main === c.id ? "disabled" : ""}>${main === c.id ? "✓ Main/default" : `Make ${c.short} default`}</button>
          </div>`).join("")}
      </div>
      <div class="panel-box">
        <h3 class="section-title" style="margin-top:0;">Defaults per job</h3>
        ${purposeRow("dvr", "⏺ DVR recordings")}
        ${purposeRow("backup", "💾 Backup / restore")}
        ${purposeRow("download", "⬇ Downloads")}
      </div>
      <div class="panel-box">
        <h3 class="section-title" style="margin-top:0;">Backup &amp; restore</h3>
        <p style="color:#9ca3af;font-size:12px;">Backup contains settings/preferences only — never passwords, tokens or sign-in sessions (Personal credentials never travel to a Friends install).</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <button id="cloud-backup-now" class="btn">💾 Back up to ${esc(cloudProviderLabel(effectiveCloudProvider("backup")))}</button>
          <button id="cloud-backup-file" class="btn secondary">⬇ Download backup file</button>
          <button id="cloud-restore-file-btn" class="btn secondary">↩ Restore from file (TeleDrive or Google Drive)</button>
          <input id="cloud-restore-file" type="file" accept="application/json,.json" style="display:none;" />
          <button id="cloud-list-backups" class="btn secondary">☁️ List TeleDrive (Secondary) backups</button>
          <button id="cloud-restore-latest" class="btn secondary">↩ Restore latest TeleDrive (Secondary) backup</button>
        </div>
        <div id="cloud-msg" style="color:#6ee7b7;font-size:12.5px;font-weight:700;margin-top:10px;"></div>
        <div id="cloud-backup-list" style="margin-top:10px;"></div>
      </div>`;
    const cloudMsg = (t, isErr = false) => { const el = $("cloud-msg"); if (el) { el.textContent = t; el.style.color = isErr ? "#f87171" : "#6ee7b7"; } };
    root.querySelectorAll("[data-cloud-main]").forEach((b) => {
      b.onclick = () => { setMainCloudProvider(b.dataset.cloudMain); renderView(); };
    });
    root.querySelectorAll("[data-cloud-purpose]").forEach((sel) => {
      sel.onchange = () => { setPurposeCloudProvider(sel.dataset.cloudPurpose, sel.value); renderView(); };
    });
    const backupFilename = () => `bhavin-desktop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    $("cloud-backup-file").onclick = () => {
      downloadTextFile(backupFilename(), JSON.stringify(buildDesktopBackup(), null, 2));
      cloudMsg(`Backup file downloaded. Default cloud is ${cloudProviderLabel(effectiveCloudProvider("backup"))}; keep the file in Google Drive (Main) (or TeleDrive if you prefer).`);
    };
    $("cloud-backup-now").onclick = async () => {
      const provider = effectiveCloudProvider("backup");
      if (!state.auth?.username && !state.auth?.maToken) { cloudMsg("Sign in first, then back up.", true); return; }
      const backup = buildDesktopBackup();
      if (provider !== "teledrive") {
        // Explicit Drive choice: desktop has no Drive sign-in, so hand over
        // the file for manual upload rather than silently using TeleDrive.
        downloadTextFile(backupFilename(), JSON.stringify(backup, null, 2));
        cloudMsg("Google Drive (Main) has no desktop sign-in — backup file downloaded for you to upload to Drive manually. Nothing was sent to TeleDrive.", true);
        return;
      }
      cloudMsg("Backing up to TeleDrive (Secondary)…");
      const form = new FormData();
      form.append("kind", "backup");
      form.append("file", new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }), backupFilename());
      const r = await bhavinApi("/bhavin/teledrive/backup", { method: "POST", body: form });
      if (r?.ok && r.id) { cloudMsg(`✓ Backed up to TeleDrive (Secondary) (${r.name || r.id}).`); return; }
      // Never lose a backup because the server endpoint is missing/Drive has
      // no desktop sign-in: save the identical file locally instead.
      downloadTextFile(backupFilename(), JSON.stringify(backup, null, 2));
      cloudMsg(`${cloudApiError(r, "TeleDrive backup was not confirmed.")} Saved the same backup as a local file instead. Nothing was deleted or sent to Google Drive.`, true);
    };
    $("cloud-restore-file-btn").onclick = () => $("cloud-restore-file").click();
    $("cloud-restore-file").onchange = async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      try {
        const obj = JSON.parse(await file.text());
        if (!window.confirm(`Restore settings from "${file.name}"? Current sign-in stays; nothing is deleted from TeleDrive or Google Drive.`)) return;
        const r = restoreDesktopBackupObject(obj);
        cloudMsg(r.msg, !r.ok);
        if (r.ok) setTimeout(() => renderView(), 600);
      } catch { cloudMsg("Could not read that file as JSON. Nothing was changed.", true); }
    };
    $("cloud-restore-latest").onclick = async () => {
      if (!window.confirm("Restore the latest TeleDrive (Secondary) backup? Current sign-in stays; nothing is deleted.")) return;
      const rr = await bhavinApi("/bhavin/teledrive/backup/latest");
      const res = (!rr || rr.ok === false)
        ? { ok: false, msg: rr?.status === 404 ? "No TeleDrive backup found for this account yet — back up first, or restore from file." : cloudApiError(rr, "Restore failed.") }
        : restoreDesktopBackupObject(rr.backup || rr);
      cloudMsg(res.msg, !res.ok);
      if (res.ok) setTimeout(() => renderView(), 600);
    };
    $("cloud-list-backups").onclick = async () => {
      const listEl = $("cloud-backup-list");
      listEl.innerHTML = `<div style="color:#9ca3af;font-size:12px;">Loading TeleDrive (Secondary) backups…</div>`;
      const r = await bhavinApi("/bhavin/teledrive/files?kind=backup");
      const files = Array.isArray(r?.files) ? r.files : [];
      if (!r?.ok || !files.length) {
        listEl.innerHTML = `<div style="color:#fbbf24;font-size:12.5px;">${esc(r?.ok ? "No backups found on TeleDrive (Secondary) yet." : cloudApiError(r, "Could not list TeleDrive backups."))} Restore from file above still works for TeleDrive and Google Drive backups.</div>`;
        return;
      }
      listEl.innerHTML = files.map((b, i) => `
        <div class="channel-row" style="margin-bottom:8px;"><div class="info">
          <div style="font-weight:800;font-size:13px;">${esc(b.name || b.filename || b.id || `Backup ${i + 1}`)}</div>
          <div style="font-size:11px;color:#9ca3af;">TeleDrive (Secondary)${b.bytes ? ` · ${fmtBytes(b.bytes)}` : ""}${b.createdAt || b.created_at ? ` · ${esc(String(b.createdAt || b.created_at))}` : ""}</div>
        </div><button class="btn danger" data-cloud-delete="${esc(b.id || "")}">🗑 Delete</button></div>`).join("");
      listEl.querySelectorAll("[data-cloud-delete]").forEach((btn) => {
        btn.onclick = async () => {
          if (!btn.dataset.cloudDelete || !window.confirm("Delete this backup from TeleDrive (Secondary)? This cannot be undone.")) return;
          const rr = await bhavinApi(`/bhavin/teledrive/files/${encodeURIComponent(btn.dataset.cloudDelete)}`, { method: "DELETE" });
          if (rr?.ok === false) { cloudMsg(cloudApiError(rr, "Delete was not confirmed — file may still be there."), true); return; }
          cloudMsg("Backup deleted from TeleDrive (Secondary).");
          $("cloud-list-backups").click();
        };
      });
    };
    // Status/quota: server-reported if available, else known DVR usage.
    (async () => {
      const [status, dvr] = await Promise.all([
        bhavinApi("/bhavin/teledrive/quota"),
        bhavinApi("/bhavin/dvr/list"),
      ]);
      if (state.view !== "cloud" || !$("cloud-status")) return;
      const dvrBytes = (dvr?.recordings || []).reduce((a, r) => a + Number(r.bytes || 0), 0);
      const used = status?.usedBytes ?? status?.used_bytes ?? status?.usageBytes;
      const quota = status?.totalBytes ?? status?.total_bytes ?? status?.quotaBytes;
      $("cloud-status").textContent = status?.ok
        ? `TeleDrive (Secondary): ${used != null ? `${fmtBytes(used)} used` : "connected"}${quota ? ` of ${fmtBytes(quota)}` : " · quota not reported by server"} · DVR recordings ${fmtBytes(dvrBytes)}`
        : `Google Drive (Main) is the default. TeleDrive server quota/status not reported yet (${cloudApiError(status, "no status endpoint")}) · Known DVR usage ${fmtBytes(dvrBytes)}. Google Drive quota is not checked from desktop.`;
    })();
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

const _cinemaMetaCache = new Map();
const _cinemaStreamCache = new Map();
let cinemaRenderSeq = 0;

function openStreamExternal(url, title = "") {
  if (!url) return;
  if (window.bhavinDesktop?.openInVlc) {
    window.bhavinDesktop.openInVlc(url, { title });
  } else if (window.bhavinDesktop?.openExternal) {
    window.bhavinDesktop.openExternal(url);
  } else {
    window.open(url, "_blank");
  }
}

async function playCinemaCard(card) {
  const seq = ++cinemaRenderSeq;
  const id = card.imdbId || card.id;
  const langs = getPreferredLangs().join(",");
  const target = card.type === "series" ? `${id}:${card.season || 1}:${card.episode || 1}` : id;
  const root = $("content");
  if (!root) return;

  // 1) INSTANT 0ms render using card poster/title so clicking a movie NEVER freezes or hangs!
  const renderShell = (meta, streams, streamsLoading) => {
    if (seq !== cinemaRenderSeq) return;
    const m = meta || card;
    const castHtml = (m.cast || []).slice(0, 12).map((c) => `
      <div style="width:80px;text-align:center;flex-shrink:0;cursor:pointer;" data-actor="${c.name}" data-tmdbid="${c.tmdbId || ""}">
        <img src="${c.photo || "../assets/icon.png"}" style="width:68px;height:68px;border-radius:50%;object-fit:cover;border:2px solid #263147;" />
        <div style="font-size:11px;font-weight:800;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.name}</div>
        <div style="font-size:9.5px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${c.character || ""}</div>
      </div>`).join("");

    root.innerHTML = `
      <div class="panel-box" style="border-color:#10b981;">
        <div style="display:flex;gap:16px;flex-wrap:wrap;">
          <img src="${m.poster || card.poster || "../assets/icon.png"}" style="width:150px;height:220px;border-radius:12px;object-fit:cover;" />
          <div style="flex:1;min-width:240px;">
            <div style="color:#10b981;font-size:11px;font-weight:900;">ERDB RATED · ${m.year || card.year || ""} · ${m.certification || "4K"} · IMDb ★ ${m.ratings?.imdb || m.imdbRating || card.imdbRating || "N/A"}${m.ratings?.tmdb ? ` · TMDB ${m.ratings.tmdb}` : ""}</div>
            <h2 style="margin:4px 0 6px;">${m.name || card.name}</h2>
            <p style="color:#d1d5db;font-size:12.5px;line-height:1.5;">${m.description || (meta ? "" : "Loading ERDB details, ratings & cast...")}</p>
            <div id="cin-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
              <span id="cin-play-slot">${streams.length ? `<button id="cin-play-best" class="btn">▶ Play Smooth Best</button>` : streamsLoading ? `<button class="btn secondary" disabled>⚡ Finding 4K/RD streams...</button>` : ""}</span>
              ${m.trailers?.[0]?.ytId ? `<button id="cin-trailer" class="btn" style="background:#dc2626;">▶ Official Trailer (Direct HD)</button>` : ""}
              <button id="cin-back" class="btn secondary">← Back</button>
            </div>
          </div>
        </div>
        ${castHtml ? `<h4 style="color:#9ca3af;margin:16px 0 8px;">CAST &amp; ACTORS (CLICK FOR FILMOGRAPHY)</h4><div style="display:flex;gap:12px;overflow-x:auto;padding-bottom:6px;">${castHtml}</div>` : ""}
        <h4 id="cin-streams-hdr" style="color:#9ca3af;margin:14px 0 8px;">${streamsLoading ? "⚡ SCANNING AIOSTREAMS + REAL-DEBRID + MEDIAFLOW..." : `AVAILABLE AIOSTREAMS + MEDIAFLOW SOURCES (${streams.length})`}</h4>
        <div id="cin-streams-list" class="channel-list">${
          streamsLoading
            ? `<div style="color:#10b981;font-size:12.5px;">Fetching cached Real-Debrid links in background — you can read cast or watch Trailer right now!</div>`
            : (streams.slice(0, 15).map((s, i) => `
              <div class="channel-row" data-cidx="${i}">
                <div class="info"><div style="font-weight:800;font-size:12.5px;">${s.label}</div></div>
                <div style="display:flex;gap:6px;">
                  <button class="btn secondary" data-cvlc="${i}" title="Open in VLC (best for 4K TrueHD/Remux)">↗ VLC</button>
                  <button class="btn" data-cplay="${i}">▶</button>
                </div>
              </div>`).join("") || `<div style="color:#9ca3af;">No streams returned yet.</div>`)
        }</div>
      </div>`;

    $("cin-back").onclick = () => { cinemaRenderSeq += 1; renderView(); };
    if ($("cin-trailer")) {
      $("cin-trailer").onclick = () => openSmartTubeInApp({ videoId: m.trailers[0].ytId, title: `${m.name} · Official Trailer` });
    }
    bindStreamButtons(m, streams);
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
  };

  const bindStreamButtons = (m, streams) => {
    if ($("cin-play-best") && streams.length) {
      $("cin-play-best").onclick = () => openVideoModal({
        title: m.name || card.name,
        subtitle: streams[0].label,
        isLive: false,
        sources: streams,
        imdbId: m.imdbId || id,
        season: card.type === "series" ? (card.season || 1) : undefined,
        episode: card.type === "series" ? (card.episode || 1) : undefined,
      });
    }
    root.querySelectorAll("[data-cvlc]").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        stopAllMedia("");
        openStreamExternal(streams[Number(btn.dataset.cvlc)]?.url, m.name || card.name);
      };
    });
    root.querySelectorAll("[data-cidx]").forEach((el) => {
      el.onclick = () => {
        const idx = Number(el.dataset.cidx);
        openVideoModal({
          title: m.name || card.name,
          subtitle: streams[idx].label,
          isLive: false,
          sources: streams.slice(idx),
          imdbId: m.imdbId || id,
          season: card.type === "series" ? (card.season || 1) : undefined,
          episode: card.type === "series" ? (card.episode || 1) : undefined,
        });
      };
    });
  };

  const formatStreams = (raw) => {
    const ranked = rankCinemaStreams(raw || []);
    // Known-dead links sink to the bottom; otherwise the order stays the
    // ranked "best first" order that the automatic switcher walks through.
    const healthy = ranked.filter((s) => !isStreamCurrentlyDead(s.url));
    const dead = ranked.filter((s) => isStreamCurrentlyDead(s.url));
    return [...healthy, ...dead].map((s) => ({
      url: s.url,
      label: [
        ...(s.languages || []).map((l) => (/hindi|gujarati|kannada|bhojpuri/i.test(l) ? `🇮🇳 ${l}` : l)),
        s.isUsenet ? "⚡Usenet" : s.cached ? "⚡RD" : "",
        s.resolution,
        ...(s.hdr || []),
        ...(s.audio || []).map((a) => `🔊 ${a}`),
        s.size,
      ].filter(Boolean).join(" · "),
    }));
  };

  const metaKey = `${card.type}:${id}`;
  const streamKey = `${card.type}:${target}:${langs}`;
  const now = Date.now();
  const cachedMeta = _cinemaMetaCache.get(metaKey);
  const cachedStreams = _cinemaStreamCache.get(streamKey);

  let latestMeta = cachedMeta && now - cachedMeta.ts < 10 * 60 * 1000 ? cachedMeta.data : null;
  let latestStreams = cachedStreams && now - cachedStreams.ts < 5 * 60 * 1000 ? cachedStreams.data : null;

  // Instant initial paint
  renderShell(latestMeta, latestStreams || [], !latestStreams);

  // 2) Load ERDB meta independently (~0.15s) — never blocked by Real-Debrid scraping!
  if (!latestMeta) {
    bhavinApi(`/bhavin/cinema/meta?type=${card.type}&id=${encodeURIComponent(id)}`)
      .then((res) => {
        if (res?.meta) {
          latestMeta = res.meta;
          _cinemaMetaCache.set(metaKey, { ts: Date.now(), data: latestMeta });
          renderShell(latestMeta, latestStreams || [], !latestStreams);
        }
      })
      .catch(() => {});
  }

  // 3) Load AIOStreams + Real-Debrid independently and patch Play button & list live
  if (!latestStreams) {
    bhavinApi(`/bhavin/cinema/streams?type=${card.type}&id=${encodeURIComponent(target)}&langs=${encodeURIComponent(langs)}`)
      .then((res) => {
        latestStreams = formatStreams(res?.streams || []);
        _cinemaStreamCache.set(streamKey, { ts: Date.now(), data: latestStreams });
        renderShell(latestMeta, latestStreams, false);
      })
      .catch(() => {
        latestStreams = [];
        renderShell(latestMeta, [], false);
      });
  }
}

async function loadLatestBollywood50(playlists = []) {
  // 1) The weekly Spotify chart playlist, if the server exposes it.
  const chartRe = (n) => /bollywood/i.test(n || "") && /50|top|weekly|chart|latest|hot hits/i.test(n || "");
  const anyRe = (n) => /bollywood/i.test(n || "");
  const match = playlists.find((p) => chartRe(p.name)) || playlists.find((p) => anyRe(p.name));
  if (match?.id) {
    try {
      const d = await subsonicGet("getPlaylist", { id: match.id });
      const tracks = (d?.playlist?.entry || []).slice(0, 50);
      if (tracks.length) return { tracks, source: match.name };
    } catch {}
  }
  // 2) Fallback: newest library tracks for Bollywood / Hindi queries.
  for (const q of ["bollywood latest", "hot hits hindi", "bollywood"]) {
    try {
      const s = await subsonicGet("search3", { query: q, songCount: "50", albumCount: "0", artistCount: "0" });
      const songs = s?.searchResult3?.song || [];
      if (songs.length) {
        const sorted = [...songs].sort((a, b) => Number(b.created || 0) - Number(a.created || 0)).slice(0, 50);
        return { tracks: sorted, source: `library search “${q}”` };
      }
    } catch {}
  }
  return { tracks: [], source: "" };
}

async function openPlaylistDetail(pl) {
  if (!pl?.id) return;
  const root = $("content");
  root.innerHTML = `<div class="panel-box"><div style="color:#10b981;font-weight:800;">Loading playlist "${pl.name}"...</div></div>`;
  try {
    const res = await subsonicGet("getPlaylist", { id: pl.id });
    const detail = res?.playlist || pl;
    const tracks = detail.entry || [];
    root.innerHTML = `
      <div class="panel-box" style="border-color:#10b981;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:14px;">
          <img src="${coverUrl(detail.coverArt || detail.id)}" style="width:76px;height:76px;border-radius:12px;object-fit:cover;" />
          <div style="flex:1;">
            <div style="color:#10b981;font-size:11px;font-weight:900;">PLAYLIST · HI-RES FLAC</div>
            <h2 style="margin:4px 0;">${detail.name}</h2>
            <div style="color:#9ca3af;font-size:12px;">${tracks.length} tracks</div>
          </div>
          <button id="pl-play-all" class="btn">▶ Play All</button>
          <button id="pl-back" class="btn secondary">← Back</button>
        </div>
      </div>
      <div class="channel-list" id="pl-tracks">${
        tracks.length ? tracks.map((s, i) => `
          <div class="channel-row" data-plti="${i}">
            <img src="${coverUrl(s.coverArt || s.id)}" />
            <div class="info">
              <div style="font-weight:800;font-size:13px;">${i + 1}. ${s.title}</div>
              <div style="font-size:11px;color:#9ca3af;">${s.artist || ""} ${s.comment ? `<span class="badge">${s.comment}</span>` : ""}</div>
            </div>
            <button class="btn">▶</button>
          </div>`).join("") : `<div style="color:#9ca3af;">This playlist has no tracks yet.</div>`
      }</div>`;
    $("pl-back").onclick = () => { state.view = "playlists"; renderView(); };
    $("pl-play-all").onclick = () => { if (tracks.length) playTrackList(tracks, 0); };
    $("pl-tracks").querySelectorAll("[data-plti]").forEach((el) => {
      el.onclick = () => playTrackList(tracks, Number(el.dataset.plti));
    });
  } catch {
    root.innerHTML = `<div class="panel-box">Could not load playlist tracks.</div>`;
  }
}


// ---- Tonight / Sports-aware / Remembered player settings / Stream health ----
// All state lives in state.prefs (localStorage via savePrefs); no new endpoints.
const PLAYER_SPEEDS = [1, 1.25, 1.5, 2, 0.75];
const SUBTITLE_LANGS = ["gu", "hi", "en", "kn", "bho", "off"];
const AUDIO_LANGS = ["gu", "hi", "en", "kn", "bho"];
const LANG_NAMES = { gu: "Gujarati", hi: "Hindi", en: "English", kn: "Kannada", bho: "Bhojpuri", off: "Off" };
let _sleepTimer = null; // { mins, endsAt, timeoutId, tickId } — session only, not persisted

function spoilerSafe() { return Boolean(state.prefs.spoilerSafe); }
function setSpoilerSafe(on) { state.prefs.spoilerSafe = Boolean(on); savePrefs(); }

function channelBySavedId(id) { return state.channels.find((c) => channelMatchesId(c, id)); }
function favouriteChannels() {
  const seen = new Set();
  return (state.prefs.iptvFavoriteIds || []).map(String).map(channelBySavedId)
    .filter((c) => c && !seen.has(channelKey(c)) && seen.add(channelKey(c)));
}
function recentChannels() {
  const seen = new Set();
  return (state.prefs.iptvRecentIds || []).map(String).map(channelBySavedId)
    .filter((c) => c && !seen.has(channelKey(c)) && seen.add(channelKey(c)));
}
function addChannelToMultiview(ch, go = true) {
  if (!ch) return;
  const existing = state.mvSlots.findIndex((x) => x && channelKey(x) === channelKey(ch));
  if (existing < 0) {
    const empty = state.mvSlots.findIndex((x) => !x);
    state.mvSlots[empty >= 0 ? empty : 0] = ch;
  }
  if (go) { state.view = "multiview"; renderView(); }
}
async function recordChannel(ch, title, startTs, stopTs) {
  if (!ch) return { ok: false };
  try {
    return await scheduleCloudDvrDesktop(ch, title || ch.now?.title || ch.name, startTs || ch.now?.start, stopTs || ch.now?.stop, false);
  } catch { return { ok: false }; }
}

// Reminders (new, local): { id, title, channelKey, channelName, start, created }
function tonightReminders() {
  const now = Date.now() / 1000;
  return (Array.isArray(state.prefs.tonightReminders) ? state.prefs.tonightReminders : [])
    .filter((r) => r && r.title && (!r.start || r.start > now - 3 * 3600))
    .sort((a, b) => (a.start || 0) - (b.start || 0));
}
function addReminder({ title, ch = null, start = 0 }) {
  if (!title) return false;
  const list = tonightReminders();
  const key = ch ? channelKey(ch) : "";
  if (list.some((r) => r.title === title && (r.channelKey || "") === key && Math.abs((r.start || 0) - (start || 0)) < 60)) return true;
  list.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title, channelKey: key, channelName: ch?.name || "", start: start || 0, created: Date.now() });
  state.prefs.tonightReminders = list.slice(0, 50);
  savePrefs();
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  } catch {}
  return true;
}
function removeReminder(id) {
  state.prefs.tonightReminders = tonightReminders().filter((r) => r.id !== id);
  savePrefs();
}

// Continue-watching comes from Nuvio sync (state.prefs.continueWatching); its
// item shape varies by client, so map defensively and skip finished items.
function continueWatchingItems() {
  const raw = Array.isArray(state.prefs.continueWatching) ? state.prefs.continueWatching : [];
  return raw.map((it) => {
    if (!it || typeof it !== "object") return null;
    const id = it.imdbId || it.imdb_id || it.content_id || it.contentId || it.id || "";
    const title = it.title || it.name || it.content_title || "";
    if (!title && !id) return null;
    const pos = Number(it.position ?? it.progress_seconds ?? it.watched_seconds ?? it.current_time ?? 0);
    const dur = Number(it.duration ?? it.duration_seconds ?? it.total_seconds ?? 0);
    const pct = dur > 0 && pos > 0 ? Math.min(100, Math.round((pos / dur) * 100))
      : Number(it.progress_percent ?? it.percent ?? 0) || 0;
    if (pct >= 95) return null;
    return {
      id: String(id), title: String(title || "Continue watching"),
      poster: it.poster || it.image || it.thumbnail || it.poster_url || "",
      type: it.type || it.content_type || (it.season || it.episode ? "series" : "movie"),
      season: it.season, episode: it.episode, pct,
    };
  }).filter(Boolean).slice(0, 12);
}

// Match a fixture to channels by name tokens: EPG now/next titles naming the
// teams score highest, then league broadcaster keywords in the channel name.
const SPORTS_LEAGUE_CHANNELS = [
  ["soccer/eng.1", "Premier League", ["sky sports premier", "sky sports main", "tnt sports", "usa network", "peacock", "bein", "star sports"]],
  ["soccer/uefa.champions", "Champions League", ["tnt sports", "cbs sports", "paramount", "sony ten", "sony sports", "bein"]],
  ["soccer/esp.1", "LaLiga", ["laliga", "premier sports", "espn", "bein"]],
  ["basketball/nba", "NBA", ["nba", "tnt", "espn", "sky sports arena"]],
  ["football/nfl", "NFL", ["nfl", "sky sports nfl", "espn", "fox", "cbs", "nbc"]],
  ["hockey/nhl", "NHL", ["nhl", "espn", "tnt", "sportsnet"]],
  ["racing/f1", "Formula 1", ["sky sports f1", "f1", "espn"]],
  ["mma/ufc", "UFC", ["ufc", "tnt sports", "espn", "sony ten"]],
];
function nameTokens(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((t) => t.length > 2 && !["the", "and", "vs", "fc", "live", "sports", "sport"].includes(t));
}
function matchChannelsForFixture(ev, keywords = []) {
  const home = nameTokens(ev.homeTeam), away = nameTokens(ev.awayTeam);
  const leagueTokens = nameTokens(ev.leagueName);
  const scored = [];
  for (const ch of state.channels) {
    const nm = (ch.name || "").toLowerCase();
    const gp = (ch.group || "").toLowerCase();
    if (/colors|india today|india tv|dd national|sky cinema|sky news|fox news|bbc news|cnn|star plus|sony max/.test(nm)) continue;
    const epg = `${ch.now?.title || ""} ${ch.next?.title || ""}`.toLowerCase();
    let score = 0;
    const homeHit = home.length && home.every((t) => epg.includes(t));
    const awayHit = away.length && away.every((t) => epg.includes(t));
    if (homeHit && awayHit) score += 100;
    else if (homeHit || awayHit) score += 55;
    if (keywords.some((k) => nm.includes(k))) score += 30;
    if (leagueTokens.some((t) => nm.includes(t))) score += 12;
    if (/sport|cricket|acestream/.test(gp) || /sky sports|tnt sport|star sports|espn|willow|bein|dazn|ufc|f1|cricket/.test(nm)) score += 8;
    if (isChannelFavourite(ch)) score += 4;
    if (score >= 30) scored.push({ ch, score });
  }
  // Server-provided cricket channels (ev.channels) keep their place up front.
  const pre = (ev.channels || []).map((m) => state.channels.find((c) => channelKey(c) === channelKey(m)) || m).filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const ch of [...pre, ...scored.sort((a, b) => b.score - a.score).map((s) => s.ch)]) {
    const k = channelKey(ch) || ch.name;
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(ch);
    if (out.length >= 3) break;
  }
  return out;
}
function fixtureStartSec(ev) {
  const raw = ev.startTs ?? ev.start_ts ?? ev.start ?? ev.date ?? ev.time ?? ev.kickoff ?? 0;
  const n = Number(raw);
  if (n > 1e12) return Math.floor(n / 1000);
  if (n > 1e9) return Math.floor(n);
  const parsed = Date.parse(String(raw || ""));
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0;
}
function fixtureTitle(ev) {
  return ev.awayTeam ? `${ev.homeTeam} vs ${ev.awayTeam}` : (ev.homeTeam || ev.leagueName || "Match");
}
function watchFixture(ev, ch) {
  const target = ch || matchChannelsForFixture(ev)[0];
  if (!target) return false;
  const full = state.channels.find((c) => channelKey(c) === channelKey(target)) || target;
  if (full?.streams?.length) {
    rememberChannel(full);
    openVideoModal({ title: full.name, subtitle: `${ev.leagueName || "Sport"} · ${fixtureTitle(ev)}`, isLive: true, sources: full.streams, channelIdx: state.channels.indexOf(full) });
    return true;
  }
  if (target.streamUrl) {
    openVideoModal({ title: target.name, subtitle: ev.leagueName || "Sport", isLive: true, sources: [{ url: target.streamUrl, label: target.quality || "HD" }], channelIdx: 0 });
    return true;
  }
  return false;
}

// Shared sports loader (existing endpoints only): server cricket + ESPN boards.
const _sportsCache = new Map(); // league -> { ts, evs } (60s, spoiler toggles re-render)
async function fetchSportsFixtures(league = "all", force = false) {
  const cached = _sportsCache.get(league);
  if (!force && cached && Date.now() - cached.ts < 60000) return cached.evs;
  const evs = [];
  if (league === "all" || league === "cricket") {
    try {
      const cr = await bhavinApi("/bhavin/sports?league=cricket&day=0");
      if (cr?.events) evs.push(...cr.events.map((ev) => ({ ...ev, channels: matchChannelsForFixture(ev, ["star sports", "willow", "sky sports cricket", "tnt sports", "sony ten", "bein"]) })));
    } catch {}
  }
  const espnMap = SPORTS_LEAGUE_CHANNELS.filter(([id]) => league === "all" || league === id);
  await Promise.all(espnMap.map(async ([path, label, kws]) => {
    try {
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${path}/scoreboard`);
      const d = await r.json();
      for (const ev of (d.events || []).slice(0, 12)) {
        const comp = (ev.competitions || [])[0] || {};
        const cs = comp.competitors || [];
        const hm = cs.find((c) => c.homeAway === "home") || cs[0] || {};
        const aw = cs.find((c) => c.homeAway === "away") || cs[1] || {};
        const item = {
          leagueName: label,
          status: ev.status?.type?.state || "pre",
          statusText: ev.status?.type?.shortDetail || "",
          homeTeam: hm.team?.shortDisplayName || hm.athlete?.displayName || ev.name || "",
          awayTeam: aw.team?.shortDisplayName || aw.athlete?.displayName || "",
          homeScore: hm.score || "",
          awayScore: aw.score || "",
          date: ev.date || comp.date || "",
          highlightQuery: "",
          channels: [],
        };
        item.highlightQuery = `${item.homeTeam} vs ${item.awayTeam} ${label} highlights`;
        item.channels = matchChannelsForFixture(item, kws);
        evs.push(item);
      }
    } catch {}
  }));
  evs.sort((a, b) => ({ in: 0, pre: 1, post: 2 }[a.status] ?? 1) - ({ in: 0, pre: 1, post: 2 }[b.status] ?? 1));
  _sportsCache.set(league, { ts: Date.now(), evs });
  return evs;
}
function fixtureScoreText(ev) {
  if (spoilerSafe()) return fixtureTitle(ev);
  const hasScore = ev.homeScore !== "" && ev.homeScore != null;
  return hasScore
    ? `${ev.homeTeam} ${ev.homeScore}${ev.awayTeam ? ` — ${ev.awayScore} ${ev.awayTeam}` : ""}`
    : fixtureTitle(ev);
}
function fixtureStatusText(ev) {
  if (spoilerSafe()) return ev.status === "in" ? "● LIVE" : ev.status === "post" ? "Finished" : "Scheduled";
  return `${ev.status === "in" ? "● LIVE · " : ""}${ev.statusText || (ev.status === "post" ? "Finished" : "Scheduled")}`;
}

// ---- Remembered player settings (speed / volume / subtitle+audio language) ----
function playerPrefs() {
  const speed = PLAYER_SPEEDS.includes(Number(state.prefs.playbackSpeed)) ? Number(state.prefs.playbackSpeed) : 1;
  const volume = Math.max(0, Math.min(1, Number(state.prefs.playerVolume ?? 1)));
  const fallbackLang = getPreferredLangs()[0] || "en";
  const subtitleLang = SUBTITLE_LANGS.includes(state.prefs.subtitleLang) ? state.prefs.subtitleLang : "off";
  const audioLang = AUDIO_LANGS.includes(state.prefs.audioLang) ? state.prefs.audioLang : (AUDIO_LANGS.includes(fallbackLang) ? fallbackLang : "en");
  return { speed, volume: Number.isFinite(volume) ? volume : 1, subtitleLang, audioLang };
}
function trackMatchesLang(track, lang) {
  const hay = `${track?.lang || track?.language || ""} ${track?.name || track?.label || ""}`.toLowerCase();
  const names = { gu: ["gujarati", "guj"], hi: ["hindi", "hin"], en: ["english", "eng"], kn: ["kannada", "kan"], bho: ["bhojpuri", "bihari", "bho"] }[lang] || [lang];
  return hay.split(/[^a-z]+/).includes(lang) || names.some((n) => hay.includes(n));
}
function applyTrackLanguagePrefs() {
  const { subtitleLang, audioLang } = playerPrefs();
  const vEl = $("video-el");
  try {
    const hls = state.vidHls;
    if (hls) {
      if (Array.isArray(hls.subtitleTracks) && hls.subtitleTracks.length) {
        const idx = subtitleLang === "off" ? -1 : hls.subtitleTracks.findIndex((t) => trackMatchesLang(t, subtitleLang));
        hls.subtitleDisplay = idx >= 0;
        if (idx >= 0 || subtitleLang === "off") hls.subtitleTrack = idx;
      }
      if (Array.isArray(hls.audioTracks) && hls.audioTracks.length > 1) {
        const idx = hls.audioTracks.findIndex((t) => trackMatchesLang(t, audioLang));
        if (idx >= 0) hls.audioTrack = idx;
      }
    }
    if (vEl?.textTracks) {
      for (const t of vEl.textTracks) {
        t.mode = subtitleLang !== "off" && trackMatchesLang(t, subtitleLang) ? "showing" : "disabled";
      }
    }
    if (vEl?.audioTracks?.length > 1) {
      for (const t of vEl.audioTracks) t.enabled = trackMatchesLang(t, audioLang);
    }
  } catch {}
}
function updatePlayerSettingLabels() {
  const p = playerPrefs();
  if ($("vid-speed")) $("vid-speed").textContent = `${p.speed}×`;
  if ($("vid-cc")) $("vid-cc").textContent = `CC ${p.subtitleLang === "off" ? "Off" : p.subtitleLang.toUpperCase()}`;
  if ($("vid-audio-lang")) $("vid-audio-lang").textContent = `🔊 ${p.audioLang.toUpperCase()}`;
  if ($("vid-sleep")) {
    $("vid-sleep").textContent = _sleepTimer
      ? `🌙 ${Math.max(1, Math.ceil((_sleepTimer.endsAt - Date.now()) / 60000))}m`
      : "🌙 Sleep";
  }
}
// Auto-apply on every open. Speed is skipped for FLAC-synced music video,
// where the sync loop owns playbackRate (applying it would break lip-sync).
function applyRememberedPlayerSettings() {
  const p = playerPrefs();
  const vEl = $("video-el");
  const yaEl = $("yt-audio-el");
  if (vEl) {
    vEl.volume = p.volume;
    if (p.volume > 0 && !(state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac)) vEl.muted = false;
    if (!(state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac)) vEl.playbackRate = p.speed;
  }
  if (yaEl) { yaEl.volume = p.volume; if (!(state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac)) yaEl.playbackRate = p.speed; }
  if ($("vid-volume")) $("vid-volume").value = String(Math.round(p.volume * 100));
  if ($("vid-mute")) $("vid-mute").textContent = p.volume === 0 ? "🔇" : "🔊";
  applyTrackLanguagePrefs();
  updatePlayerSettingLabels();
}
function setSleepTimer(mins) {
  if (_sleepTimer) { clearTimeout(_sleepTimer.timeoutId); clearInterval(_sleepTimer.tickId); _sleepTimer = null; }
  if (!mins) { updatePlayerSettingLabels(); return; }
  const endsAt = Date.now() + mins * 60000;
  const timeoutId = setTimeout(() => {
    if (_sleepTimer) clearInterval(_sleepTimer.tickId);
    _sleepTimer = null;
    for (const id of ["video-el", "yt-audio-el", "audio-el"]) { try { $(id)?.pause(); } catch {} }
    if ($("vid-toggle")) $("vid-toggle").textContent = "Play";
    if ($("audio-play")) $("audio-play").textContent = "▶";
    if ($("vid-toast")) $("vid-toast").textContent = "🌙 Sleep timer — playback paused";
    updatePlayerSettingLabels();
  }, mins * 60000);
  const tickId = setInterval(updatePlayerSettingLabels, 30000);
  _sleepTimer = { mins, endsAt, timeoutId, tickId };
  updatePlayerSettingLabels();
}

// ---- Stream health (plain English, in the player HUD) ----
function resetStreamHealth(route = "", quality = "") {
  state.streamHealth = { status: "Connecting…", route, quality, stalls: 0, reconnects: 0, hasPlayed: false };
  renderStreamHealth();
}
function renderStreamHealth() {
  const el = $("vid-health");
  const h = state.streamHealth;
  if (!el || !h) return;
  const parts = [h.status];
  if (h.quality) parts.push(h.quality);
  if (h.route) parts.push(h.route);
  if (h.stalls) parts.push(`${h.stalls} stall${h.stalls === 1 ? "" : "s"}`);
  if (h.reconnects) parts.push(`${h.reconnects} reconnect${h.reconnects === 1 ? "" : "s"}`);
  el.textContent = parts.join(" · ");
}
function setStreamHealth(status, extra = {}) {
  if (!state.streamHealth) resetStreamHealth();
  Object.assign(state.streamHealth, extra, { status });
  renderStreamHealth();
}
function streamRouteLabel(url) {
  const u = String(url || "");
  if (!u) return "";
  if (u.includes("/bhavin/vpn-stream")) return "via VPN tunnel";
  if (wrapVpnStreamUrl(u) !== u) return "via VPN tunnel";
  if (u.includes("bhavin.lat")) return "via your server";
  if (u.includes("googlevideo.com")) return "direct from YouTube";
  return "direct";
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
    const tr = await fetch(`${cleanUrl}/bhavin/auth-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const tj = await tr.json();
    maToken = tj?.access_token || tj?.token || "";
  } catch {}
  state.auth = { url: cleanUrl, username, password, maToken };
  try { window.bhavinDesktop?.setAuthToken?.(maToken); } catch {}
  localStorage.setItem("bhavin_auth", JSON.stringify(state.auth));
  $("login-overlay").style.display = "none";
  $("user-pill").textContent = `Signed in: ${username}`;
  $("nav-servers").style.display = isAdmin() ? "flex" : "none";
  $("edition-badge").textContent = `v6.5 · ${isAdmin() ? "Personal" : "Super-App"}`;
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
    if (window.bhavinDesktop?.hasVlc) {
      state.hasVlc = Boolean(await window.bhavinDesktop.hasVlc());
    }
  } catch {}
  try {
    if (state.auth?.maToken) window.bhavinDesktop?.setAuthToken?.(state.auth.maToken);
  } catch {}

  const VPN_LABELS = { off: "OFF", all: "ALL (HTTP + HTTPS)", http_only: "HTTP" };
  const updateVpnBtn = () => {
    const btn = $("vpn-toggle-btn");
    if (!btn) return;
    const m = vpnMode();
    btn.textContent = m === "off" ? "🛡 VPN: OFF" : m === "all" ? "🛡 VPN: ALL" : "🛡 VPN: HTTP";
    btn.className = m === "off" ? "btn secondary" : "btn";
    btn.title = `PrivadoVPN stream tunnel: ${VPN_LABELS[m]} — click to cycle ALL (HTTP+HTTPS) → HTTP → OFF`;
  };
  updateVpnBtn();
  if ($("vpn-toggle-btn")) {
    $("vpn-toggle-btn").onclick = () => {
      const order = ["all", "http_only", "off"];
      const next = order[(order.indexOf(vpnMode()) + 1) % order.length];
      state.vpnMode = next;
      try { localStorage.setItem("bhavin_vpn_mode", next); } catch {}
      updateVpnBtn();
      // Apply at once to the stream that is playing (live / cinema) instead
      // of waiting for the next channel change.
      const modalOpen = $("video-modal")?.classList.contains("open");
      if (modalOpen && state.vidCtx && !state.vidCtx.isMusicVideo && state.vidCtx.sources?.length) {
        startMainSource(state.vidCtx.idx, `VPN: ${VPN_LABELS[next]}`);
      }
    };
  }
  if ($("audio-video")) {
    $("audio-video").onclick = () => { void openMusicVideoForCurrentTrack(); };
  }
  const updateVlcBtn = () => {
    const vb = $("vlc-default-btn");
    if (!vb) return;
    if (!state.hasVlc) { vb.style.display = "none"; return; }
    vb.style.display = "inline-block";
    vb.textContent = state.useVlcDefault ? "🎬 Player: Bundled VLC ✓" : "🎬 Player: Built-in";
    vb.className = state.useVlcDefault ? "btn" : "btn secondary";
  };
  updateVlcBtn();
  if ($("vlc-default-btn")) {
    $("vlc-default-btn").onclick = () => {
      state.useVlcDefault = !state.useVlcDefault;
      try { localStorage.setItem("bhavin_vlc_default", state.useVlcDefault ? "1" : "0"); } catch {}
      updateVlcBtn();
    };
  }
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.onclick = () => { state.view = b.dataset.view; renderView(); };
  });
  $("global-search-btn").onclick = () => { state.view = "search"; renderView(); };
  $("global-search").onkeydown = (e) => { if (e.key === "Enter") { state.view = "search"; renderView(); } };
  if ($("voice-search-btn")) {
    bindVoiceButton($("voice-search-btn"), $("global-search"), () => {
      state.view = "search";
      renderView();
    });
  }
  if ($("lang-cycle-btn")) {
    $("lang-cycle-btn").onclick = async () => {
      const cur = getPreferredLangs().join(",");
      const idx = LANG_PRESETS.findIndex((p) => p.id === cur);
      const next = LANG_PRESETS[(idx + 1) % LANG_PRESETS.length];
      setPreferredLangs(next.id.split(","));
      state.prefs.audioLang = next.id.split(",")[0];
      savePrefs();
      updatePlayerSettingLabels();
      await loadAllData();
    };
  }
  $("quick-sync-btn").onclick = async () => {
    if (!state.nuvio?.accessToken) { state.view = "sync"; renderView(); return; }
    await nuvioSyncNow();
  };
  $("logout-btn").onclick = () => {
    stopAllMedia("");
    localStorage.removeItem("bhavin_auth");
    state.auth = null;
    try { window.bhavinDesktop?.setAuthToken?.(""); } catch {}
    $("login-overlay").style.display = "flex";
  };

  // Audio bar controls (+ instant -10s / +10s / scrub seek & auto-scrolling lyrics)
  const aEl = $("audio-el");
  $("audio-play").onclick = () => {
    if (aEl.paused) {
      stopAllMedia("music");
      aEl.play().catch(() => {});
      $("audio-play").textContent = "⏸";
    } else {
      aEl.pause();
      $("audio-play").textContent = "▶";
    }
  };
  if ($("audio-rew")) $("audio-rew").onclick = () => seekMusicTo(getMusicCurrentSec() - 10);
  if ($("audio-fwd")) $("audio-fwd").onclick = () => seekMusicTo(getMusicCurrentSec() + 10);
  if ($("audio-lyrics")) {
    $("audio-lyrics").onclick = () => {
      state.view = state.view === "lyrics" ? "music" : "lyrics";
      renderView();
    };
  }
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
    const cur = getMusicCurrentSec();
    const dur = getMusicDurationSec();
    // While scrubbing, or just after a seek while the new FLAC stream loads,
    // timeupdate must not snap the thumb back to the old position.
    const pending = state.audioSeekPending;
    const seekSettling = pending && Date.now() < pending.until && Math.abs(cur - pending.target) > 2;
    if (!state.audioDragging && !seekSettling && dur > 0) {
      $("audio-seek").value = String(Math.min(1000, Math.round((cur / dur) * 1000)));
      $("audio-time").textContent = `${fmtTime(cur)} / ${fmtTime(dur)}`;
    } else if (!state.audioDragging && !seekSettling) {
      $("audio-time").textContent = fmtTime(cur);
    }
    if (pending && Math.abs(cur - pending.target) <= 2) state.audioSeekPending = null;
    syncScrollingLyrics(cur, dur);
  };
  // Song scrubbing: preview live while dragging, commit the (stream-reloading)
  // seek once on release. Pointer events cover click, drag and release
  // outside the bar; previously a cancelled drag left audioDragging stuck
  // true and the bar froze, and the bar itself was squeezed to ~0px wide.
  const audioSeekEl = $("audio-seek");
  let audioScrubCommitted = true;
  const audioSeekPreview = () => {
    const dur = getMusicDurationSec();
    if (dur > 0) {
      const preview = (Number(audioSeekEl.value) / 1000) * dur;
      $("audio-time").textContent = `${fmtTime(preview)} / ${fmtTime(dur)}`;
    }
  };
  const audioSeekCommit = () => {
    if (audioScrubCommitted) return;
    audioScrubCommitted = true;
    state.audioDragging = false;
    const dur = getMusicDurationSec();
    if (dur > 0) seekMusicTo((Number(audioSeekEl.value) / 1000) * dur);
  };
  audioSeekEl.addEventListener("pointerdown", () => {
    state.audioDragging = true;
    audioScrubCommitted = false;
    audioSeekPreview();
  });
  audioSeekEl.addEventListener("input", () => {
    state.audioDragging = true;
    if (audioScrubCommitted) audioScrubCommitted = false; // keyboard arrows
    audioSeekPreview();
  });
  audioSeekEl.addEventListener("pointerup", audioSeekCommit);
  audioSeekEl.addEventListener("pointercancel", () => {
    audioScrubCommitted = true;
    state.audioDragging = false;
  });
  audioSeekEl.addEventListener("change", audioSeekCommit);
  audioSeekEl.addEventListener("blur", () => { state.audioDragging = false; });
  aEl.onended = () => { if (state.qIdx + 1 < state.queue.length) playTrackList(state.queue, state.qIdx + 1); };
  // Manual scrolling (track lists / lyrics) must not be fought by auto-scroll.
  for (const ev of ["wheel", "touchmove"]) {
    $("content")?.addEventListener(ev, () => { state.lyricsUserScrollUntil = Date.now() + 8000; }, { passive: true });
  }

  // Video modal controls + reliable ±10s/scrub seek + IntroDB Auto-Skip + keyboard shortcuts
  const vEl = $("video-el");
  const yaEl = $("yt-audio-el");
  const getVidDur = () => {
    if (Number.isFinite(vEl.duration) && vEl.duration > 1) return vEl.duration;
    try {
      if (vEl.seekable && vEl.seekable.length) return vEl.seekable.end(vEl.seekable.length - 1);
    } catch {}
    return 0;
  };
  const seekVideoTo = (targetSec, label = "") => {
    const dur = getVidDur();
    const minT = (vEl.seekable && vEl.seekable.length) ? vEl.seekable.start(0) : 0;
    const clamped = Math.max(minT, dur > 1 ? Math.min(targetSec, dur - 0.5) : targetSec);
    try {
      vEl.currentTime = clamped;
      if (yaEl?.src) yaEl.currentTime = clamped;
      // Live seek while paused stays paused (timeshift scrub); VOD resumes.
      if (vEl.paused && !state.vidCtx?.isLive) {
        vEl.play().catch(() => {});
        if (yaEl?.src) yaEl.play().catch(() => {});
        $("vid-toggle").textContent = "Pause";
      }
      if (label) $("vid-toast").textContent = `${label} (${fmtTime(clamped)})`;
    } catch {}
  };
  $("vid-close").onclick = () => {
    closeVideoModal();
  };
  if ($("vid-ext")) {
    $("vid-ext").onclick = () => {
      const rawSrc = state.vidCtx?.sources?.[state.vidCtx.idx]?.url;
      const curSrc = rawSrc ? wrapVpnStreamUrl(rawSrc) : "";
      const curTitle = state.vidCtx?.title || "";
      if (curSrc) {
        closeVideoModal();
        openStreamExternal(curSrc, curTitle);
      }
    };
  }
  $("vid-toggle").onclick = () => {
    if (state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac) {
      // Video is locked to FLAC: pausing only the video was undone by the
      // sync loop a tick later. Pause/resume the song instead.
      if (aEl.paused) { aEl.play().catch(() => {}); $("audio-play").textContent = "⏸"; $("vid-toggle").textContent = "Pause"; }
      else { aEl.pause(); $("audio-play").textContent = "▶"; $("vid-toggle").textContent = "Play"; }
      return;
    }
    if (vEl.paused) {
      vEl.play().catch(() => {});
      if (yaEl?.src) { try { yaEl.currentTime = vEl.currentTime; yaEl.play().catch(() => {}); } catch {} }
      $("vid-toggle").textContent = "Pause";
    } else {
      vEl.pause();
      if (yaEl?.src) { try { yaEl.pause(); } catch {} }
      $("vid-toggle").textContent = "Play";
    }
  };
  $("vid-rew").onclick = () => {
    if (state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac) seekMusicTo(getMusicCurrentSec() - 10);
    else seekVideoTo((vEl.currentTime || 0) - 10, "⏪ -10s");
  };
  $("vid-fwd").onclick = () => {
    if (state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac) seekMusicTo(getMusicCurrentSec() + 10);
    else seekVideoTo((vEl.currentTime || 0) + 10, "⏩ +10s");
  };
  $("vid-live").onclick = () => { if (vEl.seekable.length) seekVideoTo(vEl.seekable.end(vEl.seekable.length - 1), "● LIVE"); };
  $("vid-next-src").onclick = () => { if (state.vidCtx) startMainSource((state.vidCtx.idx + 1) % state.vidCtx.sources.length, "Switched backup"); };
  // Channel list picker: button, close, live search, and double-click on the
  // live video area (TiviMate style). Single click still toggles the HUD.
  if ($("ch-picker-close")) $("ch-picker-close").onclick = () => closeChannelPicker();
  if ($("ch-picker-q")) {
    $("ch-picker-q").oninput = (e) => { chPicker.q = e.target.value; renderChannelPicker(); };
    $("ch-picker-q").onkeydown = (e) => { if (e.key === "Escape") { e.preventDefault(); closeChannelPicker(); } };
  }
  const openPickerForPlayer = () => {
    const ctx = state.vidCtx;
    if (!ctx?.isLive || !state.channels?.length) return;
    const curId = typeof ctx.channelIdx === "number" && state.channels[ctx.channelIdx]
      ? channelKey(state.channels[ctx.channelIdx]) : state.selectedChannelId;
    openChannelPicker({
      currentId: curId,
      subtitle: `${state.channels.length} channels · now: ${ctx.title || ""} · click to switch`,
      onPick: (ch) => openChannel(ch),
    });
  };
  if ($("vid-ch-btn")) $("vid-ch-btn").onclick = (e) => { e.stopPropagation(); openPickerForPlayer(); };
  $("video-el").addEventListener("dblclick", (e) => {
    if (!state.vidCtx?.isLive || state.vidCtx?.isMusicVideo) return;
    e.preventDefault();
    e.stopPropagation();
    if (chPicker.open) closeChannelPicker(); else openPickerForPlayer();
  });
  $("vid-pip").onclick = () => { try { vEl.requestPictureInPicture(); } catch {} };
  // Remembered settings: volume / speed / subtitle+audio language persist in
  // state.prefs and auto-apply on every open (applyRememberedPlayerSettings).
  if ($("vid-volume")) $("vid-volume").oninput = (e) => {
    const v = Number(e.target.value) / 100;
    vEl.volume = v; if (yaEl) yaEl.volume = v;
    if (!(state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac)) vEl.muted = v === 0;
    state.prefs.playerVolume = v; savePrefs();
    if ($("vid-mute")) $("vid-mute").textContent = v === 0 ? "🔇" : "🔊";
  };
  if ($("vid-mute")) $("vid-mute").onclick = () => { vEl.muted = !vEl.muted; if (yaEl) yaEl.muted = vEl.muted; $("vid-mute").textContent = vEl.muted ? "🔇" : "🔊"; };
  if ($("vid-speed")) $("vid-speed").onclick = () => {
    if (state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac) {
      $("vid-toast").textContent = "Speed is locked to the Hi-Res FLAC sync";
      return;
    }
    const cur = playerPrefs().speed;
    const next = PLAYER_SPEEDS[(PLAYER_SPEEDS.indexOf(cur) + 1) % PLAYER_SPEEDS.length] || 1;
    state.prefs.playbackSpeed = next; savePrefs();
    vEl.playbackRate = next; if (yaEl) yaEl.playbackRate = next;
    updatePlayerSettingLabels();
    $("vid-toast").textContent = `Speed ${next}× (remembered)`;
  };
  if ($("vid-cc")) $("vid-cc").onclick = () => {
    const cur = playerPrefs().subtitleLang;
    const next = SUBTITLE_LANGS[(SUBTITLE_LANGS.indexOf(cur) + 1) % SUBTITLE_LANGS.length];
    state.prefs.subtitleLang = next; savePrefs();
    applyTrackLanguagePrefs(); updatePlayerSettingLabels();
    $("vid-toast").textContent = next === "off" ? "Subtitles off (remembered)" : `Subtitles: ${LANG_NAMES[next]} (remembered, applies when available)`;
  };
  if ($("vid-audio-lang")) $("vid-audio-lang").onclick = () => {
    const cur = playerPrefs().audioLang;
    const next = AUDIO_LANGS[(AUDIO_LANGS.indexOf(cur) + 1) % AUDIO_LANGS.length];
    state.prefs.audioLang = next; savePrefs();
    applyTrackLanguagePrefs(); updatePlayerSettingLabels();
    $("vid-toast").textContent = `Audio: ${LANG_NAMES[next]} (remembered, applies when available)`;
  };
  if ($("vid-sleep")) $("vid-sleep").onclick = () => {
    const steps = [0, 15, 30, 45, 60];
    const cur = _sleepTimer?.mins || 0;
    const next = steps[(steps.indexOf(cur) + 1) % steps.length];
    setSleepTimer(next);
    $("vid-toast").textContent = next ? `🌙 Sleep timer: pause in ${next} minutes` : "🌙 Sleep timer off";
  };
  // Stream health in plain English (buffering / quality / route / stalls).
  const healthActive = () => $("video-modal")?.classList.contains("open") && state.vidCtx && state.streamHealth;
  vEl.addEventListener("waiting", () => {
    if (!healthActive()) return;
    if (state.streamHealth.hasPlayed && !vEl.seeking) state.streamHealth.stalls += 1;
    setStreamHealth("Buffering — waiting for the stream…");
  });
  vEl.addEventListener("playing", () => {
    if (!healthActive()) return;
    const ctx = state.vidCtx;
    const okUrl = ctx?.sources?.[ctx.idx]?.url;
    if (okUrl && !ctx.isMusicVideo && !ctx.healthRecorded?.has(`ok:${okUrl}`)) {
      ctx.healthRecorded?.add(`ok:${okUrl}`);
      recordStreamHealth(okUrl, true);
    }
    const q = vEl.videoHeight ? `${vEl.videoHeight}p` : state.streamHealth.quality;
    setStreamHealth("Playing smoothly", { hasPlayed: true, quality: q });
    applyTrackLanguagePrefs();
  });
  vEl.addEventListener("pause", () => { if (healthActive() && !vEl.ended) setStreamHealth("Paused"); });
  vEl.addEventListener("error", () => {
    if (healthActive() && (vEl.currentSrc || vEl.src)) setStreamHealth("Stream problem — trying a backup…");
  });
  applyRememberedPlayerSettings();
  if ($("vid-aspect")) $("vid-aspect").onclick = () => { const modes = [["contain", "Fit"], ["cover", "Fill"], ["fill", "Stretch"]]; const cur = modes.findIndex((m) => m[0] === vEl.style.objectFit); const next = modes[(cur + 1) % modes.length]; vEl.style.objectFit = next[0]; $("vid-aspect").textContent = next[1]; };
  const zapChannel = (dir) => { const idx = state.vidCtx?.channelIdx; if (typeof idx !== "number" || !state.channels.length) return; const next = (idx + dir + state.channels.length) % state.channels.length; openChannel(state.channels[next]); };
  if ($("vid-ch-prev")) $("vid-ch-prev").onclick = () => zapChannel(-1);
  if ($("vid-ch-next")) $("vid-ch-next").onclick = () => zapChannel(1);
  $("vid-fs").onclick = () => { try { $("video-modal").requestFullscreen(); } catch {} };
  // Fire due Tonight reminders as desktop notifications (once each).
  setInterval(() => {
    const now = Date.now() / 1000;
    let changed = false;
    for (const r of tonightReminders()) {
      if (r.start && !r.notified && r.start <= now && r.start > now - 900) {
        r.notified = true; changed = true;
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("🔔 Starting now", { body: `${r.title}${r.channelName ? ` on ${r.channelName}` : ""}` });
          }
        } catch {}
        if ($("vid-toast") && $("video-modal")?.classList.contains("open")) {
          $("vid-toast").textContent = `🔔 Starting now: ${r.title}`;
        }
      }
    }
    if (changed) { state.prefs.tonightReminders = tonightReminders(); savePrefs(); }
  }, 60000);
  // Auto-hide Video Modal HUD after 5s of mouse inactivity
  let _vidHudTimer = null;
  const _showVidHud = () => {
    const topH = document.querySelector(".video-hud-top");
    const botH = document.querySelector(".video-hud-bot");
    if (topH) topH.style.opacity = "1";
    if (botH) botH.style.opacity = "1";
    if (_vidHudTimer) clearTimeout(_vidHudTimer);
    _vidHudTimer = setTimeout(() => {
      if ($("video-modal")?.classList.contains("open") && !vEl.paused) {
        if (topH) topH.style.opacity = "0";
        if (botH) botH.style.opacity = "0";
      }
    }, 5000);
  };
  $("video-modal").addEventListener("mousemove", _showVidHud);
  $("video-modal").addEventListener("click", _showVidHud);

  // Automatic ElfHosted infringing_file / DMCA 20s error slate detection -> instant Usenet/backup failover!
  vEl.onloadedmetadata = () => {
    const ctx = state.vidCtx;
    const dur = getVidDur();
    if (ctx && !ctx.isLive && ctx.imdbId && dur > 4 && dur < 95 && ctx.sources.length > 1 && ctx.failCount < ctx.sources.length - 1) {
      ctx.failCount += 1;
      const next = (ctx.idx + 1) % ctx.sources.length;
      startMainSource(next, `Skipped DMCA slate (${Math.round(dur)}s) → Auto-backup #${next + 1}`);
    }
  };
  vEl.ontimeupdate = () => {
    const dur = getVidDur();
    if (state.vidCtx?.isLive && !state.vidDragging) {
      // Live DVR seekbar over the seekable window (HLS playlist / TS buffer).
      try {
        if (vEl.seekable?.length) {
          const start = vEl.seekable.start(0);
          const end = vEl.seekable.end(vEl.seekable.length - 1);
          if (end - start > 15) {
            $("vid-seek").value = String(Math.max(0, Math.min(1000, Math.round(((vEl.currentTime - start) / (end - start)) * 1000))));
            const behind = Math.max(0, Math.round(end - vEl.currentTime));
            $("vid-time").textContent = behind > 12 ? `-${behind}s behind live` : "LIVE";
          }
        }
      } catch {}
    }
    if (!state.vidCtx?.isLive && dur > 0) {
      if (state.vidCtx?.imdbId && dur > 4 && dur < 95 && state.vidCtx.sources.length > 1 && state.vidCtx.failCount < state.vidCtx.sources.length - 1) {
        state.vidCtx.failCount += 1;
        const next = (state.vidCtx.idx + 1) % state.vidCtx.sources.length;
        startMainSource(next, `Skipped error slate → Auto-backup #${next + 1}`);
        return;
      }
      if (!state.vidDragging) {
        $("vid-seek").value = String(Math.min(1000, Math.round((vEl.currentTime / dur) * 1000)));
        $("vid-time").textContent = `${fmtTime(vEl.currentTime)} / ${fmtTime(dur)}`;
      }
      const ms = vEl.currentTime * 1000;
      const seg = state.skipSegs?.intro || state.skipSegs?.recap || state.skipSegs?.outro;
      const btn = $("skip-intro-btn");
      if (seg && ms >= (seg.start_ms || 0) && ms < (seg.end_ms || 0) - 1000) {
        btn.style.display = "block";
        btn.onclick = () => { seekVideoTo((seg.end_ms || 0) / 1000, "⏭ Skipped Intro"); btn.style.display = "none"; };
      } else {
        btn.style.display = "none";
      }
    }
  };
  // Video scrubbing: previously every input tick issued a seek (HLS seek
  // storm) while timeupdate overwrote the thumb mid-drag, so scrubbing
  // appeared broken. Preview live, commit once on release. In FLAC music
  // mode commit seeks the song and the sync loop moves the video.
  const vidSeekEl = $("vid-seek");
  let vidScrubCommitted = true;
  const vidSeekPreview = () => {
    if (state.vidCtx?.isLive) {
      try {
        if (vEl.seekable?.length) {
          const start = vEl.seekable.start(0);
          const end = vEl.seekable.end(vEl.seekable.length - 1);
          const target = start + (Number(vidSeekEl.value) / 1000) * (end - start);
          $("vid-time").textContent = `-${Math.max(0, Math.round(end - target))}s behind live`;
          return;
        }
      } catch {}
      return;
    }
    const dur = getVidDur();
    if (dur > 0) $("vid-time").textContent = `${fmtTime((Number(vidSeekEl.value) / 1000) * dur)} / ${fmtTime(dur)}`;
  };
  const vidSeekCommit = () => {
    if (vidScrubCommitted) return;
    vidScrubCommitted = true;
    state.vidDragging = false;
    const dur = getVidDur();
    if (state.vidCtx?.isLive) {
      // Commit over the live seekable (DVR) window instead of ignoring it.
      try {
        if (vEl.seekable?.length) {
          const start = vEl.seekable.start(0);
          const end = vEl.seekable.end(vEl.seekable.length - 1);
          if (end - start > 15) seekVideoTo(start + (Number(vidSeekEl.value) / 1000) * (end - start), "⏪ Timeshift");
        }
      } catch {}
      return;
    }
    if (dur <= 0) return;
    const target = (Number(vidSeekEl.value) / 1000) * dur;
    if (state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac && state.vidCtx.seekSongToVideoSec) {
      state.vidCtx.seekSongToVideoSec(target);
      $("vid-toast").textContent = `Seek song to ${fmtTime(Math.max(0, target))} — video re-syncing…`;
    } else {
      seekVideoTo(target);
    }
  };
  vidSeekEl.addEventListener("pointerdown", () => { state.vidDragging = true; vidScrubCommitted = false; vidSeekPreview(); });
  vidSeekEl.addEventListener("input", () => { state.vidDragging = true; if (vidScrubCommitted) vidScrubCommitted = false; vidSeekPreview(); });
  vidSeekEl.addEventListener("pointerup", vidSeekCommit);
  vidSeekEl.addEventListener("pointercancel", () => { vidScrubCommitted = true; state.vidDragging = false; });
  vidSeekEl.addEventListener("change", vidSeekCommit);
  vidSeekEl.addEventListener("blur", () => { state.vidDragging = false; });

  // Global desktop keyboard shortcuts (Left/Right ±10s, Space Play/Pause, Esc Close Video)
  window.addEventListener("keydown", (e) => {
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    const modalOpen = $("video-modal")?.classList.contains("open");
    if (chPicker.open) {
      if (e.key === "Escape") { e.preventDefault(); closeChannelPicker(); }
      return;
    }
    if (e.key === "Escape" && modalOpen) { closeVideoModal(); return; }
    const musicFlacModal = modalOpen && state.vidCtx?.isMusicVideo && state.vidCtx.musicFlac;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (modalOpen && !musicFlacModal) seekVideoTo((vEl.currentTime || 0) - 10, "⏪ -10s");
      else seekMusicTo(getMusicCurrentSec() - 10);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (modalOpen && !musicFlacModal) seekVideoTo((vEl.currentTime || 0) + 10, "⏩ +10s");
      else seekMusicTo(getMusicCurrentSec() + 10);
    } else if (e.key === " ") {
      e.preventDefault();
      if (modalOpen) $("vid-toggle").click();
      else $("audio-play").click();
    }
  });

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
