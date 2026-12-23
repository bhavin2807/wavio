import { bhavinCrossfadeVolume } from "@/services/bhavinCrossfade";
import {
  buildTraktScrobbleBody,
  resolveTraktImdbId,
} from "@/services/traktScrobble";

describe("bhavin crossfade volume", () => {
  const base = {
    baseVolume: 1,
    positionSec: 30,
    durationSec: 180,
    fadeSec: 3,
  };

  it("leaves volume alone when fade is off or duration is unknown", () => {
    expect(bhavinCrossfadeVolume({ ...base, fadeSec: 0 })).toBe(1);
    expect(
      bhavinCrossfadeVolume({ ...base, durationSec: 0, positionSec: 0 }),
    ).toBe(1);
    expect(
      bhavinCrossfadeVolume({ ...base, baseVolume: 0.6, fadeOut: false }),
    ).toBe(0.6);
  });

  it("fades in from zero over the first fadeSec seconds", () => {
    expect(bhavinCrossfadeVolume({ ...base, positionSec: 0 })).toBe(0);
    expect(bhavinCrossfadeVolume({ ...base, positionSec: 1.5 })).toBe(0.5);
    expect(bhavinCrossfadeVolume({ ...base, positionSec: 3 })).toBe(1);
    expect(bhavinCrossfadeVolume({ ...base, positionSec: 60 })).toBe(1);
  });

  it("fades out at the end only when a next track follows", () => {
    expect(
      bhavinCrossfadeVolume({ ...base, positionSec: 178, fadeOut: true }),
    ).toBe(0.741);
    expect(
      bhavinCrossfadeVolume({ ...base, positionSec: 178, fadeOut: false }),
    ).toBe(1);
    expect(
      bhavinCrossfadeVolume({ ...base, positionSec: 180, fadeOut: true }),
    ).toBe(0);
  });

  it("keeps ReplayGain factors above 1 and scales them by the fade gain", () => {
    expect(
      bhavinCrossfadeVolume({ ...base, baseVolume: 1.5, positionSec: 60 }),
    ).toBe(1.5);
    expect(
      bhavinCrossfadeVolume({ ...base, baseVolume: 1.5, positionSec: 1.5 }),
    ).toBe(0.75);
  });

  it("is monotonic through the fade-out window", () => {
    const values = [177.2, 177.5, 178, 178.5, 179, 179.5, 180].map((pos) =>
      bhavinCrossfadeVolume({ ...base, positionSec: pos, fadeOut: true }),
    );
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeLessThanOrEqual(values[i - 1]);
    }
  });
});

describe("trakt scrobble body", () => {
  it("accepts only IMDb-style ids", () => {
    expect(resolveTraktImdbId({ imdbId: "tt1234567", type: "movie" })).toBe(
      "tt1234567",
    );
    expect(
      resolveTraktImdbId({ fallbackId: "TT7654321", type: "series" }),
    ).toBe("tt7654321");
    expect(
      resolveTraktImdbId({ fallbackId: "12345", type: "movie" }),
    ).toBeNull();
  });

  it("builds movie bodies with clamped progress", () => {
    expect(
      buildTraktScrobbleBody({ imdbId: "tt1234567", type: "movie" }, 42.345),
    ).toEqual({ movie: { ids: { imdb: "tt1234567" } }, progress: 42.3 });
    expect(
      buildTraktScrobbleBody({ imdbId: "tt1234567", type: "movie" }, 150),
    ).toEqual({ movie: { ids: { imdb: "tt1234567" } }, progress: 100 });
    expect(buildTraktScrobbleBody({ type: "movie" }, 50)).toBeNull();
  });

  it("builds episode bodies with show ids and season/number", () => {
    expect(
      buildTraktScrobbleBody(
        {
          imdbId: "tt1234567",
          type: "series",
          season: 2,
          episode: 5,
        },
        80,
      ),
    ).toEqual({
      show: { ids: { imdb: "tt1234567" } },
      episode: { season: 2, number: 5 },
      progress: 80,
    });
    expect(
      buildTraktScrobbleBody({ imdbId: "tt1234567", type: "series" }, 80),
    ).toBeNull();
  });
});
