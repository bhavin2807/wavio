import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";
import {
  type BhavinStreamHealthMap,
  boostMultiProviderChannels,
  channelMatchesId,
  channelWorkingProviderCount,
  isSameChannel,
  isStreamCurrentlyDead,
  mergeDuplicateChannels,
  normaliseChannelName,
  orderStreamsByHealth,
  recordStreamHealth,
  sortChannelsByWorkingProviders,
  streamHealthKey,
  streamHealthScore,
  streamProviderId,
} from "@/services/bhavinStreamRedundancy";

const NOW = 1_700_000_000_000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function channel(partial: Partial<BhavinIptvChannel>): BhavinIptvChannel {
  return {
    id: "ch1",
    num: 1,
    name: "Colors",
    group: "Hindi",
    logo: "",
    tvgId: "",
    quality: "HD",
    streams: [
      {
        url: "http://prov-a.example/live/colors.ts",
        label: "A",
        quality: "HD",
        isPrimary: true,
      },
    ],
    backupCount: 0,
    ...partial,
  };
}

function stream(url: string) {
  return { url, label: url, quality: "HD", isPrimary: false };
}

describe("normaliseChannelName", () => {
  it("ignores quality tags, numbering and punctuation", () => {
    expect(normaliseChannelName("123 | Star Plus HD")).toBe("star plus");
    expect(normaliseChannelName("STAR PLUS [FHD]")).toBe("star plus");
    expect(normaliseChannelName("Star-Plus 1080p")).toBe("star plus");
  });

  it("keeps regional and variant words", () => {
    expect(normaliseChannelName("BBC One London HD")).toBe("bbc one london");
    expect(normaliseChannelName("Colors (UK)")).toBe("colors uk");
    expect(normaliseChannelName("Star Plus Gold")).toBe("star plus gold");
  });
});

describe("isSameChannel", () => {
  it("merges on equal EPG id even across groups/names", () => {
    expect(
      isSameChannel(
        { name: "Colors HD", tvgId: "colors.in" },
        { name: "Colors", tvgId: "colors.hd.in" },
      ),
    ).toBe(true);
  });

  it("does not merge distinct regional variants with different EPG ids", () => {
    expect(
      isSameChannel(
        { name: "HBO", tvgId: "hbo.us" },
        { name: "HBO", tvgId: "hbo.asia" },
      ),
    ).toBe(false);
    expect(
      isSameChannel(
        { name: "BBC One London", tvgId: "" },
        { name: "BBC One", tvgId: "" },
      ),
    ).toBe(false);
  });

  it("merges quality variants by name when EPG ids do not contradict", () => {
    expect(
      isSameChannel(
        { name: "Zee TV HD", tvgId: "zeetv.in" },
        { name: "Zee TV", tvgId: "" },
      ),
    ).toBe(true);
  });
});

describe("mergeDuplicateChannels", () => {
  it("gives a single-provider channel backups from its duplicate", () => {
    const merged = mergeDuplicateChannels(
      [
        channel({ id: "server1", name: "Colors HD", tvgId: "colors.in" }),
        channel({
          id: "ace1",
          name: "Colors",
          group: "ACE PLAY2",
          tvgId: "colors.in",
          streams: [stream("http://prov-b.example/colors.m3u8")],
        }),
        channel({
          id: "other",
          name: "Colors UK",
          tvgId: "colors.uk",
          streams: [stream("http://prov-c.example/colors-uk.m3u8")],
        }),
      ],
      {},
      NOW,
    );
    expect(merged).toHaveLength(2);
    const colors = merged[0];
    expect(colors?.id).toBe("server1");
    expect(colors?.aliasIds).toEqual(["ace1"]);
    expect(colors?.streams.map((s) => s.url)).toEqual([
      "http://prov-a.example/live/colors.ts",
      "http://prov-b.example/colors.m3u8",
    ]);
    expect(colors?.backupCount).toBe(1);
    expect(colors?.providerCount).toBe(2);
    expect(channelMatchesId(colors as BhavinIptvChannel, "ace1")).toBe(true);
  });

  it("dedupes identical URLs and recomputes an accurate backupCount", () => {
    const merged = mergeDuplicateChannels(
      [
        channel({
          backupCount: 9,
          streams: [
            stream("http://prov-a.example/colors.ts"),
            stream("http://prov-a.example/colors.ts"),
            stream("http://prov-a.example/colors2.ts"),
          ],
        }),
      ],
      {},
      NOW,
    );
    expect(merged[0]?.streams).toHaveLength(2);
    expect(merged[0]?.backupCount).toBe(1);
    // Two links, one provider.
    expect(merged[0]?.providerCount).toBe(1);
  });

  it("fills missing logo/EPG from duplicates and keeps quality variants as streams", () => {
    const merged = mergeDuplicateChannels(
      [
        channel({
          id: "a",
          name: "Zee TV",
          streams: [stream("http://a.example/zee-sd.ts")],
        }),
        channel({
          id: "b",
          name: "Zee TV FHD",
          logo: "logo.png",
          now: { title: "Show", start: 1, stop: 2 },
          streams: [stream("http://b.example/zee-fhd.ts")],
        }),
      ],
      {},
      NOW,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.logo).toBe("logo.png");
    expect(merged[0]?.now?.title).toBe("Show");
    expect(merged[0]?.streams).toHaveLength(2);
  });
});

