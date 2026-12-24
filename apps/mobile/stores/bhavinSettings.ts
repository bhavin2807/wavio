import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  BHAVIN_PRIVADO_VPN_AUTO_LOGIN,
  IS_PERSONAL_EDITION,
} from "@/config/bhavinEdition";
import { zustandStorage } from "@/config/storage";
import {
  applyBhavinDsp,
  BHAVIN_DSP_PRESETS,
  type BhavinAudioOutputKind,
  getActiveBhavinAudioOutput,
} from "@/modules/bhavin-dsp";
import {
  type BhavinChannelOverride,
  type BhavinChannelOverrideMap,
  setChannelOverride,
} from "@/services/bhavinChannelTools";
import { hashParentalPin } from "@/services/bhavinParentalPin";
import {
  type BhavinPrivadoVpnProfile,
  type BhavinPrivadoVpnVpsId,
  buildPrivadoVpnProfile,
  recordPrivadoVpnLoginResult,
  removePrivadoVpnProfile as removeVpnProfileFromList,
  setPrivadoVpnAutoRefresh as setVpnAutoRefreshInList,
} from "@/services/bhavinPrivadoVpnCore";
import {
  type BhavinProfile,
  createBhavinProfile,
  defaultBhavinProfiles,
  isKidsProfile,
  MAIN_PROFILE_ID,
  removeBhavinProfile as removeProfileFromList,
  renameBhavinProfile as renameProfileInList,
} from "@/services/bhavinProfiles";
import {
  type BhavinStreamHealthMap,
  recordStreamHealth,
} from "@/services/bhavinStreamRedundancy";
import createSelectors from "@/utils/createSelectors";

function seededPrivadoVpnProfiles(): BhavinPrivadoVpnProfile[] {
  if (!IS_PERSONAL_EDITION) return [];
  const login = BHAVIN_PRIVADO_VPN_AUTO_LOGIN.username;
  const password = BHAVIN_PRIVADO_VPN_AUTO_LOGIN.password;
  if (!login || !password) return [];
  return (
    buildPrivadoVpnProfile([], {
      vps: "vps1",
      email: login,
      password,
      autoRefresh: true,
    }).profiles ?? []
  );
}

import { clampUserLyricsOffsetMs } from "@/utils/lyrics";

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
export type BhavinVpnMode =
  | "off"
  | "http_only"
  | "all_streams"
  | "mediaflow_proxy";
export type BhavinPlaylistMixMode = "off" | "auto" | "smooth" | "club";
export type BhavinSpatialAudioMode = "off" | "dolby_atmos" | "sony_360";

