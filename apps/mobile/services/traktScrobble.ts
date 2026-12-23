export interface TraktPlaybackItem {
  imdbId?: string;
  fallbackId?: string;
  type: "movie" | "series";
  season?: number;
  episode?: number;
}

export function resolveTraktImdbId(item: TraktPlaybackItem): string | null {
  const imdb = (item.imdbId ?? "").trim();
  if (/^tt\d+$/i.test(imdb)) return imdb.toLowerCase();
  const fallback = (item.fallbackId ?? "").trim();
  if (/^tt\d+$/i.test(fallback)) return fallback.toLowerCase();
  return null;
}

/** Pure body builder for Trakt /scrobble/*, exported for tests. */
export function buildTraktScrobbleBody(
  item: TraktPlaybackItem,
  progressPct: number,
): Record<string, unknown> | null {
  const imdb = resolveTraktImdbId(item);
  if (!imdb) return null;
  const progress = Math.max(
    0,
    Math.min(100, Math.round(progressPct * 10) / 10),
  );
  if (item.type === "movie") {
    return { movie: { ids: { imdb } }, progress };
  }
  if (
    item.season == null ||
    item.episode == null ||
    item.season <= 0 ||
    item.episode <= 0
  ) {
    return null;
  }
  return {
    show: { ids: { imdb } },
    episode: { season: item.season, number: item.episode },
    progress,
  };
}
