import { Platform } from "react-native";

/**
 * Ultra-fast Client-Side Direct YouTube 4K/1080p Stream Resolver (~210ms!).
 * Calls YouTube InnerTube directly from the user's own residential IP.
 * Android picks the best H.264 / VP9 / AV1 / HEVC stream the device hardware
 * decoder can play. iOS uses Apple HLS (H.264/HEVC + AAC, AirPlay & PiP).
 */

export interface DirectYouTubeStream {
  videoId: string;
  videoUrl: string;
  audioUrl: string;
  hlsUrl?: string;
  headersJson: string;
  height: number;
  qualityLabel: string;
  durationSec: number;
}

export type YouTubeCodecFamily = "avc" | "hevc" | "vp9" | "av1" | "other";

export interface YouTubeCodecCapability {
  hardware: boolean;
  maxHeight: number;
  maxHeight60?: number;
  bundled?: boolean;
}

export type YouTubeVideoCapabilities = Partial<
  Record<Exclude<YouTubeCodecFamily, "other">, YouTubeCodecCapability>
>;

interface InnerTubeFormat {
  itag?: number;
  url?: string;
  mimeType?: string;
  width?: number;
  height?: number;
  bitrate?: number;
  fps?: number;
  qualityLabel?: string;
  approxDurationMs?: string;
}

const IOS_UA =
  "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";

const IOS_CLIENT_CTX = {
  clientName: "IOS",
  clientVersion: "20.10.4",
  deviceMake: "Apple",
  deviceModel: "iPhone16,2",
  osName: "iPhone",
  osVersion: "18.3.2.22D82",
  hl: "en",
  gl: "GB",
};

interface CachedFormats {
  ts: number;
  hlsUrl?: string;
  videos: InnerTubeFormat[];
  audios: InnerTubeFormat[];
  muxed: InnerTubeFormat[];
  durationSec: number;
}

const _CACHE = new Map<string, CachedFormats>();
const CACHE_TTL_MS = 75 * 60 * 1000;

async function fetchInnerTubeFormats(
  videoId: string,
): Promise<CachedFormats | null> {
  const safeId = videoId.replace(/[^A-Za-z0-9_-]/g, "");
  if (safeId.length < 8) return null;

  const existing = _CACHE.get(safeId);
  if (existing && Date.now() - existing.ts < CACHE_TTL_MS) {
    return existing;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const resp = await fetch(
      "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
      {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": IOS_UA,
        },
        body: JSON.stringify({
          videoId: safeId,
          context: { client: IOS_CLIENT_CTX },
          contentCheckOk: true,
          racyCheckOk: true,
        }),
      },
    );
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      playabilityStatus?: { status?: string };
      videoDetails?: { lengthSeconds?: string };
      streamingData?: {
        hlsManifestUrl?: string;
        formats?: InnerTubeFormat[];
        adaptiveFormats?: InnerTubeFormat[];
      };
    };
    if (data?.playabilityStatus?.status !== "OK") return null;
    const sd = data.streamingData;
    if (!sd) return null;

    const afmts = (sd.adaptiveFormats ?? []).filter((f) => Boolean(f.url));
    const muxed = (sd.formats ?? []).filter((f) => Boolean(f.url));
    const videos = afmts.filter((f) =>
      String(f.mimeType ?? "").startsWith("video/"),
    );
    const audios = afmts.filter((f) =>
      String(f.mimeType ?? "").startsWith("audio/"),
    );
    if (!sd.hlsManifestUrl && videos.length === 0 && muxed.length === 0) {
      return null;
    }

    const entry: CachedFormats = {
      ts: Date.now(),
      hlsUrl: sd.hlsManifestUrl,
      videos,
      audios,
      muxed,
      durationSec: Number(data.videoDetails?.lengthSeconds ?? 0) || 0,
    };
    _CACHE.set(safeId, entry);
    if (_CACHE.size > 120) {
      const firstKey = _CACHE.keys().next().value;
      if (firstKey) _CACHE.delete(firstKey);
    }
    return entry;
  } catch {
    return null;
  }
}

