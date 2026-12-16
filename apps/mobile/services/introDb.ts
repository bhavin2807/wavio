import axios from "axios";

export interface IntroDbWindow {
  startMs: number;
  endMs: number;
  confidence?: number;
}

export interface IntroDbSegments {
  intro: IntroDbWindow | null;
  recap: IntroDbWindow | null;
  outro: IntroDbWindow | null;
  postCredits: IntroDbWindow | null;
}

const segmentCache = new Map<string, IntroDbSegments>();

function parseWindow(raw: unknown): IntroDbWindow | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const startMs =
    typeof obj.start_ms === "number"
      ? obj.start_ms
      : typeof obj.start_sec === "number"
        ? Math.round(obj.start_sec * 1000)
        : null;
  const endMs =
    typeof obj.end_ms === "number"
      ? obj.end_ms
      : typeof obj.end_sec === "number"
        ? Math.round(obj.end_sec * 1000)
        : null;
  if (startMs == null || endMs == null || endMs <= startMs) return null;
  return {
    startMs,
    endMs,
    confidence: typeof obj.confidence === "number" ? obj.confidence : undefined,
  };
}

/**
 * Fetches Intro / Recap / Outro skip timestamps from IntroDB (https://api.introdb.app).
 * Cached in memory per IMDb ID + season + episode.
 */
export async function fetchIntroDbSegments(params: {
  imdbId?: string;
  season?: number;
  episode?: number;
}): Promise<IntroDbSegments | null> {
  const cleanId = (params.imdbId ?? "").trim();
  if (!cleanId.startsWith("tt")) return null;
  const key = `${cleanId}|${params.season ?? 0}|${params.episode ?? 0}`;
  const cached = segmentCache.get(key);
  if (cached) return cached;

  try {
    const query: Record<string, string | number> = { imdb_id: cleanId };
    if (params.season != null && params.episode != null) {
      query.season = params.season;
      query.episode = params.episode;
    }
    const { data } = await axios.get("https://api.introdb.app/segments", {
      params: query,
      timeout: 5000,
    });
    const parsed: IntroDbSegments = {
      intro: parseWindow(data?.intro),
      recap: parseWindow(data?.recap),
      outro: parseWindow(data?.outro),
      postCredits: parseWindow(data?.post_credits),
    };
    segmentCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}
