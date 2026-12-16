import axios from "axios";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import { getBhavinMaSession } from "@/services/bhavinMa";
import type { Child } from "@/services/openSubsonic/types";

export interface BhavinAiArtistStat {
  name: string;
  pct: number;
}

export interface BhavinAiAnalytics {
  username: string;
  personality: string;
  totalPlayed: number;
  favoritesCount: number;
  hiresPercent: number;
  topArtists: BhavinAiArtistStat[];
  topGenres: string[];
}

export interface BhavinAiMix {
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  tracks: Child[];
}

export interface BhavinAiPlaylistsResponse {
  ok: boolean;
  analytics: BhavinAiAnalytics;
  mixes: BhavinAiMix[];
}

export interface BhavinAcousticSyncResponse {
  ok: boolean;
  best_video_id: string;
  offset_sec: number;
  confidence: number;
  source: string;
}

export async function fetchBhavinAiPlaylists(
  langs?: string[],
): Promise<BhavinAiPlaylistsResponse | null> {
  const session = await getBhavinMaSession();
  if (!session?.token) return null;
  const rsp = await axios.get<BhavinAiPlaylistsResponse>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/ai-playlists`,
    {
      headers: { Authorization: `Bearer ${session.token}` },
      params: langs?.length ? { langs: langs.join(",") } : undefined,
      timeout: 25000,
    },
  );
  return rsp.data?.ok ? rsp.data : null;
}

export type BhavinAiMode =
  | "playlist"
  | "sound"
  | "lyrics"
  | "dj"
  | "similar"
  | "mood"
  | "path"
  | "fingerprint";

export async function generateBhavinAiPromptMix(
  prompt: string,
  opts?: {
    langs?: string[];
    mode?: BhavinAiMode;
    trackId?: string;
    artist?: string;
    count?: number;
  },
): Promise<BhavinAiMix | null> {
  const session = await getBhavinMaSession();
  if (!session?.token) return null;
  const rsp = await axios.post<{ ok: boolean; mix?: BhavinAiMix }>(
    `${BHAVIN_MA_SUBSONIC_URL}/bhavin/ai-playlists`,
    {
      prompt,
      langs: opts?.langs,
      mode: opts?.mode ?? "playlist",
      trackId: opts?.trackId,
      artist: opts?.artist,
      count: opts?.count,
    },
    {
      headers: { Authorization: `Bearer ${session.token}` },
      timeout: 35000,
    },
  );
  return rsp.data?.mix ?? null;
}

export async function fetchBhavinAcousticSync(params: {
  trackId: string;
  videoId: string;
  altVideoIds?: string[];
}): Promise<BhavinAcousticSyncResponse | null> {
  const session = await getBhavinMaSession();
  if (!session?.token) return null;
  try {
    const rsp = await axios.get<BhavinAcousticSyncResponse>(
      `${BHAVIN_MA_SUBSONIC_URL}/bhavin/sync-offset`,
      {
        headers: { Authorization: `Bearer ${session.token}` },
        timeout: 30000,
        params: {
          track_id: params.trackId,
          video_id: params.videoId,
          alt_video_ids: (params.altVideoIds ?? []).join(","),
        },
      },
    );
    return rsp.data ?? null;
  } catch {
    return null;
  }
}
