import axios from "axios";
import {
  resolveTraktCredentials,
  TRAKT_HAS_BUILTIN_APP,
} from "@/services/traktCredentials";
import {
  buildTraktScrobbleBody,
  resolveTraktImdbId,
  type TraktPlaybackItem,
} from "@/services/traktScrobble";
import { useBhavinSettingsBase } from "@/stores/bhavinSettings";

export type { TraktPlaybackItem };
export { buildTraktScrobbleBody, TRAKT_HAS_BUILTIN_APP };

const TRAKT_API = "https://api.trakt.tv";
// Trakt moved every OAuth route (device code, device token, token refresh)
// to the auth host. API calls (scrobble, stats, history) stay on api.trakt.tv.
const TRAKT_AUTH = "https://auth.trakt.tv";
const TRAKT_API_VERSION = "2";

export interface TraktIds {
  trakt?: number;
  slug?: string;
  imdb?: string;
  tmdb?: number;
  tvdb?: number;
}

export interface TraktMovie {
  title: string;
  year?: number;
  ids: TraktIds;
}

export interface TraktEpisode {
  season: number;
  number: number;
  title?: string;
  ids?: TraktIds;
}

export interface TraktShow {
  title: string;
  year?: number;
  ids: TraktIds;
}

export interface TraktHistoryItem {
  id: number;
  watched_at: string;
  action: string;
  type: "movie" | "episode";
  movie?: TraktMovie;
  episode?: TraktEpisode;
  show?: TraktShow;
}

export interface TraktStats {
  movies?: {
    plays?: number;
    watched?: number;
    minutes?: number;
    collected?: number;
    ratings?: number;
  };
  shows?: { watched?: number; collected?: number; ratings?: number };
  episodes?: {
    plays?: number;
    watched?: number;
    minutes?: number;
    collected?: number;
    ratings?: number;
  };
  network?: { friends?: number; followers?: number; following?: number };
}

export interface TraktDeviceCode {
  device_code: string;
  user_code: string;
  verification_url: string;
  expires_in: number;
  interval: number;
}

export interface TraktTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  created_at?: number;
  scope?: string;
  token_type?: string;
}

export interface TraktDashboardResult {
  ok: boolean;
  error?: string;
  stats?: TraktStats | null;
  history?: TraktHistoryItem[];
  username?: string;
}

