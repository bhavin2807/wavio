import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { zustandStorage } from "@/config/storage";
import {
  applyBhavinDsp,
  BHAVIN_DSP_PRESETS,
  type BhavinAudioOutputKind,
  getActiveBhavinAudioOutput,
} from "@/modules/bhavin-dsp";
import createSelectors from "@/utils/createSelectors";

export type BhavinAudioOutputMode = "pcm_32_192" | "hires_flac";
export type BhavinVideoAspectPref = "stretch" | "zoom" | "fit";
export type BhavinMultiviewLayout = "2" | "4" | "6" | "9" | "1+5";
export type BhavinNuvioProfileId =
  | "p1_india"
  | "p2_hindi"
  | "p3_gujarati"
  | "p4_sports";
export type BhavinSubtitleSize = "small" | "medium" | "large" | "xlarge";
export type BhavinSubtitleColor = "white" | "yellow" | "cyan";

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

export interface BhavinNuvioRemoteProfile {
  profileIndex: number;
  name: string;
  avatarColorHex: string;
}

export interface BhavinIptvReminder {
  id: string;
  channelId: string;
  channelName: string;
  title: string;
  startSec: number;
}

interface BhavinSettingsStore {
  audioOutputMode: BhavinAudioOutputMode;
  videoMaxQuality: boolean;
  videoStretchDefault: boolean;
  videoAspectMode: BhavinVideoAspectPref;
  videoAutoAcousticSync: boolean;
  btSyncLeadMs: number;

  // ---- TiviMate AFR + Nuvio IntroDB Auto-Skip + Styled Subtitles ----
  afrEnabled: boolean;
  autoSkipIntro: boolean;
  autoSkipRecap: boolean;
  autoSkipOutro: boolean;
  nextEpisodeAutoPlay: boolean;
  subtitleSize: BhavinSubtitleSize;
  subtitleColor: BhavinSubtitleColor;
  subtitleBgOpacity: number;

  // ---- Symfonium Premium Hardware DSP + Per-Output Memory ----
  dspEnabled: boolean;
  dspPresetId: string;
  dspBands: number[];
  dspBassBoost: number;
  dspVirtualizer: number;
  dspPreampDb: number;
  dspAutoSwitchByOutput: boolean;
  dspPresetByOutput: Record<BhavinAudioOutputKind, string>;
  sweetFadeSec: number;
  offlineCacheCapGb: number;

  // ---- TiviMate Premium + iMPlayer + Sparkle TV + Nuvio Live TV ----
  iptvAutoBackup: boolean;
  iptvAutoReconnect: boolean;
  iptvLowLatency: boolean;
  iptvShowEpg: boolean;
  iptvShowFrameRate: boolean;
  iptvTimeshiftEnabled: boolean;
  iptvLockAdult: boolean;
  iptvMergeAcePlaylist: boolean;
  iptvEpgOffsetHours: number;
  iptvCustomUserAgent: string;
  xtreamHost: string;
  xtreamUser: string;
  xtreamPass: string;
  iptvFavoriteIds: string[];
  iptvFavoriteFolders: Record<string, string[]>;
  iptvReminders: BhavinIptvReminder[];
  iptvRecentIds: string[];
  iptvHiddenChannelNames: string[];
  iptvHiddenGroups: string[];
  iptvCustomM3uUrl: string;
  multiviewLayout: BhavinMultiviewLayout;
  multiviewSavedChannelIds: string[];

  // ---- Nuvio Official Cloud Sync (Phone + TV + iPhone + PC + Mac) ----
  nuvioEmail: string;
  nuvioUserId: string;
  nuvioAccessToken: string;
  nuvioRefreshToken: string;
  nuvioRemoteProfileId: number;
  nuvioProfiles: BhavinNuvioRemoteProfile[];
  nuvioLastSyncAt: number;

  // ---- Nuvio Cinema Profiles & Watch State ----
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

  setAfrEnabled: (v: boolean) => void;
  setAutoSkipIntro: (v: boolean) => void;
  setAutoSkipRecap: (v: boolean) => void;
  setAutoSkipOutro: (v: boolean) => void;
  setNextEpisodeAutoPlay: (v: boolean) => void;
  setSubtitleSize: (s: BhavinSubtitleSize) => void;
  setSubtitleColor: (c: BhavinSubtitleColor) => void;
  setSubtitleBgOpacity: (v: number) => void;

