jest.mock("react-native", () => ({ Platform: { OS: "android" } }));

import { resolveDirectYouTubeStream } from "@/services/bhavinYoutubeDirect";

describe("resolveDirectYouTubeStream", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("picks H.264 1080p on Android over higher VP9 and AV1 formats", async () => {
    const payload = {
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
            bitrate: 12000000,
          },
          {
            itag: 401,
            url: "https://v/av1-2160",
            mimeType: 'video/mp4; codecs="av01.0.12M.08"',
            width: 3840,
            height: 2160,
            bitrate: 11000000,
          },
          {
            itag: 137,
            url: "https://v/avc-1080",
            mimeType: 'video/mp4; codecs="avc1.640028"',
            width: 1920,
            height: 1080,
            bitrate: 4000000,
          },
          {
            itag: 248,
            url: "https://v/vp9-1080",
            mimeType: 'video/webm; codecs="vp09.00.40.08"',
            width: 1920,
            height: 1080,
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
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => payload,
    }) as unknown as typeof fetch;

    const stream = await resolveDirectYouTubeStream("avcTest1234", 2160);

    expect(globalThis.fetch).toHaveBeenCalled();
    expect(stream?.videoUrl).toBe("https://v/avc-1080");
    expect(stream?.audioUrl).toBe("https://a/aac");
    expect(stream?.qualityLabel).toBe("1080P HD");
  });
});
