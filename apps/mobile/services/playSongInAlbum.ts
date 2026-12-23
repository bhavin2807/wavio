import { queryClient } from "@/config/queryClient";
import { getAlbum } from "@/services/backend/browsing";
import { getIsEffectivelyOnline } from "@/services/network";
import type { AlbumWithSongsID3, Child } from "@/services/openSubsonic/types";
import { playTracks, refuseHiddenPick } from "@/services/player";
import useQueue, { type QueueSource } from "@/stores/queue";
import useRecentPlays from "@/stores/recentPlays";
import { childToTrack } from "@/utils/childToTrack";
import { logError } from "@/utils/log";

type AlbumResponse = { album?: AlbumWithSongsID3 };

async function resolveAlbum(
  albumId: string,
): Promise<AlbumWithSongsID3 | undefined> {
  const queryKey = ["album", albumId];
  const cached = queryClient.getQueryData<AlbumResponse>(queryKey);
  if (cached?.album?.song?.length) return cached.album;
  if (!getIsEffectivelyOnline()) return undefined;
  try {
    const fresh = await queryClient.fetchQuery({
      queryKey,
      queryFn: () => getAlbum(albumId),
    });
    return fresh?.album;
  } catch (e) {
    logError(e);
    return undefined;
  }
}

// Plays `songId` with its whole album as the queue context, starting at that
// song — the same queue tapping it inside the album screen builds. False when
// the album can't be resolved (offline without a cached copy, or a song the
// album no longer lists) so the caller can pick its own fallback. A hidden song
// counts as handled: the user is told, and nothing else plays in its place.
function albumSource(album: AlbumWithSongsID3): QueueSource {
  return {
    type: "album",
    id: album.id,
    name: album.name,
    coverArt: album.coverArt,
  };
}

function recordAlbumRecent(album: AlbumWithSongsID3): void {
  useRecentPlays.getState().addRecentPlay({
    id: album.id,
    title: album.name,
    type: "album",
    coverArt: album.coverArt,
  });
}

function playAlbumTracksFromSong(
  song: Child,
  album: AlbumWithSongsID3,
): boolean {
  const songs = album.song ?? [];
  const index = songs.findIndex((s) => s.id === song.id);
  if (index < 0) return false;
  const tracks = songs.map(childToTrack);
  if (refuseHiddenPick(tracks[index])) return true;
  const started = playTracks(tracks, index, { source: albumSource(album) });
  if (started) recordAlbumRecent(album);
  return started;
}

export async function playAlbumFromSong(
  songId: string,
  albumId: string | undefined,
): Promise<boolean> {
  const album = albumId ? await resolveAlbum(albumId) : undefined;
  const songs = album?.song ?? [];
  const index = songs.findIndex((s) => s.id === songId);
  if (!album || index < 0) return false;
  const tracks = songs.map(childToTrack);
  if (refuseHiddenPick(tracks[index])) return true;
  const started = playTracks(tracks, index, { source: albumSource(album) });
  if (started) recordAlbumRecent(album);
  return started;
}

export async function playSongInAlbum(song: Child): Promise<boolean> {
  const track = childToTrack(song);
  if (refuseHiddenPick(track)) return true;
  // Instant lowest-latency playback for Music Assistant search tracks:
  // skip blocking getAlbum round-trip so playback begins immediately on tap.
  if (song.id?.startsWith("ma_") || !song.albumId) {
    return playTracks([track], 0);
  }
  const cachedAlbum = queryClient.getQueryData<AlbumResponse>([
    "album",
    song.albumId,
  ])?.album;
  if (cachedAlbum?.song?.length) {
    return playAlbumTracksFromSong(song, cachedAlbum);
  }
  if (!getIsEffectivelyOnline()) return playTracks([track], 0);
  // Start the tapped song at once; expand the queue to the full album when
  // the album request lands, without interrupting the playing song.
  const started = playTracks([track], 0);
  if (!started) return playAlbumFromSong(song.id, song.albumId);
  const albumId = song.albumId;
  void resolveAlbum(albumId).then((album) => {
    if (!album) return;
    const q = useQueue.getState();
    if (q.getCurrent()?.id !== song.id || q.source != null) return;
    const songs = album.song ?? [];
    const index = songs.findIndex((s) => s.id === song.id);
    if (index < 0) return;
    q.playNow(songs.map(childToTrack), index, albumSource(album));
    recordAlbumRecent(album);
  });
  return true;
}