  setDspEnabled: (enabled: boolean) => void;
  applyDspPreset: (presetId: string) => void;
  setDspBand: (index: number, db: number) => void;
  setDspBassBoost: (pct: number) => void;
  setDspVirtualizer: (pct: number) => void;
  setDspPreampDb: (db: number) => void;
  setDspAutoSwitchByOutput: (v: boolean) => void;
  setSweetFadeSec: (sec: number) => void;
  setOfflineCacheCapGb: (gb: number) => void;
  syncDspForCurrentOutput: () => { type: BhavinAudioOutputKind; name: string };

  setIptvAutoBackup: (v: boolean) => void;
  setIptvAutoReconnect: (v: boolean) => void;
  setIptvLowLatency: (v: boolean) => void;
  setIptvShowEpg: (v: boolean) => void;
  setIptvShowFrameRate: (v: boolean) => void;
  setIptvTimeshiftEnabled: (v: boolean) => void;
  setIptvLockAdult: (v: boolean) => void;
  setIptvMergeAcePlaylist: (v: boolean) => void;
  setIptvEpgOffsetHours: (h: number) => void;
  setIptvCustomUserAgent: (ua: string) => void;
  setXtreamConfig: (host: string, user: string, pass: string) => void;
  toggleIptvFavorite: (channelId: string) => void;
  toggleChannelInFolder: (folder: string, channelId: string) => void;
  addFavoriteFolder: (folder: string) => void;
  toggleIptvReminder: (rem: BhavinIptvReminder) => void;
  dismissIptvReminder: (id: string) => void;
  recordIptvRecent: (channelId: string) => void;
  toggleHideIptvChannel: (name: string) => void;
  resetHiddenIptvChannels: () => void;
  toggleHideIptvGroup: (group: string) => void;
  setIptvCustomM3uUrl: (url: string) => void;
  setMultiviewLayout: (layout: BhavinMultiviewLayout) => void;
  setMultiviewSavedChannelIds: (ids: string[]) => void;

  setNuvioAuth: (auth: {
    email: string;
    userId: string;
    accessToken: string;
    refreshToken: string;
  }) => void;
  clearNuvioAuth: () => void;
  setNuvioRemoteProfileId: (id: number) => void;
  setNuvioProfiles: (profiles: BhavinNuvioRemoteProfile[]) => void;
  setNuvioLastSyncAt: (ts: number) => void;
  replaceContinueWatching: (
    items: Record<string, BhavinContinueWatchItem>,
  ) => void;
  replaceWatchlist: (items: BhavinWatchlistItem[]) => void;
  mergeCloudSettingsBlob: (blob: Record<string, unknown>) => void;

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

      afrEnabled: true,
      autoSkipIntro: true,
      autoSkipRecap: true,
      autoSkipOutro: false,
      nextEpisodeAutoPlay: true,
      subtitleSize: "medium",
      subtitleColor: "white",
      subtitleBgOpacity: 55,

