import axios from "axios";
import { Platform } from "react-native";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import { getBhavinMaSession } from "@/services/bhavinMa";

export interface BhavinIptvStreamSource {
  url: string;
  label: string;
  quality: string;
  isPrimary: boolean;
}

export interface BhavinEpgProgramme {
  title: string;
  start: number;
  stop: number;
  desc?: string;
  progress?: number;
  isLive?: boolean;
}

export interface BhavinIptvChannel {
  id: string;
  num: number;
  name: string;
  group: string;
  logo: string;
  tvgId: string;
  quality: string;
  streams: BhavinIptvStreamSource[];
  backupCount: number;
  /** Ids of duplicate entries merged into this channel (client-side). */
  aliasIds?: string[];
  /** Distinct stream providers (hosts) behind `streams`, set client-side. */
  providerCount?: number;
  /** M3U catch-up attributes when the playlist/server exposes them. */
  catchup?: string;
  catchupDays?: number;
  catchupSource?: string;
  now?: BhavinEpgProgramme | null;
  next?: BhavinEpgProgramme | null;
}

export interface BhavinIptvGroup {
  name: string;
  count: number;
}

export interface BhavinIptvChannelsResponse {
  ok: boolean;
  epgReady: boolean;
  total: number;
  groups: BhavinIptvGroup[];
  channels: BhavinIptvChannel[];
}

export interface BhavinCinemaCard {
  id: string;
  imdbId: string;
  type: "movie" | "series";
  name: string;
  poster: string;
  background: string;
  year: string;
  imdbRating: string;
  genres: string[];
  description: string;
}

export interface BhavinCinemaRow {
  id: string;
  title: string;
  type: "movie" | "series";
  items: BhavinCinemaCard[];
}

export interface BhavinCinemaEpisode {
  id: string;
  season: number;
  episode: number;
  title: string;
  overview: string;
  thumbnail: string;
  released: string;
}

export interface BhavinCinemaCastMember {
  name: string;
  character?: string;
  photo?: string;
  tmdbId?: string;
}

export interface BhavinCinemaTrailer {
  ytId: string;
  name: string;
  type: string;
}

export interface BhavinCinemaRatings {
  imdb?: string;
  tmdb?: string;
  tmdbVotes?: number;
  erdbPoster?: boolean;
}

export interface BhavinCinemaMeta extends BhavinCinemaCard {
  logo: string;
  runtime: string;
  certification?: string;
  tagline?: string;
  studios?: string[];
  ratings?: BhavinCinemaRatings;
  cast: (BhavinCinemaCastMember | string)[];
  directors?: BhavinCinemaCastMember[];
  director: string[];
  writers?: string[];
  trailers?: BhavinCinemaTrailer[];
  similar?: BhavinCinemaCard[];
  videos: BhavinCinemaEpisode[];
}

export interface BhavinCinemaPersonCredit {
  id: string;
  imdbId: string;
  type: "movie" | "series";
  name: string;
  character: string;
  year: string;
  poster: string;
  imdbRating: string;
}

export interface BhavinCinemaPerson {
  id: string;
  name: string;
  biography: string;
  birthday: string;
  placeOfBirth: string;
  knownFor: string;
  photo: string;
  credits: BhavinCinemaPersonCredit[];
}

export interface BhavinCinemaStream {
  url: string;
  name: string;
  description: string;
  resolution: string;
  resRank: number;
  hdr: string[];
  audio: string[];
  languages?: string[];
  size: string;
  cached: boolean;
  isUsenet?: boolean;
  viaMediaFlow?: boolean;
  source: string;
  headers: Record<string, string>;
  filename: string;
}

export interface BhavinDvrRecording {
  id: string;
  title: string;
  channel_id: string;
  channel_name: string;
  start_ts: number;
  stop_ts: number;
  padding_min: number;
  status: "scheduled" | "recording" | "completed" | "failed" | string;
  file_path?: string;
  bytes: number;
  series_rule_id?: string;
  error_msg?: string;
  created_at?: number;
  playUrl?: string;
  storage?: string;
  teledrive_msg_id?: number;
}