function codecFamily(f: InnerTubeFormat): YouTubeCodecFamily {
  const mime = String(f.mimeType ?? "").toLowerCase();
  if (mime.includes("avc1") || mime.includes("avc3")) return "avc";
  if (mime.includes("vp09") || mime.includes("vp9")) return "vp9";
  if (mime.includes("av01") || mime.includes("av1")) return "av1";
  if (mime.includes("hvc1") || mime.includes("hev1") || mime.includes("hevc")) {
    return "hevc";
  }
  return "other";
}

function qualityLabelFor(height: number): string {
  if (height >= 2160) return "4K 2160P";
  if (height >= 1440) return "1440P QHD";
  if (height >= 1080) return "FHD 1080P";
  if (height >= 720) return "HD 720P";
  return `${height}P`;
}

const CODEC_BONUS: Record<Exclude<YouTubeCodecFamily, "other">, number> = {
  avc: 400,
  vp9: 350,
  av1: 300,
  hevc: 250,
};

function hardwareMaxHeight(
  f: InnerTubeFormat,
  cap: YouTubeCodecCapability,
): number {
  const fps = f.fps ?? 30;
  const heightCap =
    fps > 45
      ? Math.min(cap.maxHeight, cap.maxHeight60 ?? cap.maxHeight)
      : cap.maxHeight;
  return cap.hardware || cap.bundled ? heightCap : Math.min(heightCap, 720);
}

/**
 * Picks the best video + AAC audio pair: hardware decoders first, then
 * the software decoders bundled in the app (1080p cap).
 * @param maxHeight 2160 for 4K Max, 1440, 1080, or 720.
 */
