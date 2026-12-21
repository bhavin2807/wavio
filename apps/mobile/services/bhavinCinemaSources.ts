/**
 * Pure ranking helpers for the Bhavin cinema stream picker.
 *
 * Kept free of React / react-native imports so the ordering rules can be unit
 * tested (watch.tsx used to inline them as a useCallback).
 */

export interface CinemaRankableStream {
  url: string;
  name?: string;
  description?: string;
  filename?: string;
  resolution?: string;
  resRank?: number;
  languages?: string[];
  audio?: string[];
  hdr?: string[];
  cached?: boolean;
  isUsenet?: boolean;
}

export interface CinemaRankOptions {
  /** react-native Platform.OS value ("ios" | "android" | ...). */
  platform: string;
  /** True when the Hindi/Gujarati audio preference toggle is on. */
  preferHindi: boolean;
  /** Language profile order, e.g. ["gu", "hi", "en"]. */
  preferredLanguages: readonly string[];
}

const LANG_KEYWORDS: Record<string, RegExp> = {
  gu: /gujarati|\bguj\b/i,
  hi: /hindi|\bhin\b|🇮🇳/i,
  kn: /kannada|\bkan\b/i,
  bho: /bhojpuri|bihari|\bbho\b/i,
  pa: /punjabi|\bpun\b/i,
  ta: /tamil|\btam\b/i,
  te: /telugu|\btel\b/i,
  mr: /marathi|\bmar\b/i,
  en: /english|\beng\b/i,
};

/**
 * AVPlayer (iOS) cannot decode MKV containers or DTS / TrueHD tracks. This
 * scores how likely a stream is to play there: MP4/HLS + H.264 + 1080p score
 * high; MKV / matroska / DTS / TrueHD score very low.
 */
export function iosCinemaCompatScore(stream: CinemaRankableStream): number {
  const hay =
    `${stream.url} ${stream.filename ?? ""} ${stream.name ?? ""} ${(stream.audio ?? []).join(" ")} ${(stream.hdr ?? []).join(" ")}`.toLowerCase();
  let sc = 0;
  if (/\.mkv|matroska|\bdts\b|truehd|atmos/.test(hay)) sc -= 100;
  if (/\.mp4|\.m4v|\.mov|\.m3u8/.test(hay)) sc += 60;
  if (/1080p|720p/.test(hay)) sc += 25;
  if (/2160p|4k|uhd/.test(hay)) sc -= 20;
  if (/x264|h\.?264|avc/.test(hay)) sc += 15;
  return sc;
}

/** True when the stream is clearly unplayable by AVPlayer (MKV / DTS / TrueHD). */
export function isIosIncompatibleStream(
  stream: CinemaRankableStream,
): boolean {
  const hay =
    `${stream.url} ${stream.filename ?? ""} ${stream.name ?? ""} ${(stream.audio ?? []).join(" ")}`.toLowerCase();
  return /\.mkv|matroska|\bdts\b|truehd/.test(hay);
}

function languageScore(
  stream: CinemaRankableStream,
  preferredLanguages: readonly string[],
): number {
  const hay = `${(stream.languages ?? []).join(" ")} ${(stream.audio ?? []).join(" ")} ${stream.name ?? ""} ${stream.description ?? ""} ${stream.filename ?? ""}`;
  let score = 0;
  preferredLanguages.forEach((code, idx) => {
    const rx = LANG_KEYWORDS[code];
    if (rx?.test(hay)) score += Math.max(2, 10 - idx * 2);
  });
  if (/dual|multi/i.test(hay)) score += 2;
  return score;
}

/**
 * Orders cinema streams best-first.
 *
 * Android: Hindi/Gujarati preference first, then cached, then resolution.
 * iOS: AVPlayer compatibility is checked FIRST, before language preference —
 * otherwise a Hindi MKV/DTS rip outranks an MP4 and auto-play picks a stream
 * AVPlayer can never play ("cinema not playing" on the IPA).
 */
export function rankCinemaStreams<T extends CinemaRankableStream>(
  rawList: readonly T[],
  opts: CinemaRankOptions,
): T[] {
  const isIos = opts.platform === "ios";
  return [...rawList].sort((a, b) => {
    if (isIos) {
      const ca = iosCinemaCompatScore(a);
      const cb = iosCinemaCompatScore(b);
      if (ca !== cb) return cb - ca;
    }
    if (opts.preferHindi) {
      const ld =
        languageScore(b, opts.preferredLanguages) -
        languageScore(a, opts.preferredLanguages);
      if (ld !== 0) return ld;
    }
    const cd = (b.cached ? 1 : 0) - (a.cached ? 1 : 0);
    if (cd !== 0) return cd;
    const rd = (b.resRank ?? 1) - (a.resRank ?? 1);
    if (rd !== 0) return rd;
    return (b.audio?.length ?? 0) - (a.audio?.length ?? 0);
  });
}

/**
 * On iOS, moves streams AVPlayer cannot decode (MKV / DTS / TrueHD) behind
 * every compatible one, keeping the relative order of both groups. When every
 * stream is incompatible the order is unchanged (best of a bad set still
 * first, so normal failover still walks through them).
 */
export function preferIosCompatibleStreams<T extends CinemaRankableStream>(
  streams: readonly T[],
): T[] {
  const compatible = streams.filter((s) => !isIosIncompatibleStream(s));
  if (compatible.length === 0 || compatible.length === streams.length) {
    return [...streams];
  }
  const incompatible = streams.filter((s) => isIosIncompatibleStream(s));
  return [...compatible, ...incompatible];
}