function traktHeaders(token?: string | null) {
  const { clientId } = resolveTraktCredentials(
    useBhavinSettingsBase.getState(),
  );
  return {
    "Content-Type": "application/json",
    "trakt-api-version": TRAKT_API_VERSION,
    "trakt-api-key": clientId,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function persistTraktTokens(tokens: TraktTokens) {
  const createdSec = tokens.created_at ?? Math.floor(Date.now() / 1000);
  const expiresAt = createdSec * 1000 + (Number(tokens.expires_in) || 0) * 1000;
  useBhavinSettingsBase.getState().setTraktSession({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token ?? "",
    expiresAt,
  });
}

let refreshInFlight: Promise<string | null> | null = null;

export async function ensureTraktAccessToken(): Promise<string | null> {
  const st = useBhavinSettingsBase.getState();
  if (!st.traktAccessToken) return null;
  if (st.traktExpiresAt && Date.now() < st.traktExpiresAt - 5 * 60 * 1000) {
    return st.traktAccessToken;
  }
  const creds = resolveTraktCredentials(st);
  if (!st.traktRefreshToken || !creds.clientId) {
    return st.traktAccessToken;
  }
  // Refresh tokens are single-use: two parallel refreshes would invalidate
  // each other, so share one in-flight refresh.
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const body: Record<string, string> = {
        refresh_token: st.traktRefreshToken,
        client_id: creds.clientId,
        grant_type: "refresh_token",
        redirect_uri: "urn:ietf:wg:oauth:2.0:oob",
      };
      if (creds.clientSecret) body.client_secret = creds.clientSecret;
      const rsp = await axios.post<TraktTokens>(
        `${TRAKT_AUTH}/oauth/token`,
        body,
        { timeout: 12000 },
      );
      if (!rsp.data?.access_token) return null;
      persistTraktTokens(rsp.data);
      return rsp.data.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function traktStartDeviceAuth(): Promise<{
  ok: boolean;
  code?: TraktDeviceCode;
  error?: string;
}> {
  const st = useBhavinSettingsBase.getState();
  const creds = resolveTraktCredentials(st);
  if (!creds.clientId) {
    return {
      ok: false,
      error:
        "Add your Trakt Client ID first (create a free app at trakt.tv/settings/apps). Client Secret is optional.",
    };
  }
  try {
    const rsp = await axios.post<TraktDeviceCode>(
      `${TRAKT_AUTH}/oauth/device/code`,
      { client_id: creds.clientId },
      { headers: traktHeaders(), timeout: 12000 },
    );
    if (!rsp.data?.device_code || !rsp.data?.user_code) {
      return { ok: false, error: "Trakt did not return a sign-in code." };
    }
    return { ok: true, code: rsp.data };
  } catch {
    return {
      ok: false,
      error: "Could not reach Trakt. Check your connection.",
    };
  }
}

export type TraktDevicePollStatus =
  | "ok"
  | "pending"
  | "slow_down"
  | "expired"
  | "denied"
  | "error";

export async function traktPollDeviceToken(
  deviceCode: string,
): Promise<{ status: TraktDevicePollStatus; message?: string }> {
  const st = useBhavinSettingsBase.getState();
  const creds = resolveTraktCredentials(st);
  if (!creds.clientId) {
    return { status: "error", message: "Trakt Client ID is missing." };
  }
  try {
    const body: Record<string, string> = {
      code: deviceCode,
      client_id: creds.clientId,
    };
    if (creds.clientSecret) body.client_secret = creds.clientSecret;
    const rsp = await axios.post<TraktTokens>(
      `${TRAKT_AUTH}/oauth/device/token`,
      body,
      { timeout: 12000 },
    );
    if (!rsp.data?.access_token) {
      return { status: "error", message: "Trakt returned no token." };
    }
    persistTraktTokens(rsp.data);
    return { status: "ok" };
  } catch (error) {
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined;
    if (status === 400) return { status: "pending" };
    if (status === 429) return { status: "slow_down" };
    if (status === 409) {
      return { status: "error", message: "This Trakt code was already used." };
    }
    if (status === 410) {
      return { status: "expired", message: "The Trakt code expired." };
    }
    if (status === 418) {
      return { status: "denied", message: "Trakt sign-in was denied." };
    }
    if (status === 404) {
      return { status: "error", message: "Invalid Trakt code." };
    }
    return { status: "error", message: "Could not reach Trakt." };
  }
}

export async function traktFetchProfile(): Promise<string | null> {
  const token = await ensureTraktAccessToken();
  if (!token) return null;
  try {
    const rsp = await axios.get<{ user?: { username?: string } }>(
      `${TRAKT_API}/users/settings`,
      { headers: traktHeaders(token), timeout: 12000 },
    );
    const username = rsp.data?.user?.username?.trim() ?? "";
    if (username) {
      useBhavinSettingsBase.getState().setTraktUsername(username);
    }
    return username || null;
  } catch {
    return null;
  }
}

let lastScrobble: {
  key: string;
  atMs: number;
  posMs: number;
  action: string;
} | null = null;

export function resetTraktScrobbleThrottle(): void {
  lastScrobble = null;
}

export async function traktScrobbleProgress(
  item: TraktPlaybackItem,
  positionMs: number,
  durationMs: number,
  opts?: { forceStop?: boolean },
): Promise<boolean> {
  const st = useBhavinSettingsBase.getState();
  if (!st.traktAccessToken) return false;
  if (
    !Number.isFinite(positionMs) ||
    !Number.isFinite(durationMs) ||
    durationMs <= 0 ||
    positionMs <= 1000
  ) {
    return false;
  }
  if (!resolveTraktImdbId(item)) return false;
  const pct = Math.max(0.1, Math.min(100, (positionMs / durationMs) * 100));
  const action = opts?.forceStop || pct >= 80 ? "stop" : "pause";
  const key = `${item.imdbId ?? item.fallbackId}:${item.type}:${item.season ?? ""}:${item.episode ?? ""}`;
  const now = Date.now();
  if (
    !opts?.forceStop &&
    lastScrobble &&
    lastScrobble.key === key &&
    lastScrobble.action === action &&
    now - lastScrobble.atMs < 12000 &&
    Math.abs(positionMs - lastScrobble.posMs) < 12000
  ) {
    return false;
  }
  const body = buildTraktScrobbleBody(item, pct);
  if (!body) return false;
  const token = await ensureTraktAccessToken();
  if (!token) return false;
  try {
    await axios.post(`${TRAKT_API}/scrobble/${action}`, body, {
      headers: traktHeaders(token),
      timeout: 10000,
    });
    lastScrobble = { key, atMs: now, posMs: positionMs, action };
    return true;
  } catch {
    return false;
  }
}

export function traktScrobbleStop(
  item: TraktPlaybackItem,
  positionMs: number,
  durationMs: number,
): Promise<boolean> {
  return traktScrobbleProgress(item, positionMs, durationMs, {
    forceStop: true,
  });
}

export async function traktSyncDashboard(): Promise<TraktDashboardResult> {
  const st = useBhavinSettingsBase.getState();
  if (!st.traktAccessToken) {
    return {
      ok: false,
      error: "Connect Trakt first in Servers & Settings → Trakt.",
    };
  }
  const token = await ensureTraktAccessToken();
  if (!token) {
    return {
      ok: false,
      error: "Trakt sign-in expired. Disconnect and connect again.",
    };
  }
  const headers = traktHeaders(token);
  try {
    const [statsRsp, histRsp] = await Promise.all([
      axios.get<TraktStats>(`${TRAKT_API}/users/me/stats`, {
        headers,
        timeout: 15000,
      }),
      axios.get<TraktHistoryItem[]>(`${TRAKT_API}/users/me/history`, {
        headers,
        params: { limit: 30 },
        timeout: 15000,
      }),
    ]);
    const username =
      (await traktFetchProfile()) ?? st.traktUsername ?? undefined;
    useBhavinSettingsBase.getState().setTraktLastSyncAt(Date.now());
    return {
      ok: true,
      stats: statsRsp.data ?? null,
      history: Array.isArray(histRsp.data) ? histRsp.data : [],
      ...(username ? { username } : {}),
    };
  } catch (error) {
    const status = axios.isAxiosError(error)
      ? error.response?.status
      : undefined;
    if (status === 401) {
      return {
        ok: false,
        error: "Trakt sign-in expired. Disconnect and connect again.",
      };
    }
    return {
      ok: false,
      error: status
        ? `Trakt request failed (${status}).`
        : "Could not reach Trakt.",
    };
  }
}

export function traktIsConnected(): boolean {
  return Boolean(useBhavinSettingsBase.getState().traktAccessToken);
}
