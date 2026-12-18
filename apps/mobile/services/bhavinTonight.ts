import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";
import type { BhavinSportsEvent } from "@/services/bhavinV5Hub";
import type { BhavinIptvReminder } from "@/stores/bhavinSettings";

// Pure helpers for the Tonight planner, sports channel matching, remembered
// player languages and the plain-English stream-health line. Kept free of
// React/native imports so they are unit-testable.

const NAME_STOPWORDS = new Set([
  "the",
  "and",
  "vs",
  "versus",
  "fc",
  "cf",
  "sc",
  "club",
  "team",
  "live",
  "hd",
  "fhd",
  "uhd",
  "4k",
  "channel",
  "tv",
  "sports",
  "sport",
]);

export function tokenizeName(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !NAME_STOPWORDS.has(t));
}

/**
 * Fallback fixture -> channel match by name tokens, used when the sports
 * feed did not pre-match a channel. Scores EPG now/next titles highest
 * (the channel is actually showing it), then channel name, then group.
 * Terms are things like [homeTeam, awayTeam, ...broadcasts, leagueName].
 */
export function matchChannelsByNameTokens(
  channels: BhavinIptvChannel[],
  terms: string[],
  limit = 3,
): BhavinIptvChannel[] {
  const phrases = terms
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 4);
  const tokens = [...new Set(terms.flatMap(tokenizeName))];
  if (phrases.length === 0 && tokens.length === 0) return [];

  const scored: { score: number; ch: BhavinIptvChannel }[] = [];
  for (const ch of channels) {
    const name = ch.name.toLowerCase();
    const group = (ch.group || "").toLowerCase();
    const epg = `${ch.now?.title ?? ""} ${ch.next?.title ?? ""}`.toLowerCase();
    let score = 0;
    for (const phrase of phrases) {
      if (epg.includes(phrase)) score += 60;
      if (name.includes(phrase)) score += 45;
    }
    for (const tok of tokens) {
      if (epg.includes(tok)) score += 18;
      if (name.includes(tok)) score += 12;
      else if (group.includes(tok)) score += 3;
    }
    // Require a real signal, not just a shared group word.
    if (score >= 18) scored.push({ score, ch });
  }
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const out: BhavinIptvChannel[] = [];
  for (const item of scored) {
    const key = item.ch.name.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.ch);
    if (out.length >= limit) break;
  }
  return out;
}

/** Pinned row: favourites in saved order, falling back to recents. */
export function pickPinnedChannels(
  channels: BhavinIptvChannel[],
  favouriteIds: string[],
  recentIds: string[],
  limit = 12,
): { pinned: BhavinIptvChannel[]; usedRecents: boolean } {
  const byId = new Map(channels.map((c) => [c.id, c]));
  const favourites = favouriteIds
    .map((id) => byId.get(id))
    .filter((c): c is BhavinIptvChannel => Boolean(c))
    .slice(0, limit);
  if (favourites.length > 0) return { pinned: favourites, usedRecents: false };
  const recents = recentIds
    .map((id) => byId.get(id))
    .filter((c): c is BhavinIptvChannel => Boolean(c))
    .slice(0, limit);
  return { pinned: recents, usedRecents: recents.length > 0 };
}

/** Favourite channels that have EPG now/next, for Tonight highlights. */
export function favouriteNowNext(
  channels: BhavinIptvChannel[],
  favouriteIds: string[],
  limit = 8,
): BhavinIptvChannel[] {
  const byId = new Map(channels.map((c) => [c.id, c]));
  const favourites = favouriteIds
    .map((id) => byId.get(id))
    .filter((c): c is BhavinIptvChannel => Boolean(c));
  const withEpg = favourites.filter((c) => c.now || c.next);
  if (withEpg.length > 0) return withEpg.slice(0, limit);
  // No favourite EPG yet: surface any channel showing something now so the
  // section is still useful while EPG loads / if there are no favourites.
  if (favourites.length === 0) {
    return channels.filter((c) => c.now).slice(0, limit);
  }
  return favourites.slice(0, limit);
}

/** Reminders starting soon (last 30 min through the next `windowSec`). */
export function upcomingReminders(
  reminders: BhavinIptvReminder[],
  nowSec: number,
  windowSec = 12 * 3600,
): BhavinIptvReminder[] {
  return reminders
    .filter(
      (r) => r.startSec >= nowSec - 1800 && r.startSec <= nowSec + windowSec,
    )
    .sort((a, b) => a.startSec - b.startSec);
}

