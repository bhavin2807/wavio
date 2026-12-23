import { useEffect, useMemo, useState } from "react";
import { useAnimatedReaction } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  getPlaybackSnapshot,
  subscribePlaybackProgress,
} from "@/hooks/player/playbackSnapshot";
import { useLyricsClock } from "@/hooks/player/useLyricsClock";
import type { Line, StructuredLyrics } from "@/services/openSubsonic/types";
import useBhavinSettings from "@/stores/bhavinSettings";
import {
  findCurrentLineIndex,
  isSyncedLyrics,
  resolveLyricsOffsetMs,
} from "@/utils/lyrics";

/**
 * Synthesize smooth, character-weighted virtual timestamps for plain unsynced lyrics
 * across [4% .. 95%] of track duration so EVERY song's lyrics auto-scroll and highlight!
 */
export function buildVirtualPlainTimestamps(
  lines: Line[],
  durationSec: number,
): number[] {
  const durMs = Math.max(30_000, (durationSec > 0 ? durationSec : 210) * 1000);
  const startMs = durMs * 0.04;
  const spanMs = durMs * 0.91;
  const weights = lines.map((l) => {
    const txt = (l.value ?? "").trim();
    return txt.length === 0 ? 6 : Math.max(12, Math.min(80, txt.length));
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return weights.map((w) => {
    const t = startMs + (acc / totalW) * spanMs;
    acc += w;
    return Math.round(t);
  });
}

function findVirtualIndex(starts: number[], positionMs: number): number {
  if (starts.length === 0) return -1;
  if (positionMs < starts[0]) return 0;
  let lo = 0;
  let hi = starts.length - 1;
  let res = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (starts[mid] <= positionMs) {
      res = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return res;
}

// The active line, and the line to scroll to (the active one `scrollLeadMs`
// ahead, so the scroll lands as the line starts). Frame-accurate reads the
// UI-thread lyrics clock, so a line switches on the frame its first word fills;
// it costs a frame loop, so it's only worth it while a word fill is on screen.
// Otherwise the ~4 Hz playback reports drive it.
export function useLyricsLineIndex(
  lyrics: StructuredLyrics | null,
  {
    frameAccurate,
    scrollLeadMs = 0,
  }: { frameAccurate: boolean; scrollLeadMs?: number },
) {
  const userOffsetMs = useBhavinSettings((s) => s.lyricsOffsetMs);
  const offsetMs = resolveLyricsOffsetMs(lyrics?.offset ?? 0, userOffsetMs);
  const lines = lyrics?.line;
  const synced = isSyncedLyrics(lyrics);
  const clockOn = frameAccurate && synced;
  const position = useLyricsClock(offsetMs, clockOn);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [scrollIndex, setScrollIndex] = useState(-1);
  const [plainDuration, setPlainDuration] = useState(
    () => getPlaybackSnapshot().duration || 210,
  );

  const virtualStarts = useMemo(() => {
    if (synced || !lines || lines.length === 0) return null;
    return buildVirtualPlainTimestamps(lines, plainDuration);
  }, [synced, lines, plainDuration]);

  useEffect(() => {
    if (!lines || lines.length === 0) {
      setCurrentIndex(-1);
      setScrollIndex(-1);
      return;
    }
    if (clockOn) return;
    const update = () => {
      const snap = getPlaybackSnapshot();
      const positionMs = (snap.currentTime ?? 0) * 1000 + offsetMs;
      if (synced) {
        setCurrentIndex(findCurrentLineIndex(lines, positionMs));
        setScrollIndex(findCurrentLineIndex(lines, positionMs + scrollLeadMs));
      } else {
        if (snap.duration > 0 && Math.abs(snap.duration - plainDuration) > 2) {
          setPlainDuration(snap.duration);
        }
        const starts =
          virtualStarts ??
          buildVirtualPlainTimestamps(lines, snap.duration || 210);
        setCurrentIndex(findVirtualIndex(starts, positionMs));
        setScrollIndex(findVirtualIndex(starts, positionMs + scrollLeadMs));
      }
    };
    update();
    return subscribePlaybackProgress(update);
  }, [
    lines,
    offsetMs,
    synced,
    clockOn,
    scrollLeadMs,
    virtualStarts,
    plainDuration,
  ]);

  useAnimatedReaction(
    () =>
      clockOn && lines ? findCurrentLineIndex(lines, position.value) : null,
    (next, prev) => {
      if (next !== null && next !== prev) scheduleOnRN(setCurrentIndex, next);
    },
    [clockOn, lines],
  );

  useAnimatedReaction(
    () =>
      clockOn && lines
        ? findCurrentLineIndex(lines, position.value + scrollLeadMs)
        : null,
    (next, prev) => {
      if (next !== null && next !== prev) scheduleOnRN(setScrollIndex, next);
    },
    [clockOn, lines, scrollLeadMs],
  );

  return { currentIndex, scrollIndex, position, virtualStarts };
}
