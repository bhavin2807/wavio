/**
 * Live-TV freeze watchdog decision logic (pure, unit-tested).
 *
 * The buffering watchdog in BhavinNativePlayerModal only fires while the
 * native player reports STATE_BUFFERING. A channel can freeze forever
 * without ever entering that state:
 *  - the proxy/panel socket dies silently and ExoPlayer sits in READY with
 *    a static position (no error, no buffering event), or
 *  - the video decoder stalls while audio keeps playing, so position
 *    advances and isPlaying stays true over a frozen frame.
 * This decides, from position/frame advance timestamps, when to recover.
 */

export interface LiveFreezeWatchInput {
  nowMs: number;
  /** Wall time when playback position last advanced. */
  lastPositionAdvanceAtMs: number;
  /** Wall time when a rendered video frame last advanced (null = unknown). */
  lastFrameAdvanceAtMs: number | null;
  /** True once native has reported at least one rendered frame this route. */
  frameSeen: boolean;
  /** Reported video frame rate (0/unknown disables the frame check). */
  fps: number;
  audioOnly: boolean;
  userPaused: boolean;
  isBuffering: boolean;
  hasPlayed: boolean;
  /** Wall time the current route/source started loading. */
  routeStartedAtMs: number;
  lastSeekAtMs: number;
  lastRecoveryAtMs: number;
  /** Freeze recoveries since the last sustained healthy playback. */
  consecutiveRecoveries: number;
  /** A next route (HLS/TS/VPN) or backup source exists to fail over to. */
  hasNextRouteOrBackup: boolean;
  autoReconnect: boolean;
  appActive: boolean;
  drawerOpen: boolean;
}

export type LiveFreezeAction = "none" | "reload" | "failover";

export interface LiveFreezeDecision {
  action: LiveFreezeAction;
  reason: "position" | "frame" | null;
  staleMs: number;
}

export const LIVE_FREEZE_POSITION_STALE_MS = 12_000;
export const LIVE_FREEZE_FRAME_STALE_MS = 10_000;
/** Sustained advancing playback that resets the recovery ladder. */
export const LIVE_FREEZE_HEALTHY_RESET_MS = 45_000;

const NONE: LiveFreezeDecision = { action: "none", reason: null, staleMs: 0 };

/** Backoff between freeze recoveries so a dead panel/wifi is not hammered. */
export function liveFreezeRecoveryCooldownMs(
  consecutiveRecoveries: number,
): number {
  if (consecutiveRecoveries <= 0) return 0;
  if (consecutiveRecoveries <= 2) return 15_000;
  return Math.min(60_000, 15_000 * 2 ** (consecutiveRecoveries - 2));
}

export function decideLiveFreezeRecovery(
  input: LiveFreezeWatchInput,
): LiveFreezeDecision {
  // Never fight the user: deliberate pause/timeshift, an open drawer
  // (choosing a backup/track), background/PiP (JS timers are paused there
  // and timestamps go stale legitimately), or auto-reconnect turned off.
  if (
    !input.autoReconnect ||
    input.userPaused ||
    !input.appActive ||
    input.drawerOpen
  ) {
    return NONE;
  }
  // A deliberate seek-back re-buffers from the DVR window; the buffering
  // watchdog's seek grace covers that window.
  if (input.nowMs - input.lastSeekAtMs < 10_000) return NONE;
  // Backoff after a recovery attempt: give the reload/failover time to
  // actually start playing before judging it frozen again.
  if (
    input.nowMs - input.lastRecoveryAtMs <
    liveFreezeRecoveryCooldownMs(input.consecutiveRecoveries)
  ) {
    return NONE;
  }

  const positionStaleMs = input.nowMs - input.lastPositionAdvanceAtMs;
  // Cold start is the buffering watchdog's job (9s). Only step in before
  // first play if the player is NOT buffering yet never advances — the
  // READY-but-frozen case that watchdog cannot see.
  const coldStartFrozen =
    !input.hasPlayed &&
    !input.isBuffering &&
    input.nowMs - input.routeStartedAtMs >= 25_000;

  let reason: LiveFreezeDecision["reason"] = null;
  let staleMs = 0;
  if (
    (input.hasPlayed || coldStartFrozen) &&
    positionStaleMs >= LIVE_FREEZE_POSITION_STALE_MS
  ) {
    reason = "position";
    staleMs = positionStaleMs;
  } else if (
    input.hasPlayed &&
    !input.audioOnly &&
    input.frameSeen &&
    input.fps >= 5 &&
    input.lastFrameAdvanceAtMs !== null &&
    // Audio-clock position still advancing over a frozen picture.
    positionStaleMs < 3_000 &&
    input.nowMs - input.lastFrameAdvanceAtMs >= LIVE_FREEZE_FRAME_STALE_MS
  ) {
    reason = "frame";
    staleMs = input.nowMs - input.lastFrameAdvanceAtMs;
  }
  if (!reason) return NONE;

  // Ladder: 1st freeze reloads the same channel/route (most freezes are a
  // dead socket; a fresh connection fixes it without losing the channel),
  // then the existing route → backup failover, then periodic same-route
  // retries with backoff instead of burning through channels forever.
  const action: LiveFreezeAction =
    input.consecutiveRecoveries === 0 || !input.hasNextRouteOrBackup
      ? "reload"
      : input.consecutiveRecoveries <= 2
        ? "failover"
        : "reload";
  return { action, reason, staleMs };
}
