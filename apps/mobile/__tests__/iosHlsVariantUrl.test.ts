jest.mock("@/services/bhavinMa", () => ({
  getBhavinMaSession: jest.fn(async () => null),
}));

import {
  describeStreamRoute,
  iosHlsVariantUrl,
} from "@/services/bhavinMediaHub";

describe("iosHlsVariantUrl", () => {
  it("rewrites Xtream .ts live URLs to .m3u8, preserving query", () => {
    expect(
      iosHlsVariantUrl("http://panel.example:8080/live/user/pass/123.ts"),
    ).toBe("http://panel.example:8080/live/user/pass/123.m3u8");
    expect(
      iosHlsVariantUrl(
        "http://panel.example/live/user/pass/123.ts?token=a%20b",
      ),
    ).toBe("http://panel.example/live/user/pass/123.m3u8?token=a%20b");
  });

  it("appends .m3u8 to extensionless Xtream live paths", () => {
    expect(
      iosHlsVariantUrl("http://panel.example:8080/live/user/pass/123"),
    ).toBe("http://panel.example:8080/live/user/pass/123.m3u8");
  });

  it("rewrites output=ts to output=m3u8", () => {
    expect(iosHlsVariantUrl("http://panel.example/get.php?u=x&output=ts")).toBe(
      "http://panel.example/get.php?u=x&output=m3u8",
    );
  });

  it("returns null when no HLS variant applies", () => {
    expect(
      iosHlsVariantUrl("http://panel.example/live/user/pass/123.m3u8"),
    ).toBeNull();
    expect(iosHlsVariantUrl("http://panel.example/movie/1.mp4")).toBeNull();
    expect(iosHlsVariantUrl("rtmp://panel.example/live/1")).toBeNull();
    expect(iosHlsVariantUrl("")).toBeNull();
  });
});

describe("describeStreamRoute", () => {
  it("labels HLS/TS and VPN proxy routes", () => {
    expect(describeStreamRoute("http://p/live/u/p/1.m3u8")).toBe("HLS direct");
    expect(describeStreamRoute("http://p/live/u/p/1.ts")).toBe("TS direct");
    expect(
      describeStreamRoute(
        "https://ma.bhavin.lat/subsonic/bhavin/vpn-stream?url=http%3A%2F%2Fp%2F1.m3u8",
      ),
    ).toBe("HLS via VPN proxy");
  });
});