export interface BhavinContinueWatchItem {
  id: string;
  imdbId?: string;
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

export interface BhavinRecentCinemaView {
  id: string;
  imdbId: string;
  type: "movie" | "series";
  name: string;
  poster: string;
  year: string;
  imdbRating: string;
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

export interface BhavinMultiviewPreset {
  id: string;
  name: string;
  layout: BhavinMultiviewLayout;
  channelIds: string[];
  savedAt: number;
}

export const BHAVIN_LANGUAGE_OPTIONS: {
  code: string;
  label: string;
  native: string;
}[] = [
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "bho", label: "Bihari / Bhojpuri", native: "भोजपुरी" },
  { code: "en", label: "English", native: "English" },
  { code: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "mr", label: "Marathi", native: "मराठी" },
];

export function defaultLanguagesForUser(username?: string | null): string[] {
  const u = (username ?? "").trim().toLowerCase();
  if (u.includes("sharad")) return ["bho", "hi", "en"];
  if (u.includes("mrugesh")) return ["kn", "hi", "en"];
  if (u.includes("yatin") || u.includes("kaizar") || u.includes("bhavin")) {
    return ["gu", "hi", "en"];
  }
  if (u.includes("friend")) return ["hi", "gu", "kn", "bho", "en"];
  return ["gu", "hi", "en"];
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
  // Remembered player choices, auto-applied on every open/source switch.
  // Speed 1 = normal. Subtitle language: "auto" (player default), "off",
  // or a language code/label. Audio language: "" = follow preferredLanguages.
  playerPlaybackSpeed: number;
  playerSubtitleLanguage: string;
  playerAudioLanguage: string;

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
  playlistMixMode: BhavinPlaylistMixMode;
  loudnessNormalization: boolean;
  spatialAudioMode: BhavinSpatialAudioMode;
  tasteExcludedArtists: string[];
  tasteExcludedTrackIds: string[];
  activeJamCode: string;
  activeJamIsHost: boolean;

  // ---- Nuvio+IPTV Sports Hub, One Calendar, MYTVOnline3 Pinned & VPN ----
  followedSportsTeams: string[];
  sportsHideScores: boolean;
  sportsGameAutoplay: boolean;
  sportsScoreAlerts: boolean;
  pinnedIptvGroups: string[];
  calendarHideSpoilers: boolean;
  vpnMode: BhavinVpnMode;
  vpnAllowLan: boolean;
  vpnPermanent: boolean;

  // ---- PrivadoVPN VPS Profile Login (auto re-login keeps the tunnel alive) ----
  privadoVpnProfiles: BhavinPrivadoVpnProfile[];
  activePrivadoVpnVps: BhavinPrivadoVpnVpsId;

  // ---- Catch-up TV, Custom XMLTV EPG & Ad-free DVR ----
  iptvEpgUrls: string[];
  iptvCatchupEnabled: boolean;
  iptvCatchupDays: number;
  iptvCatchupTemplate: string;
  iptvRecordAdFree: boolean;

  // ---- TiviMate Premium + iMPlayer + Sparkle TV + Nuvio Live TV ----
  iptvAutoBackup: boolean;
  iptvAutoReconnect: boolean;
  iptvLowLatency: boolean;
  iptvShowEpg: boolean;
  iptvShowFrameRate: boolean;
  iptvTimeshiftEnabled: boolean;
  iptvLockAdult: boolean;
  parentalPinHash: string;
  parentalPinEnabled: boolean;
  haWebhookUrl: string;
  haWebhookEnabled: boolean;
  iptvChannelOverrides: BhavinChannelOverrideMap;
  bhavinProfiles: BhavinProfile[];
  activeBhavinProfileId: string;
  stalkerPortalUrl: string;
  stalkerMac: string;
  simklClientId: string;
  simklAccessToken: string;
  mdblistApiKey: string;
  lyricsOffsetMs: number;
  bhavinRecentCinemaSearches: string[];
  bhavinRecentCinemaViews: BhavinRecentCinemaView[];
  iptvMergeAcePlaylist: boolean;
  iptvEpgOffsetHours: number;
  iptvCustomUserAgent: string;
  iptvCleanChannelNames: boolean;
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
  /** Per-stream playback health, keyed by URL hash (never the URL itself). */
  iptvStreamHealth: BhavinStreamHealthMap;
  multiviewLayout: BhavinMultiviewLayout;
  multiviewSavedChannelIds: string[];
  savedMultiviewPresets: BhavinMultiviewPreset[];
  preferredLanguages: string[];
  languageProfileInitializedFor: string;
  smartTubeSponsorBlock: boolean;

  // ---- Nuvio Official Cloud Sync (Phone + TV + iPhone + PC + Mac) ----
  nuvioEmail: string;
  nuvioUserId: string;
  nuvioAccessToken: string;
  nuvioRefreshToken: string;
  nuvioRemoteProfileId: number;
  nuvioProfiles: BhavinNuvioRemoteProfile[];
  nuvioLastSyncAt: number;

  // ---- Trakt Sync & Dashboard ----
  traktClientId: string;
  traktClientSecret: string;
  traktAccessToken: string;
  traktRefreshToken: string;
  traktExpiresAt: number;
  traktUsername: string;
  traktLastSyncAt: number;

  // ---- Nuvio Cinema Profiles & Watch State ----
  nuvioProfile: BhavinNuvioProfileId;
  cinemaAutoPlayMaxQuality: boolean;
  cinemaPreferHindiAudio: boolean;
  cinemaExtraAddons: string[];
  continueWatching: Record<string, BhavinContinueWatchItem>;
  watchlist: BhavinWatchlistItem[];
  iptvSortMode: "default" | "az" | "fav" | "num";
  iptvOnNowOnly: boolean;
  iptvLastGroup: string;
  dvrSortMode: "newest" | "name";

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
  setPlayerPlaybackSpeed: (v: number) => void;
  setPlayerSubtitleLanguage: (v: string) => void;
  setPlayerAudioLanguage: (v: string) => void;

  setDspEnabled: (enabled: boolean) => void;
  applyDspPreset: (presetId: string) => void;
  setDspBand: (index: number, db: number) => void;
  setDspBassBoost: (pct: number) => void;
  setDspVirtualizer: (pct: number) => void;
  setDspPreampDb: (db: number) => void;
  setDspAutoSwitchByOutput: (v: boolean) => void;
  setSweetFadeSec: (sec: number) => void;
  setOfflineCacheCapGb: (gb: number) => void;
  setPlaylistMixMode: (m: BhavinPlaylistMixMode) => void;
  setLoudnessNormalization: (v: boolean) => void;
  setSpatialAudioMode: (m: BhavinSpatialAudioMode) => void;
  toggleExcludeTasteArtist: (artist: string) => void;
  toggleExcludeTasteTrack: (trackId: string) => void;
  setActiveJam: (code: string, isHost: boolean) => void;
  clearActiveJam: () => void;
  toggleFollowedSportsTeam: (team: string) => void;
  setSportsHideScores: (v: boolean) => void;
  setSportsGameAutoplay: (v: boolean) => void;
  setSportsScoreAlerts: (v: boolean) => void;
  togglePinnedIptvGroup: (group: string) => void;
  setCalendarHideSpoilers: (v: boolean) => void;
  setVpnMode: (m: BhavinVpnMode) => void;
  setVpnAllowLan: (v: boolean) => void;
  setVpnPermanent: (v: boolean) => void;
  savePrivadoVpnProfile: (input: {
    vps: BhavinPrivadoVpnVpsId;
    email: string;
    password: string;
    autoRefresh: boolean;
  }) => { ok: boolean; message: string };
  removePrivadoVpnProfile: (vps: BhavinPrivadoVpnVpsId) => void;
  setActivePrivadoVpnVps: (vps: BhavinPrivadoVpnVpsId) => void;
  setPrivadoVpnAutoRefresh: (
    vps: BhavinPrivadoVpnVpsId,
    enabled: boolean,
  ) => void;
  recordPrivadoVpnLogin: (
    vps: BhavinPrivadoVpnVpsId,
    ok: boolean,
    message: string,
  ) => void;
  addIptvEpgUrl: (url: string) => void;
  removeIptvEpgUrl: (url: string) => void;
  setIptvCatchupEnabled: (v: boolean) => void;
  setIptvCatchupDays: (days: number) => void;
  setIptvCatchupTemplate: (template: string) => void;
  setIptvRecordAdFree: (v: boolean) => void;
  setTraktClient: (clientId: string, clientSecret: string) => void;
  setTraktSession: (session: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
  }) => void;
  clearTraktAuth: () => void;
  setTraktUsername: (username: string) => void;
  setTraktLastSyncAt: (ts: number) => void;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => { ok: boolean; message: string };
  syncDspForCurrentOutput: () => { type: BhavinAudioOutputKind; name: string };

