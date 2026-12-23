import {
  applyChannelOverrides,
  cleanChannelList,
  normaliseChannelOverride,
  setChannelOverride,
  stripChannelTags,
} from "@/services/bhavinChannelTools";
import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";

describe("bhavin channel name cleanup", () => {
  it("removes quality and backup tags", () => {
    expect(stripChannelTags("123 | Star Plus HD")).toBe("Star Plus");
    expect(stripChannelTags("Colors [FHD]")).toBe("Colors");
    expect(stripChannelTags("Sony Ten 1 HD [Backup]")).toBe("Sony Ten 1");
    expect(stripChannelTags("Zee TV 1080p")).toBe("Zee TV");
    expect(stripChannelTags("Star Sports 1 HD HEVC")).toBe("Star Sports 1");
  });

  it("keeps meaningful words and regional names", () => {
    expect(stripChannelTags("Star Gold")).toBe("Star Gold");
    expect(stripChannelTags("Star Plus Gold")).toBe("Star Plus Gold");
    expect(stripChannelTags("BBC One London HD")).toBe("BBC One London");
    expect(stripChannelTags("Colors (UK)")).toBe("Colors (UK)");
    expect(stripChannelTags("&TV HD")).toBe("&TV");
  });

  it("does not return an empty name and leaves plain names alone", () => {
    expect(stripChannelTags("4K")).toBe("4K");
    expect(stripChannelTags("News 24")).toBe("News 24");
    expect(stripChannelTags("")).toBe("");
  });

  it("applies name, number and logo overrides if valid", () => {
    expect(normaliseChannelOverride({})).toEqual({});
    expect(
      normaliseChannelOverride({
        name: "  My TV ",
        num: 12.6,
        logo: "ftp://x",
      }),
    ).toEqual({ name: "My TV", num: 13 });
    expect(
      normaliseChannelOverride({ logo: "https://cdn.example.com/a.png" }),
    ).toEqual({ logo: "https://cdn.example.com/a.png" });
    const map = setChannelOverride({}, "ch1", {
      name: "My TV",
      num: 7,
    });
    expect(map).toEqual({ ch1: { name: "My TV", num: 7 } });
    expect(setChannelOverride(map, "ch1", {})).toEqual({});
    const ch = {
      id: "ch1",
      num: 1,
      name: "Old",
      group: "Hindi",
      logo: "",
      tvgId: "",
      quality: "HD",
      streams: [],
      backupCount: 0,
    } satisfies BhavinIptvChannel;
    const out = applyChannelOverrides([ch], map);
    expect(out[0].name).toBe("My TV");
    expect(out[0].num).toBe(7);
    expect(out[0].logo).toBe("");
  });

  it("cleans a channel list without changing other fields", () => {
    const ch = {
      id: "ch1",
      num: 1,
      name: "101 | Star Plus HD",
      group: "Hindi",
      logo: "",
      tvgId: "",
      quality: "HD",
      streams: [],
      backupCount: 0,
    } satisfies BhavinIptvChannel;
    const out = cleanChannelList([ch]);
    expect(out[0].name).toBe("Star Plus");
    expect(out[0].id).toBe("ch1");
    expect(out[0].streams).toBe(ch.streams);
  });
});
