import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { zustandStorage } from "@/config/storage";
import {
  applyBhavinDsp,
  BHAVIN_DSP_PRESETS,
} from "@/modules/bhavin-dsp";
import createSelectors from "@/utils/createSelectors";

export type BhavinAudioOutputMode = "pcm_32_192" | "hires_flac";
export type BhavinVideoAspectPref = "stretch" | "zoom" | "fit";
export type BhavinMultiviewLayout = "2" | "4" | "6" | "1+5";
export type BhavinNuvioProfileId = "p1_india" | "p2_hindi" | "p3_gujarati" | "p4_sports";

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

  // ---- Symfonium Premium Hardware DSP (10-Band EQ + AutoEQ + Bass + 3D + Preamp) ----
  dspEnabled: boolean;
  dspPresetId: string;
  dspBands: number[];
  dspBassBoost: number;
  dspVirtualizer: number;
  dspPreampDb: number;

  // ---- TiviMate Premium + Nuvio Live TV Settings (pre-imported from user backup!) ----
  iptvAutoBackup: boolean;
  iptvAutoReconnect: boolean;
  iptvLowLatency: boolean;
  iptvShowEpg: boolean;
  iptvShowFrameRate: boolean;
  iptvTimeshiftEnabled: boolean;
  iptvLockAdult: boolean;
  iptvMergeAcePlaylist: boolean;
  iptvFavoriteIds: string[];
  iptvRecentIds: string[];
  iptvHiddenChannelNames: string[];
  iptvHiddenGroups: string[];
  iptvCustomM3uUrl: string;
  multiviewLayout: BhavinMultiviewLayout;
  multiviewSavedChannelIds: string[];

  // ---- Nuvio Cinema Profiles & Settings ----
  nuvioProfile: BhavinNuvioProfileId;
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

  setDspEnabled: (enabled: boolean) => void;
  applyDspPreset: (presetId: string) => void;
  setDspBand: (index: number, db: number) => void;
  setDspBassBoost: (pct: number) => void;
  setDspVirtualizer: (pct: number) => void;
  setDspPreampDb: (db: number) => void;

  setIptvAutoBackup: (v: boolean) => void;
  setIptvAutoReconnect: (v: boolean) => void;
  setIptvLowLatency: (v: boolean) => void;
  setIptvShowEpg: (v: boolean) => void;
  setIptvShowFrameRate: (v: boolean) => void;
  setIptvTimeshiftEnabled: (v: boolean) => void;
  setIptvLockAdult: (v: boolean) => void;
  setIptvMergeAcePlaylist: (v: boolean) => void;
  toggleIptvFavorite: (channelId: string) => void;
  recordIptvRecent: (channelId: string) => void;
  toggleHideIptvChannel: (name: string) => void;
  resetHiddenIptvChannels: () => void;
  toggleHideIptvGroup: (group: string) => void;
  setIptvCustomM3uUrl: (url: string) => void;
  setMultiviewLayout: (layout: BhavinMultiviewLayout) => void;
  setMultiviewSavedChannelIds: (ids: string[]) => void;

  setNuvioProfile: (profile: BhavinNuvioProfileId) => void;
  setCinemaAutoPlayMaxQuality: (v: boolean) => void;
  setCinemaPreferHindiAudio: (v: boolean) => void;
  addCinemaExtraAddon: (url: string) => void;
  removeCinemaExtraAddon: (url: string) => void;
  saveContinueWatching: (item: BhavinContinueWatchItem) => void;
  toggleWatchlist: (item: BhavinWatchlistItem) => void;
}

function syncHardwareDsp(s: {
  dspEnabled: boolean;
  dspBands: number[];
  dspBassBoost: number;
  dspVirtualizer: number;
  dspPreampDb: number;
}) {
  applyBhavinDsp({
    enabled: s.dspEnabled,
    bands: s.dspBands,
    bassBoost: s.dspBassBoost,
    virtualizer: s.dspVirtualizer,
    preampDb: s.dspPreampDb,
  });
}

const DEFAULT_AUDIO_PRESET = BHAVIN_DSP_PRESETS[1] ?? BHAVIN_DSP_PRESETS[0];

