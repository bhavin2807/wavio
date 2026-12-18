import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";
import {
  favouriteNowNext,
  findTrackByLanguage,
  languagePreferenceFromTrack,
  matchChannelsByNameTokens,
  pickPinnedChannels,
  sortTonightSports,
  streamHealthLine,
  upcomingReminders,
} from "@/services/bhavinTonight";
import type { BhavinSportsEvent } from "@/services/bhavinV5Hub";

function channel(
  partial: Partial<BhavinIptvChannel> & { id: string; name: string },
): BhavinIptvChannel {
  return {
    num: 0,
    group: "",
    logo: "",
    tvgId: "",
    quality: "HD",
    streams: [
      { url: "http://x/1.ts", label: "Main", quality: "HD", isPrimary: true },
    ],
    backupCount: 0,
    now: null,
    next: null,
    ...partial,
  };
}

function event(
  partial: Partial<BhavinSportsEvent> & { id: string },
): BhavinSportsEvent {
  return {
    leagueId: "l",
    leagueName: "League",
    sport: "soccer",
    name: "A vs B",
    status: "pre",
    statusText: "",
    startTime: "2026-12-18T20:00:00Z",
    homeTeam: "A",
    awayTeam: "B",
    homeScore: "",
    awayScore: "",
    homeLogo: "",
    awayLogo: "",
    broadcasts: [],
    channels: [],
    highlightQuery: "",
    ...partial,
  };
}

describe("matchChannelsByNameTokens", () => {
  const channels = [
    channel({
      id: "1",
      name: "Star Sports 1",
      group: "Sports",
      now: { title: "India vs Australia Live", start: 0, stop: 1 },
    }),
    channel({ id: "2", name: "Sky Sports Football", group: "Sports" }),
    channel({ id: "3", name: "Colors Gujarati", group: "Gujarati" }),
  ];

  it("matches a fixture to the channel showing it in the EPG", () => {
    const hits = matchChannelsByNameTokens(channels, [
      "India",
      "Australia",
      "Star Sports",
    ]);
    expect(hits[0]?.id).toBe("1");
  });

  it("matches broadcast names and returns nothing for unrelated terms", () => {
    expect(matchChannelsByNameTokens(channels, ["Sky Sports"])[0]?.id).toBe(
      "2",
    );
    expect(matchChannelsByNameTokens(channels, ["Zebra", "Quokka"])).toEqual(
      [],
    );
  });
});

describe("Tonight channel picks", () => {
  const channels = [
    channel({
      id: "a",
      name: "A",
      now: { title: "Show A", start: 0, stop: 1 },
    }),
    channel({ id: "b", name: "B" }),
    channel({
      id: "c",
      name: "C",
      next: { title: "Show C", start: 10, stop: 20 },
    }),
  ];

  it("pins favourites in saved order, else recents", () => {
    expect(
      pickPinnedChannels(channels, ["c", "a"], ["b"]).pinned.map((c) => c.id),
    ).toEqual(["c", "a"]);
    const fallback = pickPinnedChannels(channels, [], ["b", "a"]);
    expect(fallback.usedRecents).toBe(true);
    expect(fallback.pinned.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("now/next prefers favourites with EPG", () => {
    expect(favouriteNowNext(channels, ["b", "c"]).map((c) => c.id)).toEqual([
      "c",
    ]);
    expect(favouriteNowNext(channels, []).map((c) => c.id)).toEqual(["a"]);
  });
});

describe("upcomingReminders", () => {
  it("keeps just-started and tonight reminders, sorted", () => {
    const now = 1_000_000;
    const reminders = [
      {
        id: "old",
        channelId: "a",
        channelName: "A",
        title: "Old",
        startSec: now - 7200,
      },
      {
        id: "soon",
        channelId: "a",
        channelName: "A",
        title: "Soon",
        startSec: now + 3600,
      },
      {
        id: "live",
        channelId: "a",
        channelName: "A",
        title: "Live",
        startSec: now - 600,
      },
      {
        id: "far",
        channelId: "a",
        channelName: "A",
        title: "Far",
        startSec: now + 48 * 3600,
      },
    ];
    expect(upcomingReminders(reminders, now).map((r) => r.id)).toEqual([
      "live",
      "soon",
    ]);
  });
});

describe("sortTonightSports", () => {
  it("puts live first, then followed teams, then kick-off", () => {
    const events = [
      event({ id: "later", startTime: "2026-12-18T21:00:00Z" }),
      event({
        id: "mine",
        homeTeam: "Arsenal",
        startTime: "2026-12-18T22:00:00Z",
      }),
      event({ id: "live", status: "in", startTime: "2026-12-18T18:00:00Z" }),
      event({ id: "done", status: "post", startTime: "2026-12-18T15:00:00Z" }),
    ];
    expect(sortTonightSports(events, ["Arsenal"]).map((e) => e.id)).toEqual([
      "live",
      "mine",
      "later",
      "done",
    ]);
  });
});

describe("remembered languages", () => {
  const tracks = [
    { language: "eng", label: "English", selected: true },
    { language: "hin", label: "Hindi 5.1", selected: false },
    { label: "Gujarati", selected: false },
  ];

  it("finds tracks by code or label", () => {
    expect(findTrackByLanguage(tracks, "hi")?.label).toBe("Hindi 5.1");
    expect(findTrackByLanguage(tracks, "gu")?.label).toBe("Gujarati");
    expect(findTrackByLanguage(tracks, "auto")).toBeNull();
    expect(findTrackByLanguage(tracks, "off")).toBeNull();
  });

  it("normalises a chosen track to a storable code", () => {
    expect(languagePreferenceFromTrack("hin", "Hindi")).toBe("hi");
    expect(languagePreferenceFromTrack(undefined, "English (SDH)")).toBe("en");
  });
});

describe("streamHealthLine", () => {
  it("describes route, backup and counters in plain English", () => {
    expect(
      streamHealthLine({
        routeLabel: "HLS via VPN proxy",
        isBuffering: false,
        isPlaying: true,
        bufferCount: 2,
        reconnectCount: 1,
        sourceIndex: 1,
        sourceCount: 3,
        routeIndex: 1,
        routeCount: 4,
      }),
    ).toBe(
      "Playing smoothly · HLS via VPN proxy · route 2 of 4 · backup stream 2 of 3 · buffered 2 times · reconnected 1 time",
    );
    expect(
      streamHealthLine({
        routeLabel: "TS direct",
        isBuffering: true,
        isPlaying: false,
        bufferCount: 0,
        reconnectCount: 0,
        sourceIndex: 0,
        sourceCount: 1,
        routeIndex: 0,
        routeCount: 1,
      }),
    ).toBe("Buffering… · TS direct");
  });
});
