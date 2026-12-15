import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { zustandStorage } from "@/config/storage";
import createSelectors from "@/utils/createSelectors";

export type BhavinAudioOutputMode = "pcm_32_192" | "hires_flac";
export type BhavinVideoAspectPref = "stretch" | "zoom" | "fit";

export interface BhavinContinueWatchItem {
  id: string;
  type: "movie" | "series";
  name: string;
  poster: string;
  streamId: string;
  season?: number;
  episode?: number;
  episodeTitle?: string;
  positionMs: number;
  durationMs: number;
  updatedAt: number;
}

export interface BhavinWatchlistItem {
  id: string;
  type: "movie" | "series";
  name: string;
  poster: string;
  year?: string;
  imdbRating?: string;
}

interface BhavinSettingsStore {
  /** True 32-bit / 192 kHz lossless PCM vs 24-bit/192kHz lossless FLAC */
  audioOutputMode: BhavinAudioOutputMode;
  /** Default video playback to Max Quality (4K / 1440p / 1080p) */
  videoMaxQuality: boolean;
  /** Stretch video edge-to-edge ignoring camera punch-hole/notch by default */
  videoStretchDefault: boolean;
  /** Preferred native player aspect mode */
  videoAspectMode: BhavinVideoAspectPref;
  /** Run ±20ms acoustic FFT cross-correlation sync for 100% audio/video lock */
  videoAutoAcousticSync: boolean;
  /** Bluetooth / DAC audio output latency lead in milliseconds */
  btSyncLeadMs: number;

  // ---- Nuvio + IPTV Pre-Configured Settings (zero setup needed!) ----
  iptvAutoBackup: boolean;
  iptvAutoReconnect: boolean;
  iptvLowLatency: boolean;
  iptvShowEpg: boolean;
  iptvShowFrameRate: boolean;
  iptvFavoriteIds: string[];
  iptvRecentIds: string[];
  iptvCustomM3uUrl: string;

  // ---- Cinema / Nuvio Stremio Settings ----
  cinemaAutoPlayMaxQuality: boolean;
  cinemaPreferHindiAudio: boolean;
  cinemaExtraAddons: string[];
  continueWatching: Record<string, BhavinContinueWatchItem>;
  watchlist: BhavinWatchlistItem[];

  setAudioOutputMode: (mode: BhavinAudioOutputMode) => void;
  setVideoMaxQuality: (enabled: boolean) => void;
  setVideoStretchDefault: (enabled: boolean) => void;
  setVideoAspectMode: (mode: BhavinVideoAspectPref) => void;
  setVideoAutoAcousticSync: (enabled: boolean) => void;
  setBtSyncLeadMs: (ms: number) => void;

  setIptvAutoBackup: (v: boolean) => void;
  setIptvAutoReconnect: (v: boolean) => void;
  setIptvLowLatency: (v: boolean) => void;
  setIptvShowEpg: (v: boolean) => void;
  setIptvShowFrameRate: (v: boolean) => void;
  toggleIptvFavorite: (channelId: string) => void;
  recordIptvRecent: (channelId: string) => void;
  setIptvCustomM3uUrl: (url: string) => void;

  setCinemaAutoPlayMaxQuality: (v: boolean) => void;
  setCinemaPreferHindiAudio: (v: boolean) => void;
  addCinemaExtraAddon: (url: string) => void;
  removeCinemaExtraAddon: (url: string) => void;
  saveContinueWatching: (item: BhavinContinueWatchItem) => void;
  toggleWatchlist: (item: BhavinWatchlistItem) => void;
}

const useBhavinSettingsBase = create<BhavinSettingsStore>()(
  persist(
    (set) => ({
      audioOutputMode: "pcm_32_192",
      videoMaxQuality: true,
      videoStretchDefault: true,
      videoAspectMode: "stretch",
      videoAutoAcousticSync: true,
      btSyncLeadMs: 180,

      iptvAutoBackup: true,
      iptvAutoReconnect: true,
      iptvLowLatency: true,
      iptvShowEpg: true,
      iptvShowFrameRate: true,
      iptvFavoriteIds: [],
      iptvRecentIds: [],
      iptvCustomM3uUrl: "",

      cinemaAutoPlayMaxQuality: true,
      cinemaPreferHindiAudio: true,
      cinemaExtraAddons: [],
      continueWatching: {},
      watchlist: [],

      setAudioOutputMode: (audioOutputMode) => set({ audioOutputMode }),
      setVideoMaxQuality: (videoMaxQuality) => set({ videoMaxQuality }),
      setVideoStretchDefault: (videoStretchDefault) =>
        set({
          videoStretchDefault,
          videoAspectMode: videoStretchDefault ? "stretch" : "fit",
        }),
      setVideoAspectMode: (videoAspectMode) =>
        set({
          videoAspectMode,
          videoStretchDefault: videoAspectMode !== "fit",
        }),
      setVideoAutoAcousticSync: (videoAutoAcousticSync) =>
        set({ videoAutoAcousticSync }),
      setBtSyncLeadMs: (btSyncLeadMs) => set({ btSyncLeadMs }),

      setIptvAutoBackup: (iptvAutoBackup) => set({ iptvAutoBackup }),
      setIptvAutoReconnect: (iptvAutoReconnect) => set({ iptvAutoReconnect }),
      setIptvLowLatency: (iptvLowLatency) => set({ iptvLowLatency }),
      setIptvShowEpg: (iptvShowEpg) => set({ iptvShowEpg }),
      setIptvShowFrameRate: (iptvShowFrameRate) => set({ iptvShowFrameRate }),
      toggleIptvFavorite: (channelId) =>
        set((s) => ({
          iptvFavoriteIds: s.iptvFavoriteIds.includes(channelId)
            ? s.iptvFavoriteIds.filter((id) => id !== channelId)
            : [channelId, ...s.iptvFavoriteIds],
        })),
      recordIptvRecent: (channelId) =>
        set((s) => ({
          iptvRecentIds: [
            channelId,
            ...s.iptvRecentIds.filter((id) => id !== channelId),
          ].slice(0, 24),
        })),
      setIptvCustomM3uUrl: (iptvCustomM3uUrl) => set({ iptvCustomM3uUrl }),

      setCinemaAutoPlayMaxQuality: (cinemaAutoPlayMaxQuality) =>
        set({ cinemaAutoPlayMaxQuality }),
      setCinemaPreferHindiAudio: (cinemaPreferHindiAudio) =>
        set({ cinemaPreferHindiAudio }),
      addCinemaExtraAddon: (url) =>
        set((s) => {
          const clean = url.trim();
          if (!clean || s.cinemaExtraAddons.includes(clean)) return s;
          return { cinemaExtraAddons: [...s.cinemaExtraAddons, clean] };
        }),
      removeCinemaExtraAddon: (url) =>
        set((s) => ({
          cinemaExtraAddons: s.cinemaExtraAddons.filter((u) => u !== url),
        })),
      saveContinueWatching: (item) =>
        set((s) => ({
          continueWatching: { ...s.continueWatching, [item.id]: item },
        })),
      toggleWatchlist: (item) =>
        set((s) => {
          const exists = s.watchlist.some((w) => w.id === item.id);
          return {
            watchlist: exists
              ? s.watchlist.filter((w) => w.id !== item.id)
              : [item, ...s.watchlist],
          };
        }),
    }),
    {
      name: "bhavinSettingsStore",
      storage: createJSONStorage(() => zustandStorage),
    },
  ),
);

const useBhavinSettings = createSelectors(useBhavinSettingsBase);

export { useBhavinSettingsBase };
export default useBhavinSettings;
