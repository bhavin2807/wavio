import {
  decideLiveFreezeRecovery,
  type LiveFreezeWatchInput,
  liveFreezeRecoveryCooldownMs,
} from "@/services/bhavinLiveFreeze";

const NOW = 1_000_000;

function input(
  partial: Partial<LiveFreezeWatchInput> = {},
): LiveFreezeWatchInput {
  return {
    nowMs: NOW,
    lastPositionAdvanceAtMs: NOW - 20_000,
    lastFrameAdvanceAtMs: NOW - 20_000,
    frameSeen: true,
    fps: 50,
    audioOnly: false,
    userPaused: false,
    isBuffering: false,
    hasPlayed: true,
    routeStartedAtMs: NOW - 300_000,
    lastSeekAtMs: 0,
    lastRecoveryAtMs: 0,
    consecutiveRecoveries: 0,
    hasNextRouteOrBackup: true,
    autoReconnect: true,
    appActive: true,
    drawerOpen: false,
    ...partial,
  };
}

describe("decideLiveFreezeRecovery", () => {
  it("reloads the same route when position stops advancing while playing", () => {
    expect(decideLiveFreezeRecovery(input())).toEqual({
      action: "reload",
      reason: "position",
      staleMs: 20_000,
    });
  });

  it("does nothing while position is advancing normally", () => {
    expect(
      decideLiveFreezeRecovery(
        input({
          lastPositionAdvanceAtMs: NOW - 350,
          lastFrameAdvanceAtMs: NOW - 350,
        }),
      ).action,
    ).toBe("none");
  });

  it("detects a frozen frame while audio/position keep advancing", () => {
    const d = decideLiveFreezeRecovery(
      input({ lastPositionAdvanceAtMs: NOW - 350 }),
    );
    expect(d.action).toBe("reload");
    expect(d.reason).toBe("frame");
  });

  it("never fights user pause, background, drawer, or auto-reconnect off", () => {
    for (const partial of [
      { userPaused: true },
      { appActive: false },
      { drawerOpen: true },
      { autoReconnect: false },
    ]) {
      expect(decideLiveFreezeRecovery(input(partial)).action).toBe("none");
    }
  });

  it("gives a deliberate timeshift seek a grace window", () => {
    expect(
      decideLiveFreezeRecovery(input({ lastSeekAtMs: NOW - 5_000 })).action,
    ).toBe("none");
  });

  it("skips the frame check for audio-only, unknown fps, or no frame seen", () => {
    const frameFrozen = { lastPositionAdvanceAtMs: NOW - 350 };
    for (const partial of [
      { ...frameFrozen, audioOnly: true },
      { ...frameFrozen, fps: 0 },
      { ...frameFrozen, frameSeen: false },
      { ...frameFrozen, lastFrameAdvanceAtMs: null },
    ]) {
      expect(decideLiveFreezeRecovery(input(partial)).action).toBe("none");
    }
  });

  it("leaves cold-start buffering to the buffering watchdog", () => {
    expect(
      decideLiveFreezeRecovery(
        input({
          hasPlayed: false,
          isBuffering: true,
          routeStartedAtMs: NOW - 60_000,
        }),
      ).action,
    ).toBe("none");
    // READY but never played and never advances: freeze watchdog steps in.
    expect(
      decideLiveFreezeRecovery(
        input({
          hasPlayed: false,
          isBuffering: false,
          routeStartedAtMs: NOW - 60_000,
        }),
      ).action,
    ).toBe("reload");
  });

  it("escalates reload -> failover -> backed-off reload", () => {
    expect(
      decideLiveFreezeRecovery(input({ consecutiveRecoveries: 1 })).action,
    ).toBe("failover");
    expect(
      decideLiveFreezeRecovery(input({ consecutiveRecoveries: 2 })).action,
    ).toBe("failover");
    expect(
      decideLiveFreezeRecovery(input({ consecutiveRecoveries: 3 })).action,
    ).toBe("reload");
    // No route/backup to fail over to: keep retrying this channel instead
    // of skipping to the next channel on a transient freeze.
    expect(
      decideLiveFreezeRecovery(
        input({ consecutiveRecoveries: 1, hasNextRouteOrBackup: false }),
      ).action,
    ).toBe("reload");
  });

  it("backs off between recovery attempts", () => {
    expect(liveFreezeRecoveryCooldownMs(0)).toBe(0);
    expect(liveFreezeRecoveryCooldownMs(1)).toBe(15_000);
    expect(liveFreezeRecoveryCooldownMs(3)).toBe(30_000);
    expect(liveFreezeRecoveryCooldownMs(9)).toBe(60_000);
    expect(
      decideLiveFreezeRecovery(
        input({ consecutiveRecoveries: 1, lastRecoveryAtMs: NOW - 5_000 }),
      ).action,
    ).toBe("none");
  });
});
