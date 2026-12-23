import axios from "axios";
import { BHAVIN_MA_ORIGIN } from "@/config/bhavinServers";
import { useAuthBase } from "@/stores/auth";

export interface BhavinYouTubeVideo {
  id: string;
  title: string;
  channel?: string;
  duration?: string | number;
  duration_sec?: number;
  thumbnail?: string;
  auto_offset?: number;
  score?: number;
}

export interface BhavinWikiSummary {
  title?: string;
  description?: string;
  extract?: string;
  url?: string;
  thumbnail?: string;
}

export interface BhavinEnrichResponse {
  clean_title?: string;
  movie?: string;
  videos?: BhavinYouTubeVideo[];
  lyrics?: {
    synced?: string;
    plain?: string;
    source?: string;
  } | null;
  song_info?: BhavinWikiSummary | null;
  movie_info?: BhavinWikiSummary | null;
  artist_info?: {
    name?: string;
    bio?: string;
    extract?: string;
    description?: string;
    thumbnail?: string;
    url?: string;
  } | null;
}

export type BhavinIrScript =
  | "azatom_on"
  | "azatom_off"
  | "azatom_volume_up"
  | "azatom_volume_down"
  | "azatom_mute"
  | "azatom_source"
  | "viewsonic_on"
  | "viewsonic_off";

let cachedToken: {
  username: string;
  token: string;
  isAdmin: boolean;
  expiresAt: number;
} | null = null;

let loginInFlight: {
  username: string;
  promise: Promise<{ token: string; isAdmin: boolean } | null>;
} | null = null;

export function clearBhavinMaToken(): void {
  cachedToken = null;
  loginInFlight = null;
}

export async function getBhavinMaSession(): Promise<{
  token: string;
  isAdmin: boolean;
} | null> {
  const { username, password } = useAuthBase.getState();
  if (!username || !password) return null;

  const userKey = username.toLowerCase();
  if (
    cachedToken &&
    cachedToken.username.toLowerCase() === userKey &&
    cachedToken.expiresAt > Date.now()
  ) {
    return { token: cachedToken.token, isAdmin: cachedToken.isAdmin };
  }
  // One login per user at a time: parallel screen loads (channels, cinema,
  // EPG…) all await the same request instead of each starting their own.
  if (loginInFlight && loginInFlight.username === userKey) {
    return loginInFlight.promise;
  }

  const promise = axios
    .post<{
      token?: string;
      access_token?: string;
      user?: { username?: string; role?: string };
    }>(
      `${BHAVIN_MA_ORIGIN}/auth/login`,
      { credentials: { username, password } },
      { timeout: 10000 },
    )
    .then((rsp) => {
      const token = rsp.data?.token || rsp.data?.access_token;
      if (!token) return null;
      const isAdmin = rsp.data?.user?.role === "admin";
      cachedToken = {
        username,
        token,
        isAdmin,
        expiresAt: Date.now() + 4 * 60 * 60 * 1000,
      };
      return { token, isAdmin };
    })
    .catch(() => null);
  loginInFlight = { username: userKey, promise };
  try {
    return await promise;
  } finally {
    if (loginInFlight?.promise === promise) loginInFlight = null;
  }
}

const _enrichCache = new Map<
  string,
  { at: number; data: BhavinEnrichResponse }
>();
const ENRICH_CACHE_TTL_MS = 30 * 60 * 1000;

export async function fetchBhavinEnrichment(params: {
  title: string;
  artist?: string;
  album?: string;
  duration?: number;
}): Promise<BhavinEnrichResponse> {
  const cacheKey =
    `${params.title}|${params.artist ?? ""}|${params.album ?? ""}|${Math.round(params.duration ?? 0)}`.toLowerCase();
  const cached = _enrichCache.get(cacheKey);
  if (cached && Date.now() - cached.at < ENRICH_CACHE_TTL_MS) {
    return cached.data;
  }
  const session = await getBhavinMaSession();
  const headers: Record<string, string> = {};
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  const artists = (params.artist ?? "")
    .split(/,|&|feat\.|ft\./i)
    .map((s) => s.trim())
    .filter(Boolean)
    .join("|");

  const rsp = await axios.get<BhavinEnrichResponse>(
    `${BHAVIN_MA_ORIGIN}/sp-panel/api/enrich`,
    {
      headers,
      timeout: 15000,
      params: {
        title: params.title,
        artists,
        album: params.album ?? "",
        duration: params.duration ? Math.round(params.duration) : 0,
      },
    },
  );
  const data = rsp.data ?? {};
  if (Object.keys(data).length > 0) {
    _enrichCache.set(cacheKey, { at: Date.now(), data });
    if (_enrichCache.size > 50) {
      const first = _enrichCache.keys().next().value;
      if (first) _enrichCache.delete(first);
    }
  }
  return data;
}

export async function triggerBhavinIr(
  script: BhavinIrScript,
  repeat = 1,
): Promise<{ ok: boolean; error?: string }> {
  const session = await getBhavinMaSession();
  if (!session?.token) {
    return {
      ok: false,
      error: "Sign in with your Music Assistant account first.",
    };
  }
  try {
    await axios.post(
      `${BHAVIN_MA_ORIGIN}/sp-panel/api/ir`,
      { script, repeat },
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 8000,
      },
    );
    return { ok: true };
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 403) {
      return {
        ok: false,
        error: "Admin account required for Home IR controls.",
      };
    }
    return { ok: false, error: "Could not reach Home IR controller." };
  }
}
