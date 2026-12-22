import type {
  BhavinIptvChannel,
  BhavinIptvStreamSource,
} from "@/services/bhavinMediaHub";

// Client-side IPTV provider redundancy: duplicate-channel merging across
// playlists/providers, persisted per-stream health (decayed success/failure),
// health + provider-diversity stream ordering, and a gentle multi-provider
// boost for channel lists. Pure logic only (no React/native imports) so it is
// unit-testable; persistence lives in stores/bhavinSettings (mobile) and
// prefs (desktop mirror in desktop/renderer/app.js).
//
// Privacy: stream URLs can embed provider credentials (Xtream paths), so
// health is keyed by a one-way hash of the URL, never the URL itself.

export interface BhavinStreamHealthEntry {
  /** Decayed success count. */
  ok: number;
  /** Decayed failure count. */
  fail: number;
  lastOkAt: number;
  lastFailAt: number;
  lastAt: number;
}

export type BhavinStreamHealthMap = Record<string, BhavinStreamHealthEntry>;

export const STREAM_HEALTH_MAX_ENTRIES = 800;
const HEALTH_HALF_LIFE_MS = 7 * 24 * 60 * 60 * 1000;
/** A stream counts as currently dead for this long after a failure with no
 * later success. After that it is retried (providers come back). */
export const STREAM_DEAD_WINDOW_MS = 6 * 60 * 60 * 1000;

