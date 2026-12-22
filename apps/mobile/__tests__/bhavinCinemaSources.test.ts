import {
  isIosIncompatibleStream,
  preferIosCompatibleStreams,
  rankCinemaStreams,
} from "@/services/bhavinCinemaSources";

const stream = (url: string, extra: Record<string, unknown> = {}) => ({
  url,
  name: url,
  ...extra,
});

describe("bhavinCinemaSources", () => {
  it("flags MKV / DTS / TrueHD as iOS-incompatible", () => {
    expect(isIosIncompatibleStream(stream("https://x/movie.mkv"))).toBe(true);
    expect(
      isIosIncompatibleStream(stream("https://x/movie", { audio: ["DTS"] })),
    ).toBe(true);
    expect(isIosIncompatibleStream(stream("https://x/movie.mp4"))).toBe(false);
  });

  it("on iOS ranks a playable MP4 above a higher-ranked MKV", () => {
    const mkv = stream("https://x/film.2160p.mkv", { resRank: 4 });
    const mp4 = stream("https://x/film.1080p.mp4", { resRank: 2 });
    const ranked = rankCinemaStreams([mkv, mp4], {
      platform: "ios",
      preferHindi: false,
      preferredLanguages: [],
    });
    expect(ranked[0].url).toBe(mp4.url);
  });

  it("moves incompatible streams to the end but keeps relative order", () => {
    const a = stream("https://x/a.mp4");
    const b = stream("https://x/b.mkv");
    const c = stream("https://x/c.mp4");
    const d = stream("https://x/d.mkv");
    expect(preferIosCompatibleStreams([b, a, d, c]).map((s) => s.url)).toEqual([
      a.url,
      c.url,
      b.url,
      d.url,
    ]);
  });

  it("keeps every stream when none are compatible", () => {
    const list = [stream("https://x/a.mkv"), stream("https://x/b.mkv")];
    expect(preferIosCompatibleStreams(list).map((s) => s.url)).toEqual([
      list[0].url,
      list[1].url,
    ]);
  });

  it("on Android prefers Hindi audio when the toggle is on", () => {
    const hindi = stream("https://x/hindi.mp4", {
      languages: ["Hindi"],
      resRank: 2,
    });
    const english = stream("https://x/eng.mp4", {
      languages: ["English"],
      resRank: 4,
    });
    const ranked = rankCinemaStreams([english, hindi], {
      platform: "android",
      preferHindi: true,
      preferredLanguages: ["hi"],
    });
    expect(ranked[0].url).toBe(hindi.url);
  });
});