/** Today's fixtures: live first, then followed teams, then kick-off time. */
export function sortTonightSports(
  events: BhavinSportsEvent[],
  followedTeams: string[],
  limit = 12,
): BhavinSportsEvent[] {
  const followed = (ev: BhavinSportsEvent) => {
    const hay = `${ev.homeTeam} ${ev.awayTeam} ${ev.name}`.toLowerCase();
    return followedTeams.some((t) => t && hay.includes(t.toLowerCase()));
  };
  const statusRank = (ev: BhavinSportsEvent) =>
    ev.status === "in" ? 0 : ev.status === "pre" ? 1 : 2;
  return [...events]
    .sort((a, b) => {
      const sd = statusRank(a) - statusRank(b);
      if (sd !== 0) return sd;
      const fd = (followed(a) ? 0 : 1) - (followed(b) ? 0 : 1);
      if (fd !== 0) return fd;
      return (a.startTime || "").localeCompare(b.startTime || "");
    })
    .slice(0, limit);
}

const LANGUAGE_NAMES: Record<string, string[]> = {
  en: ["en", "eng", "english"],
  hi: ["hi", "hin", "hindi"],
  gu: ["gu", "guj", "gujarati"],
  kn: ["kn", "kan", "kannada"],
  bho: ["bho", "bhojpuri", "bihari"],
  pa: ["pa", "pan", "punjabi"],
  ta: ["ta", "tam", "tamil"],
  te: ["te", "tel", "telugu"],
  mr: ["mr", "mar", "marathi"],
  ur: ["ur", "urd", "urdu"],
  es: ["es", "spa", "spanish"],
  fr: ["fr", "fra", "french"],
  de: ["de", "deu", "german"],
  ar: ["ar", "ara", "arabic"],
};

/** Does a track's language code / label match a saved preference code? */
export function languageMatchesPreference(
  trackLanguage: string | undefined,
  trackLabel: string,
  preference: string,
): boolean {
  const pref = preference.trim().toLowerCase();
  if (!pref || pref === "auto" || pref === "off") return false;
  const aliases = LANGUAGE_NAMES[pref] ?? [pref];
  const lang = (trackLanguage ?? "").trim().toLowerCase();
  if (lang && aliases.includes(lang)) return true;
  const label = trackLabel.toLowerCase();
  return aliases.some(
    (a) => a.length >= 3 && new RegExp(`\\b${a}\\b`).test(label),
  );
}

export interface BhavinLanguageTrackLike {
  language?: string;
  label: string;
  selected?: boolean;
}

export function findTrackByLanguage<T extends BhavinLanguageTrackLike>(
  tracks: T[],
  preference: string,
): T | null {
  return (
    tracks.find((t) =>
      languageMatchesPreference(t.language, t.label, preference),
    ) ?? null
  );
}

/** Normalise a chosen track to a storable language preference value. */
export function languagePreferenceFromTrack(
  trackLanguage: string | undefined,
  trackLabel: string,
): string {
  const lang = (trackLanguage ?? "").trim().toLowerCase();
  if (lang) {
    for (const [code, aliases] of Object.entries(LANGUAGE_NAMES)) {
      if (aliases.includes(lang)) return code;
    }
    return lang;
  }
  const label = trackLabel.toLowerCase();
  for (const [code, aliases] of Object.entries(LANGUAGE_NAMES)) {
    if (aliases.some((a) => a.length >= 3 && label.includes(a))) return code;
  }
  return label.trim().slice(0, 24);
}

export interface BhavinStreamHealthInput {
  routeLabel: string;
  isBuffering: boolean;
  isPlaying: boolean;
  bufferCount: number;
  reconnectCount: number;
  sourceIndex: number;
  sourceCount: number;
  routeIndex: number;
  routeCount: number;
}

/** One plain-English line describing how the stream is doing. */
export function streamHealthLine(input: BhavinStreamHealthInput): string {
  const state = input.isBuffering
    ? "Buffering…"
    : input.isPlaying
      ? "Playing smoothly"
      : "Paused";
  const parts = [state];
  if (input.routeLabel) parts.push(input.routeLabel);
  if (input.routeCount > 1) {
    parts.push(`route ${input.routeIndex + 1} of ${input.routeCount}`);
  }
  if (input.sourceCount > 1) {
    parts.push(
      input.sourceIndex === 0
        ? "main stream"
        : `backup stream ${input.sourceIndex + 1} of ${input.sourceCount}`,
    );
  }
  if (input.bufferCount > 0) {
    parts.push(
      `buffered ${input.bufferCount} ${input.bufferCount === 1 ? "time" : "times"}`,
    );
  }
  if (input.reconnectCount > 0) {
    parts.push(
      `reconnected ${input.reconnectCount} ${input.reconnectCount === 1 ? "time" : "times"}`,
    );
  }
  return parts.join(" · ");
}