/** FNV-1a hash of a stream URL: stable health key without storing the URL. */
export function streamHealthKey(url: string): string {
  const raw = (url ?? "").trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}.${h2.toString(36)}`;
}

/**
 * Provider identity for diversity counting/ordering: the stream host.
 * VPN/proxy-wrapped URLs are unwrapped so the same provider reached via two
 * routes still counts once.
 */
export function streamProviderId(url: string): string {
  let raw = (url ?? "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const inner = parsed.searchParams.get("url");
    if (inner && /vpn-stream|mediaflow|proxy/i.test(parsed.pathname)) {
      raw = inner;
    }
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
    if (host) return host;
  } catch {
    // fall through to regex host extraction
  }
  const m = raw.match(/^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]+@)?([^/:?#]+)/i);
  return (m?.[1] ?? "").toLowerCase().replace(/^www\./, "");
}

function decayFactor(fromMs: number, toMs: number): number {
  if (!fromMs || toMs <= fromMs) return 1;
  return 0.5 ** ((toMs - fromMs) / HEALTH_HALF_LIFE_MS);
}

/** Record one playback outcome, decaying old counts and pruning the map. */
export function recordStreamHealth(
  health: BhavinStreamHealthMap,
  url: string,
  ok: boolean,
  nowMs: number = Date.now(),
): BhavinStreamHealthMap {
  if (!url) return health;
  const key = streamHealthKey(url);
  const prev = health[key];
  const decay = prev ? decayFactor(prev.lastAt, nowMs) : 1;
  const entry: BhavinStreamHealthEntry = {
    ok: (prev?.ok ?? 0) * decay + (ok ? 1 : 0),
    fail: (prev?.fail ?? 0) * decay + (ok ? 0 : 1),
    lastOkAt: ok ? nowMs : (prev?.lastOkAt ?? 0),
    lastFailAt: ok ? (prev?.lastFailAt ?? 0) : nowMs,
    lastAt: nowMs,
  };
  const next: BhavinStreamHealthMap = { ...health, [key]: entry };
  const keys = Object.keys(next);
  if (keys.length > STREAM_HEALTH_MAX_ENTRIES) {
    keys
      .sort((a, b) => (next[a]?.lastAt ?? 0) - (next[b]?.lastAt ?? 0))
      .slice(0, keys.length - STREAM_HEALTH_MAX_ENTRIES)
      .forEach((k) => {
        delete next[k];
      });
  }
  return next;
}

/**
 * Health score in roughly [-2, 2]. Unknown streams score 0; a recently
 * working stream scores highest (remembered first), a recently failed one
 * lowest. Scores decay toward 0 as evidence ages.
 */
export function streamHealthScore(
  health: BhavinStreamHealthMap,
  url: string,
  nowMs: number = Date.now(),
): number {
  const entry = health[streamHealthKey(url)];
  if (!entry) return 0;
  const decay = decayFactor(entry.lastAt, nowMs);
  const ok = entry.ok * decay;
  const fail = entry.fail * decay;
  let score = (ok - fail * 1.5) / (ok + fail + 1);
  if (entry.lastOkAt > entry.lastFailAt && entry.lastOkAt > 0) {
    // Working provider remembered first, strongest within a day.
    score += 0.6 * decayFactor(entry.lastOkAt, nowMs) ** (1 / 7);
  } else if (entry.lastFailAt > entry.lastOkAt && entry.lastFailAt > 0) {
    const age = nowMs - entry.lastFailAt;
    if (age < STREAM_DEAD_WINDOW_MS) score -= 1;
    else score -= 0.3 * decayFactor(entry.lastFailAt, nowMs);
  }
  return score;
}

/** True when the stream failed recently with no success since. */
export function isStreamCurrentlyDead(
  health: BhavinStreamHealthMap,
  url: string,
  nowMs: number = Date.now(),
): boolean {
  const entry = health[streamHealthKey(url)];
  if (!entry) return false;
  return (
    entry.lastFailAt > entry.lastOkAt &&
    nowMs - entry.lastFailAt < STREAM_DEAD_WINDOW_MS
  );
}

/**
 * Order streams for playback/failover: best health first (the remembered
 * working provider leads), then a greedy provider-diversity pass so
 * consecutive failover steps prefer a different provider over a second link
 * from the one that just died. Original order breaks ties (server quality
 * ranking is preserved for unknown streams).
 */
/**
 * Auto-Best quality bonus: among equally healthy links, favour the best
 * resolution. Kept small so a remembered failure still outranks it.
 */
export function streamQualityBonus(stream: {
  url: string;
  label?: string;
  quality?: string;
}): number {
  const hay =
    `${stream.url ?? ""} ${stream.label ?? ""} ${stream.quality ?? ""}`.toLowerCase();
  if (/2160|\b4k\b|uhd/.test(hay)) return 0.18;
  if (/1080|fhd/.test(hay)) return 0.12;
  if (/720/.test(hay)) return 0.06;
  if (/\b(480p?|360p?|sd)\b/.test(hay)) return -0.04;
  return 0;
}

export function orderStreamsByHealth<
  T extends { url: string; label?: string; quality?: string },
>(
  streams: T[],
  health: BhavinStreamHealthMap,
  nowMs: number = Date.now(),
): T[] {
  if (streams.length < 2) return [...streams];
  const scored = streams.map((stream, index) => ({
    stream,
    index,
    score:
      streamHealthScore(health, stream.url, nowMs) + streamQualityBonus(stream),
    provider: streamProviderId(stream.url),
  }));
  const remaining = [...scored];
  const out: typeof scored = [];
  let lastProvider = "";
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestValue = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < remaining.length; i += 1) {
      const cand = remaining[i];
      if (!cand) continue;
      // Diversity penalty only after the first pick: the best stream overall
      // always leads, later picks avoid repeating the previous provider.
      const penalty =
        out.length > 0 && cand.provider && cand.provider === lastProvider
          ? 0.45
          : 0;
      // Quality bonus is already folded into cand.score above.
      const value = cand.score - penalty - cand.index * 0.001;
      if (value > bestValue) {
        bestValue = value;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    if (!picked) break;
    out.push(picked);
    lastProvider = picked.provider;
  }
  return out.map((s) => s.stream);
}

/** Distinct providers behind a channel's links (all, working or not). */
export function channelProviderCount(
  channel: Pick<BhavinIptvChannel, "streams">,
): number {
  const providers = new Set<string>();
  for (const s of channel.streams ?? []) {
    const p = streamProviderId(s.url);
    if (p) providers.add(p);
  }
  return providers.size;
}

/**
 * Distinct providers with at least one link that is not currently known
 * dead. Unknown links count as working (no evidence against them).
 */
export function channelWorkingProviderCount(
  channel: Pick<BhavinIptvChannel, "streams">,
  health: BhavinStreamHealthMap,
  nowMs: number = Date.now(),
): number {
  const working = new Set<string>();
  for (const s of channel.streams ?? []) {
    const p = streamProviderId(s.url);
    if (p && !isStreamCurrentlyDead(health, s.url, nowMs)) working.add(p);
  }
  return working.size;
}

// Quality/format tokens that do not make a different channel. Region,
// language and variant words (uk, us, hindi, london, plus, gold, ...) are
// deliberately kept so regional variants never merge.
const QUALITY_TOKENS = new Set([
  "hd",
  "fhd",
  "uhd",
  "sd",
  "4k",
  "8k",
  "720p",
  "1080p",
  "2160p",
  "480p",
  "360p",
  "hevc",
  "h265",
  "h264",
  "x265",
  "x264",
  "50fps",
  "60fps",
  "25fps",
  "30fps",
]);

/**
 * Conservative channel-name normalisation for duplicate detection: case,
 * accents, punctuation, leading channel numbers and quality tags are
 * ignored; everything else (region/language/variant words) is kept.
 */
export function normaliseChannelName(name: string): string {
  const cleaned = (name ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^\s*\d{1,5}\s*[|:\-.)]\s*/, " ")
    .replace(/\[[^\]]*\]|\([^)]*\)/g, (tag) => {
      // Drop bracketed tags only when they are pure quality/format noise;
      // "(UK)" / "[Hindi]" carry identity and stay.
      const inner = tag
        .slice(1, -1)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      return inner.length > 0 && inner.every((t) => QUALITY_TOKENS.has(t))
        ? " "
        : ` ${inner.join(" ")} `;
    })
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return cleaned
    .split(" ")
    .filter((t) => t && !QUALITY_TOKENS.has(t))
    .join(" ");
}

/** EPG id with quality segments removed ("colors.hd.in" -> "colors.in"). */
export function normaliseTvgId(tvgId: string): string {
  return (tvgId ?? "")
    .trim()
    .toLowerCase()
    .split(".")
    .filter((seg) => seg && !QUALITY_TOKENS.has(seg))
    .join(".");
}

function usableTvgId(tvgId: string): string {
  const id = normaliseTvgId(tvgId);
  // Short/numeric ids are reused as placeholders by some playlists and are
  // not a trustworthy identity.
  if (id.length < 3 || /^\d+$/.test(id)) return "";
  return id;
}

/**
 * Whether two channel entries are the same channel from different
 * providers/groups. Merges on equal EPG id, or equal normalised name when
 * EPG ids do not contradict each other (both present and different after
 * quality stripping means distinct regional variants: no merge).
 */
export function isSameChannel(
  a: Pick<BhavinIptvChannel, "name" | "tvgId">,
  b: Pick<BhavinIptvChannel, "name" | "tvgId">,
): boolean {
  const aTvg = usableTvgId(a.tvgId);
  const bTvg = usableTvgId(b.tvgId);
  const aName = normaliseChannelName(a.name);
  const bName = normaliseChannelName(b.name);
  if (aTvg && bTvg) {
    if (aTvg === bTvg) return true;
    return false;
  }
  return aName.length >= 2 && aName === bName;
}

function dedupeStreams(
  streams: BhavinIptvStreamSource[],
): BhavinIptvStreamSource[] {
  const seen = new Set<string>();
  const out: BhavinIptvStreamSource[] = [];
  for (const s of streams) {
    const url = (s.url ?? "").trim();
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(s);
  }
  return out;
}

/**
 * Merge duplicate channels (same channel from several playlists/providers/
 * groups) into one channel carrying every distinct stream link, so a
 * single-provider channel gains backups from its matches. The first entry
 * stays canonical (stable id for favourites/recents); merged ids are kept in
 * `aliasIds`. Streams are health-ordered, `backupCount` is recomputed from
 * the actual distinct links and `providerCount` from distinct hosts.
 */
export function mergeDuplicateChannels(
  channels: BhavinIptvChannel[],
  health: BhavinStreamHealthMap = {},
  nowMs: number = Date.now(),
): BhavinIptvChannel[] {
  const merged: BhavinIptvChannel[] = [];
  const byTvg = new Map<string, BhavinIptvChannel>();
  const byName = new Map<string, BhavinIptvChannel[]>();

  const indexChannel = (ch: BhavinIptvChannel) => {
    const tvg = usableTvgId(ch.tvgId);
    if (tvg && !byTvg.has(tvg)) byTvg.set(tvg, ch);
    const name = normaliseChannelName(ch.name);
    if (name) {
      const list = byName.get(name) ?? [];
      if (!list.includes(ch)) list.push(ch);
      byName.set(name, list);
    }
  };

  for (const raw of channels) {
    if (!raw?.name) continue;
    const tvg = usableTvgId(raw.tvgId);
    let target: BhavinIptvChannel | undefined;
    if (tvg) target = byTvg.get(tvg);
    if (!target) {
      const candidates = byName.get(normaliseChannelName(raw.name)) ?? [];
      target = candidates.find((c) => isSameChannel(c, raw));
    }
    if (!target) {
      const ch: BhavinIptvChannel = {
        ...raw,
        streams: dedupeStreams(raw.streams ?? []),
        aliasIds: raw.aliasIds ? [...raw.aliasIds] : [],
      };
      merged.push(ch);
      indexChannel(ch);
      continue;
    }
    // Fold the duplicate's links and any richer metadata into the canonical.
    target.streams = dedupeStreams([...target.streams, ...(raw.streams ?? [])]);
    if (raw.id && raw.id !== target.id) {
      target.aliasIds = [...new Set([...(target.aliasIds ?? []), raw.id])];
    }
    if (!target.logo && raw.logo) target.logo = raw.logo;
    if (!target.tvgId && raw.tvgId) target.tvgId = raw.tvgId;
    if (!target.now && raw.now) target.now = raw.now;
    if (!target.next && raw.next) target.next = raw.next;
    indexChannel(target);
  }

  for (const ch of merged) {
    ch.streams = orderStreamsByHealth(ch.streams, health, nowMs).map(
      (s, i) => ({ ...s, isPrimary: i === 0 }),
    );
    ch.backupCount = Math.max(0, ch.streams.length - 1);
    ch.providerCount = channelProviderCount(ch);
  }
  return merged;
}

/** True when a saved favourite/recent id refers to this (merged) channel. */
export function channelMatchesId(
  channel: Pick<BhavinIptvChannel, "id" | "aliasIds">,
  id: string,
): boolean {
  return channel.id === id || (channel.aliasIds ?? []).includes(id);
}

/**
 * Gentle multi-provider boost for ordered lists: channels with several
 * working providers float up a few places, single-provider channels keep
 * (roughly) their place and are never hidden. Stable for equal boosts.
 */
export function boostMultiProviderChannels(
  channels: BhavinIptvChannel[],
  health: BhavinStreamHealthMap = {},
  nowMs: number = Date.now(),
  placesPerExtraProvider = 6,
): BhavinIptvChannel[] {
  return channels
    .map((ch, index) => ({
      ch,
      index,
      boost:
        Math.min(
          Math.max(channelWorkingProviderCount(ch, health, nowMs), 1),
          4,
        ) - 1,
    }))
    .sort(
      (a, b) =>
        a.index -
          a.boost * placesPerExtraProvider -
          (b.index - b.boost * placesPerExtraProvider) || a.index - b.index,
    )
    .map((x) => x.ch);
}

/**
 * Search-result ordering: relevance is already a filter, so working-provider
 * count is the tie-break (most redundant first, stable otherwise).
 */
export function sortChannelsByWorkingProviders(
  channels: BhavinIptvChannel[],
  health: BhavinStreamHealthMap = {},
  nowMs: number = Date.now(),
): BhavinIptvChannel[] {
  return channels
    .map((ch, index) => ({
      ch,
      index,
      providers: channelWorkingProviderCount(ch, health, nowMs),
    }))
    .sort((a, b) => b.providers - a.providers || a.index - b.index)
    .map((x) => x.ch);
}
