// Books, authors and collections from every source share one id space: the
// stores, routes and queue key everything on these ids. Audiobookshelf ids are
// kept as the server sends them, so state saved before Jellyfin books existed
// still matches; Jellyfin ids carry a prefix no Audiobookshelf id can start with.
// A leaf module (no store, no network), like services/audiobookshelf/keys.ts.

export type AudiobookSource = "audiobookshelf" | "jellyfin" | "bhavin";

const JELLYFIN_PREFIX = "jf:";
const BHAVIN_PREFIX = "bhv:";

export function jellyfinAudiobookId(jellyfinId: string): string {
  return `${JELLYFIN_PREFIX}${jellyfinId}`;
}

export function isJellyfinAudiobookId(id: string | null | undefined): boolean {
  return !!id?.startsWith(JELLYFIN_PREFIX);
}

export function isBhavinAudiobookId(id: string | null | undefined): boolean {
  return !!id?.startsWith(BHAVIN_PREFIX);
}

export function audiobookSourceOf(id: string): AudiobookSource {
  if (isJellyfinAudiobookId(id)) return "jellyfin";
  if (isBhavinAudiobookId(id)) return "bhavin";
  return "audiobookshelf";
}

/** The id the source's own API knows the entity by. */
export function nativeAudiobookId(id: string): string {
  return isJellyfinAudiobookId(id) ? id.slice(JELLYFIN_PREFIX.length) : id;
}
