import { Text, View } from "react-native";

export interface ProviderBadgeInfo {
  label: string;
  bg: string;
  fg: string;
  quality?: string;
}

function decodeBase64UrlSafe(input: string): string {
  try {
    const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const str = b64 + pad;
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    let i = 0;
    while (i < str.length) {
      const e1 = chars.indexOf(str[i++] ?? "");
      const e2 = chars.indexOf(str[i++] ?? "");
      const e3 = chars.indexOf(str[i++] ?? "");
      const e4 = chars.indexOf(str[i++] ?? "");
      if (e1 < 0 || e2 < 0) break;
      const c1 = (e1 << 2) | (e2 >> 4);
      out += String.fromCharCode(c1);
      if (e3 >= 0) {
        const c2 = ((e2 & 15) << 4) | (e3 >> 2);
        out += String.fromCharCode(c2);
      }
      if (e4 >= 0) {
        const c3 = ((e3 & 3) << 6) | e4;
        out += String.fromCharCode(c3);
      }
    }
    return out;
  } catch {
    return "";
  }
}

export function resolveProviderBadge(item: {
  id?: string;
  comment?: string;
  bitDepth?: number;
  samplingRate?: number;
  bitRate?: number;
  suffix?: string;
}): ProviderBadgeInfo | null {
  let raw = "";
  if (item.comment?.toLowerCase().startsWith("source:")) {
    raw = item.comment.slice(7).trim().toLowerCase();
  }
  if (!raw && item.id?.startsWith("ma_")) {
    const decoded = decodeBase64UrlSafe(item.id.slice(3)).toLowerCase();
    const prov = decoded.split("://")[0] ?? "";
    raw = prov;
  }
  if (!raw) return null;

  const fmt = (item.suffix || "").toUpperCase();
  let quality: string | undefined;
  if (item.bitDepth && item.samplingRate) {
    const khz = Math.round((item.samplingRate / 1000) * 10) / 10;
    quality = `${item.bitDepth}b/${khz}k${fmt ? ` ${fmt}` : ""}`;
  } else if (item.samplingRate) {
    const khz = Math.round((item.samplingRate / 1000) * 10) / 10;
    quality = `${khz}k${fmt ? ` ${fmt}` : ""}`;
  } else if (item.bitRate && item.bitRate > 0) {
    quality = `${item.bitRate}k${fmt ? ` ${fmt}` : ""}`;
  } else if (fmt) {
    quality = fmt;
  }

  if (raw.includes("qobuz")) {
    return {
      label: "QOBUZ",
      bg: "#1d4ed8",
      fg: "#dbeafe",
      quality: quality || "Hi-Res FLAC",
    };
  }
  if (raw.includes("tidal")) {
    return {
      label: "TIDAL",
      bg: "#0e7490",
      fg: "#cffafe",
      quality: quality || "FLAC",
    };
  }
  if (raw.includes("spotify")) {
    return {
      label: "SPOTIFY",
      bg: "#15803d",
      fg: "#dcfce7",
      quality: quality || "320k → Hi-Res",
    };
  }
  if (raw.includes("deezer")) {
    return {
      label: "DEEZER",
      bg: "#7e22ce",
      fg: "#f3e8ff",
      quality: quality || "FLAC",
    };
  }
  if (raw.includes("apple")) {
    return {
      label: "APPLE",
      bg: "#be185d",
      fg: "#fce7f3",
      quality: quality || "ALAC",
    };
  }
  if (raw.includes("opensubsonic") || raw.includes("navidrome")) {
    return {
      label: "FLAC LIB",
      bg: "#047857",
      fg: "#d1fae5",
      quality: quality || "FLAC",
    };
  }
  if (raw.includes("audiobook")) {
    return { label: "BOOK", bg: "#b45309", fg: "#fef3c7" };
  }
  if (raw.includes("library")) {
    return {
      label: "LIBRARY",
      bg: "#065f46",
      fg: "#d1fae5",
      quality: quality || "FLAC",
    };
  }
  return null;
}

export default function ProviderBadge({
  item,
}: {
  item: {
    id?: string;
    comment?: string;
    bitDepth?: number;
    samplingRate?: number;
    bitRate?: number;
    suffix?: string;
  };
}) {
  const badge = resolveProviderBadge(item);
  if (!badge) return null;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: badge.bg,
        borderRadius: 5,
        paddingHorizontal: 6,
        paddingVertical: 2,
        marginRight: 6,
      }}
    >
      <Text
        style={{
          color: badge.fg,
          fontSize: 9.5,
          fontWeight: "800",
          letterSpacing: 0.3,
        }}
      >
        {badge.quality ? `${badge.label} · ${badge.quality}` : badge.label}
      </Text>
    </View>
  );
}
