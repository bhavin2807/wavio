import { search3 } from "@/services/backend/searching";
import type { Child } from "@/services/openSubsonic/types";
import type { QueueTrack } from "@/stores/queue";
import { rankOtherSources } from "@/utils/bhavinSourceMatch";

const SOURCE_SEARCH_COUNT = 60;

async function querySongs(
  query: string,
  signal?: AbortSignal,
): Promise<Child[]> {
  if (!query.trim()) return [];
  const rsp = await search3(query, {
    songCount: SOURCE_SEARCH_COUNT,
    albumCount: 0,
    artistCount: 0,
    signal,
  });
  return rsp.searchResult3?.song ?? [];
}

export async function findOtherTrackSources(
  track: QueueTrack,
  signal?: AbortSignal,
): Promise<Child[]> {
  const title = (track.title ?? "").trim();
  if (!title) return [];
  const artist = (track.artist ?? "").trim();
  const comboSongs = await querySongs(`${title} ${artist}`.trim(), signal);
  if (signal?.aborted) return [];
  const firstPass = rankOtherSources(track, comboSongs);
  if (firstPass.length > 0) return firstPass;
  const titleSongs = await querySongs(title, signal);
  if (signal?.aborted) return [];
  return rankOtherSources(track, [...comboSongs, ...titleSongs]);
}
