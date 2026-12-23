import {
  cleanChannelList,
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