      dspEnabled: false,
      dspPresetId: DEFAULT_AUDIO_PRESET?.id ?? "flat",
      dspBands: [
        ...(DEFAULT_AUDIO_PRESET?.bands ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
      ],
      dspBassBoost: DEFAULT_AUDIO_PRESET?.bassBoost ?? 0,
      dspVirtualizer: DEFAULT_AUDIO_PRESET?.virtualizer ?? 0,
      dspPreampDb: DEFAULT_AUDIO_PRESET?.preampDb ?? 0,
      dspAutoSwitchByOutput: true,
      dspPresetByOutput: {
        usb_dac: "flat",
        bluetooth: "audiophile",
        wired: "audiophile",
        speaker: "phone_speaker",
      },
      sweetFadeSec: 3,
      offlineCacheCapGb: 5,

      iptvAutoBackup: true,
      iptvAutoReconnect: true,
      iptvLowLatency: true,
      iptvShowEpg: true,
      iptvShowFrameRate: true,
      iptvTimeshiftEnabled: true,
      iptvLockAdult: true,
      iptvMergeAcePlaylist: true,
      iptvEpgOffsetHours: 0,
      iptvCustomUserAgent: "",
      xtreamHost: "",
      xtreamUser: "",
      xtreamPass: "",
      iptvFavoriteIds: [],
      iptvFavoriteFolders: {
        "Sports & Cricket": [],
        Gujarati: [],
        Hindi: [],
        News: [],
        Kids: [],
      },
      iptvReminders: [],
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

      nuvioEmail: "",
      nuvioUserId: "",
      nuvioAccessToken: "",
      nuvioRefreshToken: "",
      nuvioRemoteProfileId: 1,
      nuvioProfiles: [],
      nuvioLastSyncAt: 0,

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

      setAfrEnabled: (afrEnabled) => set({ afrEnabled }),
      setAutoSkipIntro: (autoSkipIntro) => set({ autoSkipIntro }),
      setAutoSkipRecap: (autoSkipRecap) => set({ autoSkipRecap }),
      setAutoSkipOutro: (autoSkipOutro) => set({ autoSkipOutro }),
      setNextEpisodeAutoPlay: (nextEpisodeAutoPlay) =>
        set({ nextEpisodeAutoPlay }),
      setSubtitleSize: (subtitleSize) => set({ subtitleSize }),
      setSubtitleColor: (subtitleColor) => set({ subtitleColor }),
      setSubtitleBgOpacity: (subtitleBgOpacity) => set({ subtitleBgOpacity }),

      setDspEnabled: (dspEnabled) => {
        set({ dspEnabled });
        syncHardwareDsp({ ...get(), dspEnabled });
      },
      applyDspPreset: (presetId) => {
        const preset = BHAVIN_DSP_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        const activeOut = getActiveBhavinAudioOutput().type;
        const next = {
          dspEnabled: presetId !== "flat",
          dspPresetId: preset.id,
          dspBands: [...preset.bands],
          dspBassBoost: preset.bassBoost,
          dspVirtualizer: preset.virtualizer,
          dspPreampDb: preset.preampDb,
          dspPresetByOutput: {
            ...get().dspPresetByOutput,
            [activeOut]: preset.id,
          },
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
      setDspAutoSwitchByOutput: (dspAutoSwitchByOutput) =>
        set({ dspAutoSwitchByOutput }),
      setSweetFadeSec: (sweetFadeSec) => set({ sweetFadeSec }),
      setOfflineCacheCapGb: (offlineCacheCapGb) => set({ offlineCacheCapGb }),
      syncDspForCurrentOutput: () => {
        const out = getActiveBhavinAudioOutput();
        const st = get();
        if (st.dspAutoSwitchByOutput && st.dspEnabled) {
          const mappedId = st.dspPresetByOutput[out.type];
          const preset = BHAVIN_DSP_PRESETS.find((p) => p.id === mappedId);
          if (preset && preset.id !== st.dspPresetId) {
            const next = {
              dspEnabled: preset.id !== "flat",
              dspPresetId: preset.id,
              dspBands: [...preset.bands],
              dspBassBoost: preset.bassBoost,
              dspVirtualizer: preset.virtualizer,
              dspPreampDb: preset.preampDb,
            };
            set(next);
            syncHardwareDsp(next);
          } else {
            syncHardwareDsp(st);
          }
        }
        return out;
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
      setIptvEpgOffsetHours: (iptvEpgOffsetHours) =>
        set({
          iptvEpgOffsetHours: Math.max(-12, Math.min(12, iptvEpgOffsetHours)),
        }),
      setIptvCustomUserAgent: (iptvCustomUserAgent) =>
        set({ iptvCustomUserAgent }),
      setXtreamConfig: (xtreamHost, xtreamUser, xtreamPass) =>
        set({ xtreamHost, xtreamUser, xtreamPass }),
      toggleIptvFavorite: (channelId) =>
        set((s) => ({
          iptvFavoriteIds: s.iptvFavoriteIds.includes(channelId)
            ? s.iptvFavoriteIds.filter((id) => id !== channelId)
            : [channelId, ...s.iptvFavoriteIds],
        })),
      toggleChannelInFolder: (folder, channelId) =>
        set((s) => {
          const cur = s.iptvFavoriteFolders[folder] ?? [];
          const next = cur.includes(channelId)
            ? cur.filter((id) => id !== channelId)
            : [channelId, ...cur];
          return {
            iptvFavoriteFolders: { ...s.iptvFavoriteFolders, [folder]: next },
          };
        }),
      addFavoriteFolder: (folder) =>
        set((s) => {
          const clean = folder.trim();
          if (!clean || s.iptvFavoriteFolders[clean]) return s;
          return {
            iptvFavoriteFolders: { ...s.iptvFavoriteFolders, [clean]: [] },
          };
        }),
      toggleIptvReminder: (rem) =>
        set((s) => ({
          iptvReminders: s.iptvReminders.some((r) => r.id === rem.id)
            ? s.iptvReminders.filter((r) => r.id !== rem.id)
            : [...s.iptvReminders, rem].slice(-30),
        })),
      dismissIptvReminder: (id) =>
        set((s) => ({
          iptvReminders: s.iptvReminders.filter((r) => r.id !== id),
        })),
      recordIptvRecent: (channelId) =>
        set((s) => ({
          iptvRecentIds: [
            channelId,
            ...s.iptvRecentIds.filter((id) => id !== channelId),
          ].slice(0, 20),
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

      setNuvioAuth: ({ email, userId, accessToken, refreshToken }) =>
        set({
          nuvioEmail: email,
          nuvioUserId: userId,
          nuvioAccessToken: accessToken,
          nuvioRefreshToken: refreshToken,
        }),
      clearNuvioAuth: () =>
        set({
          nuvioEmail: "",
          nuvioUserId: "",
          nuvioAccessToken: "",
          nuvioRefreshToken: "",
          nuvioProfiles: [],
          nuvioLastSyncAt: 0,
        }),
      setNuvioRemoteProfileId: (nuvioRemoteProfileId) =>
        set({ nuvioRemoteProfileId }),
      setNuvioProfiles: (nuvioProfiles) => set({ nuvioProfiles }),
      setNuvioLastSyncAt: (nuvioLastSyncAt) => set({ nuvioLastSyncAt }),
      replaceContinueWatching: (continueWatching) => set({ continueWatching }),
      replaceWatchlist: (watchlist) => set({ watchlist }),
      mergeCloudSettingsBlob: (blob) =>
        set((s) => {
          const patch: Partial<BhavinSettingsStore> = {};
          if (Array.isArray(blob.iptvFavoriteIds)) {
            patch.iptvFavoriteIds = Array.from(
              new Set([
                ...s.iptvFavoriteIds,
                ...(blob.iptvFavoriteIds as string[]),
              ]),
            );
          }
          if (
            blob.iptvFavoriteFolders &&
            typeof blob.iptvFavoriteFolders === "object"
          ) {
            patch.iptvFavoriteFolders = {
              ...s.iptvFavoriteFolders,
              ...(blob.iptvFavoriteFolders as Record<string, string[]>),
            };
          }
          if (Array.isArray(blob.iptvHiddenChannelNames)) {
            patch.iptvHiddenChannelNames = Array.from(
              new Set([
                ...s.iptvHiddenChannelNames,
                ...(blob.iptvHiddenChannelNames as string[]),
              ]),
            );
          }
          if (
            typeof blob.iptvCustomM3uUrl === "string" &&
            blob.iptvCustomM3uUrl &&
            !s.iptvCustomM3uUrl
          ) {
            patch.iptvCustomM3uUrl = blob.iptvCustomM3uUrl;
          }
          if (typeof blob.iptvEpgOffsetHours === "number") {
            patch.iptvEpgOffsetHours = blob.iptvEpgOffsetHours;
          }
          if (
            Array.isArray(blob.multiviewSavedChannelIds) &&
            blob.multiviewSavedChannelIds.length > 0 &&
            s.multiviewSavedChannelIds.length === 0
          ) {
            patch.multiviewSavedChannelIds =
              blob.multiviewSavedChannelIds as string[];
          }
          if (Array.isArray(blob.cinemaExtraAddons)) {
            patch.cinemaExtraAddons = Array.from(
              new Set([
                ...s.cinemaExtraAddons,
                ...(blob.cinemaExtraAddons as string[]),
              ]),
            );
          }
          if (typeof blob.afrEnabled === "boolean") {
            patch.afrEnabled = blob.afrEnabled;
          }
          if (typeof blob.autoSkipIntro === "boolean") {
            patch.autoSkipIntro = blob.autoSkipIntro;
          }
          if (typeof blob.autoSkipRecap === "boolean") {
            patch.autoSkipRecap = blob.autoSkipRecap;
          }
          return patch;
        }),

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

export default useBhavinSettings;
export { useBhavinSettingsBase };