  setIptvAutoBackup: (v: boolean) => void;
  setIptvAutoReconnect: (v: boolean) => void;
  setIptvLowLatency: (v: boolean) => void;
  setIptvShowEpg: (v: boolean) => void;
  setIptvShowFrameRate: (v: boolean) => void;
  setIptvTimeshiftEnabled: (v: boolean) => void;
  setIptvLockAdult: (v: boolean) => void;
  setParentalPin: (pin: string) => void;
  setParentalPinEnabled: (v: boolean) => void;
  setHaWebhookUrl: (url: string) => void;
  setHaWebhookEnabled: (v: boolean) => void;
  addBhavinProfile: (
    name: string,
    kids: boolean,
  ) => { ok: boolean; message: string };
  removeBhavinProfile: (id: string) => void;
  renameBhavinProfile: (
    id: string,
    name: string,
  ) => { ok: boolean; message: string };
  selectBhavinProfile: (id: string) => void;
  setStalkerConfig: (portalUrl: string, mac: string) => void;
  setIptvChannelOverride: (id: string, patch: BhavinChannelOverride) => void;
  clearIptvChannelOverride: (id: string) => void;
  clearIptvChannelOverrides: () => void;
  setSimklClientId: (clientId: string) => void;
  setSimklSession: (accessToken: string) => void;
  clearSimklAuth: () => void;
  setMdblistApiKey: (apiKey: string) => void;
  setLyricsOffsetMs: (ms: number) => void;
  addRecentCinemaSearch: (query: string) => void;
  clearRecentCinemaSearches: () => void;
  setRecentCinemaSearches: (queries: string[]) => void;
  removeRecentCinemaSearch: (query: string) => void;
  addRecentCinemaView: (item: BhavinRecentCinemaView) => void;
  clearRecentCinemaViews: () => void;
  removeRecentCinemaView: (id: string, type: "movie" | "series") => void;
  clearIptvRecent: () => void;
  clearIptvReminders: () => void;
  clearIptvFavorites: () => void;
  resetBhavinCinemaData: () => void;
  resetBhavinLiveTvData: () => void;
  setIptvMergeAcePlaylist: (v: boolean) => void;
  setIptvEpgOffsetHours: (h: number) => void;
  setIptvCustomUserAgent: (ua: string) => void;
  setIptvCleanChannelNames: (v: boolean) => void;
  setXtreamConfig: (host: string, user: string, pass: string) => void;
  toggleIptvFavorite: (channelId: string) => void;
  toggleChannelInFolder: (folder: string, channelId: string) => void;
  addFavoriteFolder: (folder: string) => void;
  deleteFavoriteFolder: (folder: string) => void;
  setFolderChannels: (folder: string, channelIds: string[]) => void;
  toggleIptvReminder: (rem: BhavinIptvReminder) => void;
  dismissIptvReminder: (id: string) => void;
  removeContinueWatching: (id: string) => void;
  clearContinueWatching: () => void;
  recordIptvRecent: (channelId: string) => void;
  recordIptvStreamHealth: (url: string, ok: boolean) => void;
  toggleHideIptvChannel: (name: string) => void;
  setHiddenIptvChannelNames: (names: string[]) => void;
  resetHiddenIptvChannels: () => void;
  toggleHideIptvGroup: (group: string) => void;
  setHiddenIptvGroups: (groups: string[]) => void;
  setIptvCustomM3uUrl: (url: string) => void;
  setMultiviewLayout: (layout: BhavinMultiviewLayout) => void;
  setMultiviewSavedChannelIds: (ids: string[]) => void;
  saveMultiviewPreset: (
    name: string,
    layout: BhavinMultiviewLayout,
    channelIds: string[],
  ) => void;
  deleteMultiviewPreset: (id: string) => void;
  setPreferredLanguages: (langs: string[]) => void;
  togglePreferredLanguage: (code: string) => void;
  applyUserLanguageDefaults: (username?: string | null) => void;
  setSmartTubeSponsorBlock: (v: boolean) => void;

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
  setIptvSortMode: (mode: "default" | "az" | "fav" | "num") => void;
  setIptvOnNowOnly: (v: boolean) => void;
  setIptvLastGroup: (group: string) => void;
  setDvrSortMode: (mode: "newest" | "name") => void;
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
      audioOutputMode: "hires_flac",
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
      playerPlaybackSpeed: 1,
      playerSubtitleLanguage: "auto",
      playerAudioLanguage: "",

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
      playlistMixMode: "auto",
      loudnessNormalization: true,
      spatialAudioMode: "dolby_atmos",
      tasteExcludedArtists: [],
      tasteExcludedTrackIds: [],
      activeJamCode: "",
      activeJamIsHost: false,

      followedSportsTeams: ["India", "Arsenal", "Mumbai Indians", "Lakers"],
      sportsHideScores: false,
      sportsGameAutoplay: true,
      sportsScoreAlerts: true,
      pinnedIptvGroups: [],
      calendarHideSpoilers: false,
      vpnMode: "all_streams",
      vpnAllowLan: true,
      vpnPermanent: true,
      privadoVpnProfiles: seededPrivadoVpnProfiles(),
      activePrivadoVpnVps: "vps1",
      iptvEpgUrls: [],
      iptvCatchupEnabled: true,
      iptvCatchupDays: 7,
      iptvCatchupTemplate: "",
      iptvRecordAdFree: true,

