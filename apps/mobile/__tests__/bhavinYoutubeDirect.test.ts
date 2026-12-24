jest.mock("react-native", () => ({ Platform: { OS: "android" } }));

import {
  resolveDirectYouTubeStream,
  type YouTubeVideoCapabilities,
} from "@/services/bhavinYoutubeDirect";

function payloadWithFormats() {
  return {
    playabilityStatus: { status: "OK" },
    videoDetails: { lengthSeconds: "300" },
    streamingData: {
      hlsManifestUrl: "https://example.com/hls.m3u8",
      adaptiveFormats: [
        {
          itag: 313,
          url: "https://v/vp9-2160",
          mimeType: 'video/webm; codecs="vp09.00.50.08"',
          width: 3840,
          height: 2160,
          fps: 30,
          bitrate: 12000000,
        },
        {
          itag: 401,
          url: "https://v/av1-2160",
          mimeType: 'video/mp4; codecs="av01.0.12M.08"',
          width: 3840,
          height: 2160,
          fps: 30,
          bitrate: 11000000,
        },
        {
          itag: 137,
          url: "https://v/avc-1080",
          mimeType: 'video/mp4; codecs="avc1.640028"',
          width: 1920,
          height: 1080,
          fps: 30,
          bitrate: 4000000,
        },
        {
          itag: 248,
          url: "https://v/vp9-1080",
          mimeType: 'video/webm; codecs="vp09.00.40.08"',
          width: 1920,
          height: 1080,
          fps: 30,
          bitrate: 2500000,
        },
        {
          itag: 140,
          url: "https://a/aac",
          mimeType: 'audio/mp4; codecs="mp4a.40.2"',
          bitrate: 128000,
        },
      ],
    },
  };
}

const fullHdOnlyCaps: YouTubeVideoCapabilities = {
  avc: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
  hevc: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
  vp9: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
  av1: { hardware: false, maxHeight: 2160, maxHeight60: 0 },
};

const fourKCaps: YouTubeVideoCapabilities = {
  avc: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
  hevc: { hardware: true, maxHeight: 2160, maxHeight60: 2160 },
  vp9: { hardware: true, maxHeight: 2160, maxHeight60: 2160 },
  av1: { hardware: true, maxHeight: 2160, maxHeight60: 2160 },
};

