import {
  buildSimklScrobbleBody,
  parseSimklDeviceCode,
  parseSimklToken,
  resolveSimklClientId,
} from "@/services/simklCore";

describe("bhavin Simkl helpers", () => {
  it("parses device code and token responses", () => {
    expect(
      parseSimklDeviceCode({
        device_code: "dev",
        user_code: "BDWP-HQPK",
        verification_uri: "https://simkl.com/pin",
        verification_uri_complete: "https://simkl.com/pin?user_code=BDWP-HQPK",
        expires_in: 900,
        interval: 5,
      }),
    ).toEqual({
      deviceCode: "dev",
      userCode: "BDWP-HQPK",
      verificationUri: "https://simkl.com/pin",
      verificationUriComplete: "https://simkl.com/pin?user_code=BDWP-HQPK",
      intervalSec: 5,
      expiresInSec: 900,
    });
    expect(parseSimklDeviceCode({ user_code: "x" })).toBeNull();
    expect(parseSimklToken({ access_token: "tok" })).toBe("tok");
    expect(parseSimklToken({})).toBeNull();
    expect(resolveSimklClientId("")).toBe(resolveSimklClientId("  "));
  });

  it("builds movie scrobble bodies", () => {
    expect(
      buildSimklScrobbleBody(
        {
          imdbId: "tt1375666",
          fallbackId: "x",
          type: "movie",
          title: "Inception",
          year: 2010,
        },
        42.345,
      ),
    ).toEqual({
      movie: { title: "Inception", year: 2010, ids: { imdb: "tt1375666" } },
      progress: 42.35,
    });
    expect(
      buildSimklScrobbleBody(
        { fallbackId: "tt1375666", type: "movie", title: "tt1375666" },
        10,
      ),
    ).toEqual({
      movie: { ids: { imdb: "tt1375666" } },
      progress: 10,
    });
    expect(buildSimklScrobbleBody({ type: "movie", title: "" }, 10)).toBeNull();
  });

  it("builds show episode scrobble bodies", () => {
    expect(
      buildSimklScrobbleBody(
        { imdbId: "tt0944947", type: "series", season: 1, episode: 2 },
        50,
      ),
    ).toEqual({
      show: { ids: { imdb: "tt0944947" } },
      episode: { season: 1, number: 2 },
      progress: 50,
    });
    expect(
      buildSimklScrobbleBody({ imdbId: "tt0944947", type: "series" }, 50),
    ).toBeNull();
  });
});