const useBhavinSettingsBase = create<BhavinSettingsStore>()(
  persist(
    (set, get) => ({
      audioOutputMode: "pcm_32_192",
      videoMaxQuality: true,
      videoStretchDefault: true,
      videoAspectMode: "stretch",
      videoAutoAcousticSync: true,
      btSyncLeadMs: 180,

      // Symfonium Audiophile DSP defaults (enabled cleanly on Audiophile Hi-Res curve)
      dspEnabled: false,
      dspPresetId: DEFAULT_AUDIO_PRESET?.id ?? "flat",
      dspBands: [...(DEFAULT_AUDIO_PRESET?.bands ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
      dspBassBoost: DEFAULT_AUDIO_PRESET?.bassBoost ?? 0,
      dspVirtualizer: DEFAULT_AUDIO_PRESET?.virtualizer ?? 0,
      dspPreampDb: DEFAULT_AUDIO_PRESET?.preampDb ?? 0,

      // Pre-seeded directly from user's Nuvio Live TV backup (1).json + TiviMate prefs
      iptvAutoBackup: true,
      iptvAutoReconnect: true,
      iptvLowLatency: true,
      iptvShowEpg: true,
      iptvShowFrameRate: true,
      iptvTimeshiftEnabled: true,
      iptvLockAdult: true,
      iptvMergeAcePlaylist: true,
      iptvFavoriteIds: [],
      iptvRecentIds: [],
      iptvHiddenChannelNames: [
        "1 TV [Backup]",
        "1 TV HD",
        "Apple F1 12 : [BKP]",
      ],
      iptvHiddenGroups: [],
      iptvCustomM3uUrl: "",
      multiviewLayout: "6",
      multiviewSavedChannelIds: [],

      nuvioProfile: "p1_india",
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

      setDspEnabled: (dspEnabled) => {
        set({ dspEnabled });
        syncHardwareDsp({ ...get(), dspEnabled });
      },
      applyDspPreset: (presetId) => {
        const preset = BHAVIN_DSP_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        const next = {
          dspEnabled: presetId !== "flat",
          dspPresetId: preset.id,
          dspBands: [...preset.bands],
          dspBassBoost: preset.bassBoost,
          dspVirtualizer: preset.virtualizer,
          dspPreampDb: preset.preampDb,
        };
        set(next);
        syncHardwareDsp(next);
      },
      setDspBand: (index, db) => {
        const bands = [...get().dspBands];
        bands[index] = Math.max(-12, Math.min(12, Math.round(db * 2) / 2));
        set({ dspBands: bands, dspPresetId: "custom", dspEnabled: true });
        syncHardwareDsp({ ...get(), dspBands: bands, dspEnabled: true });
      },
      setDspBassBoost: (dspBassBoost) => {
        set({ dspBassBoost, dspEnabled: true });
        syncHardwareDsp({ ...get(), dspBassBoost, dspEnabled: true });
      },
      setDspVirtualizer: (dspVirtualizer) => {
        set({ dspVirtualizer, dspEnabled: true });
        syncHardwareDsp({ ...get(), dspVirtualizer, dspEnabled: true });
      },
      setDspPreampDb: (dspPreampDb) => {
        set({ dspPreampDb, dspEnabled: true });
        syncHardwareDsp({ ...get(), dspPreampDb, dspEnabled: true });
      },

      setIptvAutoBackup: (iptvAutoBackup) => set({ iptvAutoBackup }),
      setIptvAutoReconnect: (iptvAutoReconnect) => set({ iptvAutoReconnect }),
      setIptvLowLatency: (iptvLowLatency) => set({ iptvLowLatency }),
      setIptvShowEpg: (iptvShowEpg) => set({ iptvShowEpg }),
      setIptvShowFrameRate: (iptvShowFrameRate) => set({ iptvShowFrameRate }),
      setIptvTimeshiftEnabled: (iptvTimeshiftEnabled) =>
        set({ iptvTimeshiftEnabled }),
      setIptvLockAdult: (iptvLockAdult) => set({ iptvLockAdult }),
      setIptvMergeAcePlaylist: (iptvMergeAcePlaylist) =>
        set({ iptvMergeAcePlaylist }),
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
      toggleHideIptvChannel: (name) =>
        set((s) => ({
          iptvHiddenChannelNames: s.iptvHiddenChannelNames.includes(name)
            ? s.iptvHiddenChannelNames.filter((n) => n !== name)
            : [...s.iptvHiddenChannelNames, name],
        })),
      resetHiddenIptvChannels: () =>
        set({ iptvHiddenChannelNames: [], iptvHiddenGroups: [] }),
      toggleHideIptvGroup: (group) =>
        set((s) => ({
          iptvHiddenGroups: s.iptvHiddenGroups.includes(group)
            ? s.iptvHiddenGroups.filter((g) => g !== group)
            : [...s.iptvHiddenGroups, group],
        })),
      setIptvCustomM3uUrl: (iptvCustomM3uUrl) => set({ iptvCustomM3uUrl }),
      setMultiviewLayout: (multiviewLayout) => set({ multiviewLayout }),
      setMultiviewSavedChannelIds: (multiviewSavedChannelIds) =>
        set({ multiviewSavedChannelIds }),

      setNuvioProfile: (nuvioProfile) => set({ nuvioProfile }),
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