describe("resolveDirectYouTubeStream", () => {
  const originalFetch = globalThis.fetch;

  function mockVideo() {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => payloadWithFormats(),
    }) as unknown as typeof fetch;
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("picks H.264 1080p when no hardware report is given", async () => {
    mockVideo();
    const stream = await resolveDirectYouTubeStream("safeTest1234", 2160);

    expect(globalThis.fetch).toHaveBeenCalled();
    expect(stream?.videoUrl).toBe("https://v/avc-1080");
    expect(stream?.audioUrl).toBe("https://a/aac");
    expect(stream?.qualityLabel).toBe("FHD 1080P");
  });

  it("plays 4K VP9 when hardware VP9 decoding supports 2160p", async () => {
    mockVideo();
    const stream = await resolveDirectYouTubeStream(
      "vp9FourK1234",
      2160,
      fourKCaps,
    );

    expect(stream?.videoUrl).toBe("https://v/vp9-2160");
    expect(stream?.height).toBe(2160);
    expect(stream?.qualityLabel).toBe("4K 2160P");
  });

  it("stays at FHD when hardware stops at 1080p", async () => {
    mockVideo();
    const stream = await resolveDirectYouTubeStream(
      "fullHdCap1234",
      2160,
      fullHdOnlyCaps,
    );

    expect(stream?.height).toBe(1080);
    expect(stream?.qualityLabel).toBe("FHD 1080P");
    expect(stream?.videoUrl).toBe("https://v/avc-1080");
  });

  it("respects a 1080p quality cap even on 4K hardware", async () => {
    mockVideo();
    const stream = await resolveDirectYouTubeStream(
      "capFullHd1234",
      1080,
      fourKCaps,
    );

    expect(stream?.height).toBe(1080);
    expect(stream?.qualityLabel).toBe("FHD 1080P");
  });

  it("adds VP9 1080p60 over 30fps H.264 when its decoder supports 60fps", async () => {
    const payload = payloadWithFormats();
    payload.streamingData.adaptiveFormats.push({
      itag: 303,
      url: "https://v/vp9-1080-60",
      mimeType: 'video/webm; codecs="vp09.00.40.08"',
      width: 1920,
      height: 1080,
      fps: 60,
      bitrate: 4000000,
    });
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => payload,
    }) as unknown as typeof fetch;

    const stream = await resolveDirectYouTubeStream(
      "vp9Sixty1234",
      2160,
      fullHdOnlyCaps,
    );

    expect(stream?.videoUrl).toBe("https://v/vp9-1080-60");
    expect(stream?.height).toBe(1080);
    expect(stream?.qualityLabel).toBe("FHD 1080P");
  });

  it("uses the bundled VP9 decoder for 1080p when hardware VP9 is missing", async () => {
    const payload = payloadWithFormats();
    payload.streamingData.adaptiveFormats = [
      {
        itag: 248,
        url: "https://v/vp9-1080",
        mimeType: 'video/webm; codecs="vp09.00.40.08"',
        width: 1920,
        height: 1080,
        fps: 30,
        bitrate: 2500000,
      },
      {
        itag: 136,
        url: "https://v/avc-720",
        mimeType: 'video/mp4; codecs="avc1.4d401f"',
        width: 1280,
        height: 720,
        fps: 30,
        bitrate: 2000000,
      },
      {
        itag: 140,
        url: "https://a/aac",
        mimeType: 'audio/mp4; codecs="mp4a.40.2"',
        bitrate: 128000,
      },
    ];
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => payload,
    }) as unknown as typeof fetch;

    const bundledVp9Caps: YouTubeVideoCapabilities = {
      avc: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
      hevc: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
      vp9: {
        hardware: false,
        maxHeight: 1080,
        maxHeight60: 720,
        bundled: true,
      },
    };

    const stream = await resolveDirectYouTubeStream(
      "bundledVp91234",
      2160,
      bundledVp9Caps,
    );

    expect(stream?.videoUrl).toBe("https://v/vp9-1080");
    expect(stream?.height).toBe(1080);
    expect(stream?.qualityLabel).toBe("FHD 1080P");
  });

  it("keeps plain software decoders without a bundled codec at 720p", async () => {
    const payload = payloadWithFormats();
    payload.streamingData.adaptiveFormats = [
      {
        itag: 248,
        url: "https://v/vp9-1080",
        mimeType: 'video/webm; codecs="vp09.00.40.08"',
        width: 1920,
        height: 1080,
        fps: 30,
        bitrate: 2500000,
      },
      {
        itag: 136,
        url: "https://v/avc-720",
        mimeType: 'video/mp4; codecs="avc1.4d401f"',
        width: 1280,
        height: 720,
        fps: 30,
        bitrate: 2000000,
      },
      {
        itag: 140,
        url: "https://a/aac",
        mimeType: 'audio/mp4; codecs="mp4a.40.2"',
        bitrate: 128000,
      },
    ];
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => payload,
    }) as unknown as typeof fetch;

    const softwareCaps: YouTubeVideoCapabilities = {
      avc: { hardware: true, maxHeight: 1080, maxHeight60: 1080 },
      vp9: { hardware: false, maxHeight: 1080, maxHeight60: 720 },
    };

    const stream = await resolveDirectYouTubeStream(
      "plainSoft1234",
      2160,
      softwareCaps,
    );

    expect(stream?.videoUrl).toBe("https://v/avc-720");
    expect(stream?.height).toBe(720);
  });
});