export interface BhavinEpgGridChannel {
  id: string;
  name: string;
  group: string;
  logo: string;
  tvgId: string;
  streams: BhavinIptvStreamSource[];
  schedule: BhavinEpgProgramme[];
}

export interface BhavinDvrSeriesRule {
  id: string;
  keyword: string;
  channel_id?: string;
  channel_name?: string;
  padding_min: number;
  enabled: number;
  created_at?: number;
}

export interface BhavinDvrListResponse {
  recordings: BhavinDvrRecording[];
  seriesRules: BhavinDvrSeriesRule[];
}

function editDistanceAtMost(a: string, b: string, maxDist: number): boolean {
  if (Math.abs(a.length - b.length) > maxDist) return false;
  if (a === b) return true;
  const n = a.length;
  const m = b.length;
  let prev = new Array<number>(m + 1);
  let curr = new Array<number>(m + 1);
  for (let j = 0; j <= m; j += 1) prev[j] = j;
  for (let i = 1; i <= n; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const v = Math.min(
        (prev[j] ?? 0) + 1,
        (curr[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + cost,
      );
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return false;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return (prev[m] ?? Number.POSITIVE_INFINITY) <= maxDist;
}

/**
 * Typo-tolerant search matcher ("minor mistake on search allowed") for Live TV,
 * EPG, Cinema, Podcasts & Settings. Allows missing spaces and 1-2 character typos.
 */
export function fuzzyMatch(haystack: string, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const h = haystack.toLowerCase();
  if (h.includes(q)) return true;
  const qCompact = q.replace(/[^a-z0-9]+/g, "");
  const hCompact = h.replace(/[^a-z0-9]+/g, "");
  if (qCompact.length >= 3 && hCompact.includes(qCompact)) return true;

  const qTokens = q
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (!qTokens.length) return false;
  const hWords = h
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  return qTokens.every((tok) => {
    if (h.includes(tok)) return true;
    const maxErr = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;
    if (maxErr === 0) return false;
    return hWords.some((w) => {
      if (
        w.startsWith(tok.slice(0, 3)) &&
        editDistanceAtMost(tok, w.slice(0, tok.length + maxErr), maxErr)
      ) {
        return true;
      }
      return editDistanceAtMost(tok, w, maxErr);
    });
  });
}

/**
 * Routes IPTV / cinema streams through the HTTPS stream relay on ma.bhavin.lat
 * (/subsonic/bhavin/vpn-stream) so plain http:// links are encrypted, while
 * leaving local LAN / *.bhavin.lat untouched.
 *
 * Both "http_only" and "all_streams" wrap http:// AND https:// streams: most
 * IPTV panels and cinema hosts serve https now, and a VPN that skipped them
 * looked like it did nothing (the "VPN not working" report). The old
 * "http_only" value is kept for already-persisted settings and behaves as the
 * full tunnel. Only "off" / "mediaflow_proxy" leave the URL direct.
 */
export function wrapBhavinVpnStreamUrl(
  rawUrl: string,
  vpnMode: "off" | "http_only" | "all_streams" | "mediaflow_proxy",
  allowLan: boolean,
  username?: string | null,
  password?: string | null,
  token?: string | null,
): string {
  // iOS plays streams direct: the relay is not offered on iPhone/iPad because
  // AVPlayer cannot play its HLS/TS responses reliably.
  if (Platform.OS === "ios") return rawUrl;
  if (!rawUrl || vpnMode === "off" || vpnMode === "mediaflow_proxy") {
    return rawUrl;
  }
  const lower = rawUrl.toLowerCase();
  const isHttp = lower.startsWith("http://");
  const isHttps = lower.startsWith("https://");
  if (!isHttp && !isHttps) return rawUrl;
  if (lower.includes("/bhavin/vpn-stream")) return rawUrl;
  if (
    allowLan &&
    (lower.includes(".bhavin.lat") ||
      lower.includes("://192.168.") ||
      lower.includes("://10.") ||
      lower.includes("://127.0.0.1") ||
      lower.includes("://localhost"))
  ) {
    return rawUrl;
  }
  if ((!username || !password) && !token) return rawUrl;
  const qs = new URLSearchParams({ url: rawUrl });
  // The bridge accepts u/p (Subsonic style) or the MA session token. Send
  // both when available: token auth is what the server checks first and
  // u/p is kept as the fallback for older bridge builds.
  if (username && password) {
    qs.set("u", username);
    qs.set("p", password);
  }
  if (token) qs.set("token", token);
  qs.set("v", "1.16.1");
  qs.set("c", "bhavin");
  qs.set("f", "json");
  return `${BHAVIN_MA_SUBSONIC_URL}/bhavin/vpn-stream?${qs.toString()}`;
}

/**
 * User-Agent the Android player sends for Live TV (BhavinPlayerModule.kt).
 * IPTV panels commonly whitelist this exact string and reject unknown
 * players, so iOS must present the identical UA for the same channels.
 */
export const BHAVIN_IPTV_USER_AGENT =
  "IPTVSmartersPro/3.1.5.1 (Linux;Android 14) ExoPlayerLib/2.19.1";

/**
 * AVPlayer cannot play raw MPEG-TS, which is what Xtream-style panels serve
 * by default (`/live/user/pass/123.ts` or extensionless `/live/user/pass/123`).
 * The same panels serve HLS for the identical path with a `.m3u8` extension,
 * so derive that variant for iOS. Returns null when no HLS variant applies
 * (already HLS, MP4/VOD file, non-http, etc.).
 */
export function iosHlsVariantUrl(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const lower = rawUrl.toLowerCase();
  if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
    return null;
  }
  const [beforeHash, ...hashParts] = rawUrl.split("#");
  const hash = hashParts.length ? `#${hashParts.join("#")}` : "";
  const qIdx = beforeHash.indexOf("?");
  const path = qIdx >= 0 ? beforeHash.slice(0, qIdx) : beforeHash;
  let query = qIdx >= 0 ? beforeHash.slice(qIdx + 1) : "";
  const pathLower = path.toLowerCase();
  if (pathLower.endsWith(".m3u8")) return null;
  // output=ts / type=ts style panels: ask for HLS output instead.
  if (/(^|&)(output|type)=ts(&|$)/i.test(query)) {
    query = query.replace(/((?:^|&)(?:output|type)=)ts(?=&|$)/i, "$1m3u8");
    return `${path}${query ? `?${query}` : ""}${hash}`;
  }
  if (pathLower.endsWith(".ts")) {
    return `${path.slice(0, -3)}.m3u8${query ? `?${query}` : ""}${hash}`;
  }
  // Extensionless Xtream live path: /live/<user>/<pass>/<streamId>
  if (/\/live\/[^/]+\/[^/]+\/[^/.]+$/i.test(path)) {
    return `${path}.m3u8${query ? `?${query}` : ""}${hash}`;
  }
  return null;
}

/** Short human label for a playback route, shown in the player status banner. */
export function describeStreamRoute(url: string): string {
  const lower = url.toLowerCase();
  const viaVpn = lower.includes("/bhavin/vpn-stream");
  const pathOnly = lower.split("?")[0] ?? lower;
  const kind =
    pathOnly.endsWith(".m3u8") || lower.includes(".m3u8")
      ? "HLS"
      : pathOnly.endsWith(".ts") || (viaVpn && lower.includes(".ts"))
        ? "TS"
        : "Direct";
  return viaVpn ? `${kind} via VPN proxy` : `${kind} direct`;
}

export interface BhavinCinemaSubtitle {
  id: string;
  lang: string;
  url: string;
}

async function authHeaders(extra?: Record<string, string>) {
  const session = await getBhavinMaSession();
  if (!session?.token) return null;
  return {
    Authorization: `Bearer ${session.token}`,
    ...(extra ?? {}),
  };
}

export async function fetchIptvChannels(params?: {
  group?: string;
  q?: string;
  sports?: boolean;
}): Promise<BhavinIptvChannelsResponse | null> {
  const headers = await authHeaders();
  if (!headers) return null;
  const rsp = await axios.get<BhavinIptvChannelsResponse>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/iptv/channels`,
    {
      headers,
      timeout: 15000,
      params: {
        group: params?.group || undefined,
        q: params?.q || undefined,
        sports: params?.sports ? "1" : undefined,
      },
    },
  );
  return rsp.data?.ok ? rsp.data : null;
}

export async function fetchIptvEpg(
  tvgId: string,
  name: string,
  hours = 24,
): Promise<BhavinEpgProgramme[]> {
  const headers = await authHeaders();
  if (!headers) return [];
  const rsp = await axios.get<{
    ok: boolean;
    programs?: BhavinEpgProgramme[];
    programmes?: BhavinEpgProgramme[];
  }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/iptv/epg`, {
    headers,
    timeout: 10000,
    params: { tvgId, tvg_id: tvgId, name, hours },
  });
  return rsp.data?.programs ?? rsp.data?.programmes ?? [];
}

export async function fetchIptvEpgGrid(
  hours = 24,
  q?: string,
): Promise<BhavinEpgGridChannel[]> {
  const headers = await authHeaders();
  if (!headers) return [];
  try {
    const rsp = await axios.get<{
      ok: boolean;
      channels?: BhavinEpgGridChannel[];
    }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/iptv/epg-grid`, {
      headers,
      timeout: 15000,
      params: { hours, q: q || undefined, limit: 160 },
    });
    return rsp.data?.channels ?? [];
  } catch {
    return [];
  }
}

const _m3uCache = new Map<
  string,
  { at: number; channels: BhavinIptvChannel[] }
>();
const M3U_CACHE_TTL_MS = 10 * 60 * 1000;

export async function parseCustomIptvM3u(
  url: string,
): Promise<BhavinIptvChannel[]> {
  const cached = _m3uCache.get(url);
  if (cached && Date.now() - cached.at < M3U_CACHE_TTL_MS) {
    return cached.channels;
  }
  const headers = await authHeaders();
  if (!headers) return [];
  const rsp = await axios.post<{ ok: boolean; channels: BhavinIptvChannel[] }>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/iptv/parse-m3u`,
    { url },
    { headers, timeout: 20000 },
  );
  const channels = rsp.data?.channels ?? [];
  if (channels.length > 0) {
    _m3uCache.set(url, { at: Date.now(), channels });
    if (_m3uCache.size > 8) {
      const first = _m3uCache.keys().next().value;
      if (first) _m3uCache.delete(first);
    }
  }
  return channels;
}

export async function fetchCinemaHome(
  langs?: string[],
): Promise<BhavinCinemaRow[]> {
  const headers = await authHeaders();
  if (!headers) return [];
  const rsp = await axios.get<{ ok: boolean; rows: BhavinCinemaRow[] }>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/home`,
    {
      headers,
      timeout: 22000,
      params: langs?.length ? { langs: langs.join(",") } : undefined,
    },
  );
  return rsp.data?.rows ?? [];
}

export async function hydrateCinemaItems(
  items: { id: string; type?: string }[],
): Promise<Record<string, BhavinCinemaCard>> {
  const headers = await authHeaders();
  if (!headers || !items.length) return {};
  try {
    const rsp = await axios.post<{
      ok: boolean;
      items?: Record<string, BhavinCinemaCard>;
    }>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/hydrate`,
      { items },
      { headers, timeout: 15000 },
    );
    return rsp.data?.items ?? {};
  } catch {
    return {};
  }
}

