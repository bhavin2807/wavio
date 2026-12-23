import {
  findChannelByNumber,
  parseChannelNumber,
} from "@/services/bhavinChannelJump";

describe("bhavin live TV channel number jump", () => {
  const channels = [
    { id: "a", num: 101 },
    { id: "b", num: 205 },
  ];

  it("parses channel numbers and rejects bad input", () => {
    expect(parseChannelNumber(" 101 ")).toBe(101);
    expect(parseChannelNumber("#205")).toBe(205);
    expect(parseChannelNumber("0")).toBeNull();
    expect(parseChannelNumber("abc")).toBeNull();
    expect(parseChannelNumber("12a")).toBeNull();
    expect(parseChannelNumber("")).toBeNull();
    expect(parseChannelNumber("1234567")).toBeNull();
  });

  it("finds a channel by its number", () => {
    expect(findChannelByNumber(channels, "205")?.id).toBe("b");
    expect(findChannelByNumber(channels, "#101")?.id).toBe("a");
    expect(findChannelByNumber(channels, "999")).toBeNull();
    expect(findChannelByNumber(channels, "x")).toBeNull();
    expect(findChannelByNumber([], "101")).toBeNull();
  });
});
