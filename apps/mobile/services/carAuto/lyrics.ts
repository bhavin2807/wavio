import {
  getPlaybackSnapshot,
  subscribePlaybackProgress,
  subscribePlaybackState,
} from "@/hooks/player/playbackSnapshot";
import { getLyricsBySongId } from "@/services/backend/mediaRetrieval";
import { getLrclibLyrics } from "@/services/lrclib/lyrics";
import type { StructuredLyrics } from "@/services/openSubsonic/types";
import useApp from "@/stores/app";
import useBhavinSettings from "@/stores/bhavinSettings";
import useLrclibPicks from "@/stores/lrclibPicks";
import useQueue, { type QueueTrack } from "@/stores/queue";
import {
  buildVirtualPlainTimestamps,
  findCurrentLineIndex,
  findVirtualLineIndex,
  isSyncedLyrics,
  parseLrcToStructuredLyrics,
  pickSyncedLyrics,
  resolveLyricsOffsetMs,
  sanitizeStructuredLyrics,
} from "@/utils/lyrics";
import { isLibraryTrack, isSpokenWordTrack } from "@/utils/trackSource";
import { isCarConnected, subscribeCarConnection } from "./connection";
import { setCarLyricLine } from "./nowPlaying";

// Android Auto shows the now-playing subtitle as the small line under the song
// title, so the current lyric line is pushed there while a car is connected.
// The lookup follows the player's own order (hand-picked sheet, server lyrics,
// then LRCLIB) so the car agrees with what the phone shows.

const CACHE_LIMIT = 40;
const cache = new Map<string, StructuredLyrics | null>();

let started = false;
let activeTrackId: string | null | undefined;
let activeLyrics: StructuredLyrics | null = null;
let activeOffsetMs = 0;
let plainStarts: { duration: number; starts: number[] } | null = null;
let loadToken = 0;

function remember(trackId: string, lyrics: StructuredLyrics | null) {
  cache.set(trackId, lyrics);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

async function fetchLyrics(
  track: QueueTrack,
): Promise<StructuredLyrics | null> {
  if (!isLibraryTrack(track) || isSpokenWordTrack(track)) return null;
  const source = useApp.getState().lyricsSource;
  if (source === "off") return null;
  const pick = useLrclibPicks.getState().picks[track.id];
  if (pick) return parseLrcToStructuredLyrics(pick, track.title, track.artist);
  if (cache.has(track.id)) return cache.get(track.id) ?? null;
  let lyrics: StructuredLyrics | null = null;
  try {
    const rsp = await getLyricsBySongId(track.id, { enhanced: true });
    const list = rsp?.lyricsList?.structuredLyrics?.map(
      sanitizeStructuredLyrics,
    );
    lyrics = pickSyncedLyrics(
      list?.filter((l) => (l.kind ?? "main") === "main"),
    );
  } catch {
    lyrics = null;
  }
  if (!lyrics && source === "all" && track.title && track.artist) {
    try {
      const record = await getLrclibLyrics({
        trackName: track.title,
        artistName: track.artist,
        albumName: track.album,
        duration: track.duration,
      });
      lyrics = parseLrcToStructuredLyrics(record, track.title, track.artist);
    } catch {
      lyrics = null;
    }
  }
  remember(track.id, lyrics);
  return lyrics;
}

function lineAtPosition(
  lyrics: StructuredLyrics,
  durationSec: number,
): string | null {
  if (!lyrics.line.length) return null;
  const snap = getPlaybackSnapshot();
  const positionMs = (snap.currentTime ?? 0) * 1000 + activeOffsetMs;
  let index = -1;
  if (isSyncedLyrics(lyrics)) {
    index = findCurrentLineIndex(lyrics.line, positionMs);
  } else {
    const duration = snap.duration > 0 ? snap.duration : durationSec || 210;
    if (!plainStarts || Math.abs(plainStarts.duration - duration) > 2) {
      plainStarts = {
        duration,
        starts: buildVirtualPlainTimestamps(lyrics.line, duration),
      };
    }
    index = findVirtualLineIndex(plainStarts.starts, positionMs);
  }
  if (index < 0) return null;
  const text = (lyrics.line[index]?.value ?? "").trim();
  return text || null;
}

function refreshLine() {
  if (!isCarConnected()) return;
  const line = activeLyrics
    ? lineAtPosition(
        activeLyrics,
        useQueue.getState().getCurrent()?.duration ?? 0,
      )
    : null;
  setCarLyricLine(line);
}

function loadTrack() {
  const track = useQueue.getState().getCurrent();
  const id = track?.id ?? null;
  if (id === activeTrackId) return;
  activeTrackId = id;
  activeLyrics = null;
  activeOffsetMs = 0;
  plainStarts = null;
  loadToken += 1;
  if (!track || !isCarConnected()) {
    setCarLyricLine(null);
    return;
  }
  const token = loadToken;
  void fetchLyrics(track)
    .then((lyrics) => {
      if (token !== loadToken || activeTrackId !== track.id) return;
      activeLyrics = lyrics;
      activeOffsetMs = resolveLyricsOffsetMs(
        lyrics?.offset ?? 0,
        useBhavinSettings.getState().lyricsOffsetMs,
      );
      refreshLine();
    })
    .catch(() => {
      if (token === loadToken) refreshLine();
    });
  setCarLyricLine(null);
}

function clearLine() {
  activeTrackId = undefined;
  activeLyrics = null;
  plainStarts = null;
  loadToken += 1;
  setCarLyricLine(null);
}

export function startCarLyrics() {
  if (started) return;
  started = true;
  useQueue.subscribe(() => {
    if (isCarConnected()) loadTrack();
  });
  subscribePlaybackProgress(() => refreshLine());
  subscribePlaybackState(() => refreshLine());
  subscribeCarConnection((connected) => {
    if (connected) {
      activeTrackId = undefined;
      loadTrack();
    } else {
      clearLine();
    }
  });
  if (isCarConnected()) loadTrack();
}
