import type { Child, Playlist } from "@/services/openSubsonic/types";

/** How many tracks the "Latest Bollywood 50" home row shows. */
export const BHAVIN_BOLLYWOOD50_SIZE = 50;

/**
 * Score a playlist name for the "Latest Bollywood 50" row.
 *
 * 0 = not a Bollywood playlist. Higher wins:
 *  - an explicit "50" / "top 50" name gets the biggest boost, so the server
 *    playlist "Latest Bollywood 50" (built from the weekly Spotify Hot Hits
 *    Hindi Top 50 chart) always beats the big era playlists;
 *  - "latest" / "new" / "fresh" next;
 *  - era/decade playlists (90s, 2000s, Classics…) are pushed down: they are
 *    the fallback only when no current-hits playlist exists.
 */
export function bollywoodPlaylistScore(name: string): number {
  const n = (name ?? "").toLowerCase();
  if (!/bolly/.test(n)) return 0;
  let score = 10;
  if (/\b50\b|top\s*50|fifty/.test(n)) score += 20;
  if (/latest|new|fresh|weekly/.test(n)) score += 20;
  if (/top|hot|hits|chart|spotify/.test(n)) score += 8;
  if (/20\d\d|19\d\d|\b90s\b|classic|nostalgia|pre-\d/.test(n)) score -= 6;
  return Math.max(score, 1);
}

/**
 * Picks the playlist that backs the "Latest Bollywood 50" row from the
 * server's playlist list. Returns null when no Bollywood playlist exists, so
 * the row can hide itself cleanly instead of showing wrong content.
 */
export function pickBollywood50Playlist(
  playlists: readonly Playlist[] | undefined | null,
): Playlist | null {
  if (!playlists?.length) return null;
  let best: Playlist | null = null;
  let bestScore = 0;
  for (const p of playlists) {
    const score = bollywoodPlaylistScore(p.name ?? "");
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

/** First 50 entries of the playlist, deduped by song id. */
export function sliceBollywood50(
  entries: readonly Child[] | undefined | null,
): Child[] {
  if (!entries?.length) return [];
  const out: Child[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    if (!e?.id || seen.has(e.id)) continue;
    seen.add(e.id);
    out.push(e);
    if (out.length >= BHAVIN_BOLLYWOOD50_SIZE) break;
  }
  return out;
}

/** Human row title, e.g. "Latest Bollywood 50 · Spotify". */
export function bollywood50Title(count: number): string {
  if (count > 0 && count < BHAVIN_BOLLYWOOD50_SIZE) {
    return `Latest Bollywood ${count}`;
  }
  return "Latest Bollywood 50";
}
