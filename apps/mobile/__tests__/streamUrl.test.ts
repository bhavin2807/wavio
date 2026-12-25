jest.mock("@/modules/ssl-trust", () => ({
  resolveServerBase: (url: string) => url,
}));

jest.mock("@/services/jellyfin/streaming", () => ({
  streamUrl: () => "jellyfin-stream",
  hlsStreamUrl: () => "jellyfin-hls",
  downloadUrl: () => "jellyfin-download",
}));

jest.mock("@/services/local/keys", () => ({
  parseLocalPodcastEpisodeId: () => null,
  parseLocalTrackId: () => null,
}));

// Stand-in for the real resolver (covered in network.test.ts): "same" and Wi-Fi
// fall through to the Wi-Fi format, cellular takes the cellular pick.
const netState = { isCellular: false };
jest.mock("@/services/network", () => ({
  getEffectiveMaxBitRate: (
    maxBitRate: number | null,
    cellularMaxBitRate: number | null,
  ) => (netState.isCellular ? (cellularMaxBitRate ?? maxBitRate) : maxBitRate),
  getEffectiveStreamingFormat: (format: string, cellularFormat: string) =>
    netState.isCellular && cellularFormat !== "same" ? cellularFormat : format,
}));

const authState = { serverType: "navidrome", url: "http://server" };
jest.mock("@/stores/auth", () => ({
  useAuthBase: {
    getState: () => ({
      serverType: authState.serverType,
      url: authState.url,
      username: "u",
      subsonicSalt: "salt",
      subsonicToken: "tok",
    }),
  },
}));

const appState = {
  maxBitRate: null as number | null,
  cellularMaxBitRate: null as number | null,
  streamingFormat: "raw",
  cellularStreamingFormat: "same",
};
jest.mock("@/stores/app", () => ({
  useAppBase: { getState: () => appState },
}));

const settingsState = { audioOutputMode: "hires_flac" };
jest.mock("@/stores/bhavinSettings", () => ({
  useBhavinSettingsBase: {
    getState: () => settingsState,
  },
}));

import { Platform } from "react-native";
import { streamUrl } from "@/services/backend/streaming";

function setPlatform(os: string) {
  (Platform as unknown as { OS: string }).OS = os;
}

function resetState() {
  authState.serverType = "navidrome";
  authState.url = "http://server";
  netState.isCellular = false;
  appState.maxBitRate = null;
  appState.cellularMaxBitRate = null;
  appState.streamingFormat = "raw";
  appState.cellularStreamingFormat = "same";
  settingsState.audioOutputMode = "hires_flac";
  setPlatform("android");
}

describe("streamUrl timeOffset", () => {
  beforeEach(resetState);

  it("appends timeOffset (floored) when positive", () => {
    expect(streamUrl("1", { timeOffset: 42.9 })).toContain("&timeOffset=42");
  });

  it("omits timeOffset when zero, negative or absent", () => {
    expect(streamUrl("1")).not.toContain("timeOffset");
    expect(streamUrl("1", { timeOffset: 0 })).not.toContain("timeOffset");
    expect(streamUrl("1", { timeOffset: -5 })).not.toContain("timeOffset");
  });

  it("does not append timeOffset for Jellyfin", () => {
    authState.serverType = "jellyfin";
    expect(streamUrl("1", { timeOffset: 42 })).not.toContain("timeOffset");
  });
});

describe("streamUrl transcoding params", () => {
  beforeEach(resetState);

  it("omits format for a raw stream so a bitrate cap can still downsample", () => {
    appState.cellularMaxBitRate = 128;
    netState.isCellular = true;
    const url = streamUrl("1");
    expect(url).not.toContain("format=");
    expect(url).toContain("&maxBitRate=128");
  });

  it("uses the cellular format on cellular", () => {
    appState.cellularStreamingFormat = "opus";
    netState.isCellular = true;
    expect(streamUrl("1")).toContain("&format=opus");
  });

  it("keeps the Wi-Fi format on Wi-Fi when a cellular format is set", () => {
    appState.streamingFormat = "raw";
    appState.cellularStreamingFormat = "opus";
    expect(streamUrl("1")).not.toContain("format=");
  });

  it("falls through to the Wi-Fi format on cellular when set to same", () => {
    appState.streamingFormat = "mp3";
    netState.isCellular = true;
    expect(streamUrl("1")).toContain("&format=mp3");
  });

  it("overrides the cellular format with the decode-error fallback", () => {
    appState.cellularStreamingFormat = "mp3";
    netState.isCellular = true;
    expect(streamUrl("1", { forceTranscode: true })).toContain("&format=opus");
  });
});

describe("streamUrl MA Hub fast start", () => {
  beforeEach(() => {
    resetState();
    authState.serverType = "opensubsonic";
    authState.url = "https://ma.bhavin.lat/subsonic";
  });

  it("asks for the original file on Android, not the 32/192 PCM stream", () => {
    const url = streamUrl("ma_1");
    expect(url).toContain("&format=raw&maxBitRate=0");
    expect(url).not.toContain("hires=");
  });

  it("keeps the raw request and timeOffset when resuming on Android", () => {
    const url = streamUrl("ma_1", { timeOffset: 42.9 });
    expect(url).toContain("&format=raw&maxBitRate=0");
    expect(url).toContain("&timeOffset=42");
    expect(url).not.toContain("hires=");
  });

  it("sends hires=32_192 only when the user picks that mode", () => {
    settingsState.audioOutputMode = "pcm_32_192";
    const url = streamUrl("ma_1");
    expect(url).toContain("&hires=32_192");
    expect(url).not.toContain("format=raw");
  });

  it("requests the original file on iOS too, so FLAC streams start", () => {
    setPlatform("ios");
    const url = streamUrl("ma_1", { suffix: "flac" });
    expect(url).toContain("&format=raw&maxBitRate=0");
    expect(url).not.toContain("format=mp3");
    expect(url).not.toContain("hires=");
  });

  it("transcodes Opus and Ogg files to MP3 on iOS", () => {
    setPlatform("ios");
    expect(streamUrl("ma_1", { suffix: "opus" })).toContain(
      "&format=mp3&maxBitRate=320",
    );
    expect(streamUrl("ma_1", { suffix: "ogg" })).toContain(
      "&format=mp3&maxBitRate=320",
    );
  });

  it("transcodes on iOS when the decode fallback asks for it", () => {
    setPlatform("ios");
    const url = streamUrl("ma_1", { forceTranscode: true, suffix: "flac" });
    expect(url).toContain("&format=mp3&maxBitRate=320");
    expect(url).not.toContain("hires=");
  });
});
