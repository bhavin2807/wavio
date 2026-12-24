import type { Child } from "@/services/openSubsonic/types";
import type { QueueTrack } from "@/stores/queue";
import { rankOtherSources } from "@/utils/bhavinSourceMatch";

function maId(provider: string, trackId: string) {
  return `ma_${Buffer.from(`${provider}://${trackId}`).toString("base64url")}`;
}

function song(
  provider: string,
  id: string,
  overrides: Partial<Child> = {},
): Child {
  return {
    id: maId(provider, id),
    title: "Kesariya",
    artist: "Arijit Singh",
    duration: 268,
    suffix: "flac",
    ...overrides,
  } as Child;
}

const current: QueueTrack = {
  id: maId("spotify", "sp1"),
  url: "https://example.com/stream",
  title: "Kesariya",
  artist: "Arijit Singh",
  duration: 268,
  suffix: "ogg",
  bitRate: 320,
};

describe("rankOtherSources", () => {
  it("returns the same song from the other providers in order", () => {
    const qobuz = song("qobuz", "q1", { bitDepth: 24, samplingRate: 96000 });
    const tidal = song("tidal", "t1", { bitDepth: 16, samplingRate: 44100 });
    const apple = song("apple", "a1", { suffix: "alac", bitRate: 256 });
    const spotify = song("spotify", "sp2", { bitRate: 320 });
    const result = rankOtherSources(current, [apple, spotify, tidal, qobuz]);
    expect(result.map((c) => c.id)).toEqual([qobuz.id, tidal.id, apple.id]);
  });

  it("keeps the highest quality version for each provider", () => {
    const low = song("qobuz", "q-low", { bitDepth: 16, samplingRate: 44100 });
    const high = song("qobuz", "q-high", {
      bitDepth: 24,
      samplingRate: 192000,
    });
    const result = rankOtherSources(current, [low, high]);
    expect(result.map((c) => c.id)).toEqual([high.id]);
  });

  it("drops live versions and other artists", () => {
    const live = song("qobuz", "q-live", { title: "Kesariya (Live)" });
    const otherArtist = song("tidal", "t-other", { artist: "Neha Kakkar" });
    const longVersion = song("apple", "a-long", { duration: 420 });
    expect(rankOtherSources(current, [live, otherArtist, longVersion])).toEqual(
      [],
    );
  });

  it("matches multi-artist credits by the lead artist", () => {
    const tidal = song("tidal", "t1", { artist: "Arijit Singh, Pritam" });
    const result = rankOtherSources(current, [tidal]);
    expect(result.map((c) => c.id)).toEqual([tidal.id]);
  });
});
