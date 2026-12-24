// A stream that dies or is cut off mid-track must carry on from where it was,
// not start the song over from 0. Mid-track engine failures arrive with the
// engine clock reset to 0, and a server that closes a stream early shows up as
// the end of the track — which under repeat-one replays the song from the top.
jest.mock("@/config/storage", () => {
  const mem = new Map<string, string>();
  const make = () => ({
    setItem: (k: string, v: string) => mem.set(k, v),
    getItem: (k: string) => mem.get(k) ?? null,
    removeItem: (k: string) => mem.delete(k),
  });
  return {
    storage: {
      set: (k: string, v: string) => mem.set(k, v),
      getString: (k: string) => mem.get(k) ?? null,
      remove: (k: string) => mem.delete(k),
    },
    zustandStorage: make(),
    createScopedStorage: () => make(),
    createDynamicScopedStorage: () => make(),
    createThrottledScopedJSONStorage: () =>
      jest.requireActual("zustand/middleware").createJSONStorage(() => make()),
    flushPendingScopedWrites: () => {},
    getAuthScope: () => "scope",
  };
});

jest.mock("@/stores/auth", () => {
  const state = {
    url: "https://server",
    username: "n",
    serverType: "opensubsonic",
  };
  return {
    useAuthBase: {
      getState: () => state,
      subscribe: jest.fn(() => jest.fn()),
    },
    registerLogoutHandler: jest.fn(),
    currentAuthScope: () => "scope",
  };
});

jest.mock("@tanstack/react-query", () => ({
  onlineManager: { isOnline: () => true },
}));

jest.mock("@/config/queryClient", () => ({
  queryClient: {
    getQueryData: jest.fn(),
    setQueryData: jest.fn(),
    setQueriesData: jest.fn(),
    invalidateQueries: jest.fn(),
  },
}));

jest.mock("expo-audio", () => {
  const listeners = new Map();
  const player = {
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(),
    addListener: jest.fn((event: string, cb: (...args: never[]) => void) => {
      listeners.set(event, cb);
      return { remove: jest.fn() };
    }),
    setPlaybackRate: jest.fn(),
    setActiveForLockScreen: jest.fn(),
    updateLockScreenMetadata: jest.fn(),
    setLockScreenStreamOffset: jest.fn(),
    setMediaButtons: jest.fn(),
    setQueueModes: jest.fn(),
    setLockScreenControls: jest.fn(),
    clearLockScreenControls: jest.fn(),
    currentTime: 0,
    duration: 0,
    playing: false,
    volume: 1,
  };
  // biome-ignore lint/suspicious/noExplicitAny: test-only handle on the engine
  (globalThis as any).__audioPlayer = player;
  // biome-ignore lint/suspicious/noExplicitAny: test-only handle on the engine
  (globalThis as any).__audioListeners = listeners;
  return { createAudioPlayer: () => player, setAudioModeAsync: jest.fn() };
});

const mockTranscodeActive = { value: false };
jest.mock("@/services/backend/streaming", () => ({
  streamUrl: (
    id: string,
    opts?: { forceTranscode?: boolean; timeOffset?: number },
  ) =>
    `https://server/stream/${id}?transcode=${
      opts?.forceTranscode ? "1" : "0"
    }${opts?.timeOffset ? `&timeOffset=${opts.timeOffset}` : ""}`,
  trackTranscodeInfo: () => ({
    active: mockTranscodeActive.value,
    fromLabel: null,
    toLabel: null,
  }),
}));
jest.mock("@/services/backend/mediaAnnotation", () => ({
  scrobble: jest.fn(async () => undefined),
}));
jest.mock("@/services/endlessRadio", () => ({
  fetchEndlessExtension: jest.fn(async () => []),
}));
jest.mock("@/services/network", () => ({
  getIsOnline: () => true,
  getServerReachable: () => true,
  getIsEffectivelyOnline: () => true,
  probeServer: jest.fn(),
  subscribeRouteSwap: jest.fn(() => () => {}),
  subscribeUnmeteredNetwork: jest.fn(() => () => {}),
  subscribeEffectiveOnline: jest.fn(() => () => {}),
  USER_AGENT: "test",
}));
jest.mock("@/services/errorReporting", () => ({
  reportError: jest.fn(),
  reportBreadcrumb: jest.fn(),
}));

jest.mock("@/config/i18n", () => ({
  __esModule: true,
  default: { t: (key: string) => key, language: "en" },
  applyZodLocale: jest.fn(),
}));

import { playTracks } from "@/services/player";
import useOffline from "@/stores/offline";
import useQueue, { type QueueTrack } from "@/stores/queue";