describe("stream health", () => {
  it("keys health by hash, never the raw URL", () => {
    const url = "http://prov.example/live/user/pass/1.ts";
    expect(streamHealthKey(url)).not.toContain("pass");
    expect(streamHealthKey(url)).toBe(streamHealthKey(url));
  });

  it("remembers a working provider and demotes a dead link", () => {
    let health: BhavinStreamHealthMap = {};
    health = recordStreamHealth(health, "http://a.example/1.ts", true, NOW);
    health = recordStreamHealth(health, "http://b.example/1.ts", false, NOW);
    expect(
      streamHealthScore(health, "http://a.example/1.ts", NOW),
    ).toBeGreaterThan(0.5);
    expect(
      streamHealthScore(health, "http://b.example/1.ts", NOW),
    ).toBeLessThan(-0.5);
    expect(streamHealthScore(health, "http://c.example/1.ts", NOW)).toBe(0);
    expect(
      isStreamCurrentlyDead(health, "http://b.example/1.ts", NOW + HOUR),
    ).toBe(true);
    // Dead window expires: the provider gets retried later.
    expect(
      isStreamCurrentlyDead(health, "http://b.example/1.ts", NOW + 7 * HOUR),
    ).toBe(false);
  });

  it("decays old evidence toward neutral", () => {
    let health: BhavinStreamHealthMap = {};
    health = recordStreamHealth(health, "http://a.example/1.ts", false, NOW);
    const fresh = streamHealthScore(health, "http://a.example/1.ts", NOW);
    const old = streamHealthScore(
      health,
      "http://a.example/1.ts",
      NOW + 30 * DAY,
    );
    expect(Math.abs(old)).toBeLessThan(Math.abs(fresh));
  });

  it("a later success clears the dead state", () => {
    let health: BhavinStreamHealthMap = {};
    health = recordStreamHealth(health, "http://a.example/1.ts", false, NOW);
    health = recordStreamHealth(
      health,
      "http://a.example/1.ts",
      true,
      NOW + HOUR,
    );
    expect(
      isStreamCurrentlyDead(health, "http://a.example/1.ts", NOW + 2 * HOUR),
    ).toBe(false);
  });
});

describe("orderStreamsByHealth", () => {
  it("puts the remembered working provider first and the dead link last", () => {
    let health: BhavinStreamHealthMap = {};
    health = recordStreamHealth(health, "http://b.example/1.ts", true, NOW);
    health = recordStreamHealth(health, "http://a.example/1.ts", false, NOW);
    const ordered = orderStreamsByHealth(
      [
        stream("http://a.example/1.ts"),
        stream("http://c.example/1.ts"),
        stream("http://b.example/1.ts"),
      ],
      health,
      NOW,
    );
    expect(ordered.map((s) => s.url)).toEqual([
      "http://b.example/1.ts",
      "http://c.example/1.ts",
      "http://a.example/1.ts",
    ]);
  });

  it("interleaves providers so failover changes provider", () => {
    const ordered = orderStreamsByHealth(
      [
        stream("http://a.example/1.ts"),
        stream("http://a.example/2.ts"),
        stream("http://b.example/1.ts"),
      ],
      {},
      NOW,
    );
    expect(ordered.map((s) => streamProviderId(s.url))).toEqual([
      "a.example",
      "b.example",
      "a.example",
    ]);
  });

  it("unwraps proxy URLs for provider identity", () => {
    expect(
      streamProviderId(
        "https://ma.example/subsonic/bhavin/vpn-stream?url=http%3A%2F%2Fprov-a.example%2F1.ts",
      ),
    ).toBe("prov-a.example");
  });
});

describe("channel ordering favouring redundancy", () => {
  const single = channel({ id: "single", name: "Single" });
  const multi = channel({
    id: "multi",
    name: "Multi",
    streams: [
      stream("http://a.example/m.ts"),
      stream("http://b.example/m.ts"),
      stream("http://c.example/m.ts"),
    ],
  });

  it("counts working providers, excluding currently dead ones", () => {
    let health: BhavinStreamHealthMap = {};
    health = recordStreamHealth(health, "http://b.example/m.ts", false, NOW);
    health = recordStreamHealth(health, "http://c.example/m.ts", false, NOW);
    expect(channelWorkingProviderCount(multi, health, NOW)).toBe(1);
    expect(channelWorkingProviderCount(multi, {}, NOW)).toBe(3);
  });

  it("search ordering puts multi-provider first without hiding singles", () => {
    const sorted = sortChannelsByWorkingProviders([single, multi], {}, NOW);
    expect(sorted.map((c) => c.id)).toEqual(["multi", "single"]);
  });

  it("list boost floats multi-provider up a few places, keeps singles", () => {
    const filler = Array.from({ length: 10 }, (_, i) =>
      channel({ id: `f${i}`, name: `Filler ${i}` }),
    );
    const boosted = boostMultiProviderChannels(
      [...filler.slice(0, 5), multi, ...filler.slice(5), single],
      {},
      NOW,
    );
    expect(boosted).toHaveLength(12);
    expect(boosted.findIndex((c) => c.id === "multi")).toBeLessThan(5);
    expect(boosted.some((c) => c.id === "single")).toBe(true);
  });
});
