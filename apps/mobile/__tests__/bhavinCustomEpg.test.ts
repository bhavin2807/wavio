import {
  buildEpgIndex,
  currentAndNextFromProgrammes,
  enrichChannelsWithCustomEpg,
  getChannelProgrammesForModal,
  getChannelSchedule,
  getProgrammesForChannel,
  normaliseEpgName,
  parseXmltv,
  parseXmltvTime,
} from "@/services/bhavinCustomEpg";
import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<tv>
  <channel id="colors.in">
    <display-name>Colors HD</display-name>
    <display-name>Colors</display-name>
  </channel>
  <channel id="bbc.uk">
    <display-name>BBC One London</display-name>
  </channel>
  <programme start="20261223120000 +0000" stop="20261223130000 +0000" channel="colors.in">
    <title>Show A &amp; B</title>
    <desc>Morning show</desc>
  </programme>
  <programme start="20261223130000 +0000" stop="20261223140000 +0000" channel="colors.in">
    <title><![CDATA[Show C]]></title>
    <desc><![CDATA[Afternoon <b>special</b>]]></desc>
  </programme>
  <programme start="20261223150000 +0000" stop="20261223160000 +0000" channel="colors.in">
    <title>Evening Show</title>
  </programme>
  <programme start="20261223120000 +0000" stop="20261223123000 +0000" channel="bbc.uk">
    <title>News</title>
  </programme>
</tv>`;

const T12 = Date.UTC(2026, 11, 23, 12, 0, 0) / 1000;

function channel(
  overrides: Partial<BhavinIptvChannel> = {},
): BhavinIptvChannel {
  return {
    id: "srv_1",
    num: 1,
    name: "Colors",
    group: "Entertainment",
    logo: "",
    tvgId: "colors.in",
    quality: "HD",
    streams: [
      {
        url: "http://p/1.ts",
        label: "Primary",
        quality: "HD",
        isPrimary: true,
      },
    ],
    backupCount: 0,
    ...overrides,
  };
}

describe("bhavin custom XMLTV EPG", () => {
  it("parses XMLTV times in UTC and with numeric offsets", () => {
    expect(parseXmltvTime("20261223120000 +0000")).toBe(T12);
    expect(parseXmltvTime("20261223120000 +0530")).toBe(T12 - 5.5 * 3600);
    expect(parseXmltvTime("20261223120000")).toBe(T12);
    expect(parseXmltvTime("bad")).toBeNull();
  });

  it("parses channels and programmes with entities and CDATA", () => {
    const guide = parseXmltv(XML);
    expect(guide.channels).toHaveLength(2);
    expect(guide.channels[0].names).toEqual(["Colors HD", "Colors"]);
    expect(guide.programmes).toHaveLength(4);
    const showA = guide.programmes.find((p) => p.title === "Show A & B");
    const showC = guide.programmes.find((p) => p.title === "Show C");
    expect(showA?.start).toBe(T12);
    expect(showA?.stop).toBe(T12 + 3600);
    expect(showC?.desc).toBe("Afternoon <b>special</b>");
    expect(guide.programmes.map((p) => p.start)).toEqual([
      T12,
      T12,
      T12 + 3600,
      T12 + 3 * 3600,
    ]);
  });

  it("normalises quality suffixes out of channel names", () => {
    expect(normaliseEpgName("Colors HD")).toBe("colors");
    expect(normaliseEpgName("Zee TV HD")).toBe("zeetv");
    expect(normaliseEpgName("Zee TV")).toBe("zeetv");
    expect(normaliseEpgName("Sky Sports FHD")).toBe("skysports");
  });

  it("matches programmes by tvgId first, then by normalised name", () => {
    const index = buildEpgIndex(parseXmltv(XML));
    const byTvg = getProgrammesForChannel(index, {
      tvgId: "Colors.IN",
      name: "Some Other Name",
    });
    expect(byTvg).toHaveLength(3);
    const byName = getProgrammesForChannel(index, {
      tvgId: "",
      name: "Colors HD",
    });
    expect(byName).toHaveLength(3);
    expect(
      getProgrammesForChannel(index, { tvgId: "", name: "Unknown" }),
    ).toHaveLength(0);
  });

  it("computes live progress and the next programme", () => {
    const now = T12 + 1800;
    const progs = parseXmltv(XML).programmes.filter(
      (p) => p.channel === "colors.in",
    );
    const { now: live, next } = currentAndNextFromProgrammes(progs, now);
    expect(live?.title).toBe("Show A & B");
    expect(live?.isLive).toBe(true);
    expect(live?.progress).toBeCloseTo(0.5, 5);
    expect(next?.title).toBe("Show C");
    expect(next?.isLive).toBeUndefined();

    const atStartOfC = currentAndNextFromProgrammes(progs, T12 + 3600);
    expect(atStartOfC.now?.title).toBe("Show C");
    expect(atStartOfC.next?.title).toBe("Evening Show");
  });

  it("enriches channels with live and next data from the custom guide", () => {
    const guide = parseXmltv(XML);
    const now = T12 + 1800;
    const result = enrichChannelsWithCustomEpg(
      [
        channel(),
        channel({ id: "srv_2", name: "Unmatched", tvgId: "nope.in" }),
      ],
      guide,
      now,
    );
    expect(result.matched).toBe(1);
    expect(result.channels[0].now?.title).toBe("Show A & B");
    expect(result.channels[0].next?.title).toBe("Show C");
    expect(result.channels[1].now).toBeUndefined();
  });

  it("builds modal and grid schedules including past programmes", () => {
    const guide = parseXmltv(XML);
    const now = T12 + 3.5 * 3600;
    const modal = getChannelProgrammesForModal(guide, channel(), now);
    expect(modal.map((p) => p.title)).toEqual([
      "Show A & B",
      "Show C",
      "Evening Show",
    ]);
    const index = buildEpgIndex(guide);
    const grid = getChannelSchedule(
      index,
      channel(),
      now - 6 * 3600,
      now + 24 * 3600,
      now,
    );
    expect(grid).toHaveLength(3);
    expect(grid[0].isLive).toBeUndefined();
    expect(grid[2].isLive).toBe(true);
    expect(grid[2].title).toBe("Evening Show");
  });
});