// biome-ignore lint/suspicious/noExplicitAny: test-only handle on the engine
const player = (globalThis as any).__audioPlayer;
const emitStatus = (status: Record<string, unknown>) =>
  // biome-ignore lint/suspicious/noExplicitAny: test-only handle on the engine
  (globalThis as any).__audioListeners.get("playbackStatusUpdate")({
    playing: false,
    currentTime: 0,
    duration: 0,
    didJustFinish: false,
    error: null,
    playbackState: "ready",
    ...status,
  });

const song = (id: string, extra: Partial<QueueTrack> = {}): QueueTrack =>
  ({
    id,
    url: `https://server/stream/${id}`,
    title: id,
    duration: 240,
    suffix: "flac",
    ...extra,
  }) as QueueTrack;

const lastLoadedUrl = () =>
  player.replace.mock.calls.at(-1)?.[0]?.uri as string | undefined;

beforeAll(() => {
  useQueue.persist.rehydrate();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockTranscodeActive.value = false;
  player.currentTime = 0;
  player.playing = false;
  useOffline.setState({ downloadedTracks: {} } as never);
  useQueue.setState({
    queue: [],
    currentIndex: null,
    removePlayed: true,
    repeatMode: "off",
    shuffle: false,
    originalOrderIds: null,
    source: null,
  });
});

describe("a stream that fails mid-track", () => {
  test("reloads at the remembered position, not from 0", () => {
    mockTranscodeActive.value = true;
    playTracks([song("mid1")], 0);
    player.playing = true;
    emitStatus({ playing: true, currentTime: 90, duration: 240 });
    player.playing = false;

    emitStatus({ error: "Source error", playbackState: "idle" });

    expect(lastLoadedUrl()).toContain("timeOffset=90");
    expect(lastLoadedUrl()).not.toMatch(/timeOffset=0\b/);
    expect(player.play).toHaveBeenCalled();
  });

  test("keeps resuming after the transcode retry was already spent", () => {
    mockTranscodeActive.value = true;
    playTracks([song("mid2")], 0);
    player.playing = true;
    emitStatus({ playing: true, currentTime: 50, duration: 240 });
    emitStatus({ error: "Source error", playbackState: "idle" });
    // Reloaded at 50: the engine clock restarts near 0, track time is 110.
    expect(lastLoadedUrl()).toContain("timeOffset=50");
    emitStatus({ playing: true, currentTime: 60, duration: 190 });

    emitStatus({ error: "Unexpected runtime error", playbackState: "idle" });

    expect(lastLoadedUrl()).toContain("timeOffset=110");
    expect(player.play).toHaveBeenCalled();
  });

  test("resumes a seekable stream failure too", () => {
    playTracks([song("mid3")], 0);
    player.playing = true;
    emitStatus({ playing: true, currentTime: 80, duration: 240 });

    emitStatus({
      error: "Playback was interrupted",
      playbackState: "idle",
    });

    expect(player.seekTo).toHaveBeenLastCalledWith(80);
    expect(player.play).toHaveBeenCalled();
  });
});

describe("a stream that ends early", () => {
  test("resumes at the position reached instead of replaying from the top", () => {
    mockTranscodeActive.value = true;
    playTracks([song("cut1")], 0);
    useQueue.setState({ repeatMode: "one" });
    emitStatus({ playing: true, currentTime: 75, duration: 240 });

    emitStatus({
      currentTime: 75,
      duration: 240,
      didJustFinish: true,
    });

    expect(lastLoadedUrl()).toContain("timeOffset=75");
    expect(lastLoadedUrl()).not.toMatch(/timeOffset=0\b/);
    expect(useQueue.getState().getCurrent()?.id).toBe("cut1");
    expect(player.play).toHaveBeenCalled();
  });

  test("still advances after a normal end", () => {
    playTracks([song("n1"), song("n2")], 0);
    emitStatus({ playing: true, currentTime: 235, duration: 240 });

    emitStatus({
      currentTime: 240,
      duration: 240,
      didJustFinish: true,
    });

    expect(useQueue.getState().getCurrent()?.id).toBe("n2");
  });

  test("stops resuming a track that keeps ending early", () => {
    mockTranscodeActive.value = true;
    playTracks([song("short"), song("after")], 0);
    emitStatus({ playing: true, currentTime: 30, duration: 240 });
    emitStatus({ currentTime: 30, duration: 240, didJustFinish: true });
    expect(lastLoadedUrl()).toContain("timeOffset=30");

    // Reloaded at 30: raw 10 = track time 40.
    emitStatus({ playing: true, currentTime: 10, duration: 210 });
    emitStatus({ currentTime: 10, duration: 210, didJustFinish: true });
    expect(lastLoadedUrl()).toContain("timeOffset=40");

    emitStatus({ playing: true, currentTime: 10, duration: 200 });
    emitStatus({ currentTime: 10, duration: 200, didJustFinish: true });

    expect(useQueue.getState().getCurrent()?.id).toBe("after");
  });
});
