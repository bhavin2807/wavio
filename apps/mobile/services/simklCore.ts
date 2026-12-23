import axios from "axios";

export const SIMKL_API = "https://api.simkl.com";
export const SIMKL_APP_NAME = "bhavin";
export const SIMKL_APP_VERSION = "6.5.0";
export const SIMKL_BUILTIN_CLIENT_ID = (
  process.env.EXPO_PUBLIC_SIMKL_CLIENT_ID ?? ""
).trim();
export const SIMKL_HAS_BUILTIN_APP = SIMKL_BUILTIN_CLIENT_ID.length > 0;

const APP_HEADERS = {
  "User-Agent": `${SIMKL_APP_NAME}/${SIMKL_APP_VERSION}`,
  "Content-Type": "application/x-www-form-urlencoded",
};

export interface SimklDeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  intervalSec: number;
  expiresInSec: number;
}

export interface SimklPlaybackItem {
  imdbId?: string;
  fallbackId?: string;
  type: "movie" | "series";
  title?: string;
  year?: number;
  season?: number;
  episode?: number;
}

export function resolveSimklClientId(entered: string): string {
  return (entered ?? "").trim() || SIMKL_BUILTIN_CLIENT_ID;
}

export function parseSimklDeviceCode(data: unknown): SimklDeviceCode | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  const deviceCode = typeof d.device_code === "string" ? d.device_code : "";
  const userCode = typeof d.user_code === "string" ? d.user_code : "";
  if (!deviceCode || !userCode) return null;
  const verificationUri =
    typeof d.verification_uri === "string"
      ? d.verification_uri
      : "https://simkl.com/pin";
  const verificationUriComplete =
    typeof d.verification_uri_complete === "string"
      ? d.verification_uri_complete
      : verificationUri;
  const intervalSec =
    typeof d.interval === "number" && d.interval >= 2 ? d.interval : 5;
  const expiresInSec =
    typeof d.expires_in === "number" && d.expires_in > 0 ? d.expires_in : 900;
  return {
    deviceCode,
    userCode,
    verificationUri,
    verificationUriComplete,
    intervalSec,
    expiresInSec,
  };
}

export function parseSimklToken(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const token = (data as Record<string, unknown>).access_token;
  return typeof token === "string" && token.trim() ? token.trim() : null;
}

function resolveImdbId(item: SimklPlaybackItem): string | null {
  const imdb = (item.imdbId ?? "").trim();
  if (/^tt\d+$/i.test(imdb)) return imdb.toLowerCase();
  const fallback = (item.fallbackId ?? "").trim();
  if (/^tt\d+$/i.test(fallback)) return fallback.toLowerCase();
  return null;
}

/** Pure body builder for Simkl /scrobble/*, exported for tests. */
export function buildSimklScrobbleBody(
  item: SimklPlaybackItem,
  progressPct: number,
): Record<string, unknown> | null {
  const progress = Math.max(
    0,
    Math.min(100, Math.round(progressPct * 100) / 100),
  );
  const imdb = resolveImdbId(item);
  const rawTitle = (item.title ?? "").trim();
  const title = rawTitle && !/^tt\d+$/i.test(rawTitle) ? rawTitle : "";
  if (item.type === "movie") {
    const movie: Record<string, unknown> = {};
    if (title) movie.title = title;
    if (item.year && item.year > 1800) movie.year = item.year;
    if (imdb) movie.ids = { imdb };
    if (!movie.title && !movie.ids) return null;
    return { movie, progress };
  }
  if (
    item.season == null ||
    item.episode == null ||
    item.season <= 0 ||
    item.episode <= 0
  ) {
    return null;
  }
  const show: Record<string, unknown> = {};
  if (title) show.title = title;
  if (imdb) show.ids = { imdb };
  if (!show.title && !show.ids) return null;
  return {
    show,
    episode: { season: item.season, number: item.episode },
    progress,
  };
}

export async function simklStartDeviceAuth(
  clientId: string,
): Promise<{ ok: boolean; code?: SimklDeviceCode; error?: string }> {
  const id = resolveSimklClientId(clientId);
  if (!id) return { ok: false, error: "Enter a Simkl Client ID first." };
  try {
    const body = new URLSearchParams({
      client_id: id,
      scope: "media:read media:write",
    });
    const { data } = await axios.post(`${SIMKL_API}/oauth2/device`, body, {
      headers: APP_HEADERS,
      timeout: 10000,
    });
    const code = parseSimklDeviceCode(data);
    if (!code)
      return { ok: false, error: "Simkl did not return a login code." };
    return { ok: true, code };
  } catch {
    return { ok: false, error: "Could not reach Simkl." };
  }
}

export type SimklPollStatus = "ok" | "pending" | "error";

export async function simklPollDeviceToken(
  clientId: string,
  deviceCode: string,
): Promise<{ status: SimklPollStatus; accessToken?: string; error?: string }> {
  const id = resolveSimklClientId(clientId);
  if (!id || !deviceCode) {
    return { status: "error", error: "Missing Simkl login details." };
  }
  try {
    const body = new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      client_id: id,
      device_code: deviceCode,
    });
    const { data } = await axios.post(`${SIMKL_API}/oauth2/token`, body, {
      headers: APP_HEADERS,
      timeout: 10000,
    });
    const token = parseSimklToken(data);
    if (token) return { status: "ok", accessToken: token };
    return { status: "pending" };
  } catch (err) {
    const resp = (
      err as { response?: { status?: number; data?: { error?: string } } }
    )?.response;
    const code = resp?.data?.error ?? "";
    if (code === "authorization_pending" || code === "slow_down") {
      return { status: "pending" };
    }
    if (resp?.status === 200) return { status: "pending" };
    return {
      status: "error",
      error: code ? `Simkl login failed: ${code}.` : "Could not reach Simkl.",
    };
  }
}

export function buildSimklScrobbleHeaders(
  token: string,
): Record<string, string> {
  return {
    "User-Agent": `${SIMKL_APP_NAME}/${SIMKL_APP_VERSION}`,
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export function buildSimklApiUrl(clientId: string, path: string): string {
  const params = new URLSearchParams({
    client_id: clientId,
    "app-name": SIMKL_APP_NAME,
    "app-version": SIMKL_APP_VERSION,
  });
  return `${SIMKL_API}/${path}?${params.toString()}`;
}

export function buildSimklScrobbleUrl(
  clientId: string,
  action: string,
): string {
  return buildSimklApiUrl(clientId, `scrobble/${action}`);
}

export type SimklListStatus =
  | "plantowatch"
  | "watching"
  | "completed"
  | "hold"
  | "dropped";

/** Watchlist status write for POST /sync/add-to-list (per-item to). */
export function buildSimklListBody(
  item: SimklPlaybackItem,
  status: SimklListStatus,
): Record<string, unknown> | null {
  const imdb = resolveImdbId(item);
  if (!imdb) return null;
  if (item.type === "movie" && (status === "watching" || status === "hold")) {
    return null;
  }
  const entry = { to: status, ids: { imdb } };
  return item.type === "movie" ? { movies: [entry] } : { shows: [entry] };
}

/** Mark a movie watched for POST /sync/history. Series are not sent. */
export function buildSimklMovieWatchedBody(
  item: SimklPlaybackItem,
): Record<string, unknown> | null {
  if (item.type !== "movie") return null;
  const imdb = resolveImdbId(item);
  if (!imdb) return null;
  return { movies: [{ ids: { imdb } }] };
}
