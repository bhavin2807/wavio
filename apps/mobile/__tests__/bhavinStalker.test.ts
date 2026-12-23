import {
  buildStalkerHeaders,
  buildStalkerPseudoUrl,
  normaliseStalkerMac,
  normaliseStalkerPortalUrl,
  parseStalkerChannelList,
  parseStalkerCreateLink,
  parseStalkerGenres,
  parseStalkerPseudoUrl,
  parseStalkerToken,
} from "@/services/bhavinStalker";

describe("bhavin stalker portal helpers", () => {
  it("normalises MAC addresses and portal URLs", () => {
    expect(normaliseStalkerMac("00:1a:79:ab:cd:ef")).toBe("00:1A:79:AB:CD:EF");
    expect(normaliseStalkerMac("001a79abcdef")).toBe("00:1A:79:AB:CD:EF");
    expect(normaliseStalkerMac("00:1a:79:ab:cd")).toBeNull();
    expect(normaliseStalkerPortalUrl("portal.example.com:8080/c/")).toBe(
      "http://portal.example.com:8080",
    );
    expect(
      normaliseStalkerPortalUrl("https://portal.example.com/portal.php"),
    ).toBe("https://portal.example.com");
    expect(normaliseStalkerPortalUrl("")).toBeNull();
  });

  it("sends the MAG cookie and user agent", () => {
    const h = buildStalkerHeaders("00:1A:79:AB:CD:EF");
    expect(h.Cookie).toContain("mac=00:1A:79:AB:CD:EF");
    expect(h.Cookie).toContain("stb_lang=en");
    expect(h["User-Agent"]).toContain("QtEmbedded");
  });

  it("parses handshake, genres and create_link responses", () => {
    expect(parseStalkerToken({ js: { token: "abc" } })).toBe("abc");
    expect(parseStalkerToken({ js: { random: "x" } })).toBeNull();
    expect(
      parseStalkerGenres({
        js: [
          { id: "1", title: "News" },
          { id: "2", title: "Sports" },
        ],
      }),
    ).toEqual({ "1": "News", "2": "Sports" });
    expect(
      parseStalkerCreateLink({
        js: { cmd: "ffmpeg http://cdn.example.com/live/user/pass/101.ts" },
      }),
    ).toBe("http://cdn.example.com/live/user/pass/101.ts");
    expect(parseStalkerCreateLink({ js: {} })).toBeNull();
  });

  it("round-trips the stalker pseudo URL", () => {
    const pseudo = buildStalkerPseudoUrl(
      "http://portal.example.com",
      "ffmpeg http://localhost/ch/101_",
    );
    expect(pseudo.startsWith("stalker://play?")).toBe(true);
    expect(parseStalkerPseudoUrl(pseudo)).toEqual({
      portal: "http://portal.example.com",
      cmd: "ffmpeg http://localhost/ch/101_",
    });
    expect(parseStalkerPseudoUrl("http://other")).toBeNull();
  });

  it("maps portal channels into IPTV channels", () => {
    const portalUrl = "http://portal.example.com";
    const out = parseStalkerChannelList(
      {
        js: {
          data: [
            {
              id: "101",
              name: "Star Plus",
              number: "5",
              cmd: "ffmpeg http://localhost/ch/101_",
              tv_genre_id: "1",
              logo: "/logos/star.png",
              xmltv_id: "StarPlus.in",
            },
            {
              id: "102",
              name: "No Stream",
              cmd: "",
              tv_genre_id: "1",
            },
          ],
        },
      },
      { portalUrl, genres: { "1": "Hindi" } },
    );
    expect(out.channels).toHaveLength(1);
    const ch = out.channels[0];
    expect(ch.id).toBe("stalker_101");
    expect(ch.name).toBe("Star Plus");
    expect(ch.num).toBe(5);
    expect(ch.group).toBe("Hindi");
    expect(ch.logo).toBe("http://portal.example.com/logos/star.png");
    expect(ch.tvgId).toBe("StarPlus.in");
    expect(ch.streams[0].url.startsWith("stalker://play?")).toBe(true);
    expect(out.groups).toEqual([{ name: "Hindi", count: 1 }]);
  });
});