export async function resolveDirectYouTubeStream(
  videoId: string,
  maxHeight = 2160,
  videoCapabilities: YouTubeVideoCapabilities | null = null,
): Promise<DirectYouTubeStream | null> {
  const cached = await fetchInnerTubeFormats(videoId);
  if (!cached) return null;

  const headersJson = JSON.stringify({ "User-Agent": IOS_UA });

  // iOS AVPlayer natively decodes Apple HLS (up to 4K/1080p with AAC audio, AirPlay & PiP)
  // and does NOT decode VP9/WebM, so prefer hlsUrl first on iPhone/iPad!
  if (Platform.OS === "ios" && cached.hlsUrl) {
    return {
      videoId,
      videoUrl: cached.hlsUrl,
      audioUrl: "",
      hlsUrl: cached.hlsUrl,
      headersJson,
      height: maxHeight >= 2160 ? 2160 : 1080,
      qualityLabel: maxHeight >= 2160 ? "4K HLS" : "FHD HLS",
      durationSec: cached.durationSec,
    };
  }

  // On iOS fallback to MP4 H.264/HEVC only (AVPlayer cannot decode VP9/WebM)
  const platformVideos =
    Platform.OS === "ios"
      ? cached.videos.filter((v) =>
          /video\/mp4.*(avc1|hvc1|hev1)/i.test(String(v.mimeType ?? "")),
        )
      : cached.videos;
  const baseVideos = platformVideos.length > 0 ? platformVideos : cached.videos;

  const caps = Platform.OS === "android" ? videoCapabilities : null;
  const supported = caps
    ? baseVideos.filter((f) => {
        const h = f.height ?? 0;
        if (h <= 0 || h > maxHeight) return false;
        const fam = codecFamily(f);
        if (fam === "other") return false;
        const cap = caps[fam];
        if (!cap || cap.maxHeight <= 0) return false;
        return h <= hardwareMaxHeight(f, cap);
      })
    : [];
  if (caps) {
    // Keep a universally safe H.264 FHD fallback when the probe found other codecs.
    for (const f of baseVideos) {
      const h = f.height ?? 0;
      const mime = String(f.mimeType ?? "").toLowerCase();
      if (
        codecFamily(f) === "avc" &&
        mime.includes("video/mp4") &&
        h > 0 &&
        h <= Math.min(maxHeight, 1080)
      ) {
        supported.push(f);
      }
    }
  }
  const useHardwareRanking = caps ? supported.length > 0 : false;

  const capped = baseVideos.filter(
    (v) => (v.height ?? 0) > 0 && (v.height ?? 0) <= maxHeight,
  );
  const uniqueSupported = new Map<string, InnerTubeFormat>();
  for (const f of supported) {
    uniqueSupported.set(f.url ?? String(f.itag ?? ""), f);
  }
  const pool = useHardwareRanking
    ? [...uniqueSupported.values()]
    : capped.length > 0
      ? capped
      : baseVideos;

  const rankVideo = (f: InnerTubeFormat): number => {
    const h = f.height ?? 0;
    const fam = codecFamily(f);
    const mime = String(f.mimeType ?? "").toLowerCase();
    if (useHardwareRanking && fam !== "other") {
      const cap = caps?.[fam];
      let score = h * 10000 + (cap?.hardware ? 5000 : 0) + CODEC_BONUS[fam];
      score += Math.min(200, Math.floor((f.bitrate ?? 0) / 100000));
      score += Math.min(200, Math.round((f.fps ?? 30) * 2));
      return score;
    }
    const isAvc = fam === "avc";
    const isVp9 = fam === "vp9";
    const isMp4 = mime.includes("video/mp4");
    let score = isAvc && isMp4 ? 4000 : isVp9 ? 2000 : 1000;
    score += Math.min(h, 1080) * 10;
    if (h > 1080 && !(isAvc && isMp4)) score -= 500;
    score += Math.min(200, Math.floor((f.bitrate ?? 0) / 100000));
    return score;
  };

  const bestVideo = [...pool].sort((a, b) => rankVideo(b) - rankVideo(a))[0];

  // Prefer AAC M4A (itag 140 128k / 139) -> Opus WebM (itag 251)
  const rankAudio = (f: InnerTubeFormat): number => {
    const mime = String(f.mimeType ?? "").toLowerCase();
    let score = 0;
    if (mime.includes("audio/mp4") || mime.includes("mp4a")) score += 500;
    else if (mime.includes("opus")) score += 300;
    score += Math.min(300, Math.floor((f.bitrate ?? 0) / 1000));
    return score;
  };
  const bestAudio = [...cached.audios].sort(
    (a, b) => rankAudio(b) - rankAudio(a),
  )[0];

  if (bestVideo?.url && bestAudio?.url) {
    const h = bestVideo.height ?? 1080;
    return {
      videoId,
      videoUrl: bestVideo.url,
      audioUrl: bestAudio.url,
      hlsUrl: cached.hlsUrl,
      headersJson,
      height: h,
      qualityLabel: qualityLabelFor(h),
      durationSec: cached.durationSec,
    };
  }

  if (cached.hlsUrl) {
    return {
      videoId,
      videoUrl: cached.hlsUrl,
      audioUrl: "",
      hlsUrl: cached.hlsUrl,
      headersJson,
      height: maxHeight >= 2160 ? 2160 : 1080,
      qualityLabel: maxHeight >= 2160 ? "4K HLS" : "FHD HLS",
      durationSec: cached.durationSec,
    };
  }

  const bestMux = [...cached.muxed].sort(
    (a, b) => (b.height ?? 0) - (a.height ?? 0),
  )[0];
  if (bestMux?.url) {
    const h = bestMux.height ?? 720;
    return {
      videoId,
      videoUrl: bestMux.url,
      audioUrl: "",
      headersJson,
      height: h,
      qualityLabel: qualityLabelFor(h),
      durationSec: cached.durationSec,
    };
  }

  return null;
}
