import axios from "axios";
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
  viaMediaFlow?: boolean;
  source: string;
  headers: Record<string, string>;
  filename: string;
}

/**
 * Routes plain http:// (or all) IPTV streams through VPS 1's live PrivadoVPN tunnel
 * (/subsonic/bhavin/vpn-stream) while leaving local LAN / *.bhavin.lat untouched.
 */
export function wrapBhavinVpnStreamUrl(
  rawUrl: string,
  vpnMode: "off" | "http_only" | "all_streams" | "mediaflow_proxy",
  allowLan: boolean,
  username?: string | null,
  password?: string | null,
): string {
  if (!rawUrl || vpnMode === "off" || vpnMode === "mediaflow_proxy") {
    return rawUrl;
  }
  const lower = rawUrl.toLowerCase();
  const isHttp = lower.startsWith("http://");
  const isHttps = lower.startsWith("https://");
  if (!isHttp && !isHttps) return rawUrl;
  if (vpnMode === "http_only" && !isHttp) return rawUrl;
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
  if (!username || !password) return rawUrl;
  const qs = new URLSearchParams({
    url: rawUrl,
    u: username,
    p: password,
    v: "1.16.1",
    c: "bhavin",
    f: "json",
  });
  return `${BHAVIN_MA_SUBSONIC_URL}/bhavin/vpn-stream?${qs.toString()}`;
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
    params: { tvgId, tvg_id: tvgId, name },
  });
  return rsp.data?.programs ?? rsp.data?.programmes ?? [];
}

export async function parseCustomIptvM3u(
  url: string,
): Promise<BhavinIptvChannel[]> {
  const headers = await authHeaders();
  if (!headers) return [];
  const rsp = await axios.post<{ ok: boolean; channels: BhavinIptvChannel[] }>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/iptv/parse-m3u`,
    { url },
    { headers, timeout: 20000 },
  );
  return rsp.data?.channels ?? [];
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
        params: { tmdbId: params.tmdbId || undefined, name: params.name || undefined },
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
