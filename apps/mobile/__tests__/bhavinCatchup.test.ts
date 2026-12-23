import {
  buildXtreamCatchupUrl,
  expandBhavinCatchupTemplate,
  formatXtreamStart,
  parseXtreamLiveUrl,
  resolveBhavinCatchupUrl,
} from "@/services/bhavinCatchup";

const START = Date.UTC(2026, 11, 23, 12, 0, 0) / 1000;
const STOP = START + 3600;

describe("bhavin catch-up URLs", () => {
  it("parses Xtream /live/user/pass/id URLs", () => {
    expect(
      parseXtreamLiveUrl(
        "http://portal.example:8080/live/alice/secret/12345.ts",
      ),
    ).toEqual({
      origin: "http://portal.example:8080",
      user: "alice",
      pass: "secret",
      streamId: "12345",
    });
    expect(
      parseXtreamLiveUrl("https://portal.example/live/alice/secret/777.m3u8"),
    ).toEqual({
      origin: "https://portal.example",
      user: "alice",
      pass: "secret",
      streamId: "777",
    });
    expect(
      parseXtreamLiveUrl("http://portal.example/movie/alice/secret/123.mp4"),
    ).toBeNull();
    expect(parseXtreamLiveUrl("not a url")).toBeNull();
  });

  it("formats Xtream catch-up times in UTC", () => {
    expect(formatXtreamStart(START)).toBe("2026-12-23:12-00");
  });

  it("builds the Xtream timeshift URL with duration in minutes", () => {
    const live = parseXtreamLiveUrl("http://host/live/u/p/42.ts");
    if (!live) throw new Error("expected an Xtream live URL");
    expect(buildXtreamCatchupUrl(live, START, STOP)).toBe(
      "http://host/timeshift/u/p/60/2026-12-23:12-00/42.ts",
    );
  });

  it("resolves catch-up from an Xtream stream URL for finished programmes only", () => {
    const ch = { streams: [{ url: "http://host/live/u/p/42.ts" }] };
    const nowSec = STOP + 600;
    expect(
      resolveBhavinCatchupUrl(ch, { start: START, stop: STOP }, { nowSec }),
    ).toBe("http://host/timeshift/u/p/60/2026-12-23:12-00/42.ts");
    expect(
      resolveBhavinCatchupUrl(
        ch,
        { start: STOP + 60, stop: STOP + 3600 },
        { nowSec },
      ),
    ).toBeNull();
  });

  it("enforces the enabled flag, day limit, catchup=none and catchupDays=0", () => {
    const ch = { streams: [{ url: "http://host/live/u/p/42.ts" }] };
    const prog = { start: START, stop: STOP };
    expect(
      resolveBhavinCatchupUrl(ch, prog, { nowSec: STOP + 60, enabled: false }),
    ).toBeNull();
    expect(
      resolveBhavinCatchupUrl(ch, prog, { nowSec: STOP + 60, maxDays: 0 }),
    ).not.toBeNull();
    expect(
      resolveBhavinCatchupUrl(ch, prog, {
        nowSec: STOP + 8 * 86400,
        maxDays: 7,
      }),
    ).toBeNull();
    expect(
      resolveBhavinCatchupUrl({ ...ch, catchup: "none" }, prog, {
        nowSec: STOP + 60,
      }),
    ).toBeNull();
    expect(
      resolveBhavinCatchupUrl({ ...ch, catchupDays: 0 }, prog, {
        nowSec: STOP + 60,
      }),
    ).toBeNull();
  });

  it("expands M3U/global catch-up templates with placeholders", () => {
    const expanded = expandBhavinCatchupTemplate(
      "http://host/timeshift/{user}/{pass}/{duration}/{startUtc}/{streamId}.ts?end={end}&utc={utc}",
      {
        user: "alice",
        pass: "sec ret",
        streamId: "42",
        start: START,
        end: STOP,
        durationMin: 60,
      },
    );
    expect(expanded).toBe(
      `http://host/timeshift/alice/sec%20ret/60/2026-12-23%3A12-00/42.ts?end=${STOP}&utc=${START}`,
    );
  });

  it("uses a channel catchup-source before global settings and requires a stream id when needed", () => {
    const nowSec = STOP + 60;
    const ch = {
      catchupSource:
        "https://replay.example/{streamId}?start={start}&min={duration}",
      streams: [{ url: "http://host/live/u/p/99.m3u8" }],
    };
    expect(
      resolveBhavinCatchupUrl(ch, { start: START, stop: STOP }, { nowSec }),
    ).toBe(`https://replay.example/99?start=${START}&min=60`);
    expect(
      resolveBhavinCatchupUrl(
        {
          catchupSource: "https://replay.example/{streamId}",
          streams: [{ url: "http://other/stream.ts" }],
        },
        { start: START, stop: STOP },
        { nowSec },
      ),
    ).toBeNull();
    expect(
      resolveBhavinCatchupUrl(
        { streams: [{ url: "http://other/stream.ts" }] },
        { start: START, stop: STOP },
        {
          nowSec,
          template: "https://replay.example/a?from={start}&to={end}",
        },
      ),
    ).toBe(`https://replay.example/a?from=${START}&to=${STOP}`);
  });
});
