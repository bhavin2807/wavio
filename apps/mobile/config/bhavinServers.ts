import type { ServerType } from "@/stores/servers";

export interface BhavinServerPreset {
  id: string;
  label: string;
  subtitle: string;
  url: string;
  type: ServerType;
  plainPasswordAuth: boolean;
}

export const BHAVIN_MA_ORIGIN = "https://ma.bhavin.lat";
export const BHAVIN_MA_SUBSONIC_URL = "https://ma.bhavin.lat/subsonic";

export const BHAVIN_SERVER_PRESETS: BhavinServerPreset[] = [
  {
    id: "ma-hub",
    label: "MA Hub",
    subtitle:
      "Spotify · Tidal · Qobuz · Apple · Deezer · 92 Radios · Audiobooks",
    url: BHAVIN_MA_SUBSONIC_URL,
    type: "opensubsonic",
    plainPasswordAuth: true,
  },
  {
    id: "navidrome",
    label: "Navidrome FLAC",
    subtitle: "Direct Lossless Library (music.bhavin.lat)",
    url: "https://music.bhavin.lat",
    type: "navidrome",
    plainPasswordAuth: false,
  },
  {
    id: "octo",
    label: "Octo India",
    subtitle: "Indian Charts & Endless Mixes (octo.bhavin.lat)",
    url: "https://octo.bhavin.lat",
    type: "opensubsonic",
    plainPasswordAuth: false,
  },
];

export const BHAVIN_INTEGRATION_DEFAULTS = {
  audiobookshelf: "https://audiobookshelf.bhavin.lat",
  audioMuse: "https://audiomuse.bhavin.lat",
  lidarr: "https://lidarr.bhavin.lat",
  soulsync: "https://soulsync.bhavin.lat",
} as const;

export function isBhavinMaSubsonicUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  return lower.includes("ma.bhavin.lat/subsonic");
}