      iptvAutoBackup: true,
      iptvAutoReconnect: true,
      iptvLowLatency: true,
      iptvShowEpg: true,
      iptvShowFrameRate: true,
      iptvTimeshiftEnabled: true,
      iptvLockAdult: true,
      parentalPinHash: "",
      parentalPinEnabled: false,
      haWebhookUrl: "",
      haWebhookEnabled: false,
      iptvChannelOverrides: {},
      bhavinProfiles: defaultBhavinProfiles(),
      activeBhavinProfileId: MAIN_PROFILE_ID,
      stalkerPortalUrl: "",
      stalkerMac: "",
      simklClientId: "",
      simklAccessToken: "",
      mdblistApiKey: "",
      lyricsOffsetMs: 0,
      bhavinRecentCinemaSearches: [],
      bhavinRecentCinemaViews: [],
      iptvMergeAcePlaylist: true,
      iptvEpgOffsetHours: 0,
      iptvCustomUserAgent: "",
      iptvCleanChannelNames: true,
      xtreamHost: "",
      xtreamUser: "",
      xtreamPass: "",
      iptvFavoriteIds: [],
      iptvFavoriteFolders: {},
      iptvReminders: [],
      iptvRecentIds: [],
      iptvHiddenChannelNames: [
        "1 TV [Backup]",
        "1 TV HD",
        "Apple F1 12 : [BKP]",
      ],
      iptvHiddenGroups: [],
      iptvCustomM3uUrl: "",
      iptvStreamHealth: {},
      multiviewLayout: "1+5",
      multiviewSavedChannelIds: [],
      savedMultiviewPresets: [],
      preferredLanguages: ["gu", "hi", "en"],
      languageProfileInitializedFor: "",
      smartTubeSponsorBlock: true,

      nuvioEmail: "",
      nuvioUserId: "",
      nuvioAccessToken: "",
      nuvioRefreshToken: "",
      nuvioRemoteProfileId: 1,
      nuvioProfiles: [],
      nuvioLastSyncAt: 0,

      traktClientId: "",
      traktClientSecret: "",
      traktAccessToken: "",
      traktRefreshToken: "",
      traktExpiresAt: 0,
      traktUsername: "",
      traktLastSyncAt: 0,