export async function fetchCinemaPerson(params: {
  tmdbId?: string;
  name?: string;
}): Promise<BhavinCinemaPerson | null> {
  const headers = await authHeaders();
  if (!headers || (!params.tmdbId && !params.name)) return null;
  try {
    const rsp = await axios.get<{ ok: boolean; person?: BhavinCinemaPerson }>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/person`,
      {
        headers,
        timeout: 15000,
        params: {
          tmdbId: params.tmdbId || undefined,
          name: params.name || undefined,
        },
      },
    );
    return rsp.data?.person ?? null;
  } catch {
    return null;
  }
}

export async function searchCinema(query: string): Promise<{
  movies: BhavinCinemaCard[];
  series: BhavinCinemaCard[];
}> {
  const headers = await authHeaders();
  if (!headers || !query.trim()) return { movies: [], series: [] };
  const rsp = await axios.get<{
    ok: boolean;
    movies: BhavinCinemaCard[];
    series: BhavinCinemaCard[];
  }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/search`, {
    headers,
    timeout: 15000,
    params: { q: query.trim() },
  });
  return {
    movies: rsp.data?.movies ?? [],
    series: rsp.data?.series ?? [],
  };
}

export async function fetchCinemaMeta(
  type: "movie" | "series",
  id: string,
): Promise<BhavinCinemaMeta | null> {
  const headers = await authHeaders();
  if (!headers) return null;
  const rsp = await axios.get<{ ok: boolean; meta?: BhavinCinemaMeta }>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/meta`,
    {
      headers,
      timeout: 15000,
      params: { type, id },
    },
  );
  return rsp.data?.meta ?? null;
}

export async function fetchCinemaStreams(
  type: "movie" | "series",
  id: string,
  extraAddons?: string[],
  langs?: string[],
): Promise<BhavinCinemaStream[]> {
  const headers = await authHeaders(
    extraAddons?.length
      ? { "X-Bhavin-Extra-Addons": extraAddons.join(",") }
      : undefined,
  );
  if (!headers) return [];
  const rsp = await axios.get<{ ok: boolean; streams: BhavinCinemaStream[] }>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/streams`,
    {
      headers,
      timeout: 28000,
      params: {
        type,
        id,
        langs: langs?.length ? langs.join(",") : undefined,
      },
    },
  );
  return rsp.data?.streams ?? [];
}

