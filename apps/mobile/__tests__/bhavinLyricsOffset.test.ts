import {
  clampUserLyricsOffsetMs,
  MAX_USER_LYRICS_OFFSET_MS,
  resolveLyricsOffsetMs,
} from "@/utils/lyrics";

describe("bhavin lyric offset", () => {
  it("clamps and rounds the user offset", () => {
    expect(clampUserLyricsOffsetMs(0)).toBe(0);
    expect(clampUserLyricsOffsetMs(120)).toBe(100);
    expect(clampUserLyricsOffsetMs(-126)).toBe(-150);
    expect(clampUserLyricsOffsetMs(999999)).toBe(MAX_USER_LYRICS_OFFSET_MS);
    expect(clampUserLyricsOffsetMs(-999999)).toBe(-MAX_USER_LYRICS_OFFSET_MS);
    expect(clampUserLyricsOffsetMs(Number.NaN)).toBe(0);
  });

  it("adds the user offset to the lyric tag offset", () => {
    expect(resolveLyricsOffsetMs(500, 1000)).toBe(1500);
    expect(resolveLyricsOffsetMs(500, -750)).toBe(-250);
    expect(resolveLyricsOffsetMs(0, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