      nuvioProfile: "p1_india",
      cinemaAutoPlayMaxQuality: true,
      cinemaPreferHindiAudio: true,
      cinemaExtraAddons: [],
      continueWatching: {},
      watchlist: [],
      iptvSortMode: "default",
      iptvOnNowOnly: false,
      iptvLastGroup: "ALL",
      dvrSortMode: "newest",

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
      setPlayerPlaybackSpeed: (v) =>
        set({
          playerPlaybackSpeed: Number.isFinite(v)
            ? Math.max(0.5, Math.min(2, v))
            : 1,
        }),
      setPlayerSubtitleLanguage: (v) =>
        set({ playerSubtitleLanguage: v.trim().toLowerCase() || "auto" }),
      setPlayerAudioLanguage: (v) =>
        set({ playerAudioLanguage: v.trim().toLowerCase() }),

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
      setParentalPin: (pin) => {
        const hash = pin.trim() ? hashParentalPin(pin) : "";
        set({
          parentalPinHash: hash,
          ...(hash ? {} : { parentalPinEnabled: false }),
        });
      },
      setParentalPinEnabled: (parentalPinEnabled) =>
        set((s) => ({
          parentalPinEnabled: parentalPinEnabled && !!s.parentalPinHash,
        })),
      setHaWebhookUrl: (haWebhookUrl) => set({ haWebhookUrl }),
      setHaWebhookEnabled: (haWebhookEnabled) => set({ haWebhookEnabled }),
      setIptvMergeAcePlaylist: (iptvMergeAcePlaylist) =>
        set({ iptvMergeAcePlaylist }),
      setIptvEpgOffsetHours: (iptvEpgOffsetHours) =>
        set({
          iptvEpgOffsetHours: Math.max(-12, Math.min(12, iptvEpgOffsetHours)),
        }),
      setIptvCustomUserAgent: (iptvCustomUserAgent) =>
        set({ iptvCustomUserAgent }),
      setIptvCleanChannelNames: (iptvCleanChannelNames) =>
        set({ iptvCleanChannelNames }),
      addBhavinProfile: (name, kids) => {
        const existing = get().bhavinProfiles;
        const res = createBhavinProfile(name, kids, existing);
        if (!res.profile) {
          return { ok: false, message: res.error ?? "Could not add profile." };
        }
        set({ bhavinProfiles: [...existing, res.profile] });
        return { ok: true, message: `Profile "${res.profile.name}" added.` };
      },
      removeBhavinProfile: (id) =>
        set((s) => {
          const res = removeProfileFromList(
            s.bhavinProfiles,
            s.activeBhavinProfileId,
            id,
          );
          return {
            bhavinProfiles: res.profiles,
            activeBhavinProfileId: res.activeId,
          };
        }),
      renameBhavinProfile: (id, name) => {
        const res = renameProfileInList(get().bhavinProfiles, id, name);
        if (!res.profiles) {
          return {
            ok: false,
            message: res.error ?? "Could not rename profile.",
          };
        }
        set({ bhavinProfiles: res.profiles });
        const renamed = res.profiles.find((p) => p.id === id);
        return {
          ok: true,
          message: `Profile renamed to "${renamed?.name ?? name}".`,
        };
      },
      selectBhavinProfile: (id) =>
        set((s) => {
          if (!s.bhavinProfiles.some((p) => p.id === id)) return {};
          return {
            activeBhavinProfileId: id,
            ...(isKidsProfile(s.bhavinProfiles, id)
              ? { iptvLockAdult: true }
              : {}),
          };
        }),
      setStalkerConfig: (stalkerPortalUrl, stalkerMac) =>
        set({ stalkerPortalUrl, stalkerMac }),
      setIptvChannelOverride: (id, patch) =>
        set((s) => ({
          iptvChannelOverrides: setChannelOverride(
            s.iptvChannelOverrides,
            id,
            patch,
          ),
        })),
      clearIptvChannelOverride: (id) =>
        set((s) => ({
          iptvChannelOverrides: setChannelOverride(
            s.iptvChannelOverrides,
            id,
            {},
          ),
        })),
      clearIptvChannelOverrides: () => set({ iptvChannelOverrides: {} }),
      setSimklClientId: (simklClientId) => set({ simklClientId }),
      setSimklSession: (simklAccessToken) => set({ simklAccessToken }),
      clearSimklAuth: () => set({ simklAccessToken: "" }),
      setMdblistApiKey: (mdblistApiKey) => set({ mdblistApiKey }),
      setLyricsOffsetMs: (ms) =>
        set({ lyricsOffsetMs: clampUserLyricsOffsetMs(ms) }),
      addRecentCinemaSearch: (query) => {
        const q = query.trim().replace(/\s+/g, " ");
        if (!q) return;
        set((s) => {
          const lower = q.toLowerCase();
          return {
            bhavinRecentCinemaSearches: [
              q,
              ...s.bhavinRecentCinemaSearches.filter(
                (x) => x.toLowerCase() !== lower,
              ),
            ].slice(0, 8),
          };
        });
      },
      clearRecentCinemaSearches: () => set({ bhavinRecentCinemaSearches: [] }),
      setRecentCinemaSearches: (queries) =>
        set({
          bhavinRecentCinemaSearches: Array.from(
            new Set(
              (queries ?? [])
                .map((q) => q.trim().replace(/\s+/g, " "))
                .filter(Boolean),
            ),
          ).slice(0, 8),
        }),
      removeRecentCinemaSearch: (query) =>
        set((s) => {
          const lower = query.trim().toLowerCase();
          return {
            bhavinRecentCinemaSearches: s.bhavinRecentCinemaSearches.filter(
              (x) => x.toLowerCase() !== lower,
            ),
          };
        }),
      addRecentCinemaView: (item) => {
        if (!item?.id) return;
        set((s) => ({
          bhavinRecentCinemaViews: [
            item,
            ...s.bhavinRecentCinemaViews.filter(
              (v) => !(v.id === item.id && v.type === item.type),
            ),
          ].slice(0, 12),
        }));
      },
      clearRecentCinemaViews: () => set({ bhavinRecentCinemaViews: [] }),
      removeRecentCinemaView: (id, type) =>
        set((s) => ({
          bhavinRecentCinemaViews: s.bhavinRecentCinemaViews.filter(
            (v) => !(v.id === id && v.type === type),
          ),
        })),
      clearIptvRecent: () => set({ iptvRecentIds: [] }),
      clearIptvReminders: () => set({ iptvReminders: [] }),
      clearIptvFavorites: () => set({ iptvFavoriteIds: [] }),
      resetBhavinCinemaData: () =>
        set({
          watchlist: [],
          continueWatching: {},
          bhavinRecentCinemaViews: [],
          bhavinRecentCinemaSearches: [],
        }),
      resetBhavinLiveTvData: () =>
        set({
          iptvFavoriteIds: [],
          iptvRecentIds: [],
          iptvReminders: [],
          iptvHiddenChannelNames: [],
          iptvHiddenGroups: [],
          iptvChannelOverrides: {},
          iptvSortMode: "default",
          iptvOnNowOnly: false,
          iptvLastGroup: "ALL",
        }),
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
      deleteFavoriteFolder: (folder) =>
        set((s) => {
          const next = { ...s.iptvFavoriteFolders };
          delete next[folder];
          return { iptvFavoriteFolders: next };
        }),
      setFolderChannels: (folder, channelIds) =>
        set((s) => {
          const clean = folder.trim();
          if (!clean) return s;
          return {
            iptvFavoriteFolders: {
              ...s.iptvFavoriteFolders,
              [clean]: Array.from(new Set(channelIds)),
            },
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
      recordIptvStreamHealth: (url, ok) =>
        set((s) => ({
          iptvStreamHealth: recordStreamHealth(s.iptvStreamHealth, url, ok),
        })),
      toggleHideIptvChannel: (name) =>
        set((s) => ({
          iptvHiddenChannelNames: s.iptvHiddenChannelNames.includes(name)
            ? s.iptvHiddenChannelNames.filter((n) => n !== name)
            : [...s.iptvHiddenChannelNames, name],
        })),
      setHiddenIptvChannelNames: (iptvHiddenChannelNames) =>
        set({
          iptvHiddenChannelNames: Array.from(new Set(iptvHiddenChannelNames)),
        }),
      resetHiddenIptvChannels: () =>
        set({ iptvHiddenChannelNames: [], iptvHiddenGroups: [] }),
      toggleHideIptvGroup: (group) =>
        set((s) => ({
          iptvHiddenGroups: s.iptvHiddenGroups.includes(group)
            ? s.iptvHiddenGroups.filter((g) => g !== group)
            : [...s.iptvHiddenGroups, group],
        })),
      setHiddenIptvGroups: (iptvHiddenGroups) =>
        set({ iptvHiddenGroups: Array.from(new Set(iptvHiddenGroups)) }),
      setIptvCustomM3uUrl: (iptvCustomM3uUrl) => set({ iptvCustomM3uUrl }),
      addIptvEpgUrl: (url) =>
        set((s) => {
          const clean = url.trim();
          if (!clean || s.iptvEpgUrls.includes(clean)) return s;
          return { iptvEpgUrls: [...s.iptvEpgUrls, clean].slice(-10) };
        }),
      removeIptvEpgUrl: (url) =>
        set((s) => ({
          iptvEpgUrls: s.iptvEpgUrls.filter((u) => u !== url),
        })),
      setIptvCatchupEnabled: (iptvCatchupEnabled) =>
        set({ iptvCatchupEnabled }),
      setIptvCatchupDays: (days) =>
        set({
          iptvCatchupDays: Math.max(1, Math.min(30, Math.round(days || 1))),
        }),
      setIptvCatchupTemplate: (iptvCatchupTemplate) =>
        set({ iptvCatchupTemplate }),
      setIptvRecordAdFree: (iptvRecordAdFree) => set({ iptvRecordAdFree }),
      setMultiviewLayout: (multiviewLayout) => set({ multiviewLayout }),
      setMultiviewSavedChannelIds: (multiviewSavedChannelIds) =>
        set({ multiviewSavedChannelIds }),
      saveMultiviewPreset: (name, layout, channelIds) =>
        set((s) => {
          const clean =
            name.trim() || `Setup ${s.savedMultiviewPresets.length + 1}`;
          const existingIdx = s.savedMultiviewPresets.findIndex(
            (p) => p.name.toLowerCase() === clean.toLowerCase(),
          );
          const item: BhavinMultiviewPreset = {
            id:
              s.savedMultiviewPresets[existingIdx]?.id ??
              `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: clean,
            layout,
            channelIds: channelIds.slice(0, 9),
            savedAt: Date.now(),
          };
          const filtered = s.savedMultiviewPresets.filter(
            (p) => p.id !== item.id,
          );
          return {
            savedMultiviewPresets: [item, ...filtered].slice(0, 20),
          };
        }),
      deleteMultiviewPreset: (id) =>
        set((s) => ({
          savedMultiviewPresets: s.savedMultiviewPresets.filter(
            (p) => p.id !== id,
          ),
        })),
      setPreferredLanguages: (langs) =>
        set({
          preferredLanguages:
            langs.length > 0 ? Array.from(new Set(langs)) : ["hi", "en"],
        }),
      togglePreferredLanguage: (code) =>
        set((s) => {
          const has = s.preferredLanguages.includes(code);
          const next = has
            ? s.preferredLanguages.filter((c) => c !== code)
            : [code, ...s.preferredLanguages];
          return {
            preferredLanguages: next.length > 0 ? next : ["hi", "en"],
          };
        }),
      applyUserLanguageDefaults: (username) =>
        set((s) => {
          const u = (username ?? "").trim().toLowerCase();
          if (!u || s.languageProfileInitializedFor === u) return s;
          return {
            preferredLanguages: defaultLanguagesForUser(u),
            languageProfileInitializedFor: u,
          };
        }),
      setSmartTubeSponsorBlock: (smartTubeSponsorBlock) =>
        set({ smartTubeSponsorBlock }),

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
      setTraktClient: (traktClientId, traktClientSecret) =>
        set({ traktClientId, traktClientSecret }),
      setTraktSession: ({ accessToken, refreshToken, expiresAt }) =>
        set({
          traktAccessToken: accessToken,
          traktRefreshToken: refreshToken,
          traktExpiresAt: expiresAt,
        }),
      clearTraktAuth: () =>
        set({
          traktAccessToken: "",
          traktRefreshToken: "",
          traktExpiresAt: 0,
          traktUsername: "",
          traktLastSyncAt: 0,
        }),
      setTraktUsername: (traktUsername) => set({ traktUsername }),
      setTraktLastSyncAt: (traktLastSyncAt) => set({ traktLastSyncAt }),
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
          if (Array.isArray(blob.iptvHiddenGroups)) {
            patch.iptvHiddenGroups = Array.from(
              new Set([
                ...s.iptvHiddenGroups,
                ...(blob.iptvHiddenGroups as string[]),
              ]),
            );
          }
          if (Array.isArray(blob.savedMultiviewPresets)) {
            const byId = new Map<string, BhavinMultiviewPreset>();
            for (const p of [
              ...s.savedMultiviewPresets,
              ...(blob.savedMultiviewPresets as BhavinMultiviewPreset[]),
            ]) {
              if (p?.id && p?.name) byId.set(p.id, p);
            }
            patch.savedMultiviewPresets = Array.from(byId.values())
              .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
              .slice(0, 20);
          }
          if (
            Array.isArray(blob.preferredLanguages) &&
            blob.preferredLanguages.length > 0
          ) {
            patch.preferredLanguages = blob.preferredLanguages as string[];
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
      removeContinueWatching: (id) =>
        set((s) => {
          if (!(id in s.continueWatching)) return {};
          const next = { ...s.continueWatching };
          delete next[id];
          return { continueWatching: next };
        }),
      clearContinueWatching: () => set({ continueWatching: {} }),
      toggleWatchlist: (item) =>
        set((s) => {
          const exists = s.watchlist.some((w) => w.id === item.id);
          return {
            watchlist: exists
              ? s.watchlist.filter((w) => w.id !== item.id)
              : [item, ...s.watchlist],
          };
        }),
      setIptvSortMode: (iptvSortMode) => set({ iptvSortMode }),
      setIptvOnNowOnly: (iptvOnNowOnly) => set({ iptvOnNowOnly }),
      setIptvLastGroup: (iptvLastGroup) => set({ iptvLastGroup }),
      setDvrSortMode: (dvrSortMode) => set({ dvrSortMode }),

      setPlaylistMixMode: (playlistMixMode) => set({ playlistMixMode }),
      setLoudnessNormalization: (loudnessNormalization) =>
        set({ loudnessNormalization }),
      setSpatialAudioMode: (spatialAudioMode) => set({ spatialAudioMode }),
      toggleExcludeTasteArtist: (artist) =>
        set((s) => {
          const clean = artist.trim();
          if (!clean) return s;
          const has = s.tasteExcludedArtists.some(
            (a) => a.toLowerCase() === clean.toLowerCase(),
          );
          return {
            tasteExcludedArtists: has
              ? s.tasteExcludedArtists.filter(
                  (a) => a.toLowerCase() !== clean.toLowerCase(),
                )
              : [...s.tasteExcludedArtists, clean].slice(-40),
          };
        }),
      toggleExcludeTasteTrack: (trackId) =>
        set((s) => ({
          tasteExcludedTrackIds: s.tasteExcludedTrackIds.includes(trackId)
            ? s.tasteExcludedTrackIds.filter((id) => id !== trackId)
            : [...s.tasteExcludedTrackIds, trackId].slice(-100),
        })),
      setActiveJam: (activeJamCode, activeJamIsHost) =>
        set({
          activeJamCode: activeJamCode.trim().toUpperCase(),
          activeJamIsHost,
        }),
      clearActiveJam: () => set({ activeJamCode: "", activeJamIsHost: false }),
      toggleFollowedSportsTeam: (team) =>
        set((s) => {
          const clean = team.trim();
          if (!clean) return s;
          const has = s.followedSportsTeams.some(
            (t) => t.toLowerCase() === clean.toLowerCase(),
          );
          return {
            followedSportsTeams: has
              ? s.followedSportsTeams.filter(
                  (t) => t.toLowerCase() !== clean.toLowerCase(),
                )
              : [clean, ...s.followedSportsTeams].slice(0, 40),
          };
        }),
      setSportsHideScores: (sportsHideScores) => set({ sportsHideScores }),
      setSportsGameAutoplay: (sportsGameAutoplay) =>
        set({ sportsGameAutoplay }),
      setSportsScoreAlerts: (sportsScoreAlerts) => set({ sportsScoreAlerts }),
      togglePinnedIptvGroup: (group) =>
        set((s) => ({
          pinnedIptvGroups: s.pinnedIptvGroups.includes(group)
            ? s.pinnedIptvGroups.filter((g) => g !== group)
            : [group, ...s.pinnedIptvGroups].slice(0, 12),
        })),
      setCalendarHideSpoilers: (calendarHideSpoilers) =>
        set({ calendarHideSpoilers }),
      setVpnMode: (vpnMode) =>
        set((s) => ({
          vpnMode:
            s.vpnPermanent && vpnMode === "off" ? "all_streams" : vpnMode,
        })),
      setVpnAllowLan: (vpnAllowLan) => set({ vpnAllowLan }),
      setVpnPermanent: (vpnPermanent) =>
        set((s) => ({
          vpnPermanent,
          vpnMode:
            vpnPermanent && s.vpnMode === "off" ? "all_streams" : s.vpnMode,
        })),
      savePrivadoVpnProfile: (input) => {
        const res = buildPrivadoVpnProfile(get().privadoVpnProfiles, input);
        if (!res.profiles || !res.profile) {
          return {
            ok: false,
            message: res.error ?? "Could not save the PrivadoVPN login.",
          };
        }
        set({ privadoVpnProfiles: res.profiles });
        return {
          ok: true,
          message: `PrivadoVPN login saved for ${res.profile.vps}.`,
        };
      },
      removePrivadoVpnProfile: (vps) =>
        set((s) => ({
          privadoVpnProfiles: removeVpnProfileFromList(
            s.privadoVpnProfiles,
            vps,
          ),
        })),
      setActivePrivadoVpnVps: (activePrivadoVpnVps) =>
        set({ activePrivadoVpnVps }),
      setPrivadoVpnAutoRefresh: (vps, enabled) =>
        set((s) => ({
          privadoVpnProfiles: setVpnAutoRefreshInList(
            s.privadoVpnProfiles,
            vps,
            enabled,
          ),
        })),
      recordPrivadoVpnLogin: (vps, ok, message) =>
        set((s) => ({
          privadoVpnProfiles: recordPrivadoVpnLoginResult(
            s.privadoVpnProfiles,
            vps,
            ok,
            message,
          ),
        })),
      exportBackupJson: () => {
        const s = get();
        return JSON.stringify(
          {
            bhavinBackupVersion: 5,
            exportedAt: new Date().toISOString(),
            audioOutputMode: s.audioOutputMode,
            dspPresetId: s.dspPresetId,
            dspBands: s.dspBands,
            sweetFadeSec: s.sweetFadeSec,
            offlineCacheCapGb: s.offlineCacheCapGb,
            playlistMixMode: s.playlistMixMode,
            loudnessNormalization: s.loudnessNormalization,
            spatialAudioMode: s.spatialAudioMode,
            tasteExcludedArtists: s.tasteExcludedArtists,
            iptvFavoriteIds: s.iptvFavoriteIds,
            iptvFavoriteFolders: s.iptvFavoriteFolders,
            iptvReminders: s.iptvReminders,
            pinnedIptvGroups: s.pinnedIptvGroups,
            followedSportsTeams: s.followedSportsTeams,
            multiviewLayout: s.multiviewLayout,
            multiviewSavedChannelIds: s.multiviewSavedChannelIds,
            savedMultiviewPresets: s.savedMultiviewPresets,
            preferredLanguages: s.preferredLanguages,
            iptvHiddenGroups: s.iptvHiddenGroups,
            watchlist: s.watchlist,
            vpnMode: s.vpnMode,
            vpnPermanent: s.vpnPermanent,
            iptvEpgUrls: s.iptvEpgUrls,
            iptvCatchupEnabled: s.iptvCatchupEnabled,
            iptvCatchupDays: s.iptvCatchupDays,
            iptvRecordAdFree: s.iptvRecordAdFree,
            afrEnabled: s.afrEnabled,
            playerPlaybackSpeed: s.playerPlaybackSpeed,
            playerSubtitleLanguage: s.playerSubtitleLanguage,
            playerAudioLanguage: s.playerAudioLanguage,
            sportsHideScores: s.sportsHideScores,
            autoSkipIntro: s.autoSkipIntro,
            autoSkipRecap: s.autoSkipRecap,
          },
          null,
          2,
        );
      },
      importBackupJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          if (!parsed || typeof parsed !== "object") {
            return { ok: false, message: "Invalid JSON backup format." };
          }
          const patch: Partial<BhavinSettingsStore> = {};
          if (Array.isArray(parsed.iptvFavoriteIds))
            patch.iptvFavoriteIds = parsed.iptvFavoriteIds as string[];
          if (
            parsed.iptvFavoriteFolders &&
            typeof parsed.iptvFavoriteFolders === "object"
          )
            patch.iptvFavoriteFolders = parsed.iptvFavoriteFolders as Record<
              string,
              string[]
            >;
          if (Array.isArray(parsed.pinnedIptvGroups))
            patch.pinnedIptvGroups = parsed.pinnedIptvGroups as string[];
          if (Array.isArray(parsed.followedSportsTeams))
            patch.followedSportsTeams = parsed.followedSportsTeams as string[];
          if (Array.isArray(parsed.iptvReminders))
            patch.iptvReminders = parsed.iptvReminders as BhavinIptvReminder[];
          if (Array.isArray(parsed.tasteExcludedArtists))
            patch.tasteExcludedArtists =
              parsed.tasteExcludedArtists as string[];
          if (Array.isArray(parsed.watchlist))
            patch.watchlist = parsed.watchlist as BhavinWatchlistItem[];
          if (typeof parsed.sweetFadeSec === "number")
            patch.sweetFadeSec = parsed.sweetFadeSec;
          if (typeof parsed.offlineCacheCapGb === "number")
            patch.offlineCacheCapGb = parsed.offlineCacheCapGb;
          if (typeof parsed.afrEnabled === "boolean")
            patch.afrEnabled = parsed.afrEnabled;
          if (typeof parsed.playerPlaybackSpeed === "number")
            patch.playerPlaybackSpeed = Math.max(
              0.5,
              Math.min(2, parsed.playerPlaybackSpeed),
            );
          if (typeof parsed.playerSubtitleLanguage === "string")
            patch.playerSubtitleLanguage = parsed.playerSubtitleLanguage;
          if (typeof parsed.playerAudioLanguage === "string")
            patch.playerAudioLanguage = parsed.playerAudioLanguage;
          if (typeof parsed.sportsHideScores === "boolean")
            patch.sportsHideScores = parsed.sportsHideScores;
          if (typeof parsed.vpnPermanent === "boolean")
            patch.vpnPermanent = parsed.vpnPermanent;
          if (Array.isArray(parsed.iptvEpgUrls))
            patch.iptvEpgUrls = (parsed.iptvEpgUrls as string[]).filter(
              (u) => typeof u === "string" && u.trim(),
            );
          if (typeof parsed.iptvCatchupEnabled === "boolean")
            patch.iptvCatchupEnabled = parsed.iptvCatchupEnabled;
          if (typeof parsed.iptvCatchupDays === "number")
            patch.iptvCatchupDays = Math.max(
              1,
              Math.min(30, parsed.iptvCatchupDays),
            );
          if (typeof parsed.iptvRecordAdFree === "boolean")
            patch.iptvRecordAdFree = parsed.iptvRecordAdFree;
          set(patch);
          return {
            ok: true,
            message: `Restored ${Object.keys(patch).length} setting groups successfully!`,
          };
        } catch {
          return { ok: false, message: "Could not parse backup JSON." };
        }
      },
    }),
    {
      name: "bhavinSettingsStore",
      storage: createJSONStorage(() => zustandStorage),
      // v2: the old default "http_only" skipped every https:// stream, which
      // made the VPN switch look broken. v3: VPN is permanent by default, so
      // upgrade an old "off" mode to the full tunnel. v4: PrivadoVPN VPS
      // profiles seeded from build-time secrets for the personal edition.
      // v5: the old default asked every song for a 32-bit/192 kHz PCM stream,
      // which was slow to start and froze on normal connections.
      version: 5,
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<BhavinSettingsStore>;
        if (version < 2 && state.vpnMode === "http_only") {
          state.vpnMode = "all_streams";
        }
        if (version < 3 && state.vpnPermanent !== false) {
          state.vpnPermanent = true;
          if (!state.vpnMode || state.vpnMode === "off") {
            state.vpnMode = "all_streams";
          }
        }
        if (version < 4) {
          if (!Array.isArray(state.privadoVpnProfiles)) {
            state.privadoVpnProfiles = seededPrivadoVpnProfiles();
          }
          if (!state.activePrivadoVpnVps) {
            state.activePrivadoVpnVps = "vps1";
          }
        }
        if (version < 5) {
          if (
            !state.audioOutputMode ||
            state.audioOutputMode === "pcm_32_192"
          ) {
            state.audioOutputMode = "hires_flac";
          }
        }
        return state as BhavinSettingsStore;
      },
    },
  ),
);

const useBhavinSettings = createSelectors(useBhavinSettingsBase);

export default useBhavinSettings;
export { useBhavinSettingsBase };