export async function fetchCinemaSubtitles(
  type: "movie" | "series",
  id: string,
): Promise<BhavinCinemaSubtitle[]> {
  const headers = await authHeaders();
  if (!headers) return [];
  const rsp = await axios.get<{
    ok: boolean;
    subtitles: BhavinCinemaSubtitle[];
  }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/cinema/subtitles`, {
    headers,
    timeout: 12000,
    params: { type, id },
  });
  return rsp.data?.subtitles ?? [];
}

// Cloud DVR archives to TeleDrive server-side (/Bhavin-DVR); the
// client only talks to ma.bhavin.lat with the signed-in user's own session.
// The *Detailed variants surface *why* a call failed — the plain wrappers
// keep their old shapes for existing callers, but an empty list / false must
// never be mistaken for "no recordings" / "deleted" in the UI.
export interface BhavinDvrDetailedResult {
  ok: boolean;
  error?: string;
}

function describeDvrError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401 || status === 403) {
      return "TeleDrive DVR sign-in expired or not allowed for this account — sign in to ma.bhavin.lat again.";
    }
    if (status === 404 || status === 501) {
      return "TeleDrive DVR isn't available on ma.bhavin.lat yet (server endpoint not deployed).";
    }
    if (status === 429)
      return "TeleDrive DVR is rate-limiting — retry in a moment.";
    if (status && status >= 500) {
      return `TeleDrive DVR server error (${status}) — retry in a moment.`;
    }
    if (!status) {
      return "Couldn't reach TeleDrive DVR on ma.bhavin.lat — check your connection and retry.";
    }
    return `TeleDrive DVR request failed (${status}).`;
  }
  return "TeleDrive DVR request failed — retry in a moment.";
}

const DVR_NOT_SIGNED_IN =
  "Sign in to ma.bhavin.lat first — TeleDrive DVR uses your own account.";

// One retry for idempotent calls (list/stop/delete) on transient failures.
// Schedule is never retried: a lost response could otherwise double-record.
async function dvrWithRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined;
    if (status && status < 500 && status !== 429) throw error;
    await new Promise((resolve) => setTimeout(resolve, 800));
    return run();
  }
}

export async function fetchBhavinDvrListDetailed(): Promise<
  BhavinDvrListResponse & BhavinDvrDetailedResult
> {
  const headers = await authHeaders();
  if (!headers) {
    return {
      recordings: [],
      seriesRules: [],
      ok: false,
      error: DVR_NOT_SIGNED_IN,
    };
  }
  try {
    const rsp = await dvrWithRetry(() =>
      axios.get<{
        ok: boolean;
        recordings?: BhavinDvrRecording[];
        seriesRules?: BhavinDvrSeriesRule[];
      }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/dvr/list`, {
        headers,
        timeout: 12000,
      }),
    );
    return {
      recordings: rsp.data?.recordings ?? [],
      seriesRules: rsp.data?.seriesRules ?? [],
      ok: rsp.data?.ok !== false,
      error: rsp.data?.ok === false ? describeDvrError(null) : undefined,
    };
  } catch (error) {
    return {
      recordings: [],
      seriesRules: [],
      ok: false,
      error: describeDvrError(error),
    };
  }
}

