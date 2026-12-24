export type WatchlistSortMode = "recent" | "az" | "rating" | "year";
export type WatchlistTypeFilter = "all" | "movie" | "series";
export type ContinueSortMode = "recent" | "progress";
export type ChannelSortMode = "default" | "az" | "fav" | "num";
export type QueueSortMode = "title" | "artist" | "duration";
export type CinemaSearchSort = "rating" | "year" | "name";

export interface WatchlistItemLike {
  id: string;
  type: "movie" | "series";
  name: string;
  year?: string;
  imdbRating?: string;
}

export interface ContinueItemLike {
  id: string;
  positionMs: number;
  durationMs: number;
  updatedAt: number;
}

export interface CinemaCardLike {
  name: string;
  year?: string;
  imdbRating?: string;
}

export interface ChannelLike {
  id: string;
  name: string;
  now?: unknown;
  num?: number;
}

export interface DvrLike {
  title: string;
  channel_name?: string;
  status?: string;
}

export interface TraktStatsLike {
  movies?: { watched?: number; minutes?: number };
  episodes?: { watched?: number; minutes?: number };
  shows?: { watched?: number };
}

export function parseRatingValue(rating?: string): number {
  if (!rating) return 0;
  const parsed = Number.parseFloat(String(rating).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function sortWatchlistItems<T extends WatchlistItemLike>(
  items: T[],
  mode: WatchlistSortMode,
): T[] {
  const copy = [...items];
  if (mode === "az") {
    return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (mode === "rating") {
    return copy.sort(
      (a, b) =>
        parseRatingValue(b.imdbRating) - parseRatingValue(a.imdbRating) ||
        a.name.localeCompare(b.name),
    );
  }
  if (mode === "year") {
    return copy.sort(
      (a, b) =>
        (Number.parseInt(b.year || "0", 10) || 0) -
          (Number.parseInt(a.year || "0", 10) || 0) ||
        a.name.localeCompare(b.name),
    );
  }
  return copy;
}

export function filterWatchlistItems<T extends WatchlistItemLike>(
  items: T[],
  filter: WatchlistTypeFilter,
): T[] {
  if (filter === "all") return [...items];
  return items.filter((item) => item.type === filter);
}

export function summarizeWatchlist(items: WatchlistItemLike[]): {
  movies: number;
  series: number;
  text: string;
} {
  let movies = 0;
  let series = 0;
  for (const item of items) {
    if (item.type === "series") series += 1;
    else movies += 1;
  }
  return { movies, series, text: `${movies} movies · ${series} series` };
}

export function continueProgressPct(item: {
  positionMs: number;
  durationMs: number;
}): number {
  if (!(item.durationMs > 0)) return 0;
  const pct = Math.round((item.positionMs / item.durationMs) * 100);
  return Math.max(0, Math.min(100, pct));
}

export function sortContinueItems<T extends ContinueItemLike>(
  items: T[],
  mode: ContinueSortMode,
): T[] {
  const copy = [...items];
  if (mode === "progress") {
    return copy.sort(
      (a, b) =>
        continueProgressPct(b) - continueProgressPct(a) ||
        b.updatedAt - a.updatedAt,
    );
  }
  return copy.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function finishedContinueIds(
  items: (ContinueItemLike & { id: string })[],
  thresholdPct = 95,
): string[] {
  return items
    .filter(
      (item) =>
        item.durationMs > 0 && continueProgressPct(item) >= thresholdPct,
    )
    .map((item) => item.id);
}

export function sortCinemaCards<T extends CinemaCardLike>(
  cards: T[],
  sort: CinemaSearchSort,
): T[] {
  const copy = [...cards];
  if (sort === "rating") {
    return copy.sort(
      (a, b) =>
        parseRatingValue(b.imdbRating) - parseRatingValue(a.imdbRating) ||
        a.name.localeCompare(b.name),
    );
  }
  if (sort === "year") {
    return copy.sort(
      (a, b) =>
        (Number.parseInt(b.year || "0", 10) || 0) -
          (Number.parseInt(a.year || "0", 10) || 0) ||
        a.name.localeCompare(b.name),
    );
  }
  return copy.sort((a, b) => a.name.localeCompare(b.name));
}

export function prepareCinemaSearch<T extends CinemaCardLike>(
  results: { movies: T[]; series: T[] },
  type: WatchlistTypeFilter,
  sort: CinemaSearchSort,
): { movies: T[]; series: T[] } {
  return {
    movies:
      type === "series" ? [] : sortCinemaCards(results.movies ?? [], sort),
    series: type === "movie" ? [] : sortCinemaCards(results.series ?? [], sort),
  };
}

export function sortChannelList<T extends ChannelLike>(
  channels: T[],
  mode: ChannelSortMode,
  favoriteIds: string[],
): T[] {
  if (mode === "default") return [...channels];
  if (mode === "az") {
    return [...channels].sort((a, b) => a.name.localeCompare(b.name));
  }
  if (mode === "num") {
    return [...channels].sort((a, b) => {
      const an = Number.isFinite(a.num)
        ? (a.num as number)
        : Number.MAX_SAFE_INTEGER;
      const bn = Number.isFinite(b.num)
        ? (b.num as number)
        : Number.MAX_SAFE_INTEGER;
      return an - bn;
    });
  }
  const fav = new Set(favoriteIds);
  const byId = new Map(channels.map((c) => [c.id, c]));
  const favorites = favoriteIds
    .map((id) => byId.get(id))
    .filter((c): c is T => Boolean(c));
  const rest = channels.filter((c) => !fav.has(c.id));
  return [...favorites, ...rest];
}

export function filterChannelsOnNow<T extends ChannelLike>(channels: T[]): T[] {
  return channels.filter((channel) => Boolean(channel.now));
}

export function sortUpcomingTracks<
  T extends { title?: string; artist?: string; duration?: number },
>(tracks: T[], mode: QueueSortMode): T[] {
  const copy = [...tracks];
  if (mode === "title") {
    return copy.sort((a, b) => (a.title ?? "").localeCompare(b.title ?? ""));
  }
  if (mode === "artist") {
    return copy.sort(
      (a, b) =>
        (a.artist ?? "").localeCompare(b.artist ?? "") ||
        (a.title ?? "").localeCompare(b.title ?? ""),
    );
  }
  return copy.sort((a, b) => (a.duration ?? 0) - (b.duration ?? 0));
}

export function reverseTracks<T>(tracks: T[]): T[] {
  return [...tracks].reverse();
}

export function formatWatchlistCsv(items: WatchlistItemLike[]): string {
  const csvCell = (value: string) =>
    /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  const rows = items.map((item) =>
    [
      csvCell(item.name ?? ""),
      csvCell(item.year ?? ""),
      item.type,
      csvCell(item.imdbRating ?? ""),
    ].join(","),
  );
  return ["title,year,type,imdbRating", ...rows].join("\n");
}

export function formatWatchlistNames(items: WatchlistItemLike[]): string {
  return items.map((item) => item.name).join("\n");
}

export function dedupeTracks<T extends { id: string }>(tracks: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const track of tracks) {
    if (!track?.id || seen.has(track.id)) continue;
    seen.add(track.id);
    out.push(track);
  }
  return out;
}

export function countDuplicates<T extends { id: string }>(tracks: T[]): number {
  return tracks.length - dedupeTracks(tracks).length;
}

export function formatLrcTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const centis = Math.floor((safe % 1000) / 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(minutes)}:${pad(seconds)}.${pad(centis)}`;
}

export function formatLrcText(
  lines: { value: string; start?: number | null }[],
): string {
  return lines
    .map((line) => {
      const text = (line.value ?? "").trim();
      if (!text) return "";
      if (typeof line.start === "number" && Number.isFinite(line.start)) {
        return `[${formatLrcTimestamp(line.start)}] ${text}`;
      }
      return text;
    })
    .filter(Boolean)
    .join("\n");
}

export function formatTraktStatsSummary(stats: TraktStatsLike | null): string {
  const movies = stats?.movies ?? {};
  const episodes = stats?.episodes ?? {};
  const shows = stats?.shows ?? {};
  return [
    "Bhavin Trakt stats",
    `Movies watched: ${movies.watched ?? 0} (${Math.round((movies.minutes ?? 0) / 60)} h)`,
    `Episodes watched: ${episodes.watched ?? 0} (${Math.round((episodes.minutes ?? 0) / 60)} h)`,
    `Shows watched: ${shows.watched ?? 0}`,
  ].join("\n");
}

export function filterDvrItems<T extends DvrLike>(
  items: T[],
  query: string,
): T[] {
  const q = (query ?? "").trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) =>
    `${item.title ?? ""} ${item.channel_name ?? ""}`.toLowerCase().includes(q),
  );
}

export function sortDvrItems<T extends DvrLike>(
  items: T[],
  mode: "newest" | "name",
): T[] {
  if (mode !== "name") return [...items];
  return [...items].sort((a, b) =>
    (a.title ?? "").localeCompare(b.title ?? ""),
  );
}

export function formatDvrLibraryText(items: DvrLike[]): string {
  return items
    .map((item) => {
      const channel = item.channel_name ? ` — ${item.channel_name}` : "";
      const status = item.status ? ` [${item.status}]` : "";
      return `${item.title}${channel}${status}`;
    })
    .join("\n");
}

export function formatChannelLines(
  channels: { name: string; group?: string }[],
): string {
  return channels
    .map((channel) =>
      channel.group ? `${channel.name} (${channel.group})` : channel.name,
    )
    .join("\n");
}

export interface DiagnosticsSummaryInput {
  profiles: number;
  activeProfileName: string;
  kidsActive: boolean;
  adultLock: boolean;
  parentalPinSet: boolean;
  stalkerConfigured: boolean;
  simklConnected: boolean;
  mdblistSet: boolean;
  haOn: boolean;
  lyricsOffsetMs: number;
  channelEdits: number;
  watchlistCount: number;
  continueCount: number;
  recentSearches: number;
  recentlyViewed: number;
}

export function formatBhavinDiagnostics(d: DiagnosticsSummaryInput): string {
  return [
    "Bhavin diagnostics",
    `Profiles: ${d.profiles} · active: ${d.activeProfileName}${d.kidsActive ? " (Kids)" : ""}`,
    `Adult lock: ${d.adultLock ? "on" : "off"} · Parental PIN: ${d.parentalPinSet ? "set" : "not set"}`,
    `Stalker portal: ${d.stalkerConfigured ? "configured" : "not set"}`,
    `Simkl: ${d.simklConnected ? "connected" : "not connected"}`,
    `MDBList key: ${d.mdblistSet ? "set" : "not set"}`,
    `Home Assistant webhook: ${d.haOn ? "on" : "off"}`,
    `Lyrics offset: ${d.lyricsOffsetMs} ms`,
    `Channel edits: ${d.channelEdits}`,
    `Watchlist: ${d.watchlistCount} · Continue watching: ${d.continueCount}`,
    `Recent cinema searches: ${d.recentSearches} · Recently viewed: ${d.recentlyViewed}`,
  ].join("\n");
}