export async function fetchBhavinDvrList(): Promise<BhavinDvrListResponse> {
  const { recordings, seriesRules } = await fetchBhavinDvrListDetailed();
  return { recordings, seriesRules };
}

export async function scheduleBhavinDvr(params: {
  title: string;
  channelId: string;
  channelName: string;
  startTs?: number;
  stopTs?: number;
  durationMin?: number;
  paddingMin?: number;
  series?: boolean;
  streams?: { url: string }[];
}): Promise<{ ok: boolean; id?: string; status?: string; error?: string }> {
  const headers = await authHeaders();
  if (!headers) return { ok: false, error: DVR_NOT_SIGNED_IN };
  try {
    const rsp = await axios.post<{
      ok: boolean;
      id?: string;
      status?: string;
    }>(`${BHAVIN_MA_SUBSONIC_URL}/bhavin/dvr/schedule`, params, {
      headers,
      timeout: 12000,
    });
    const ok = Boolean(rsp.data?.ok);
    return {
      ok,
      id: rsp.data?.id,
      status: rsp.data?.status,
      error: ok ? undefined : describeDvrError(null),
    };
  } catch (error) {
    return { ok: false, error: describeDvrError(error) };
  }
}

export async function stopBhavinDvrDetailed(
  id: string,
): Promise<BhavinDvrDetailedResult> {
  const headers = await authHeaders();
  if (!headers) return { ok: false, error: DVR_NOT_SIGNED_IN };
  try {
    const rsp = await dvrWithRetry(() =>
      axios.post<{ ok: boolean }>(
        `${BHAVIN_MA_SUBSONIC_URL}/bhavin/dvr/stop`,
        { id },
        { headers, timeout: 10000 },
      ),
    );
    const ok = Boolean(rsp.data?.ok);
    return { ok, error: ok ? undefined : describeDvrError(null) };
  } catch (error) {
    return { ok: false, error: describeDvrError(error) };
  }
}

export async function stopBhavinDvr(id: string): Promise<boolean> {
  return (await stopBhavinDvrDetailed(id)).ok;
}

export async function deleteBhavinDvrDetailed(
  id: string,
): Promise<BhavinDvrDetailedResult> {
  const headers = await authHeaders();
  if (!headers) return { ok: false, error: DVR_NOT_SIGNED_IN };
  try {
    const rsp = await dvrWithRetry(() =>
      axios.delete<{ ok: boolean }>(
        `${BHAVIN_MA_SUBSONIC_URL}/bhavin/dvr/${encodeURIComponent(id)}`,
        { headers, timeout: 10000 },
      ),
    );
    const ok = Boolean(rsp.data?.ok);
    return { ok, error: ok ? undefined : describeDvrError(null) };
  } catch (error) {
    return { ok: false, error: describeDvrError(error) };
  }
}

export async function deleteBhavinDvr(id: string): Promise<boolean> {
  return (await deleteBhavinDvrDetailed(id)).ok;
}
