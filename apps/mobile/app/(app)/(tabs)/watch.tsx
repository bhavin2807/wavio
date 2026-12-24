import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Bookmark from "lucide-react-native/icons/bookmark";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Circle from "lucide-react-native/icons/circle";
import Clock from "lucide-react-native/icons/clock";
import EyeOff from "lucide-react-native/icons/eye-off";
import Folder from "lucide-react-native/icons/folder";
import FolderPlus from "lucide-react-native/icons/folder-plus";
import Globe from "lucide-react-native/icons/globe";
import HardDrive from "lucide-react-native/icons/hard-drive";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Mic from "lucide-react-native/icons/mic";
import Moon from "lucide-react-native/icons/moon";
import Play from "lucide-react-native/icons/play";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Repeat from "lucide-react-native/icons/repeat";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import Save from "lucide-react-native/icons/save";
import Search from "lucide-react-native/icons/search";
import Sparkles from "lucide-react-native/icons/sparkles";
import Square from "lucide-react-native/icons/square";
import Star from "lucide-react-native/icons/star";
import Trash2 from "lucide-react-native/icons/trash-2";
import Tv from "lucide-react-native/icons/tv";
import User from "lucide-react-native/icons/user";
import Volume2 from "lucide-react-native/icons/volume-2";
import VolumeX from "lucide-react-native/icons/volume-x";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BhavinActionDeck, {
  type BhavinDeckAction,
} from "@/components/bhavin/BhavinActionDeck";
import BhavinChannelEditorModal from "@/components/bhavin/BhavinChannelEditorModal";
import BhavinFeatureHub from "@/components/bhavin/BhavinFeatureHub";
import BhavinNativePlayerModal, {
  type BhavinPlayableSource,
} from "@/components/bhavin/BhavinNativePlayerModal";
import BhavinSmartTubeModal from "@/components/bhavin/BhavinSmartTubeModal";
import {
  type BhavinLiveMatchOverlay,
  BhavinOneCalendarView,
  BhavinSportsHubView,
} from "@/components/bhavin/BhavinSportsAndCalendarViews";
import BhavinTonightView from "@/components/bhavin/BhavinTonightView";
import {
  BhavinActorFilmographyModal,
  BhavinCategoryBuilderModal,
  BhavinMultiHideModal,
  BhavinSaveMultiviewModal,
} from "@/components/bhavin/BhavinWatchModals";
import { TAB_BAR_CONTENT_HEIGHT } from "@/components/FloatingPlayer";
import {
  type BhavinLocalRecording,
  BhavinPlayerView,
  deleteBhavinPvrRecording,
  listBhavinPvrRecordings,
  startBhavinVoiceSearch,
} from "@/modules/bhavin-player";
import { resolveBhavinCatchupUrl } from "@/services/bhavinCatchup";
import { findChannelByNumber } from "@/services/bhavinChannelJump";
import {
  applyChannelOverrides,
  cleanChannelList,
} from "@/services/bhavinChannelTools";
import {
  preferIosCompatibleStreams,
  rankCinemaStreams as rankCinemaStreamsPure,
} from "@/services/bhavinCinemaSources";
import {
  type BhavinXmltvGuide,
  buildEpgIndex,
  enrichChannelsWithCustomEpg,
  fetchCustomEpg,
  getCachedCustomEpg,
  getChannelProgrammesForModal,
  getChannelSchedule,
} from "@/services/bhavinCustomEpg";
import { buildCustomDvrWindow } from "@/services/bhavinDvrSchedule";
import {
  continueProgressPct,
  filterChannelsOnNow,
  filterDvrItems,
  filterWatchlistItems,
  finishedContinueIds,
  formatChannelLines,
  formatDvrLibraryText,
  formatTraktStatsSummary,
  formatWatchlistCsv,
  formatWatchlistNames,
  prepareCinemaSearch,
  sortChannelList,
  sortContinueItems,
  sortDvrItems,
  sortWatchlistItems,
  summarizeWatchlist,
} from "@/services/bhavinExtras";
import {
  buildBhavinHubActions,
  type HubCategory,
  type HubDataset,
  type HubPickAction,
  type HubPresetAction,
  type HubToggleAction,
} from "@/services/bhavinHub";
import { getBhavinMaSession } from "@/services/bhavinMa";
import {
  BHAVIN_IPTV_USER_AGENT,
  type BhavinCinemaCard,
  type BhavinCinemaEpisode,
  type BhavinCinemaMeta,
  type BhavinCinemaPerson,
  type BhavinCinemaRow,
  type BhavinCinemaStream,
  type BhavinCinemaSubtitle,
  type BhavinDvrRecording,
  type BhavinDvrSeriesRule,
  type BhavinEpgProgramme,
  type BhavinIptvChannel,
  type BhavinIptvGroup,
  deleteBhavinDvrDetailed,
  fetchBhavinDvrListDetailed,
  fetchCinemaHome,
  fetchCinemaMeta,
  fetchCinemaPerson,
  fetchCinemaStreams,
  fetchCinemaSubtitles,
  fetchIptvChannels,
  fetchIptvEpg,
  fetchIptvEpgGrid,
  fuzzyMatch,
  hydrateCinemaItems,
  iosHlsVariantUrl,
  parseCustomIptvM3u,
  scheduleBhavinDvr,
  searchCinema,
  stopBhavinDvrDetailed,
  wrapBhavinVpnStreamUrl,
} from "@/services/bhavinMediaHub";
import {
  isAdultChannelText,
  verifyParentalPin,
} from "@/services/bhavinParentalPin";
import { pickRandomFromRows } from "@/services/bhavinPickRandom";
import { isKidsProfile } from "@/services/bhavinProfiles";
import {
  fetchStalkerPortal,
  resolveStalkerStreamUrl,
} from "@/services/bhavinStalker";
import {
  boostMultiProviderChannels,
  channelMatchesId,
  mergeDuplicateChannels,
  sortChannelsByWorkingProviders,
} from "@/services/bhavinStreamRedundancy";
import { fetchMdbListRatings, type MdbRating } from "@/services/mdblist";
import { nuvioCloudSyncNow } from "@/services/nuvioSync";
import { pause as pauseMusicPlayer } from "@/services/player";
import {
  type SimklPlaybackItem,
  simklAddToList,
  simklMarkMovieWatched,
  simklScrobbleProgress,
  simklScrobbleStop,
} from "@/services/simkl";
import {
  type TraktHistoryItem,
  type TraktPlaybackItem,
  type TraktStats,
  traktIsConnected,
  traktScrobbleProgress,
  traktScrobbleStop,
  traktSyncDashboard,
} from "@/services/trakt";
import useApp, { TRACK_CACHE_COUNTS } from "@/stores/app";
import useAuth from "@/stores/auth";
import useBhavinSettings, {
  BHAVIN_LANGUAGE_OPTIONS,
  type BhavinMultiviewLayout,
  type BhavinMultiviewPreset,
  type BhavinNuvioProfileId,
} from "@/stores/bhavinSettings";
import usePlayHistory from "@/stores/playHistory";
import useQueue from "@/stores/queue";

type WatchMode =
  | "tonight"
  | "livetv"
  | "epg"
  | "sports"
  | "calendar"
  | "cinema"
  | "multiview"
  | "dvr"
  | "dashboard";

const WATCH_MODES: WatchMode[] = [
  "tonight",
  "livetv",
  "epg",
  "sports",
  "calendar",
  "cinema",
  "multiview",
  "dvr",
  "dashboard",
];

function traktItemFromKey(
  key:
    | {
        id: string;
        imdbId?: string;
        type: "movie" | "series";
        season?: number;
        episode?: number;
      }
    | null
    | undefined,
): TraktPlaybackItem | null {
  if (!key) return null;
  return {
    imdbId: key.imdbId,
    fallbackId: key.id,
    type: key.type,
    season: key.season,
    episode: key.episode,
  };
}

function simklItemFromKey(
  key:
    | {
        id: string;
        imdbId?: string;
        type: "movie" | "series";
        name?: string;
        season?: number;
        episode?: number;
      }
    | null
    | undefined,
): SimklPlaybackItem | null {
  if (!key) return null;
  return {
    imdbId: key.imdbId,
    fallbackId: key.id,
    type: key.type,
    title: key.name,
    season: key.season,
    episode: key.episode,
  };
}

const ACE_PLAY2_URL = "https://ace.bhavin.lat/play.m3u";

interface BhavinIptvCache {
  key: string;
  at: number;
  channels: BhavinIptvChannel[];
  groups: BhavinIptvGroup[];
  sports: BhavinIptvChannel[];
}

let bhavinIptvCache: BhavinIptvCache | null = null;
const BHAVIN_IPTV_CACHE_TTL_MS = 5 * 60 * 1000;

const MULTIVIEW_LAYOUTS: {
  id: BhavinMultiviewLayout;
  label: string;
  count: number;
}[] = [
  { id: "2", label: "2×", count: 2 },
  { id: "4", label: "4× (2×2)", count: 4 },
  { id: "6", label: "6× Grid", count: 6 },
  { id: "9", label: "9× Studio", count: 9 },
  { id: "1+5", label: "1+5 Focus", count: 6 },
];

const NUVIO_PROFILES: {
  id: BhavinNuvioProfileId;
  label: string;
  priorityKeywords: string[];
}[] = [
  {
    id: "p1_india",
    label: "Indian Cinema",
    priorityKeywords: ["bollywood", "latest", "indian", "gujarati", "south"],
  },
  {
    id: "p2_hindi",
    label: "Desi Hindi",
    priorityKeywords: ["hindi", "bollywood", "south", "indian web"],
  },
  {
    id: "p3_gujarati",
    label: "Gujarati",
    priorityKeywords: ["gujarati", "bollywood", "indian"],
  },
  {
    id: "p4_sports",
    label: "Global & Sports",
    priorityKeywords: ["global", "hollywood", "latest"],
  },
];

function formatClockTime(unixSec: number, offsetHours = 0): string {
  try {
    const d = new Date((unixSec + offsetHours * 3600) * 1000);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

// Nuvio-style violet accent on iPhone/iPad; Android keeps the emerald theme
// Bhavin is happy with. Original styling only (reference app is GPL-3.0).
const WATCH_ACCENT = Platform.OS === "ios" ? "#8b7bff" : "#10b981";
const WATCH_ACCENT_SOFT = Platform.OS === "ios" ? "#262052" : "#12352c";
const WATCH_ACCENT_TEXT = Platform.OS === "ios" ? "#c4b5fd" : "#6ee7b7";

export default function BhavinWatchTabScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWide = width > height;
  const isTabletLayout = width >= 900;

  const routeParams = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<WatchMode>(() =>
    WATCH_MODES.includes(routeParams.mode as WatchMode)
      ? (routeParams.mode as WatchMode)
      : "livetv",
  );
  const [hubOpen, setHubOpen] = useState(false);
  // Android TV home tiles deep-link into a Watch section via ?mode=cinema etc.
  useEffect(() => {
    if (WATCH_MODES.includes(routeParams.mode as WatchMode)) {
      setMode(routeParams.mode as WatchMode);
    }
  }, [routeParams.mode]);

  // Auto-pause background music when entering Multiview so two audio sources never overlap!
  useEffect(() => {
    if (mode === "multiview") {
      try {
        pauseMusicPlayer();
      } catch {
        // ignore
      }
    }
  }, [mode]);

  const authUsername = useAuth((s) => s.username);
  const authPassword = useAuth((s) => s.password);
  const [maToken, setMaToken] = useState("");
  useEffect(() => {
    let cancelled = false;
    void getBhavinMaSession().then((session) => {
      if (!cancelled) setMaToken(session?.token ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [authUsername, authPassword]);
  const vpnMode = useBhavinSettings((s) => s.vpnMode);
  const setVpnMode = useBhavinSettings((s) => s.setVpnMode);
  const vpnPermanent = useBhavinSettings((s) => s.vpnPermanent);
  const vpnAllowLan = useBhavinSettings((s) => s.vpnAllowLan);
  const iptvEpgUrls = useBhavinSettings((s) => s.iptvEpgUrls);
  const iptvCatchupEnabled = useBhavinSettings((s) => s.iptvCatchupEnabled);
  const iptvCatchupDays = useBhavinSettings((s) => s.iptvCatchupDays);
  const iptvCatchupTemplate = useBhavinSettings((s) => s.iptvCatchupTemplate);
  const iptvRecordAdFree = useBhavinSettings((s) => s.iptvRecordAdFree);
  const traktAccessToken = useBhavinSettings((s) => s.traktAccessToken);
  const traktUsername = useBhavinSettings((s) => s.traktUsername);
  const traktLastSyncAt = useBhavinSettings((s) => s.traktLastSyncAt);
  const iptvCustomUserAgent = useBhavinSettings((s) => s.iptvCustomUserAgent);
  // Preview/multiview players need the same panel-accepted UA as fullscreen.
  const liveHeadersJson = useMemo(
    () =>
      JSON.stringify({
        "User-Agent": iptvCustomUserAgent.trim() || BHAVIN_IPTV_USER_AGENT,
      }),
    [iptvCustomUserAgent],
  );
  // Send the MA bearer token only to bhavin.lat proxy URLs (never to IPTV hosts).
  const headersForUrl = useCallback(
    (url?: string) =>
      url && maToken && /bhavin\.lat/i.test(url)
        ? JSON.stringify({
            "User-Agent": iptvCustomUserAgent.trim() || BHAVIN_IPTV_USER_AGENT,
            Authorization: `Bearer ${maToken}`,
          })
        : liveHeadersJson,
    [liveHeadersJson, maToken, iptvCustomUserAgent],
  );
  const wrapLiveUrl = useCallback(
    (u?: string) => {
      if (!u) return u;
      // AVPlayer cannot play raw MPEG-TS: preview/multiview on iOS start
      // from the panel's HLS variant of the same channel.
      const first = Platform.OS === "ios" ? (iosHlsVariantUrl(u) ?? u) : u;
      return wrapBhavinVpnStreamUrl(
        first,
        vpnMode,
        vpnAllowLan,
        authUsername,
        authPassword,
        maToken,
      );
    },
    [vpnMode, vpnAllowLan, authUsername, authPassword, maToken],
  );
  const preferredLanguages = useBhavinSettings((s) => s.preferredLanguages);
  const setPreferredLanguages = useBhavinSettings(
    (s) => s.setPreferredLanguages,
  );
  const togglePreferredLanguage = useBhavinSettings(
    (s) => s.togglePreferredLanguage,
  );
  const applyUserLanguageDefaults = useBhavinSettings(
    (s) => s.applyUserLanguageDefaults,
  );
  const iptvHiddenGroups = useBhavinSettings((s) => s.iptvHiddenGroups);
  const toggleHideIptvGroup = useBhavinSettings((s) => s.toggleHideIptvGroup);
  const resetHiddenIptvChannels = useBhavinSettings(
    (s) => s.resetHiddenIptvChannels,
  );
  const setFolderChannels = useBhavinSettings((s) => s.setFolderChannels);
  const deleteFavoriteFolder = useBhavinSettings((s) => s.deleteFavoriteFolder);
  const savedMultiviewPresets = useBhavinSettings(
    (s) => s.savedMultiviewPresets,
  );
  const saveMultiviewPreset = useBhavinSettings((s) => s.saveMultiviewPreset);
  const deleteMultiviewPreset = useBhavinSettings(
    (s) => s.deleteMultiviewPreset,
  );
  const replaceContinueWatching = useBhavinSettings(
    (s) => s.replaceContinueWatching,
  );

  // Auto-apply Sharad (Bhojpuri+Hindi), Mrugesh (Kannada+Hindi), Bhavin/Yatin/Kaizar (Gujarati+Hindi) defaults once per login
  useEffect(() => {
    if (authUsername) {
      applyUserLanguageDefaults(authUsername);
    }
  }, [authUsername, applyUserLanguageDefaults]);

  // Settings & persisted watch data
  const iptvFavoriteIds = useBhavinSettings((s) => s.iptvFavoriteIds);
  const iptvStreamHealth = useBhavinSettings((s) => s.iptvStreamHealth);
  const recordIptvStreamHealth = useBhavinSettings(
    (s) => s.recordIptvStreamHealth,
  );
  const iptvFavoriteFolders = useBhavinSettings((s) => s.iptvFavoriteFolders);
  const toggleChannelInFolder = useBhavinSettings(
    (s) => s.toggleChannelInFolder,
  );
  const pinnedIptvGroups = useBhavinSettings((s) => s.pinnedIptvGroups);
  const togglePinnedIptvGroup = useBhavinSettings(
    (s) => s.togglePinnedIptvGroup,
  );
  const iptvReminders = useBhavinSettings((s) => s.iptvReminders);
  const toggleIptvReminder = useBhavinSettings((s) => s.toggleIptvReminder);
  const dismissIptvReminder = useBhavinSettings((s) => s.dismissIptvReminder);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(
      () => setNowSec(Math.floor(Date.now() / 1000)),
      15000,
    );
    return () => clearInterval(id);
  }, []);
  const dueReminder = useMemo(
    () =>
      iptvReminders.find(
        (r) => r.startSec <= nowSec && nowSec - r.startSec < 1800,
      ) ?? null,
    [iptvReminders, nowSec],
  );
  const iptvEpgOffsetHours = useBhavinSettings((s) => s.iptvEpgOffsetHours);
  const xtreamHost = useBhavinSettings((s) => s.xtreamHost);
  const xtreamUser = useBhavinSettings((s) => s.xtreamUser);
  const xtreamPass = useBhavinSettings((s) => s.xtreamPass);
  const nuvioAccessToken = useBhavinSettings((s) => s.nuvioAccessToken);
  const iptvRecentIds = useBhavinSettings((s) => s.iptvRecentIds);
  const iptvHiddenChannelNames = useBhavinSettings(
    (s) => s.iptvHiddenChannelNames,
  );
  const iptvLockAdult = useBhavinSettings((s) => s.iptvLockAdult);
  const parentalPinHash = useBhavinSettings((s) => s.parentalPinHash);
  const iptvMergeAcePlaylist = useBhavinSettings((s) => s.iptvMergeAcePlaylist);
  const toggleIptvFavorite = useBhavinSettings((s) => s.toggleIptvFavorite);
  const recordIptvRecent = useBhavinSettings((s) => s.recordIptvRecent);
  const toggleHideIptvChannel = useBhavinSettings(
    (s) => s.toggleHideIptvChannel,
  );
  const iptvShowEpg = useBhavinSettings((s) => s.iptvShowEpg);
  const iptvCleanChannelNames = useBhavinSettings(
    (s) => s.iptvCleanChannelNames,
  );
  const iptvChannelOverrides = useBhavinSettings((s) => s.iptvChannelOverrides);
  const setIptvChannelOverride = useBhavinSettings(
    (s) => s.setIptvChannelOverride,
  );
  const clearIptvChannelOverride = useBhavinSettings(
    (s) => s.clearIptvChannelOverride,
  );
  const stalkerPortalUrl = useBhavinSettings((s) => s.stalkerPortalUrl);
  const stalkerMac = useBhavinSettings((s) => s.stalkerMac);
  const mdblistApiKey = useBhavinSettings((s) => s.mdblistApiKey);
  const kidsProfileActive = useBhavinSettings((s) =>
    isKidsProfile(s.bhavinProfiles, s.activeBhavinProfileId),
  );
  const iptvCustomM3uUrl = useBhavinSettings((s) => s.iptvCustomM3uUrl);
  const multiviewLayout = useBhavinSettings((s) => s.multiviewLayout);
  const setMultiviewLayout = useBhavinSettings((s) => s.setMultiviewLayout);
  const setMultiviewSavedIds = useBhavinSettings(
    (s) => s.setMultiviewSavedChannelIds,
  );
  const nuvioProfile = useBhavinSettings((s) => s.nuvioProfile);
  const setNuvioProfile = useBhavinSettings((s) => s.setNuvioProfile);
  const cinemaAutoPlayMaxQuality = useBhavinSettings(
    (s) => s.cinemaAutoPlayMaxQuality,
  );
  const setCinemaAutoPlayMaxQuality = useBhavinSettings(
    (s) => s.setCinemaAutoPlayMaxQuality,
  );
  const cinemaPreferHindiAudio = useBhavinSettings(
    (s) => s.cinemaPreferHindiAudio,
  );
  const setCinemaPreferHindiAudio = useBhavinSettings(
    (s) => s.setCinemaPreferHindiAudio,
  );
  const cinemaExtraAddons = useBhavinSettings((s) => s.cinemaExtraAddons);
  const continueWatching = useBhavinSettings((s) => s.continueWatching);
  const saveContinueWatching = useBhavinSettings((s) => s.saveContinueWatching);
  const watchlist = useBhavinSettings((s) => s.watchlist);
  const toggleWatchlist = useBhavinSettings((s) => s.toggleWatchlist);
  const iptvSortMode = useBhavinSettings((s) => s.iptvSortMode);
  const setIptvSortMode = useBhavinSettings((s) => s.setIptvSortMode);
  const iptvOnNowOnly = useBhavinSettings((s) => s.iptvOnNowOnly);
  const setIptvOnNowOnly = useBhavinSettings((s) => s.setIptvOnNowOnly);
  const setIptvLastGroup = useBhavinSettings((s) => s.setIptvLastGroup);
  const dvrSortMode = useBhavinSettings((s) => s.dvrSortMode);
  const setDvrSortMode = useBhavinSettings((s) => s.setDvrSortMode);
  const clearIptvReminders = useBhavinSettings((s) => s.clearIptvReminders);
  const setRecentCinemaSearches = useBhavinSettings(
    (s) => s.setRecentCinemaSearches,
  );
  const iptvLowLatency = useBhavinSettings((s) => s.iptvLowLatency);
  const iptvTimeshiftEnabled = useBhavinSettings((s) => s.iptvTimeshiftEnabled);
  const simklConnected = useBhavinSettings((s) => Boolean(s.simklAccessToken));
  const bhavinRecentCinemaSearches = useBhavinSettings(
    (s) => s.bhavinRecentCinemaSearches,
  );
  const addRecentCinemaSearch = useBhavinSettings(
    (s) => s.addRecentCinemaSearch,
  );
  const clearRecentCinemaSearches = useBhavinSettings(
    (s) => s.clearRecentCinemaSearches,
  );
  const removeContinueWatching = useBhavinSettings(
    (s) => s.removeContinueWatching,
  );
  const clearContinueWatching = useBhavinSettings(
    (s) => s.clearContinueWatching,
  );
  const replaceWatchlist = useBhavinSettings((s) => s.replaceWatchlist);
  const bhavinRecentCinemaViews = useBhavinSettings(
    (s) => s.bhavinRecentCinemaViews,
  );
  const addRecentCinemaView = useBhavinSettings((s) => s.addRecentCinemaView);
  const clearRecentCinemaViews = useBhavinSettings(
    (s) => s.clearRecentCinemaViews,
  );
  const clearIptvRecent = useBhavinSettings((s) => s.clearIptvRecent);
  const removeRecentCinemaSearch = useBhavinSettings(
    (s) => s.removeRecentCinemaSearch,
  );
  const removeRecentCinemaView = useBhavinSettings(
    (s) => s.removeRecentCinemaView,
  );
  const clearIptvFavorites = useBhavinSettings((s) => s.clearIptvFavorites);

  // IPTV State + TiviMate Split Mini-Preview Player
  const [iptvLoading, setIptvLoading] = useState(false);
  const [channels, setChannels] = useState<BhavinIptvChannel[]>([]);
  const [groups, setGroups] = useState<BhavinIptvGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>(() => {
    const saved = useBhavinSettings.getState().iptvLastGroup;
    return saved?.trim() ? saved : "ALL";
  });
  const [iptvQuery, setIptvQuery] = useState("");
  const [previewChannel, setPreviewChannel] =
    useState<BhavinIptvChannel | null>(null);
  const [previewStreamIdx, setPreviewStreamIdx] = useState(0);
  const [epgModalChannel, setEpgModalChannel] =
    useState<BhavinIptvChannel | null>(null);
  const [epgTimeline, setEpgTimeline] = useState<BhavinEpgProgramme[]>([]);
  const [epgLoading, setEpgLoading] = useState(false);
  const [folderModalChannel, setFolderModalChannel] =
    useState<BhavinIptvChannel | null>(null);
  const [epgQuery, setEpgQuery] = useState("");
  const [epgGrid24h, setEpgGrid24h] = useState<
    Record<string, BhavinEpgProgramme[]>
  >({});
  const [epgGridLoading, setEpgGridLoading] = useState(false);
  const [epgGridLoaded, setEpgGridLoaded] = useState(false);
  const [customEpgGuide, setCustomEpgGuide] = useState<BhavinXmltvGuide | null>(
    null,
  );
  const [dashStats, setDashStats] = useState<TraktStats | null>(null);
  const [dashHistory, setDashHistory] = useState<TraktHistoryItem[]>([]);
  const [dashLoading, setDashLoading] = useState(false);
  const [dashError, setDashError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "epg" || epgGridLoaded) return;
    setEpgGridLoading(true);
    void (async () => {
      const nowSecLocal = Math.floor(Date.now() / 1000);
      const [rows, guide] = await Promise.all([
        fetchIptvEpgGrid(24).catch(() => []),
        iptvEpgUrls.length
          ? fetchCustomEpg(iptvEpgUrls).catch(() => null)
          : Promise.resolve(null),
      ]);
      const map: Record<string, BhavinEpgProgramme[]> = {};
      for (const r of rows) {
        if (r.id && r.schedule?.length) map[r.id] = r.schedule;
      }
      if (guide) {
        setCustomEpgGuide(guide);
        const index = buildEpgIndex(guide);
        for (const ch of channels) {
          const custom = getChannelSchedule(
            index,
            ch,
            nowSecLocal - 6 * 3600,
            nowSecLocal + 24 * 3600,
            nowSecLocal,
          );
          if (custom.length) map[ch.id] = custom;
        }
      }
      setEpgGrid24h(map);
      setEpgGridLoaded(true);
    })().finally(() => setEpgGridLoading(false));
  }, [mode, epgGridLoaded, iptvEpgUrls, channels]);

  useEffect(() => {
    if (mode !== "epg" || !customEpgGuide || channels.length === 0) return;
    const nowSecLocal = Math.floor(Date.now() / 1000);
    const index = buildEpgIndex(customEpgGuide);
    setEpgGrid24h((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const ch of channels) {
        const custom = getChannelSchedule(
          index,
          ch,
          nowSecLocal - 6 * 3600,
          nowSecLocal + 24 * 3600,
          nowSecLocal,
        );
        if (custom.length) {
          next[ch.id] = custom;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [mode, customEpgGuide, channels]);
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [categoryBuilderOpen, setCategoryBuilderOpen] = useState(false);
  const [channelEditorOpen, setChannelEditorOpen] = useState(false);
  const [multiHideOpen, setMultiHideOpen] = useState(false);
  const [saveMultiModalOpen, setSaveMultiModalOpen] = useState(false);

  // In-App SmartTube Modal State (Official Highlights + Movie Trailers!)
  const [smartTubeState, setSmartTubeState] = useState<{
    visible: boolean;
    videoId?: string;
    highlightQuery?: string;
    title?: string;
    subtitle?: string;
  }>({ visible: false });
  const trailerOpenRef = useRef(false);
  const autoPlayCancelledRef = useRef(false);
  const recentCinemaPicksRef = useRef<string[]>([]);

  // Server Cloud DVR + Local Device PVR Recordings Library & Series Auto-Record State
  const [dvrLoading, setDvrLoading] = useState(false);
  const [serverRecordings, setServerRecordings] = useState<
    BhavinDvrRecording[]
  >([]);
  const [seriesRules, setSeriesRules] = useState<BhavinDvrSeriesRule[]>([]);
  const [localRecordings, setLocalRecordings] = useState<
    BhavinLocalRecording[]
  >([]);
  const [dvrToast, setDvrToast] = useState<string | null>(null);
  const [customDvrOpen, setCustomDvrOpen] = useState(false);
  const [customDvrTitle, setCustomDvrTitle] = useState("");
  const [customDvrChannelQuery, setCustomDvrChannelQuery] = useState("");
  const [customDvrChannel, setCustomDvrChannel] =
    useState<BhavinIptvChannel | null>(null);
  const [customDvrStartMin, setCustomDvrStartMin] = useState("5");
  const [customDvrDurationMin, setCustomDvrDurationMin] = useState("60");
  const [customDvrBusy, setCustomDvrBusy] = useState(false);
  const [adultUnlocked, setAdultUnlocked] = useState(false);
  const [channelJumpOpen, setChannelJumpOpen] = useState(false);
  const [channelJumpDraft, setChannelJumpDraft] = useState("");
  const [adultPinOpen, setAdultPinOpen] = useState(false);
  const [adultPinDraft, setAdultPinDraft] = useState("");
  const [adultPinError, setAdultPinError] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== "livetv") setAdultUnlocked(false);
  }, [mode]);

  useEffect(() => {
    setIptvLastGroup(selectedGroup);
  }, [selectedGroup, setIptvLastGroup]);

  const showDvrToast = useCallback((msg: string) => {
    setDvrToast(msg);
    setTimeout(() => {
      setDvrToast((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const loadDvrLibrary = useCallback(async () => {
    setDvrLoading(true);
    try {
      const [cloud, local] = await Promise.all([
        fetchBhavinDvrListDetailed(),
        Promise.resolve(listBhavinPvrRecordings()),
      ]);
      if (cloud.ok) {
        setServerRecordings(cloud.recordings);
        setSeriesRules(cloud.seriesRules);
      } else if (cloud.error) {
        // Keep the previous list: an error is not "no recordings".
        showDvrToast(cloud.error);
      }
      setLocalRecordings(local);
    } finally {
      setDvrLoading(false);
    }
  }, [showDvrToast]);

  useEffect(() => {
    if (mode === "dvr") {
      void loadDvrLibrary();
    }
  }, [mode, loadDvrLibrary]);

  const refreshDashboard = useCallback(async () => {
    setDashLoading(true);
    setDashError(null);
    try {
      const res = await traktSyncDashboard();
      if (res.ok) {
        setDashStats(res.stats ?? null);
        setDashHistory(res.history ?? []);
      } else {
        setDashError(res.error ?? "Could not load Trakt dashboard.");
      }
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== "dashboard") return;
    if (!traktIsConnected()) {
      setDashError(null);
      return;
    }
    void refreshDashboard();
  }, [mode, refreshDashboard]);

  const handleScheduleDvr = useCallback(
    async (
      ch: BhavinIptvChannel,
      title: string,
      startTs?: number,
      stopTs?: number,
      series = false,
    ) => {
      const nowUnix = Math.floor(Date.now() / 1000);
      const st = startTs && startTs > 0 ? startTs : nowUnix;
      const en = stopTs && stopTs > st ? stopTs : st + 3600;
      const adFree = useBhavinSettings.getState().iptvRecordAdFree;
      const res = await scheduleBhavinDvr({
        title: title || ch.now?.title || ch.name,
        channelId: ch.id,
        channelName: ch.name,
        startTs: st,
        stopTs: en,
        paddingMin: adFree ? 0 : 3,
        series,
        streams: ch.streams.map((s) => ({ url: s.url })),
      });
      if (res.ok) {
        showDvrToast(
          series
            ? `🔁 Auto-Series DVR set for "${title}" on ${ch.name}`
            : res.status === "recording"
              ? `⏺ Recording "${title}" on Server DVR (open ⏺ DVR tab to watch)`
              : `⏰ Scheduled "${title}" on Server DVR`,
        );
        void loadDvrLibrary();
      } else {
        showDvrToast(
          res.error ?? "Could not schedule DVR right now — check connection.",
        );
      }
    },
    [showDvrToast, loadDvrLibrary],
  );

  // Actor Profile & Filmography Modal State (Official Nuvio Cast!)
  const [actorModalOpen, setActorModalOpen] = useState(false);
  const [actorLoading, setActorLoading] = useState(false);
  const [actorFallbackName, setActorFallbackName] = useState("");
  const [actorData, setActorData] = useState<BhavinCinemaPerson | null>(null);

  // Sports State
  const [sportsChannels, setSportsChannels] = useState<BhavinIptvChannel[]>([]);

  // 9-Screen Simultaneous Studio Multiview State (2x, 4x, 6x, 9x Studio, 1+5 Focus)!
  const [multiSlots, setMultiSlots] = useState<(BhavinIptvChannel | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const [multiStreamIdxs, setMultiStreamIdxs] = useState<number[]>([
    0, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const [multiAudioSlot, setMultiAudioSlot] = useState<number>(0);
  const [multiPickerSlot, setMultiPickerSlot] = useState<number | null>(null);
  const [multiPickerQuery, setMultiPickerQuery] = useState("");
  const seededMultiRef = useRef(false);

  // Cinema State
  const [cinemaLoading, setCinemaLoading] = useState(false);
  const [cinemaRows, setCinemaRows] = useState<BhavinCinemaRow[]>([]);
  const [cinemaQuery, setCinemaQuery] = useState("");
  const [cinemaSearching, setCinemaSearching] = useState(false);
  const [cinemaSearchResults, setCinemaSearchResults] = useState<{
    movies: BhavinCinemaCard[];
    series: BhavinCinemaCard[];
  } | null>(null);

  // Cinema Detail Modal State
  const [detailCard, setDetailCard] = useState<BhavinCinemaCard | null>(null);
  const [simklSyncBusy, setSimklSyncBusy] = useState<string | null>(null);
  const [watchlistSort, setWatchlistSort] = useState<
    "recent" | "az" | "rating" | "year"
  >("recent");
  const [watchlistTypeFilter, setWatchlistTypeFilter] = useState<
    "all" | "movie" | "series"
  >("all");
  const [continueSort, setContinueSort] = useState<"recent" | "progress">(
    "recent",
  );
  const [cinemaSearchType, setCinemaSearchType] = useState<
    "all" | "movie" | "series"
  >("all");
  const [cinemaSearchSort, setCinemaSearchSort] = useState<
    "rating" | "year" | "name"
  >("rating");
  const [dvrQuery, setDvrQuery] = useState("");
  const [dvrHideFailed, setDvrHideFailed] = useState(false);
  const [epgFavouritesOnly, setEpgFavouritesOnly] = useState(false);
  const [detailMeta, setDetailMeta] = useState<BhavinCinemaMeta | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] =
    useState<BhavinCinemaEpisode | null>(null);
  const [streamsLoading, setStreamsLoading] = useState(false);
  const [resolvedStreams, setResolvedStreams] = useState<BhavinCinemaStream[]>(
    [],
  );
  const [resolvedSubtitles, setResolvedSubtitles] = useState<
    BhavinCinemaSubtitle[]
  >([]);
  const [mdblistRatings, setMdblistRatings] = useState<MdbRating[]>([]);
  useEffect(() => {
    const type = detailMeta?.type ?? detailCard?.type ?? "movie";
    const imdbId =
      detailMeta?.imdbId || detailCard?.imdbId || detailCard?.id || "";
    if (!mdblistApiKey.trim() || !/^tt\d+$/i.test(imdbId)) {
      setMdblistRatings([]);
      return;
    }
    let cancelled = false;
    void fetchMdbListRatings(imdbId, type, mdblistApiKey).then((ratings) => {
      if (!cancelled) setMdblistRatings(ratings);
    });
    return () => {
      cancelled = true;
    };
  }, [
    detailMeta?.imdbId,
    detailMeta?.type,
    detailCard?.id,
    detailCard?.imdbId,
    detailCard?.type,
    mdblistApiKey,
  ]);

  // Unified Native Player Modal State
  const [playerState, setPlayerState] = useState<{
    visible: boolean;
    title: string;
    subtitle?: string;
    isLive: boolean;
    sources: BhavinPlayableSource[];
    initialSourceIdx: number;
    startPositionMs: number;
    externalSubtitles: BhavinCinemaSubtitle[];
    activeChannelId?: string;
    liveMatchOverlay?: BhavinLiveMatchOverlay | null;
    cinemaResumeKey?: {
      id: string;
      imdbId?: string;
      type: "movie" | "series";
      name: string;
      poster: string;
      streamId: string;
      season?: number;
      episode?: number;
      episodeTitle?: string;
    };
  }>({
    visible: false,
    title: "",
    isLive: true,
    sources: [],
    initialSourceIdx: 0,
    startPositionMs: 0,
    externalSubtitles: [],
  });

  const persistMultiLineup = useCallback(
    (nextSlots: (BhavinIptvChannel | null)[]) => {
      setMultiviewSavedIds(nextSlots.map((c) => c?.id ?? ""));
    },
    [setMultiviewSavedIds],
  );

  const iptvLoadSeqRef = useRef(0);

  // Load all IPTV sources. Cached channels show at once, the primary list
  // paints first, and extra playlists merge in parallel as they arrive.
  const loadIptv = useCallback(
    async (force = false) => {
      const seq = iptvLoadSeqRef.current + 1;
      iptvLoadSeqRef.current = seq;
      const isCurrent = () => iptvLoadSeqRef.current === seq;

      const sourceKey = `${iptvMergeAcePlaylist ? 1 : 0}|${iptvCustomM3uUrl.trim()}|${xtreamHost.trim()}|${xtreamUser.trim()}|${xtreamPass.trim()}|epg:${iptvEpgUrls.join(",")}|clean:${iptvCleanChannelNames ? 1 : 0}|stalker:${stalkerPortalUrl.trim()}`;
      const cachedGuide = getCachedCustomEpg(iptvEpgUrls);
      if (cachedGuide) setCustomEpgGuide(cachedGuide);
      const cached =
        bhavinIptvCache?.key === sourceKey ? bhavinIptvCache : null;
      const cacheFresh =
        cached != null && Date.now() - cached.at < BHAVIN_IPTV_CACHE_TTL_MS;
      if (cached && !force) {
        const restore = (list: BhavinIptvChannel[]) =>
          applyChannelOverrides(list, iptvChannelOverrides);
        setChannels(restore(cached.channels));
        setGroups(cached.groups);
        setSportsChannels(restore(cached.sports));
        if (cacheFresh) {
          setIptvLoading(false);
          return;
        }
      }
      if (!cached || force) setIptvLoading(true);

      // Health is read via getState so recording playback outcomes does not
      // retrigger a channel reload.
      const streamHealth = useBhavinSettings.getState().iptvStreamHealth;

      // Extra playlists start together with the primary fetch instead of
      // waiting behind it, and each one fails soft.
      const aceP: Promise<BhavinIptvChannel[]> = iptvMergeAcePlaylist
        ? parseCustomIptvM3u(ACE_PLAY2_URL)
            .then((list) =>
              list
                .filter((c) => c.streams[0]?.url)
                .map((c, idx) => ({
                  ...c,
                  id: `ace2_${idx}_${c.id}`,
                  group: c.group.replace(/^Custom · /, "") || "ACE PLAY2",
                })),
            )
            .catch(() => [])
        : Promise.resolve([]);

      const customP: Promise<BhavinIptvChannel[]> = iptvCustomM3uUrl.trim()
        ? parseCustomIptvM3u(iptvCustomM3uUrl.trim()).catch(() => [])
        : Promise.resolve([]);

      const stalkerP: Promise<BhavinIptvChannel[]> =
        stalkerPortalUrl.trim() && stalkerMac.trim()
          ? fetchStalkerPortal(stalkerPortalUrl.trim(), stalkerMac.trim())
              .then((r) => r.channels ?? [])
              .catch(() => [])
          : Promise.resolve([]);

      const xtreamBase = xtreamHost.trim().replace(/\/+$/, "");
      const xtreamP: Promise<BhavinIptvChannel[]> =
        xtreamBase && xtreamUser.trim() && xtreamPass.trim()
          ? parseCustomIptvM3u(
              `${xtreamBase}/get.php?username=${encodeURIComponent(xtreamUser.trim())}&password=${encodeURIComponent(xtreamPass.trim())}&type=m3u_plus&output=ts`,
            ).catch(() => [])
          : Promise.resolve([]);

      const primaryP = fetchIptvChannels().catch(() => null);
      const sportsP = fetchIptvChannels({ sports: true }).catch(() => null);
      const customEpgP: Promise<BhavinXmltvGuide | null> = iptvEpgUrls.length
        ? fetchCustomEpg(iptvEpgUrls).catch(() => null)
        : Promise.resolve(null);

      const allRsp = await primaryP;
      if (!isCurrent()) return;

      const primaryRaw = allRsp?.channels ?? [];
      const groupsRaw = allRsp?.groups ?? [];
      const cleanList = (list: BhavinIptvChannel[]) =>
        applyChannelOverrides(
          iptvCleanChannelNames ? cleanChannelList(list) : list,
          iptvChannelOverrides,
        );
      let finalChannels = cleanList(
        boostMultiProviderChannels(
          mergeDuplicateChannels(primaryRaw, streamHealth),
          streamHealth,
        ),
      );
      let finalSports: BhavinIptvChannel[] = [];
      let sportsRaw: BhavinIptvChannel[] | null = null;

      const refreshSports = () => {
        if (!sportsRaw) return;
        const sportsIds = new Set(sportsRaw.map((c) => c.id));
        finalSports = cleanList(
          mergeDuplicateChannels(
            [...sportsRaw, ...finalChannels],
            streamHealth,
          ).filter(
            (c) =>
              sportsIds.has(c.id) ||
              (c.aliasIds ?? []).some((id) => sportsIds.has(id)),
          ),
        );
        if (isCurrent()) setSportsChannels(finalSports);
      };

      const seedMultiview = () => {
        if (seededMultiRef.current || finalChannels.length === 0) return;
        seededMultiRef.current = true;
        const byId = new Map<string, BhavinIptvChannel>();
        for (const c of finalChannels) {
          byId.set(c.id, c);
          for (const alias of c.aliasIds ?? []) byId.set(alias, c);
        }
        const saved = useBhavinSettings.getState().multiviewSavedChannelIds;
        const restored = saved
          .slice(0, 9)
          .map((id) => (id ? (byId.get(id) ?? null) : null));
        const pool =
          finalSports.length >= 9
            ? finalSports
            : [...finalSports, ...finalChannels];
        const initialNine: (BhavinIptvChannel | null)[] = [];
        for (let i = 0; i < 9; i += 1) {
          initialNine.push(restored[i] ?? pool[i] ?? null);
        }
        setMultiSlots(initialNine);
      };

      if (finalChannels.length > 0 || !cached) {
        setChannels(finalChannels);
        setGroups(groupsRaw);
      }
      setIptvLoading(false);

      const sportsTask = sportsP.then((rsp) => {
        if (!isCurrent() || !rsp) return;
        sportsRaw = rsp.channels ?? [];
        refreshSports();
      });

      const extrasTask = Promise.all([xtreamP, customP, aceP, stalkerP]).then(
        ([xtreamChs, custom, ace, stalker]) => {
          if (!isCurrent()) return;
          if (
            xtreamChs.length ||
            custom.length ||
            ace.length ||
            stalker.length
          ) {
            finalChannels = cleanList(
              boostMultiProviderChannels(
                mergeDuplicateChannels(
                  [...xtreamChs, ...custom, ...stalker, ...primaryRaw, ...ace],
                  streamHealth,
                ),
                streamHealth,
              ),
            );
            setChannels(finalChannels);
          }
        },
      );

      await Promise.allSettled([sportsTask, extrasTask]);
      if (!isCurrent()) return;
      seedMultiview();
      bhavinIptvCache = {
        key: sourceKey,
        at: Date.now(),
        channels: finalChannels,
        groups: groupsRaw,
        sports: finalSports,
      };
      // Custom XMLTV enriches Now & Next after the channel list is on screen;
      // a slow guide host must not delay channels, sports or multiview.
      void customEpgP.then((customGuide) => {
        if (!isCurrent() || !customGuide) return;
        setCustomEpgGuide(customGuide);
        const enriched = enrichChannelsWithCustomEpg(
          finalChannels,
          customGuide,
          Math.floor(Date.now() / 1000),
        );
        if (enriched.matched > 0) {
          finalChannels = enriched.channels;
          setChannels(finalChannels);
          refreshSports();
          if (bhavinIptvCache?.key === sourceKey) {
            bhavinIptvCache = {
              ...bhavinIptvCache,
              channels: finalChannels,
              sports: finalSports,
            };
          }
        }
      });
    },
    [
      iptvMergeAcePlaylist,
      iptvCustomM3uUrl,
      iptvEpgUrls,
      iptvCleanChannelNames,
      iptvChannelOverrides,
      stalkerPortalUrl,
      stalkerMac,
      xtreamHost,
      xtreamUser,
      xtreamPass,
    ],
  );

  const loadCinema = useCallback(async () => {
    setCinemaLoading(true);
    try {
      const rows = await fetchCinemaHome(preferredLanguages);
      setCinemaRows(rows);
    } finally {
      setCinemaLoading(false);
    }
  }, [preferredLanguages]);

  // Auto-hydrate any raw tt... IDs & strip non-cinema pp-live: items from Continue Watching
  const hydratedSigRef = useRef("");
  useEffect(() => {
    const entries = Object.entries(continueWatching);
    if (!entries.length) return;
    const hasBadLive = entries.some(
      ([k]) => k.startsWith("pp-live:") || k.includes("tvlist~"),
    );
    const needsHydrate = entries
      .filter(
        ([k, v]) =>
          !k.startsWith("pp-live:") &&
          !k.includes("tvlist~") &&
          (!v.poster || /^tt\d+/.test(v.name) || v.name === v.id),
      )
      .map(([, v]) => ({ id: v.id, type: v.type }));
    if (!hasBadLive && needsHydrate.length === 0) return;
    const sig = `${hasBadLive}:${needsHydrate.map((x) => x.id).join(",")}`;
    if (sig === hydratedSigRef.current) return;
    hydratedSigRef.current = sig;

    void (async () => {
      const hydrated =
        needsHydrate.length > 0 ? await hydrateCinemaItems(needsHydrate) : {};
      const next: typeof continueWatching = {};
      for (const [k, v] of Object.entries(continueWatching)) {
        if (k.startsWith("pp-live:") || k.includes("tvlist~")) continue;
        const hit = hydrated[k];
        next[k] = hit
          ? {
              ...v,
              name: hit.name || v.name,
              poster: hit.poster || v.poster,
              type: hit.type === "series" ? "series" : v.type,
            }
          : v;
      }
      replaceContinueWatching(next);
    })();
  }, [continueWatching, replaceContinueWatching]);

  const openActorProfile = useCallback(
    async (actor: { name: string; tmdbId?: string }) => {
      setActorFallbackName(actor.name);
      setActorData(null);
      setActorModalOpen(true);
      setActorLoading(true);
      try {
        const res = await fetchCinemaPerson({
          tmdbId: actor.tmdbId,
          name: actor.name,
        });
        setActorData(res);
      } finally {
        setActorLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadIptv();
    void loadCinema();
  }, [loadIptv, loadCinema]);

  // Filtered IPTV list (honors Nuvio hidden_channels, multi-hidden groups & lock_adult_content!)
  const visibleChannels = useMemo(() => {
    const hiddenSet = new Set(
      iptvHiddenChannelNames.map((n) => n.toLowerCase()),
    );
    const hiddenGrpSet = new Set(iptvHiddenGroups.map((g) => g.toLowerCase()));
    return channels.filter((c) => {
      if (hiddenSet.has(c.name.toLowerCase())) return false;
      if (hiddenGrpSet.has((c.group || "").toLowerCase())) return false;
      if (
        (kidsProfileActive || (iptvLockAdult && !adultUnlocked)) &&
        isAdultChannelText(`${c.group} ${c.name}`)
      ) {
        return false;
      }
      return true;
    });
  }, [
    channels,
    iptvHiddenChannelNames,
    iptvHiddenGroups,
    iptvLockAdult,
    kidsProfileActive,
    adultUnlocked,
  ]);

  const hasLockedAdultChannels = useMemo(() => {
    if (kidsProfileActive) return false;
    const hiddenSet = new Set(
      iptvHiddenChannelNames.map((n) => n.toLowerCase()),
    );
    const hiddenGrpSet = new Set(iptvHiddenGroups.map((g) => g.toLowerCase()));
    return channels.some((c) => {
      if (hiddenSet.has(c.name.toLowerCase())) return false;
      if (hiddenGrpSet.has((c.group || "").toLowerCase())) return false;
      return isAdultChannelText(`${c.group} ${c.name}`);
    });
  }, [channels, iptvHiddenChannelNames, iptvHiddenGroups, kidsProfileActive]);

  const lastWatchedChannel = useMemo(() => {
    const id = iptvRecentIds[0];
    if (!id) return null;
    return visibleChannels.find((c) => c.id === id) ?? null;
  }, [iptvRecentIds, visibleChannels]);

  const displayedWatchlist = useMemo(
    () =>
      sortWatchlistItems(
        filterWatchlistItems(watchlist, watchlistTypeFilter),
        watchlistSort,
      ),
    [watchlist, watchlistSort, watchlistTypeFilter],
  );
  const watchlistSummary = useMemo(
    () => summarizeWatchlist(watchlist),
    [watchlist],
  );
  const cinemaSearchDisplay = useMemo(
    () =>
      cinemaSearchResults
        ? prepareCinemaSearch(
            cinemaSearchResults,
            cinemaSearchType,
            cinemaSearchSort,
          )
        : null,
    [cinemaSearchResults, cinemaSearchType, cinemaSearchSort],
  );

  const visibleGroups = useMemo(() => {
    const hiddenGrpSet = new Set(iptvHiddenGroups.map((g) => g.toLowerCase()));
    const langPriority = (gName: string) => {
      const low = gName.toLowerCase();
      for (let i = 0; i < preferredLanguages.length; i += 1) {
        const code = preferredLanguages[i];
        if (code === "gu" && low.includes("gujarati")) return i;
        if (code === "kn" && low.includes("kannada")) return i;
        if (
          code === "bho" &&
          (low.includes("bihari") || low.includes("bhojpuri"))
        )
          return i;
        if (code === "hi" && low.includes("hindi")) return i;
      }
      if (low.includes("cricket") || low.includes("sport")) return 20;
      return 50;
    };
    const counts = new Map<string, number>();
    for (const c of visibleChannels)
      counts.set(c.group, (counts.get(c.group) ?? 0) + 1);
    const derived = [...counts.entries()].map(([name, count]) => ({
      name,
      count,
    }));
    return derived
      .filter((g) => !hiddenGrpSet.has(g.name.toLowerCase()))
      .sort((a, b) => {
        const ap = pinnedIptvGroups.includes(a.name)
          ? -100
          : langPriority(a.name);
        const bp = pinnedIptvGroups.includes(b.name)
          ? -100
          : langPriority(b.name);
        return ap - bp;
      });
  }, [visibleChannels, iptvHiddenGroups, pinnedIptvGroups, preferredLanguages]);

  const filteredChannels = useMemo(() => {
    const q = iptvQuery.trim();
    // Global typo-tolerant search ALWAYS searches ALL visible channels & EPG titles!
    // Search relevance is a filter, so working-provider count breaks ties:
    // channels with several working providers surface first, singles remain.
    const finalizeFiltered = (base: BhavinIptvChannel[]) => {
      const onNow = iptvOnNowOnly ? filterChannelsOnNow(base) : base;
      return sortChannelList(onNow, iptvSortMode, iptvFavoriteIds);
    };
    if (q) {
      return finalizeFiltered(
        sortChannelsByWorkingProviders(
          visibleChannels.filter((c) =>
            fuzzyMatch(
              `${c.name} ${c.group} ${c.now?.title ?? ""} ${c.next?.title ?? ""}`,
              q,
            ),
          ),
          iptvStreamHealth,
        ),
      );
    }
    let list = visibleChannels;
    if (selectedGroup === "FAVORITES") {
      list = boostMultiProviderChannels(
        visibleChannels.filter((c) =>
          iptvFavoriteIds.some((id) => channelMatchesId(c, id)),
        ),
        iptvStreamHealth,
      );
    } else if (selectedGroup.startsWith("FOLDER:")) {
      const folderName = selectedGroup.slice("FOLDER:".length);
      const ids = iptvFavoriteFolders[folderName] ?? [];
      list = boostMultiProviderChannels(
        visibleChannels.filter((c) =>
          ids.some((id) => channelMatchesId(c, id)),
        ),
        iptvStreamHealth,
      );
    } else if (selectedGroup === "RECENT") {
      const byId = new Map<string, BhavinIptvChannel>();
      for (const c of visibleChannels) {
        byId.set(c.id, c);
        for (const alias of c.aliasIds ?? []) byId.set(alias, c);
      }
      const seen = new Set<string>();
      list = iptvRecentIds
        .map((id) => byId.get(id))
        .filter((c): c is BhavinIptvChannel => {
          if (!c || seen.has(c.id)) return false;
          seen.add(c.id);
          return true;
        });
    } else if (selectedGroup !== "ALL") {
      list = boostMultiProviderChannels(
        visibleChannels.filter((c) => c.group === selectedGroup),
        iptvStreamHealth,
      );
    }
    return finalizeFiltered(list);
  }, [
    visibleChannels,
    selectedGroup,
    iptvQuery,
    iptvFavoriteIds,
    iptvFavoriteFolders,
    iptvRecentIds,
    iptvStreamHealth,
    iptvSortMode,
    iptvOnNowOnly,
  ]);

  // EPG Typo-Tolerant Search-filtered channels (searches channel name, group, Live Now & Up Next EPG titles!)
  const epgFilteredChannels = useMemo(() => {
    const q = epgQuery.trim();
    let withEpg = visibleChannels.filter((c) => c.now || c.next);
    if (epgFavouritesOnly) {
      withEpg = withEpg.filter((c) =>
        iptvFavoriteIds.some((id) => channelMatchesId(c, id)),
      );
    }
    if (!q)
      return boostMultiProviderChannels(withEpg, iptvStreamHealth).slice(
        0,
        120,
      );
    return sortChannelsByWorkingProviders(
      withEpg.filter((c) =>
        fuzzyMatch(
          `${c.name} ${c.group} ${c.now?.title ?? ""} ${c.next?.title ?? ""}`,
          q,
        ),
      ),
      iptvStreamHealth,
    ).slice(0, 180);
  }, [
    visibleChannels,
    epgQuery,
    iptvStreamHealth,
    epgFavouritesOnly,
    iptvFavoriteIds,
  ]);

  const recentChannelItems = useMemo(() => {
    const byId = new Map<string, BhavinIptvChannel>();
    for (const c of visibleChannels) {
      byId.set(c.id, c);
      for (const alias of c.aliasIds ?? []) byId.set(alias, c);
    }
    const seen = new Set<string>();
    return iptvRecentIds
      .map((id) => byId.get(id))
      .filter((c): c is BhavinIptvChannel => {
        if (!c || seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      })
      .map((c) => ({ id: c.id, name: c.name }));
  }, [visibleChannels, iptvRecentIds]);

  const openChannelPlayer = useCallback(
    (ch: BhavinIptvChannel, matchOverlay?: BhavinLiveMatchOverlay) => {
      trailerOpenRef.current = false;
      setSmartTubeState({ visible: false });
      setPreviewChannel(null);
      recordIptvRecent(ch.id);
      const baseSources: BhavinPlayableSource[] = ch.streams.map((s) => ({
        url: s.url,
        label: s.label,
        subtitle: ch.group,
        quality: s.quality,
      }));
      const launch = (sources: BhavinPlayableSource[]) => {
        setPlayerState({
          visible: true,
          title: ch.name,
          subtitle: matchOverlay
            ? `${matchOverlay.league} · ${matchOverlay.homeTeam}${matchOverlay.awayTeam ? ` vs ${matchOverlay.awayTeam}` : ""}`
            : ch.now?.title
              ? `Now: ${ch.now.title}`
              : ch.group,
          isLive: true,
          sources,
          initialSourceIdx: 0,
          startPositionMs: 0,
          externalSubtitles: [],
          activeChannelId: ch.id,
          liveMatchOverlay: matchOverlay ?? null,
        });
      };
      const stalkerUrl = baseSources.find((s) =>
        s.url.startsWith("stalker://"),
      )?.url;
      if (stalkerUrl) {
        void resolveStalkerStreamUrl(
          stalkerUrl,
          useBhavinSettings.getState().stalkerMac,
        ).then((url) => {
          launch(
            url
              ? baseSources.map((s) =>
                  s.url.startsWith("stalker://") ? { ...s, url } : s,
                )
              : baseSources,
          );
        });
        return;
      }
      launch(baseSources);
    },
    [recordIptvRecent],
  );

  const handleChannelStep = useCallback(
    (delta: -1 | 1) => {
      const activeList =
        mode === "sports"
          ? sportsChannels
          : filteredChannels.length > 0
            ? filteredChannels
            : visibleChannels;
      if (!activeList.length) return;
      const curIdx = activeList.findIndex(
        (c) => c.id === playerState.activeChannelId,
      );
      const nextIdx =
        curIdx < 0
          ? 0
          : (curIdx + delta + activeList.length) % activeList.length;
      const nextCh = activeList[nextIdx];
      if (nextCh) openChannelPlayer(nextCh);
    },
    [
      mode,
      sportsChannels,
      filteredChannels,
      visibleChannels,
      playerState.activeChannelId,
      openChannelPlayer,
    ],
  );

  // Independent 6-screen Multiview Auto-Backup + Next-Channel Failover (on HTTP 401 or ANY error!)
  const handleMultiviewError = useCallback(
    (slotIdx: number) => {
      const ch = multiSlots[slotIdx];
      const curStreamIdx = multiStreamIdxs[slotIdx] ?? 0;
      // Demote the dead link in the health store so it stops leading.
      const deadUrl = ch?.streams[curStreamIdx]?.url;
      if (deadUrl) recordIptvStreamHealth(deadUrl, false);
      if (ch && curStreamIdx + 1 < ch.streams.length) {
        setMultiStreamIdxs((prev) => {
          const next = [...prev];
          next[slotIdx] = curStreamIdx + 1;
          return next;
        });
        return;
      }
      const pool =
        sportsChannels.length >= 6 ? sportsChannels : visibleChannels;
      if (!pool.length) return;
      const idx = ch ? pool.findIndex((c) => c.id === ch.id) : slotIdx;
      const nextCh = pool[(idx + 1 + pool.length) % pool.length];
      if (!nextCh) return;
      setMultiSlots((prev) => {
        const next = [...prev];
        next[slotIdx] = nextCh;
        return next;
      });
      setMultiStreamIdxs((prev) => {
        const next = [...prev];
        next[slotIdx] = 0;
        return next;
      });
    },
    [
      multiSlots,
      multiStreamIdxs,
      sportsChannels,
      visibleChannels,
      recordIptvStreamHealth,
    ],
  );

  const promoteMultiviewSlotToMain = useCallback(
    (slotIdx: number) => {
      if (slotIdx <= 0) {
        setMultiAudioSlot(0);
        return;
      }
      setMultiSlots((prev) => {
        const next = [...prev];
        const tmp = next[0] ?? null;
        next[0] = next[slotIdx] ?? null;
        next[slotIdx] = tmp;
        persistMultiLineup(next);
        return next;
      });
      setMultiStreamIdxs((prev) => {
        const next = [...prev];
        const tmp = next[0] ?? 0;
        next[0] = next[slotIdx] ?? 0;
        next[slotIdx] = tmp;
        return next;
      });
      setMultiAudioSlot(0);
    },
    [persistMultiLineup],
  );

  const handleLoadMultiviewPreset = useCallback(
    (preset: BhavinMultiviewPreset) => {
      const byId = new Map(channels.map((c) => [c.id, c]));
      const next: (BhavinIptvChannel | null)[] = [];
      for (let i = 0; i < 9; i += 1) {
        const cid = preset.channelIds[i];
        next.push(cid ? (byId.get(cid) ?? null) : null);
      }
      setMultiviewLayout(preset.layout);
      setMultiSlots(next);
      setMultiStreamIdxs([0, 0, 0, 0, 0, 0, 0, 0, 0]);
      setMultiAudioSlot(0);
      persistMultiLineup(next);
    },
    [channels, setMultiviewLayout, persistMultiLineup],
  );

  const fillSixMultiview = useCallback(
    (kind: "sports" | "indian") => {
      const pool =
        kind === "sports"
          ? sportsChannels.length >= 9
            ? sportsChannels
            : [...sportsChannels, ...visibleChannels]
          : visibleChannels.filter((c) =>
              /indian|hindi|gujarati|kannada|bihari|bhojpuri/i.test(c.group),
            );
      const src = pool.length >= 9 ? pool : visibleChannels;
      const next: (BhavinIptvChannel | null)[] = [];
      for (let i = 0; i < 9; i += 1) {
        next.push(src[i] ?? null);
      }
      setMultiSlots(next);
      setMultiStreamIdxs([0, 0, 0, 0, 0, 0, 0, 0, 0]);
      setMultiAudioSlot(0);
      persistMultiLineup(next);
    },
    [sportsChannels, visibleChannels, persistMultiLineup],
  );

  const addChannelToMultiview = useCallback(
    (ch: BhavinIptvChannel) => {
      setMultiSlots((prev) => {
        const next = [...prev];
        next[0] = ch;
        persistMultiLineup(next);
        return next;
      });
      setMode("multiview");
    },
    [persistMultiLineup],
  );

  const openEpgGuide = useCallback(
    async (ch: BhavinIptvChannel) => {
      setEpgModalChannel(ch);
      setEpgLoading(true);
      setEpgTimeline([]);
      try {
        const nowSecLocal = Math.floor(Date.now() / 1000);
        let guide = customEpgGuide ?? getCachedCustomEpg(iptvEpgUrls);
        if (!guide && iptvEpgUrls.length) {
          guide = await fetchCustomEpg(iptvEpgUrls).catch(() => null);
          if (guide) setCustomEpgGuide(guide);
        }
        const customItems = guide
          ? getChannelProgrammesForModal(guide, ch, nowSecLocal)
          : [];
        if (customItems.length) {
          setEpgTimeline(customItems);
        } else {
          const items = await fetchIptvEpg(ch.tvgId, ch.name);
          setEpgTimeline(items);
        }
      } finally {
        setEpgLoading(false);
      }
    },
    [customEpgGuide, iptvEpgUrls],
  );

  const playCatchup = useCallback(
    (ch: BhavinIptvChannel, prog: BhavinEpgProgramme) => {
      const catchupUrl = resolveBhavinCatchupUrl(
        ch,
        { start: prog.start, stop: prog.stop, title: prog.title },
        {
          enabled: iptvCatchupEnabled,
          maxDays: iptvCatchupDays,
          nowSec: Math.floor(Date.now() / 1000),
          xtreamHost,
          xtreamUser,
          xtreamPass,
          template: iptvCatchupTemplate,
        },
      );
      if (!catchupUrl) {
        showDvrToast(
          "Catch-up is not available for this channel. Add Xtream login or a catch-up URL template in Servers & Settings.",
        );
        return;
      }
      trailerOpenRef.current = false;
      setSmartTubeState({ visible: false });
      const sources: BhavinPlayableSource[] = [];
      if (Platform.OS === "ios") {
        const hls = iosHlsVariantUrl(catchupUrl);
        if (hls) {
          sources.push({
            url: hls,
            label: "Catch-up · HLS",
            subtitle: ch.group,
            quality: "CATCH-UP",
          });
        }
      }
      sources.push({
        url: catchupUrl,
        label: "Catch-up · Replay",
        subtitle: ch.group,
        quality: "CATCH-UP",
      });
      setEpgModalChannel(null);
      setPlayerState({
        visible: true,
        title: `${prog.title} · Catch-up`,
        subtitle: `${ch.name} · ${formatClockTime(prog.start, iptvEpgOffsetHours)}`,
        isLive: false,
        sources,
        initialSourceIdx: 0,
        startPositionMs: 0,
        externalSubtitles: [],
      });
    },
    [
      iptvCatchupEnabled,
      iptvCatchupDays,
      xtreamHost,
      xtreamUser,
      xtreamPass,
      iptvCatchupTemplate,
      showDvrToast,
      iptvEpgOffsetHours,
    ],
  );

  // Cinema Search & Profile-Aware Row Ordering
  const orderedCinemaRows = useMemo(() => {
    const prof = NUVIO_PROFILES.find((p) => p.id === nuvioProfile);
    if (!prof || cinemaRows.length === 0) return cinemaRows;
    return [...cinemaRows].sort((a, b) => {
      const score = (title: string) => {
        const lower = title.toLowerCase();
        const idx = prof.priorityKeywords.findIndex((kw) => lower.includes(kw));
        return idx < 0 ? 99 : idx;
      };
      return score(a.title) - score(b.title);
    });
  }, [cinemaRows, nuvioProfile]);

  const runCinemaSearch = useCallback(
    async (overrideQuery?: string) => {
      const q = (overrideQuery ?? cinemaQuery).trim();
      if (!q) {
        setCinemaSearchResults(null);
        return;
      }
      addRecentCinemaSearch(q);
      setCinemaSearching(true);
      try {
        const res = await searchCinema(q);
        setCinemaSearchResults(res);
      } finally {
        setCinemaSearching(false);
      }
    },
    [cinemaQuery, addRecentCinemaSearch],
  );

  const autoLaunchedStreamTargetRef = useRef<string>("");

  const rankCinemaStreams = useCallback(
    (rawList: BhavinCinemaStream[]) => {
      const ranked = rankCinemaStreamsPure(rawList, {
        platform: Platform.OS,
        preferHindi: cinemaPreferHindiAudio,
        preferredLanguages,
      });
      // iOS: AVPlayer cannot decode MKV/DTS/TrueHD — push those behind every
      // compatible stream so auto-play (Auto-Best) starts something playable.
      return Platform.OS === "ios"
        ? preferIosCompatibleStreams(ranked)
        : ranked;
    },
    [cinemaPreferHindiAudio, preferredLanguages],
  );

  const loadStreamsForTarget = useCallback(
    async (
      mtype: "movie" | "series",
      targetId: string,
      autoPlayCtx?: {
        card: BhavinCinemaCard;
        meta: BhavinCinemaMeta | null;
        ep: BhavinCinemaEpisode | null;
      },
    ) => {
      setStreamsLoading(true);
      setResolvedStreams([]);
      setResolvedSubtitles([]);
      try {
        const [streamsRes, subsRes] = await Promise.allSettled([
          fetchCinemaStreams(
            mtype,
            targetId,
            cinemaExtraAddons,
            preferredLanguages,
          ),
          fetchCinemaSubtitles(mtype, targetId),
        ]);
        const streams =
          streamsRes.status === "fulfilled" ? streamsRes.value : [];
        const subs = subsRes.status === "fulfilled" ? subsRes.value : [];
        const ranked = rankCinemaStreams(streams);
        setResolvedStreams(ranked);
        setResolvedSubtitles(subs);
        // Nuvio Auto-Select Best Source (Hindi/Gujarati preferred + Usenet / RD 4K!)
        // Guarded against simultaneous Trailer playback or dismissed detail screen!
        if (
          cinemaAutoPlayMaxQuality &&
          autoPlayCtx &&
          ranked.length > 0 &&
          !autoPlayCancelledRef.current &&
          !trailerOpenRef.current &&
          autoLaunchedStreamTargetRef.current !== targetId
        ) {
          autoLaunchedStreamTargetRef.current = targetId;
          const playable: BhavinPlayableSource[] = ranked.map((s) => ({
            url: s.url,
            label: [
              s.resolution,
              s.isUsenet ? "⚡Usenet" : s.cached ? "RD⚡" : "",
              ...(s.languages ?? []).slice(0, 2),
              ...s.hdr,
              ...s.audio.filter((a) => !(s.languages ?? []).includes(a)),
              s.size,
            ]
              .filter(Boolean)
              .join(" · "),
            subtitle: s.description || s.name,
            quality: s.resolution,
            headers: s.headers,
          }));
          const cw = continueWatching[autoPlayCtx.card.id];
          const resumeMs = cw && cw.streamId === targetId ? cw.positionMs : 0;
          // iOS cannot present player modal over detail modal: close detail first.
          setDetailCard(null);
          const presentPlayer = () =>
            setPlayerState({
              visible: true,
              title: autoPlayCtx.meta?.name || autoPlayCtx.card.name,
              subtitle: autoPlayCtx.ep
                ? `S${autoPlayCtx.ep.season}E${autoPlayCtx.ep.episode} · ${autoPlayCtx.ep.title}`
                : autoPlayCtx.card.year,
              isLive: false,
              sources: playable,
              initialSourceIdx: 0,
              startPositionMs: resumeMs,
              externalSubtitles: subs,
              cinemaResumeKey: {
                id: autoPlayCtx.card.id,
                imdbId:
                  autoPlayCtx.meta?.imdbId ||
                  autoPlayCtx.card.imdbId ||
                  autoPlayCtx.card.id,
                type: autoPlayCtx.card.type,
                name: autoPlayCtx.meta?.name || autoPlayCtx.card.name,
                poster: autoPlayCtx.meta?.poster || autoPlayCtx.card.poster,
                streamId: targetId,
                season: autoPlayCtx.ep?.season,
                episode: autoPlayCtx.ep?.episode,
                episodeTitle: autoPlayCtx.ep?.title,
              },
            });
          if (Platform.OS === "ios") setTimeout(presentPlayer, 400);
          else presentPlayer();
        }
      } catch {
        // Stream fetch failed: detail screen shows empty state, no crash.
      } finally {
        setStreamsLoading(false);
      }
    },
    [
      cinemaExtraAddons,
      preferredLanguages,
      rankCinemaStreams,
      cinemaAutoPlayMaxQuality,
      continueWatching,
    ],
  );

  const openCinemaDetail = useCallback(
    async (card: BhavinCinemaCard) => {
      autoLaunchedStreamTargetRef.current = "";
      autoPlayCancelledRef.current = false;
      trailerOpenRef.current = false;
      addRecentCinemaView({
        id: card.id,
        imdbId: card.imdbId,
        type: card.type,
        name: card.name,
        poster: card.poster,
        year: card.year,
        imdbRating: card.imdbRating,
      });
      setDetailCard(card);
      setDetailMeta(null);
      setSelectedEpisode(null);
      setResolvedStreams([]);
      setResolvedSubtitles([]);
      setDetailLoading(true);
      try {
        const meta = await fetchCinemaMeta(card.type, card.id);
        setDetailMeta(meta);
        if (card.type === "movie") {
          const streamId = meta?.imdbId || card.imdbId || card.id;
          void loadStreamsForTarget("movie", streamId, {
            card,
            meta,
            ep: null,
          });
        } else if (meta?.videos?.length) {
          const seasons = Array.from(
            new Set(meta.videos.map((v) => v.season).filter((s) => s > 0)),
          );
          const firstSeason = seasons[0] ?? 1;
          setSelectedSeason(firstSeason);
          const firstEp =
            meta.videos.find((v) => v.season === firstSeason) ?? meta.videos[0];
          if (firstEp) {
            setSelectedEpisode(firstEp);
            void loadStreamsForTarget("series", firstEp.id, {
              card,
              meta,
              ep: firstEp,
            });
          }
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [loadStreamsForTarget, addRecentCinemaView],
  );

  const launchCinemaStream = useCallback(
    (streams: BhavinCinemaStream[], idx: number) => {
      if (!detailCard || !streams[idx]) return;
      trailerOpenRef.current = false;
      setSmartTubeState({ visible: false });
      const playable: BhavinPlayableSource[] = streams.map((s) => ({
        url: s.url,
        label: [
          s.resolution,
          s.isUsenet ? "⚡Usenet" : s.cached ? "RD⚡" : "",
          ...(s.languages ?? []).slice(0, 2),
          ...s.hdr,
          ...s.audio.filter((a) => !(s.languages ?? []).includes(a)),
          s.size,
        ]
          .filter(Boolean)
          .join(" · "),
        subtitle: s.description || s.name,
        quality: s.resolution,
        headers: s.headers,
      }));
      const cw = continueWatching[detailCard.id];
      const targetStreamId =
        detailCard.type === "series" && selectedEpisode
          ? selectedEpisode.id
          : detailMeta?.imdbId || detailCard.id;
      const resumeMs = cw && cw.streamId === targetStreamId ? cw.positionMs : 0;

      setDetailCard(null);
      const presentPlayer = () =>
        setPlayerState({
          visible: true,
          title: detailMeta?.name || detailCard.name,
          subtitle: selectedEpisode
            ? `S${selectedEpisode.season}E${selectedEpisode.episode} · ${selectedEpisode.title}`
            : detailCard.year,
          isLive: false,
          sources: playable,
          initialSourceIdx: idx,
          startPositionMs: resumeMs,
          externalSubtitles: resolvedSubtitles,
          cinemaResumeKey: {
            id: detailCard.id,
            imdbId: detailMeta?.imdbId || detailCard.imdbId || detailCard.id,
            type: detailCard.type,
            name: detailMeta?.name || detailCard.name,
            poster: detailMeta?.poster || detailCard.poster,
            streamId: targetStreamId,
            season: selectedEpisode?.season,
            episode: selectedEpisode?.episode,
            episodeTitle: selectedEpisode?.title,
          },
        });
      if (Platform.OS === "ios") setTimeout(presentPlayer, 400);
      else presentPlayer();
    },
    [
      detailCard,
      detailMeta,
      selectedEpisode,
      continueWatching,
      resolvedSubtitles,
    ],
  );

  const seasonsList = useMemo(() => {
    if (!detailMeta?.videos?.length) return [];
    return Array.from(
      new Set(detailMeta.videos.map((v) => v.season).filter((s) => s > 0)),
    ).sort((a, b) => a - b);
  }, [detailMeta]);

  const seasonEpisodes = useMemo(() => {
    if (!detailMeta?.videos?.length) return [];
    return detailMeta.videos.filter((v) => v.season === selectedSeason);
  }, [detailMeta, selectedSeason]);

  // Nuvio Next Episode lookup for seamless auto-play countdown
  const nextEpisode = useMemo(() => {
    const key = playerState.cinemaResumeKey;
    if (key?.type !== "series" || !detailMeta?.videos?.length) {
      return null;
    }
    const sorted = [...detailMeta.videos]
      .filter((v) => v.season > 0)
      .sort((a, b) => a.season - b.season || a.episode - b.episode);
    const curIdx = sorted.findIndex(
      (v) => v.season === key.season && v.episode === key.episode,
    );
    if (curIdx < 0 || curIdx + 1 >= sorted.length) return null;
    return sorted[curIdx + 1] ?? null;
  }, [playerState.cinemaResumeKey, detailMeta]);

  const handlePlayNextEpisode = useCallback(async () => {
    if (!nextEpisode || !detailCard) return;
    setSelectedSeason(nextEpisode.season);
    setSelectedEpisode(nextEpisode);
    const [streams, subs] = await Promise.all([
      fetchCinemaStreams("series", nextEpisode.id, cinemaExtraAddons),
      fetchCinemaSubtitles("series", nextEpisode.id),
    ]);
    setResolvedStreams(streams);
    setResolvedSubtitles(subs);
    if (!streams.length) return;
    const playable: BhavinPlayableSource[] = streams.map((s) => ({
      url: s.url,
      label: [
        s.resolution,
        s.isUsenet ? "⚡Usenet" : s.cached ? "RD⚡" : "",
        ...s.hdr,
        ...s.audio,
        s.size,
      ]
        .filter(Boolean)
        .join(" · "),
      subtitle: s.description || s.name,
      quality: s.resolution,
      headers: s.headers,
    }));
    setPlayerState({
      visible: true,
      title: detailMeta?.name || detailCard.name,
      subtitle: `S${nextEpisode.season}E${nextEpisode.episode} · ${nextEpisode.title}`,
      isLive: false,
      sources: playable,
      initialSourceIdx: 0,
      startPositionMs: 0,
      externalSubtitles: subs,
      cinemaResumeKey: {
        id: detailCard.id,
        imdbId: detailMeta?.imdbId || detailCard.imdbId || detailCard.id,
        type: "series",
        name: detailMeta?.name || detailCard.name,
        poster: detailMeta?.poster || detailCard.poster,
        streamId: nextEpisode.id,
        season: nextEpisode.season,
        episode: nextEpisode.episode,
        episodeTitle: nextEpisode.title,
      },
    });
  }, [nextEpisode, detailCard, detailMeta, cinemaExtraAddons]);

  const continueWatchingList = useMemo(
    () =>
      Object.values(continueWatching)
        .filter(
          (item) =>
            item.id &&
            !item.id.startsWith("pp-live:") &&
            !item.id.includes("tvlist~"),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 12),
    [continueWatching],
  );

  const continueWatchingDisplayed = useMemo(
    () => sortContinueItems(continueWatchingList, continueSort),
    [continueWatchingList, continueSort],
  );

  const activeMultiCount =
    MULTIVIEW_LAYOUTS.find((l) => l.id === multiviewLayout)?.count ?? 6;
  const bottomPad = insets.bottom + TAB_BAR_CONTENT_HEIGHT + 96;

  // Render a single Multiview pane (reused across 2x, 4x, 6x Grid & 1+5 Focus!)
  const renderMultiviewPane = (slotIdx: number, compact = false) => {
    const ch = multiSlots[slotIdx];
    const sIdx = multiStreamIdxs[slotIdx] ?? 0;
    // Unmount multiview players while the fullscreen player is open: an
    // RN Modal does not unmount what is behind it, so up to 9 lite
    // ExoPlayers kept decoding/streaming (decoder + bandwidth + panel
    // connections) against the fullscreen channel — a freeze cause.
    const streamUrl = playerState.visible
      ? undefined
      : wrapLiveUrl(ch?.streams[sIdx]?.url ?? ch?.streams[0]?.url);
    const audioOn = multiAudioSlot === slotIdx;

    return (
      <Pressable
        key={`mv-${slotIdx}`}
        onPress={() => setMultiAudioSlot(slotIdx)}
        style={{
          flex: 1,
          backgroundColor: "#000",
          borderRadius: 10,
          overflow: "hidden",
          borderWidth: audioOn ? 2 : 1,
          borderColor: audioOn ? WATCH_ACCENT : "#262d3d",
        }}
      >
        {streamUrl ? (
          <BhavinPlayerView
            style={{ flex: 1, width: "100%", height: "100%" }}
            url={streamUrl}
            headersJson={headersForUrl(streamUrl)}
            isLive
            liteMode={activeMultiCount >= 3 && activeMultiCount <= 6}
            ultraLite={activeMultiCount >= 7}
            muted={!audioOn}
            aspectMode="stretch"
            pinchZoomEnabled={false}
            cutoutFullscreen={false}
            onPlayerEvent={(ev) => {
              try {
                const m = JSON.parse(ev.nativeEvent.data) as { type?: string };
                if (m.type === "error") handleMultiviewError(slotIdx);
              } catch {
                // ignore
              }
            }}
          />
        ) : (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              padding: 6,
            }}
          >
            <Text
              style={{ color: "#9ca3af", fontSize: 11, textAlign: "center" }}
            >
              Screen {slotIdx + 1} · Tap Pick
            </Text>
          </View>
        )}

        {/* Compact Overlay Controls */}
        <View
          style={{
            position: "absolute",
            left: 4,
            right: 4,
            bottom: 4,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "rgba(0,0,0,0.74)",
            borderRadius: 8,
            paddingHorizontal: 6,
            paddingVertical: 4,
            gap: 4,
          }}
        >
          <Text
            numberOfLines={1}
            style={{
              color: "#fff",
              fontSize: compact ? 9.5 : 11,
              fontWeight: "800",
              flex: 1,
            }}
          >
            {slotIdx + 1}. {ch?.name ?? "Empty"}
          </Text>
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              setMultiAudioSlot(slotIdx);
            }}
            style={{
              padding: 4,
              borderRadius: 999,
              backgroundColor: audioOn ? WATCH_ACCENT : "#374151",
            }}
          >
            {audioOn ? (
              <Volume2 size={11} color="#000" />
            ) : (
              <VolumeX size={11} color="#fff" />
            )}
          </Pressable>
          {multiviewLayout === "1+5" && slotIdx > 0 && ch && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                promoteMultiviewSlotToMain(slotIdx);
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                paddingHorizontal: 5,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: "#f59e0b",
              }}
            >
              <ArrowUp size={10} color="#000" />
              <Text style={{ color: "#000", fontSize: 8.5, fontWeight: "900" }}>
                Main
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              setMultiPickerQuery("");
              setMultiPickerSlot(slotIdx);
            }}
            style={{
              paddingHorizontal: 6,
              paddingVertical: 3,
              borderRadius: 6,
              backgroundColor: "#1f2937",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 9.5, fontWeight: "700" }}>
              Pick
            </Text>
          </Pressable>
          {ch && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                openChannelPlayer(ch);
              }}
              style={{
                padding: 4,
                borderRadius: 6,
                backgroundColor: "#1f2937",
              }}
            >
              <Maximize2 size={11} color="#fff" />
            </Pressable>
          )}
        </View>
      </Pressable>
    );
  };

  // Shared by the phone category chips and the iPad category rail.
  const liveGroupChips = [
    { id: "ALL", label: `All (${visibleChannels.length})` },
    {
      id: "FAVORITES",
      label: `★ Favs${iptvFavoriteIds.length ? ` (${iptvFavoriteIds.length})` : ""}`,
    },
    { id: "RECENT", label: `Recent (${iptvRecentIds.length})` },
    ...visibleGroups.map((g) => ({
      id: g.name,
      label: `${pinnedIptvGroups.includes(g.name) ? "📌 " : ""}${g.name} (${g.count})`,
    })),
    ...Object.entries(iptvFavoriteFolders)
      .filter(([, fids]) => fids.length > 0)
      .map(([fname, fids]) => ({
        id: `FOLDER:${fname}`,
        label: `📁 ${fname} (${fids.length})`,
      })),
  ];

  const openSavedCard = (c: {
    id: string;
    imdbId?: string;
    type: "movie" | "series";
    name: string;
    poster?: string;
    year?: string;
    imdbRating?: string;
  }) => {
    void openCinemaDetail({
      id: c.id,
      imdbId: c.imdbId || c.id,
      type: c.type,
      name: c.name,
      poster: c.poster || "",
      background: c.poster || "",
      year: c.year || "",
      imdbRating: c.imdbRating || "",
      genres: [],
      description: "",
    });
  };

  const copyText = async (text: string, message: string) => {
    if (!text.trim()) {
      showDvrToast("Nothing to copy yet.");
      return;
    }
    await Clipboard.setStringAsync(text);
    showDvrToast(message);
  };

  const toggleSetting = (
    label: string,
    next: boolean,
    apply: (value: boolean) => void,
  ) => {
    apply(next);
    showDvrToast(`${label}: ${next ? "ON" : "OFF"}.`);
  };

  const favouriteChannels = visibleChannels.filter((c) =>
    iptvFavoriteIds.some((id) => channelMatchesId(c, id)),
  );
  const recentChannels = iptvRecentIds
    .map((id) => visibleChannels.find((c) => channelMatchesId(c, id)))
    .filter((c): c is BhavinIptvChannel => Boolean(c));
  const liveNowLines = (list: BhavinIptvChannel[]) =>
    list
      .filter((c) => c.now)
      .map(
        (c) =>
          `${c.name}: ${c.now?.title ?? ""} (${formatClockTime(c.now?.start ?? 0, iptvEpgOffsetHours)}–${formatClockTime(c.now?.stop ?? 0, iptvEpgOffsetHours)})`,
      );
  const upNextLines = (list: BhavinIptvChannel[]) =>
    list
      .filter((c) => c.next)
      .map(
        (c) =>
          `${c.name}: ${c.next?.title ?? ""} (${formatClockTime(c.next?.start ?? 0, iptvEpgOffsetHours)})`,
      );

  const continueNamesText = continueWatchingDisplayed
    .map((cw) => cw.name)
    .join("\n");
  const recentViewNamesText = bhavinRecentCinemaViews
    .map((rv) => rv.name)
    .join("\n");
  const searchResultsText = cinemaSearchDisplay
    ? [
        ...cinemaSearchDisplay.movies.map(
          (c) => `${c.name}${c.year ? ` (${c.year})` : ""} · Movie`,
        ),
        ...cinemaSearchDisplay.series.map(
          (c) => `${c.name}${c.year ? ` (${c.year})` : ""} · Series`,
        ),
      ].join("\n")
    : "";
  const cinemaSummaryText = [
    "Bhavin Cinema summary",
    `Rows: ${orderedCinemaRows.length}`,
    `Watchlist: ${watchlist.length} (${watchlistSummary.text})`,
    `Continue Watching: ${continueWatchingList.length}`,
    `Recently viewed: ${bhavinRecentCinemaViews.length}`,
    `Recent searches: ${bhavinRecentCinemaSearches.length}`,
    `Active profile: ${NUVIO_PROFILES.find((p) => p.id === nuvioProfile)?.label ?? nuvioProfile}`,
  ].join("\n");

  const cinemaDeckActions: BhavinDeckAction[] = [
    {
      id: "watchlist-year",
      label: "Watchlist: Year",
      active: watchlistSort === "year",
      onPress: () => {
        setWatchlistSort("year");
        showDvrToast("Watchlist sorted by year.");
      },
    },
    {
      id: "watchlist-csv",
      label: "Copy watchlist CSV",
      onPress: () =>
        void copyText(
          formatWatchlistCsv(displayedWatchlist),
          "Watchlist CSV copied to clipboard.",
        ),
    },
    {
      id: "watchlist-names",
      label: "Copy watchlist names",
      onPress: () =>
        void copyText(
          formatWatchlistNames(displayedWatchlist),
          "Watchlist names copied to clipboard.",
        ),
    },
    {
      id: "watchlist-share",
      label: "Share watchlist",
      onPress: () => {
        const text = formatWatchlistNames(displayedWatchlist);
        if (!text) {
          showDvrToast("Watchlist is empty.");
          return;
        }
        void Share.share({ message: text }).catch(() => {});
      },
    },
    {
      id: "watchlist-clear-movies",
      label: "Clear Movies in watchlist",
      onPress: () => {
        const next = watchlist.filter((w) => w.type !== "movie");
        if (next.length === watchlist.length) {
          showDvrToast("No movies in watchlist.");
          return;
        }
        replaceWatchlist(next);
        showDvrToast("Movies removed from watchlist.");
      },
    },
    {
      id: "watchlist-clear-series",
      label: "Clear Series in watchlist",
      onPress: () => {
        const next = watchlist.filter((w) => w.type !== "series");
        if (next.length === watchlist.length) {
          showDvrToast("No series in watchlist.");
          return;
        }
        replaceWatchlist(next);
        showDvrToast("Series removed from watchlist.");
      },
    },
    {
      id: "watchlist-oldest",
      label: "Open oldest watchlist title",
      onPress: () => {
        const item = watchlist[watchlist.length - 1];
        if (!item) {
          showDvrToast("Watchlist is empty.");
          return;
        }
        openSavedCard(item);
      },
    },
    {
      id: "watchlist-top",
      label: "Open top-rated watchlist title",
      onPress: () => {
        const item = sortWatchlistItems(watchlist, "rating")[0];
        if (!item) {
          showDvrToast("Watchlist is empty.");
          return;
        }
        openSavedCard(item);
      },
    },
    {
      id: "continue-names",
      label: "Copy Continue Watching names",
      onPress: () =>
        void copyText(
          continueNamesText,
          "Continue Watching names copied to clipboard.",
        ),
    },
    {
      id: "continue-share",
      label: "Share Continue Watching",
      onPress: () => {
        if (!continueNamesText) {
          showDvrToast("Continue Watching is empty.");
          return;
        }
        void Share.share({ message: continueNamesText }).catch(() => {});
      },
    },
    {
      id: "continue-clear-movies",
      label: "Clear Movies in Continue",
      onPress: () => {
        const targets = continueWatchingList.filter(
          (cw) => cw.type === "movie",
        );
        if (targets.length === 0) {
          showDvrToast("No movies in Continue Watching.");
          return;
        }
        for (const cw of targets) removeContinueWatching(cw.id);
        showDvrToast(
          `Removed ${targets.length} movie${targets.length === 1 ? "" : "s"} from Continue Watching.`,
        );
      },
    },
    {
      id: "continue-clear-series",
      label: "Clear Series in Continue",
      onPress: () => {
        const targets = continueWatchingList.filter(
          (cw) => cw.type === "series",
        );
        if (targets.length === 0) {
          showDvrToast("No series in Continue Watching.");
          return;
        }
        for (const cw of targets) removeContinueWatching(cw.id);
        showDvrToast(
          `Removed ${targets.length} series from Continue Watching.`,
        );
      },
    },
    {
      id: "continue-lowest",
      label: "Open lowest progress title",
      onPress: () => {
        const sorted = [...continueWatchingDisplayed].sort(
          (a, b) => continueProgressPct(a) - continueProgressPct(b),
        );
        const first = sorted[0];
        if (!first) {
          showDvrToast("Continue Watching is empty.");
          return;
        }
        openSavedCard(first);
      },
    },
    {
      id: "continue-highest",
      label: "Open highest progress title",
      onPress: () => {
        const sorted = [...continueWatchingDisplayed].sort(
          (a, b) => continueProgressPct(b) - continueProgressPct(a),
        );
        const first = sorted[0];
        if (!first) {
          showDvrToast("Continue Watching is empty.");
          return;
        }
        openSavedCard(first);
      },
    },
    {
      id: "recent-views-share",
      label: "Share Recently Viewed",
      onPress: () => {
        if (!recentViewNamesText) {
          showDvrToast("Recently Viewed is empty.");
          return;
        }
        void Share.share({ message: recentViewNamesText }).catch(() => {});
      },
    },
    {
      id: "recent-searches-trim",
      label: "Trim recent searches to 3",
      onPress: () => {
        if (bhavinRecentCinemaSearches.length <= 3) {
          showDvrToast("Three or fewer recent searches, nothing to trim.");
          return;
        }
        setRecentCinemaSearches(bhavinRecentCinemaSearches.slice(0, 3));
        showDvrToast("Recent searches trimmed to 3.");
      },
    },
    {
      id: "recent-searches-run",
      label: "Run first recent search",
      onPress: () => {
        const q = bhavinRecentCinemaSearches[0];
        if (!q) {
          showDvrToast("No recent searches yet.");
          return;
        }
        setCinemaQuery(q);
        void runCinemaSearch(q);
      },
    },
    {
      id: "search-imdb",
      label: "Search IMDb",
      onPress: () => {
        const q = cinemaQuery.trim();
        if (!q) {
          showDvrToast("Type a movie or series name first.");
          return;
        }
        void Linking.openURL(
          `https://www.imdb.com/find/?q=${encodeURIComponent(q)}`,
        ).catch(() => {});
      },
    },
    {
      id: "search-share",
      label: "Share search results",
      onPress: () => {
        if (!searchResultsText) {
          showDvrToast("No search results to share yet.");
          return;
        }
        void Share.share({ message: searchResultsText }).catch(() => {});
      },
    },
    {
      id: "pick-movie",
      label: "Pick a movie",
      onPress: () => {
        const card = pickRandomFromRows(
          (orderedCinemaRows.length > 0 ? orderedCinemaRows : cinemaRows).map(
            (row) => ({
              items: row.items.filter((item) => item.type === "movie"),
            }),
          ),
        );
        if (!card) {
          showDvrToast("No movies loaded yet.");
          return;
        }
        void openCinemaDetail(card);
      },
    },
    {
      id: "pick-series",
      label: "Pick a series",
      onPress: () => {
        const card = pickRandomFromRows(
          (orderedCinemaRows.length > 0 ? orderedCinemaRows : cinemaRows).map(
            (row) => ({
              items: row.items.filter((item) => item.type === "series"),
            }),
          ),
        );
        if (!card) {
          showDvrToast("No series loaded yet.");
          return;
        }
        void openCinemaDetail(card);
      },
    },
    {
      id: "cinema-summary",
      label: "Copy cinema summary",
      onPress: () =>
        void copyText(cinemaSummaryText, "Cinema summary copied to clipboard."),
    },
  ];

  const detailTitle = detailMeta?.name || detailCard?.name || "";
  const detailYear = detailMeta?.year || detailCard?.year || "";
  const detailImdb = detailMeta?.imdbId || detailCard?.imdbId || "";
  const detailDeckActions: BhavinDeckAction[] = [
    {
      id: "detail-trakt",
      label: "Open Trakt",
      disabled: !/^tt\d+$/i.test(detailImdb),
      onPress: () => {
        if (!/^tt\d+$/i.test(detailImdb)) return;
        void Linking.openURL(
          `https://trakt.tv/search/imdb/${detailImdb}`,
        ).catch(() => {});
      },
    },
    {
      id: "detail-tmdb",
      label: "Open TMDB",
      disabled: !detailTitle,
      onPress: () => {
        if (!detailTitle) return;
        void Linking.openURL(
          `https://www.themoviedb.org/search?query=${encodeURIComponent(detailTitle)}`,
        ).catch(() => {});
      },
    },
    {
      id: "detail-google",
      label: "Search Google",
      disabled: !detailTitle,
      onPress: () => {
        if (!detailTitle) return;
        void Linking.openURL(
          `https://www.google.com/search?q=${encodeURIComponent(`${detailTitle} ${detailYear}`.trim())}`,
        ).catch(() => {});
      },
    },
    {
      id: "detail-simkl-hold",
      label: "Simkl Hold (series)",
      disabled: detailCard?.type !== "series" || !simklConnected,
      onPress: async () => {
        if (detailCard?.type !== "series") return;
        if (!simklConnected) {
          showDvrToast("Connect Simkl in Servers & Settings first.");
          return;
        }
        if (simklSyncBusy) return;
        const title = detailMeta?.name || detailCard.name;
        setSimklSyncBusy("hold");
        const res = await simklAddToList(
          {
            imdbId: detailMeta?.imdbId || detailCard.imdbId,
            fallbackId: detailCard.id,
            type: "series",
            title,
          },
          "hold",
        );
        setSimklSyncBusy(null);
        showDvrToast(
          res.ok
            ? `Simkl: "${title}" moved to hold.`
            : (res.error ?? "Could not update Simkl."),
        );
      },
    },
    {
      id: "detail-copy-cast",
      label: "Copy cast",
      onPress: () => {
        const cast = (detailMeta?.cast ?? [])
          .map((member) => (typeof member === "string" ? member : member.name))
          .filter(Boolean);
        void copyText(cast.join("\n"), "Cast copied to clipboard.");
      },
    },
    {
      id: "detail-copy-genres",
      label: "Copy genres",
      onPress: () => {
        const genres = detailMeta?.genres ?? detailCard?.genres ?? [];
        void copyText(genres.join("\n"), "Genres copied to clipboard.");
      },
    },
    {
      id: "detail-copy-directors",
      label: "Copy directors",
      onPress: () => {
        const directors = Array.from(
          new Set([
            ...(detailMeta?.directors ?? []).map((d) => d.name),
            ...(detailMeta?.director ?? []),
          ]),
        );
        void copyText(directors.join("\n"), "Directors copied to clipboard.");
      },
    },
    {
      id: "detail-imdb-reviews",
      label: "IMDb reviews",
      disabled: !/^tt\d+$/i.test(detailImdb),
      onPress: () => {
        if (!/^tt\d+$/i.test(detailImdb)) return;
        void Linking.openURL(
          `https://www.imdb.com/title/${detailImdb}/reviews`,
        ).catch(() => {});
      },
    },
  ];

  const liveDeckActions: BhavinDeckAction[] = [
    {
      id: "sort-number",
      label: "Channels: Number",
      active: iptvSortMode === "num",
      onPress: () => {
        setIptvSortMode("num");
        showDvrToast("Channels sorted by number.");
      },
    },
    {
      id: "adult-lock",
      label: `Adult lock: ${iptvLockAdult ? "ON" : "OFF"}`,
      active: iptvLockAdult,
      onPress: () => {
        if (kidsProfileActive) {
          showDvrToast("Kids profile keeps the adult lock on.");
          return;
        }
        const next = !iptvLockAdult;
        useBhavinSettings.getState().setIptvLockAdult(next);
        showDvrToast(`Adult lock: ${next ? "ON" : "OFF"}.`);
      },
    },
    {
      id: "clear-search",
      label: "Clear search",
      onPress: () => {
        setIptvQuery("");
        showDvrToast("Channel search cleared.");
      },
    },
    {
      id: "clear-hidden",
      label: "Clear hidden channels & groups",
      onPress: () => {
        resetHiddenIptvChannels();
        useBhavinSettings.getState().setHiddenIptvGroups([]);
        showDvrToast("Hidden channels and groups cleared.");
      },
    },
    {
      id: "copy-fav-names",
      label: "Copy favourite names",
      onPress: () =>
        void copyText(
          favouriteChannels.map((c) => c.name).join("\n"),
          "Favourite channel names copied to clipboard.",
        ),
    },
    {
      id: "copy-recent-names",
      label: "Copy recent names",
      onPress: () =>
        void copyText(
          recentChannels.map((c) => c.name).join("\n"),
          "Recent channel names copied to clipboard.",
        ),
    },
    {
      id: "copy-reminders",
      label: "Copy reminders",
      onPress: () =>
        void copyText(
          iptvReminders
            .map(
              (r) =>
                `${r.channelName}: ${r.title} @ ${formatClockTime(r.startSec, iptvEpgOffsetHours)}`,
            )
            .join("\n"),
          "Reminders copied to clipboard.",
        ),
    },
    {
      id: "open-first-fav",
      label: "Open first favourite",
      disabled: favouriteChannels.length === 0,
      onPress: () => {
        const ch = favouriteChannels[0];
        if (ch) openChannelPlayer(ch);
      },
    },
    {
      id: "open-first-recent",
      label: "Open first recent",
      disabled: recentChannels.length === 0,
      onPress: () => {
        const ch = recentChannels[0];
        if (ch) openChannelPlayer(ch);
      },
    },
    {
      id: "random-fav",
      label: "Random favourite",
      disabled: favouriteChannels.length === 0,
      onPress: () => {
        const ch = pickRandomFromRows([{ items: favouriteChannels }]);
        if (ch) openChannelPlayer(ch);
      },
    },
    {
      id: "random-current",
      label: "Random in current list",
      disabled: filteredChannels.length === 0,
      onPress: () => {
        const ch = pickRandomFromRows([{ items: filteredChannels }]);
        if (ch) openChannelPlayer(ch);
      },
    },
    {
      id: "copy-groups",
      label: "Copy group names",
      onPress: () =>
        void copyText(
          Array.from(
            new Set(visibleChannels.map((c) => c.group).filter(Boolean)),
          )
            .sort()
            .join("\n"),
          "Channel group names copied to clipboard.",
        ),
    },
    {
      id: "copy-live-now",
      label: "Copy live now list",
      onPress: () =>
        void copyText(
          liveNowLines(filteredChannels).join("\n"),
          "Live now list copied to clipboard.",
        ),
    },
    {
      id: "copy-up-next",
      label: "Copy up next list",
      onPress: () =>
        void copyText(
          upNextLines(filteredChannels).join("\n"),
          "Up next list copied to clipboard.",
        ),
    },
    {
      id: "copy-summary",
      label: "Copy Live TV summary",
      onPress: () =>
        void copyText(
          [
            "Bhavin Live TV summary",
            `Channels: ${visibleChannels.length} total · ${filteredChannels.length} showing`,
            `Groups: ${visibleGroups.length} · Favourites: ${iptvFavoriteIds.length} · Recent: ${iptvRecentIds.length}`,
            `Reminders: ${iptvReminders.length} · Live EPG: ${visibleChannels.filter((c) => c.now).length} · Up next: ${visibleChannels.filter((c) => c.next).length}`,
            `Hidden channels: ${iptvHiddenChannelNames.length} · Hidden groups: ${iptvHiddenGroups.length}`,
          ].join("\n"),
          "Live TV summary copied to clipboard.",
        ),
    },
    {
      id: "toggle-epg",
      label: `EPG rows: ${iptvShowEpg ? "ON" : "OFF"}`,
      active: iptvShowEpg,
      onPress: () =>
        toggleSetting(
          "EPG rows",
          !iptvShowEpg,
          useBhavinSettings.getState().setIptvShowEpg,
        ),
    },
    {
      id: "toggle-clean-names",
      label: `Clean names: ${iptvCleanChannelNames ? "ON" : "OFF"}`,
      active: iptvCleanChannelNames,
      onPress: () =>
        toggleSetting(
          "Clean channel names",
          !iptvCleanChannelNames,
          useBhavinSettings.getState().setIptvCleanChannelNames,
        ),
    },
    {
      id: "toggle-catchup",
      label: `Catch-up: ${iptvCatchupEnabled ? "ON" : "OFF"}`,
      active: iptvCatchupEnabled,
      onPress: () =>
        toggleSetting(
          "Catch-up TV",
          !iptvCatchupEnabled,
          useBhavinSettings.getState().setIptvCatchupEnabled,
        ),
    },
    {
      id: "toggle-low-latency",
      label: `Low latency: ${iptvLowLatency ? "ON" : "OFF"}`,
      active: iptvLowLatency,
      onPress: () =>
        toggleSetting(
          "Low latency",
          !iptvLowLatency,
          useBhavinSettings.getState().setIptvLowLatency,
        ),
    },
    {
      id: "toggle-timeshift",
      label: `Timeshift: ${iptvTimeshiftEnabled ? "ON" : "OFF"}`,
      active: iptvTimeshiftEnabled,
      onPress: () =>
        toggleSetting(
          "Timeshift",
          !iptvTimeshiftEnabled,
          useBhavinSettings.getState().setIptvTimeshiftEnabled,
        ),
    },
  ];

  const epgDeckActions: BhavinDeckAction[] = [
    {
      id: "epg-refresh",
      label: "Reload 24h guide",
      onPress: () => {
        setEpgGrid24h({});
        setEpgGridLoaded(false);
        showDvrToast("Reloading 24-hour EPG...");
      },
    },
    {
      id: "epg-csv",
      label: "Copy guide CSV",
      onPress: () => {
        const esc = (value: string) => `"${value.replace(/"/g, '""')}"`;
        const lines = ["channel,start,stop,title"];
        for (const ch of epgFilteredChannels) {
          for (const p of epgGrid24h[ch.id] ?? []) {
            lines.push(
              [
                esc(ch.name),
                esc(formatClockTime(p.start, iptvEpgOffsetHours)),
                esc(formatClockTime(p.stop, iptvEpgOffsetHours)),
                esc(p.title),
              ].join(","),
            );
          }
        }
        if (lines.length === 1) {
          showDvrToast("No guide entries to copy yet.");
          return;
        }
        void copyText(lines.join("\n"), "EPG guide CSV copied to clipboard.");
      },
    },
    {
      id: "epg-share-now",
      label: "Share live now list",
      onPress: () => {
        const text = liveNowLines(epgFilteredChannels).join("\n");
        if (!text) {
          showDvrToast("No live guide entries to share yet.");
          return;
        }
        void Share.share({ message: text }).catch(() => {});
      },
    },
    {
      id: "epg-favourites-only",
      label: "Favourites only",
      active: epgFavouritesOnly,
      onPress: () => {
        setEpgFavouritesOnly((v) => !v);
        showDvrToast(
          !epgFavouritesOnly
            ? "EPG shows favourite channels only."
            : "EPG shows all channels.",
        );
      },
    },
    {
      id: "epg-clear-search",
      label: "Clear EPG search",
      onPress: () => {
        setEpgQuery("");
        showDvrToast("EPG search cleared.");
      },
    },
    {
      id: "epg-summary",
      label: "Copy EPG summary",
      onPress: () =>
        void copyText(
          [
            "Bhavin EPG summary",
            `Channels in guide: ${epgFilteredChannels.length}`,
            `Live now: ${epgFilteredChannels.filter((c) => c.now).length}`,
            `Favourites: ${iptvFavoriteIds.length}${epgFavouritesOnly ? " (filter on)" : ""}`,
            `Loaded schedules: ${Object.keys(epgGrid24h).length}`,
          ].join("\n"),
          "EPG summary copied to clipboard.",
        ),
    },
  ];

  const epgProgrammeLine = (p: BhavinEpgProgramme) =>
    `${p.title} · ${formatClockTime(p.start, iptvEpgOffsetHours)}–${formatClockTime(p.stop, iptvEpgOffsetHours)}${epgModalChannel ? ` · ${epgModalChannel.name}` : ""}`;
  const epgNowProg =
    epgTimeline.find((p) => p.isLive) ??
    [...epgTimeline]
      .sort((a, b) => a.start - b.start)
      .find((p) => p.stop > nowSec) ??
    null;
  const epgNextProg =
    [...epgTimeline]
      .sort((a, b) => a.start - b.start)
      .find((p) => p.start > nowSec) ?? null;
  const epgNowReminded = Boolean(
    epgNowProg &&
      epgModalChannel &&
      iptvReminders.some(
        (r) => r.id === `${epgModalChannel.id}:${epgNowProg.start}`,
      ),
  );
  const epgModalDeckActions: BhavinDeckAction[] = [
    {
      id: "guide-copy-now",
      label: "Copy now programme",
      disabled: !epgNowProg,
      onPress: () => {
        if (!epgNowProg) return;
        void copyText(
          epgProgrammeLine(epgNowProg),
          "Now programme copied to clipboard.",
        );
      },
    },
    {
      id: "guide-copy-next",
      label: "Copy next programme",
      disabled: !epgNextProg,
      onPress: () => {
        if (!epgNextProg) return;
        void copyText(
          epgProgrammeLine(epgNextProg),
          "Next programme copied to clipboard.",
        );
      },
    },
    {
      id: "guide-share-now",
      label: "Share now programme",
      disabled: !epgNowProg,
      onPress: () => {
        if (!epgNowProg) return;
        void Share.share({ message: epgProgrammeLine(epgNowProg) }).catch(
          () => {},
        );
      },
    },
    {
      id: "guide-remind-now",
      label: epgNowReminded ? "Remove now reminder" : "Remind now programme",
      active: epgNowReminded,
      disabled: !epgNowProg || !epgModalChannel,
      onPress: () => {
        if (!epgNowProg || !epgModalChannel) return;
        toggleIptvReminder({
          id: `${epgModalChannel.id}:${epgNowProg.start}`,
          channelId: epgModalChannel.id,
          channelName: epgModalChannel.name,
          title: epgNowProg.title,
          startSec: epgNowProg.start,
        });
        showDvrToast(
          epgNowReminded
            ? "Reminder removed."
            : `Reminder set for "${epgNowProg.title}".`,
        );
      },
    },
    {
      id: "guide-copy-titles",
      label: "Copy all programme titles",
      onPress: () =>
        void copyText(
          epgTimeline.map((p) => p.title).join("\n"),
          "Programme titles copied to clipboard.",
        ),
    },
  ];

  const dvrSummaryText = [
    "Bhavin DVR summary",
    `Server recordings: ${serverRecordings.length}`,
    `Recording: ${serverRecordings.filter((r) => r.status === "recording").length} · Scheduled: ${serverRecordings.filter((r) => r.status === "scheduled").length} · Done: ${serverRecordings.filter((r) => r.status === "completed").length} · Failed: ${serverRecordings.filter((r) => r.status === "failed").length}`,
    `Local PVR: ${localRecordings.length}`,
    `Series auto-record rules: ${seriesRules.length}`,
  ].join("\n");
  const dvrDeckActions: BhavinDeckAction[] = [
    {
      id: "dvr-failed",
      label: "Copy failed recordings",
      onPress: () =>
        void copyText(
          formatDvrLibraryText(
            serverRecordings.filter((r) => r.status === "failed"),
          ),
          "Failed recordings copied to clipboard.",
        ),
    },
    {
      id: "dvr-series-rules",
      label: "Copy series rules",
      onPress: () =>
        void copyText(
          seriesRules
            .map(
              (rule) =>
                `${rule.keyword}${rule.channel_name ? ` — ${rule.channel_name}` : ""}`,
            )
            .join("\n"),
          "Series auto-record rules copied to clipboard.",
        ),
    },
    {
      id: "dvr-local",
      label: "Copy local PVR list",
      onPress: () =>
        void copyText(
          localRecordings
            .map(
              (r) => `${r.name} (${(r.bytes / (1024 * 1024)).toFixed(1)} MB)`,
            )
            .join("\n"),
          "Local PVR recordings copied to clipboard.",
        ),
    },
    {
      id: "dvr-hide-failed",
      label: `Hide failed: ${dvrHideFailed ? "ON" : "OFF"}`,
      active: dvrHideFailed,
      onPress: () => {
        setDvrHideFailed((v) => !v);
        showDvrToast(
          !dvrHideFailed
            ? "Failed recordings hidden."
            : "Failed recordings shown.",
        );
      },
    },
    {
      id: "dvr-summary",
      label: "Copy DVR summary",
      onPress: () =>
        void copyText(dvrSummaryText, "DVR summary copied to clipboard."),
    },
    {
      id: "dvr-clear-search",
      label: "Clear DVR search",
      onPress: () => {
        setDvrQuery("");
        showDvrToast("DVR search cleared.");
      },
    },
    {
      id: "dvr-share-summary",
      label: "Share DVR summary",
      onPress: () => {
        void Share.share({ message: dvrSummaryText }).catch(() => {});
      },
    },
  ];

  const librarySummaryText = `${visibleChannels.length} channels · ${iptvFavoriteIds.length} favourites · ${continueWatchingList.length} continue watching · ${watchlist.length} watchlist · ${localRecordings.length} device PVR · ${serverRecordings.length} cloud DVR`;
  const dashboardDeckActions: BhavinDeckAction[] = [
    {
      id: "dash-copy-continue",
      label: "Copy Continue Watching",
      onPress: () =>
        void copyText(
          continueNamesText,
          "Continue Watching copied to clipboard.",
        ),
    },
    {
      id: "dash-copy-watchlist",
      label: "Copy Watchlist",
      onPress: () =>
        void copyText(
          formatWatchlistNames(watchlist),
          "Watchlist copied to clipboard.",
        ),
    },
    {
      id: "dash-share-library",
      label: "Share library summary",
      onPress: () => {
        void Share.share({ message: librarySummaryText }).catch(() => {});
      },
    },
    {
      id: "dash-random-continue",
      label: "Open random Continue title",
      disabled: continueWatchingDisplayed.length === 0,
      onPress: () => {
        const item = pickRandomFromRows([{ items: continueWatchingDisplayed }]);
        if (!item) {
          showDvrToast("Continue Watching is empty.");
          return;
        }
        openSavedCard(item);
      },
    },
    {
      id: "dash-random-watchlist",
      label: "Open random Watchlist title",
      disabled: watchlist.length === 0,
      onPress: () => {
        const item = pickRandomFromRows([{ items: watchlist }]);
        if (!item) {
          showDvrToast("Watchlist is empty.");
          return;
        }
        openSavedCard(item);
      },
    },
    {
      id: "dash-top-history",
      label: "Copy top 5 history titles",
      onPress: () =>
        void copyText(
          dashHistory
            .slice(0, 5)
            .map((item) => item.movie?.title ?? item.show?.title ?? "Untitled")
            .join("\n"),
          "Top 5 history titles copied to clipboard.",
        ),
    },
  ];

  // Bhavin Power Hub: 550+ tools built from live data, toggles and presets.
  const buildHubActions = () => {
    const st = useBhavinSettings.getState();
    const qs = useQueue.getState();
    const appSt = useApp.getState();
    const historyItems = usePlayHistory.getState().history;
    const pickOne = <T,>(list: T[]): T | null =>
      list.length === 0
        ? null
        : (list[Math.floor(Math.random() * list.length)] ?? null);
    const fmtDate = (ms: number) =>
      ms > 0 ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "";
    const fmtEpoch = (ts: number) => fmtDate(ts > 1e12 ? ts : ts * 1000);
    const fmtDur = (sec: number) =>
      sec > 0
        ? `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`
        : "";
    const mb = (bytes: number) => ((bytes || 0) / 1048576).toFixed(1);

    const ds = (
      id: string,
      title: string,
      category: HubCategory,
      columns: string[],
      rows: (string | number)[][],
    ): HubDataset => ({ id, title, category, columns, rows });

    const watchMovies = watchlist.filter((w) => w.type === "movie");
    const watchSeries = watchlist.filter((w) => w.type === "series");
    const contMovies = continueWatchingDisplayed.filter(
      (c) => c.type === "movie",
    );
    const contSeries = continueWatchingDisplayed.filter(
      (c) => c.type === "series",
    );
    const searchMovies = cinemaSearchDisplay?.movies ?? [];
    const searchSeries = cinemaSearchDisplay?.series ?? [];
    const cinemaMovieCards = orderedCinemaRows
      .flatMap((row) => row.items)
      .filter((c) => c.type === "movie");
    const cinemaSeriesCards = orderedCinemaRows
      .flatMap((row) => row.items)
      .filter((c) => c.type === "series");
    const liveNowChannels = visibleChannels.filter((c) => c.now);
    const sportChannels = filteredChannels.filter((c) =>
      /sport|espn|cricket|football|soccer|tennis|nba|wwe|f1|motogp/i.test(
        `${c.group} ${c.name}`,
      ),
    );
    const channelRow = (id: string): (string | number)[] => {
      const ch = visibleChannels.find((c) => channelMatchesId(c, id));
      return ch ? [ch.name, ch.num, ch.group] : [id, "", ""];
    };
    const queued = qs.queue;
    const startIdx = qs.currentIndex ?? -1;
    const upcomingQueue = queued.slice(startIdx + 1);
    const queueRow = (t: (typeof queued)[number], index: number) => [
      startIdx + index + 2,
      t.title ?? "",
      t.artist ?? "",
      t.album ?? "",
      fmtDur(Math.round(t.duration ?? 0)),
    ];

    const datasets: HubDataset[] = [
      ds(
        "watchlist",
        "Watchlist",
        "Cinema",
        ["Name", "Type", "Year", "IMDb"],
        watchlist.map((w) => [
          w.name,
          w.type,
          w.year ?? "",
          w.imdbRating ?? "",
        ]),
      ),
      ds(
        "watchlist-movies",
        "Watchlist Movies",
        "Cinema",
        ["Name", "Year", "IMDb"],
        watchMovies.map((w) => [w.name, w.year ?? "", w.imdbRating ?? ""]),
      ),
      ds(
        "watchlist-series",
        "Watchlist Series",
        "Cinema",
        ["Name", "Year", "IMDb"],
        watchSeries.map((w) => [w.name, w.year ?? "", w.imdbRating ?? ""]),
      ),
      ds(
        "continue",
        "Continue Watching",
        "Cinema",
        ["Name", "Type", "Progress", "Updated"],
        continueWatchingList.map((c) => [
          c.name,
          c.type,
          c.durationMs > 0
            ? `${Math.round((c.positionMs / c.durationMs) * 100)}%`
            : "",
          fmtDate(c.updatedAt),
        ]),
      ),
      ds(
        "continue-movies",
        "Continue Watching Movies",
        "Cinema",
        ["Name", "Progress", "Updated"],
        contMovies.map((c) => [
          c.name,
          c.durationMs > 0
            ? `${Math.round((c.positionMs / c.durationMs) * 100)}%`
            : "",
          fmtDate(c.updatedAt),
        ]),
      ),
      ds(
        "continue-series",
        "Continue Watching Series",
        "Cinema",
        ["Name", "Progress", "Updated"],
        contSeries.map((c) => [
          c.name,
          c.durationMs > 0
            ? `${Math.round((c.positionMs / c.durationMs) * 100)}%`
            : "",
          fmtDate(c.updatedAt),
        ]),
      ),
      ds(
        "recent-views",
        "Recently Viewed",
        "Cinema",
        ["Name", "Type", "Year", "IMDb"],
        bhavinRecentCinemaViews.map((r) => [
          r.name,
          r.type,
          r.year,
          r.imdbRating,
        ]),
      ),
      ds(
        "recent-searches",
        "Recent Searches",
        "Cinema",
        ["Query"],
        bhavinRecentCinemaSearches.map((q) => [q]),
      ),
      ds(
        "search-results",
        "Search Results",
        "Cinema",
        ["Name", "Type", "Year"],
        [
          ...searchMovies.map((c) => [c.name, "Movie", c.year]),
          ...searchSeries.map((c) => [c.name, "Series", c.year]),
        ],
      ),
      ds(
        "cinema-rows",
        "Cinema Rows",
        "Cinema",
        ["Row", "Type", "Items"],
        orderedCinemaRows.map((r) => [r.title, r.type, r.items.length]),
      ),
      ds(
        "profiles",
        "Cinema Profiles",
        "Cinema",
        ["Profile", "Status"],
        NUVIO_PROFILES.map((p) => [
          p.label,
          p.id === nuvioProfile ? "Active" : "Available",
        ]),
      ),
      ds(
        "epg-channels",
        "Guide Channels",
        "EPG",
        ["Name", "Group"],
        epgFilteredChannels.map((c) => [c.name, c.group]),
      ),
      ds(
        "epg-schedule",
        "Guide Schedule",
        "EPG",
        ["Time", "Programme", "Description"],
        epgTimeline.map((p) => [
          formatClockTime(p.start, iptvEpgOffsetHours),
          p.title,
          p.desc ?? "",
        ]),
      ),
      ds(
        "favourites",
        "Favourite Channels",
        "Live TV",
        ["Name", "Number", "Group"],
        iptvFavoriteIds.map(channelRow),
      ),
      ds(
        "recent-channels",
        "Recent Channels",
        "Live TV",
        ["Name", "Number", "Group"],
        iptvRecentIds.map(channelRow),
      ),
      ds(
        "reminders",
        "Channel Reminders",
        "Live TV",
        ["Title", "Channel", "Start"],
        iptvReminders.map((r) => [
          r.title,
          r.channelName,
          formatClockTime(r.startSec, iptvEpgOffsetHours),
        ]),
      ),
      ds(
        "visible-channels",
        "Channel List",
        "Live TV",
        ["Number", "Name", "Group", "Quality"],
        visibleChannels.map((c) => [c.num, c.name, c.group, c.quality]),
      ),
      ds(
        "channel-groups",
        "Channel Groups",
        "Live TV",
        ["Group", "Channels"],
        visibleGroups.map((g) => [g.name, g.count]),
      ),
      ds(
        "live-now",
        "Live Now",
        "Live TV",
        ["Channel", "Now Playing", "Start", "End"],
        liveNowChannels.map((c) => [
          c.name,
          c.now?.title ?? "",
          formatClockTime(c.now?.start ?? 0, iptvEpgOffsetHours),
          formatClockTime(c.now?.stop ?? 0, iptvEpgOffsetHours),
        ]),
      ),
      ds(
        "up-next",
        "Up Next on TV",
        "Live TV",
        ["Channel", "Next Programme", "Start"],
        visibleChannels
          .filter((c) => c.next)
          .map((c) => [
            c.name,
            c.next?.title ?? "",
            formatClockTime(c.next?.start ?? 0, iptvEpgOffsetHours),
          ]),
      ),
      ds(
        "hidden-channels",
        "Hidden Channels",
        "Live TV",
        ["Name"],
        iptvHiddenChannelNames.map((n) => [n]),
      ),
      ds(
        "hidden-groups",
        "Hidden Groups",
        "Live TV",
        ["Group"],
        iptvHiddenGroups.map((n) => [n]),
      ),
      ds(
        "multiview-presets",
        "Multiview Presets",
        "Live TV",
        ["Name", "Layout", "Channels", "Saved"],
        savedMultiviewPresets.map((p) => [
          p.name,
          p.layout,
          p.channelIds.length,
          fmtDate(p.savedAt),
        ]),
      ),
      ds(
        "dvr-cloud",
        "Cloud DVR Recordings",
        "DVR",
        ["Title", "Channel", "Status", "Start", "MB"],
        serverRecordings.map((r) => [
          r.title,
          r.channel_name,
          r.status,
          fmtEpoch(r.start_ts),
          mb(r.bytes),
        ]),
      ),
      ds(
        "dvr-local",
        "Device PVR Recordings",
        "DVR",
        ["Name", "MB", "Modified"],
        localRecordings.map((r) => [
          r.name,
          mb(r.bytes),
          fmtDate(r.modifiedMs),
        ]),
      ),
      ds(
        "series-rules",
        "Series Auto-Record Rules",
        "DVR",
        ["Keyword", "Channel", "Padding", "Enabled"],
        seriesRules.map((r) => [
          r.keyword,
          r.channel_name ?? "Any channel",
          r.padding_min,
          r.enabled ? "On" : "Off",
        ]),
      ),
      ds(
        "queue",
        "Music Queue",
        "Music",
        ["#", "Title", "Artist", "Album", "Length"],
        queued.map((t, i) => [
          i + 1,
          t.title ?? "",
          t.artist ?? "",
          t.album ?? "",
          fmtDur(Math.round(t.duration ?? 0)),
        ]),
      ),
      ds(
        "upcoming",
        "Upcoming Queue",
        "Music",
        ["#", "Title", "Artist", "Album", "Length"],
        upcomingQueue.map((t, i) => queueRow(t, i)),
      ),
      ds(
        "recently-played",
        "Recently Played",
        "Music",
        ["Title", "Artist", "Album", "Played"],
        historyItems.map((p) => [
          p.title ?? "",
          p.artist ?? "",
          p.album ?? "",
          fmtDate(p.playedAt),
        ]),
      ),
      ds(
        "favourite-folders",
        "Favourite Folders",
        "Data",
        ["Folder", "Channels"],
        Object.entries(iptvFavoriteFolders)
          .filter(([, ids]) => ids.length > 0)
          .map(([name, ids]) => [name, ids.length]),
      ),
    ];

    const shareDatasetIds = [
      "watchlist",
      "continue",
      "favourites",
      "reminders",
      "search-results",
      "live-now",
      "recent-channels",
      "multiview-presets",
      "dvr-cloud",
      "queue",
      "upcoming",
      "recently-played",
    ];

    const hubCopy = async (text: string, label: string) => {
      if (!text.trim()) return "Nothing to copy yet.";
      await Clipboard.setStringAsync(text);
      return `Copied: ${label}`;
    };
    const hubShare = async (text: string, label: string) => {
      if (!text.trim()) return "Nothing to share yet.";
      void Share.share({ message: text, title: label }).catch(() => {});
      return `Share sheet: ${label}`;
    };

    const openTitleNow = (item: {
      id: string;
      imdbId?: string;
      type: "movie" | "series";
      name: string;
      poster?: string;
      year?: string;
      imdbRating?: string;
    }) => {
      setHubOpen(false);
      openSavedCard(item);
    };
    const openCloudRec = (rec: BhavinDvrRecording) => {
      if (!rec.playUrl) return;
      trailerOpenRef.current = false;
      setSmartTubeState({ visible: false });
      setPlayerState({
        visible: true,
        title: rec.title,
        subtitle: `Cloud DVR · ${rec.channel_name} · ${mb(rec.bytes)} MB`,
        isLive: false,
        sources: [
          {
            url: rec.playUrl,
            label: `Cloud DVR · ${mb(rec.bytes)} MB`,
            subtitle: rec.channel_name,
            quality: "DVR",
          },
        ],
        initialSourceIdx: 0,
        startPositionMs: 0,
        externalSubtitles: [],
      });
    };
    const openLocalRec = (lrec: BhavinLocalRecording) => {
      trailerOpenRef.current = false;
      setSmartTubeState({ visible: false });
      setPlayerState({
        visible: true,
        title: lrec.name.replace(/\.ts$/i, ""),
        subtitle: `Device PVR · ${mb(lrec.bytes)} MB`,
        isLive: false,
        sources: [
          {
            url: lrec.uri,
            label: `Local PVR · ${mb(lrec.bytes)} MB`,
            subtitle: "Movies/BhavinPVR",
            quality: "PVR",
          },
        ],
        initialSourceIdx: 0,
        startPositionMs: 0,
        externalSubtitles: [],
      });
    };
    const pickTitle = (label: string, list: typeof watchlist) => {
      const item = pickOne(list);
      if (!item) return `No ${label} available.`;
      openTitleNow(item);
      return undefined;
    };
    const pickChannel = (label: string, list: BhavinIptvChannel[]) => {
      const ch = pickOne(list);
      if (!ch) return `No ${label} channel available.`;
      setHubOpen(false);
      openChannelPlayer(ch);
      return undefined;
    };
    const byRating = (dir: 1 | -1) =>
      [...watchlist].sort(
        (a, b) =>
          dir *
          ((Number.parseFloat(a.imdbRating ?? "") || 0) -
            (Number.parseFloat(b.imdbRating ?? "") || 0)),
      )[0];
    const byYear = (dir: 1 | -1) =>
      [...watchlist].sort(
        (a, b) =>
          dir *
          ((Number.parseInt(a.year ?? "", 10) || 0) -
            (Number.parseInt(b.year ?? "", 10) || 0)),
      )[0];

    const picks: HubPickAction[] = [
      {
        id: "watchlist-random",
        category: "Cinema",
        title: "Open random Watchlist title",
        run: () => pickTitle("Watchlist titles", watchlist),
      },
      {
        id: "watchlist-movie",
        category: "Cinema",
        title: "Open random Watchlist movie",
        run: () => pickTitle("Watchlist movies", watchMovies),
      },
      {
        id: "watchlist-series",
        category: "Cinema",
        title: "Open random Watchlist series",
        run: () => pickTitle("Watchlist series", watchSeries),
      },
      {
        id: "watchlist-oldest",
        category: "Cinema",
        title: "Open oldest Watchlist title",
        run: () => {
          const item = byYear(1);
          if (!item) return "Watchlist is empty.";
          openTitleNow(item);
          return undefined;
        },
      },
      {
        id: "watchlist-newest",
        category: "Cinema",
        title: "Open newest Watchlist title",
        run: () => {
          const item = byYear(-1);
          if (!item) return "Watchlist is empty.";
          openTitleNow(item);
          return undefined;
        },
      },
      {
        id: "watchlist-top",
        category: "Cinema",
        title: "Open top-rated Watchlist title",
        run: () => {
          const item = byRating(-1);
          if (!item) return "Watchlist is empty.";
          openTitleNow(item);
          return undefined;
        },
      },
      {
        id: "watchlist-low",
        category: "Cinema",
        title: "Open lowest-rated Watchlist title",
        run: () => {
          const item = byRating(1);
          if (!item) return "Watchlist is empty.";
          openTitleNow(item);
          return undefined;
        },
      },
      {
        id: "watchlist-first",
        category: "Cinema",
        title: "Open first Watchlist title",
        run: () => pickTitle("Watchlist titles", watchlist.slice(0, 1)),
      },
      {
        id: "watchlist-last",
        category: "Cinema",
        title: "Open last Watchlist title",
        run: () => pickTitle("Watchlist titles", watchlist.slice(-1)),
      },
      {
        id: "continue-random",
        category: "Cinema",
        title: "Open random Continue Watching title",
        run: () =>
          pickTitle("Continue Watching titles", continueWatchingDisplayed),
      },
      {
        id: "continue-movie",
        category: "Cinema",
        title: "Open random Continue movie",
        run: () => pickTitle("Continue Watching movies", contMovies),
      },
      {
        id: "continue-series",
        category: "Cinema",
        title: "Open random Continue series",
        run: () => pickTitle("Continue Watching series", contSeries),
      },
      {
        id: "continue-first",
        category: "Cinema",
        title: "Open first Continue Watching title",
        run: () =>
          pickTitle(
            "Continue Watching titles",
            continueWatchingDisplayed.slice(0, 1),
          ),
      },
      {
        id: "continue-last",
        category: "Cinema",
        title: "Open last Continue Watching title",
        run: () =>
          pickTitle(
            "Continue Watching titles",
            continueWatchingDisplayed.slice(-1),
          ),
      },
      {
        id: "recent-random",
        category: "Cinema",
        title: "Open random Recently Viewed title",
        run: () => pickTitle("Recently viewed titles", bhavinRecentCinemaViews),
      },
      {
        id: "search-movie",
        category: "Cinema",
        title: "Open random search result movie",
        run: () => pickTitle("search result movies", searchMovies),
      },
      {
        id: "search-series",
        category: "Cinema",
        title: "Open random search result series",
        run: () => pickTitle("search result series", searchSeries),
      },
      {
        id: "cinema-movie",
        category: "Cinema",
        title: "Open random movie from Cinema rows",
        run: () => pickTitle("Cinema movies", cinemaMovieCards),
      },
      {
        id: "cinema-series",
        category: "Cinema",
        title: "Open random series from Cinema rows",
        run: () => pickTitle("Cinema series", cinemaSeriesCards),
      },
      {
        id: "fav-channel",
        category: "Live TV",
        title: "Play random favourite channel",
        run: () => pickChannel("favourite", favouriteChannels),
      },
      {
        id: "recent-channel",
        category: "Live TV",
        title: "Play random recent channel",
        run: () => pickChannel("recent", recentChannels),
      },
      {
        id: "current-channel",
        category: "Live TV",
        title: "Play random channel in current list",
        run: () => pickChannel("current list", filteredChannels),
      },
      {
        id: "live-channel",
        category: "Live TV",
        title: "Play random channel live now",
        run: () => pickChannel("live now", liveNowChannels),
      },
      {
        id: "sport-channel",
        category: "Live TV",
        title: "Play random sports channel",
        run: () => pickChannel("sports", sportChannels),
      },
      {
        id: "first-fav",
        category: "Live TV",
        title: "Play first favourite channel",
        run: () => pickChannel("favourite", favouriteChannels.slice(0, 1)),
      },
      {
        id: "first-recent",
        category: "Live TV",
        title: "Play first recent channel",
        run: () => pickChannel("recent", recentChannels.slice(0, 1)),
      },
      {
        id: "cloud-dvr",
        category: "DVR",
        title: "Play random completed Cloud DVR recording",
        run: () => {
          const rec = pickOne(
            serverRecordings.filter(
              (r) => r.status === "completed" && Boolean(r.playUrl),
            ),
          );
          if (!rec) return "No completed Cloud DVR recording with a play link.";
          setHubOpen(false);
          openCloudRec(rec);
          return undefined;
        },
      },
      {
        id: "local-pvr",
        category: "DVR",
        title: "Play random device PVR recording",
        run: () => {
          const lrec = pickOne(localRecordings);
          if (!lrec) return "No device PVR recordings found.";
          setHubOpen(false);
          openLocalRec(lrec);
          return undefined;
        },
      },
      {
        id: "queue-random",
        category: "Music",
        title: "Play random upcoming queue track",
        run: () => {
          if (upcomingQueue.length === 0) return "Upcoming queue is empty.";
          const offset = Math.floor(Math.random() * upcomingQueue.length);
          setHubOpen(false);
          useQueue.getState().setCurrentIndex(startIdx + 1 + offset);
          return undefined;
        },
      },
      {
        id: "queue-first",
        category: "Music",
        title: "Play first upcoming queue track",
        run: () => {
          if (upcomingQueue.length === 0) return "Upcoming queue is empty.";
          setHubOpen(false);
          useQueue.getState().setCurrentIndex(startIdx + 1);
          return undefined;
        },
      },
    ];

    const toggleSpecs: {
      id: string;
      title: string;
      value: boolean;
      set: (v: boolean) => void;
    }[] = [
      {
        id: "video-max-quality",
        title: "Video: max quality",
        value: st.videoMaxQuality,
        set: st.setVideoMaxQuality,
      },
      {
        id: "video-stretch",
        title: "Video: stretch default",
        value: st.videoStretchDefault,
        set: st.setVideoStretchDefault,
      },
      {
        id: "video-acoustic",
        title: "Video: auto acoustic sync",
        value: st.videoAutoAcousticSync,
        set: st.setVideoAutoAcousticSync,
      },
      {
        id: "afr",
        title: "Video: AFR frame matching",
        value: st.afrEnabled,
        set: st.setAfrEnabled,
      },
      {
        id: "skip-intro",
        title: "Player: auto skip intro",
        value: st.autoSkipIntro,
        set: st.setAutoSkipIntro,
      },
      {
        id: "skip-recap",
        title: "Player: auto skip recap",
        value: st.autoSkipRecap,
        set: st.setAutoSkipRecap,
      },
      {
        id: "skip-outro",
        title: "Player: auto skip outro",
        value: st.autoSkipOutro,
        set: st.setAutoSkipOutro,
      },
      {
        id: "next-episode",
        title: "Player: next episode autoplay",
        value: st.nextEpisodeAutoPlay,
        set: st.setNextEpisodeAutoPlay,
      },
      {
        id: "dsp-auto-switch",
        title: "Audio: DSP auto switch by output",
        value: st.dspAutoSwitchByOutput,
        set: st.setDspAutoSwitchByOutput,
      },
      {
        id: "loudness",
        title: "Audio: loudness normalization",
        value: st.loudnessNormalization,
        set: st.setLoudnessNormalization,
      },
      {
        id: "sports-hide-scores",
        title: "Sports: hide scores",
        value: st.sportsHideScores,
        set: st.setSportsHideScores,
      },
      {
        id: "sports-autoplay",
        title: "Sports: game autoplay",
        value: st.sportsGameAutoplay,
        set: st.setSportsGameAutoplay,
      },
      {
        id: "sports-alerts",
        title: "Sports: score alerts",
        value: st.sportsScoreAlerts,
        set: st.setSportsScoreAlerts,
      },
      {
        id: "calendar-spoilers",
        title: "Calendar: hide spoilers",
        value: st.calendarHideSpoilers,
        set: st.setCalendarHideSpoilers,
      },
      {
        id: "vpn-lan",
        title: "VPN: allow LAN",
        value: st.vpnAllowLan,
        set: st.setVpnAllowLan,
      },
      {
        id: "vpn-permanent",
        title: "VPN: permanent",
        value: st.vpnPermanent,
        set: st.setVpnPermanent,
      },
      {
        id: "iptv-catchup",
        title: "IPTV: catch-up TV",
        value: st.iptvCatchupEnabled,
        set: st.setIptvCatchupEnabled,
      },
      {
        id: "iptv-record-adfree",
        title: "IPTV: ad-free recording",
        value: st.iptvRecordAdFree,
        set: st.setIptvRecordAdFree,
      },
      {
        id: "iptv-auto-backup",
        title: "IPTV: auto backup",
        value: st.iptvAutoBackup,
        set: st.setIptvAutoBackup,
      },
      {
        id: "iptv-auto-reconnect",
        title: "IPTV: auto reconnect",
        value: st.iptvAutoReconnect,
        set: st.setIptvAutoReconnect,
      },
      {
        id: "iptv-low-latency",
        title: "IPTV: low latency",
        value: st.iptvLowLatency,
        set: st.setIptvLowLatency,
      },
      {
        id: "iptv-show-epg",
        title: "IPTV: show EPG",
        value: st.iptvShowEpg,
        set: st.setIptvShowEpg,
      },
      {
        id: "iptv-show-fps",
        title: "IPTV: show frame rate",
        value: st.iptvShowFrameRate,
        set: st.setIptvShowFrameRate,
      },
      {
        id: "iptv-timeshift",
        title: "IPTV: timeshift",
        value: st.iptvTimeshiftEnabled,
        set: st.setIptvTimeshiftEnabled,
      },
      {
        id: "iptv-adult-lock",
        title: "IPTV: adult lock",
        value: st.iptvLockAdult,
        set: st.setIptvLockAdult,
      },
      {
        id: "iptv-merge-ace",
        title: "IPTV: merge ACE playlist",
        value: st.iptvMergeAcePlaylist,
        set: st.setIptvMergeAcePlaylist,
      },
      {
        id: "iptv-clean-names",
        title: "IPTV: clean channel names",
        value: st.iptvCleanChannelNames,
        set: st.setIptvCleanChannelNames,
      },
      {
        id: "iptv-on-now",
        title: "IPTV: live now only filter",
        value: st.iptvOnNowOnly,
        set: st.setIptvOnNowOnly,
      },
      {
        id: "parental-pin",
        title: "Parental: require PIN",
        value: st.parentalPinEnabled,
        set: st.setParentalPinEnabled,
      },
      {
        id: "ha-webhook",
        title: "Home Assistant: webhook",
        value: st.haWebhookEnabled,
        set: st.setHaWebhookEnabled,
      },
      {
        id: "cinema-max-quality",
        title: "Cinema: auto play max quality",
        value: st.cinemaAutoPlayMaxQuality,
        set: st.setCinemaAutoPlayMaxQuality,
      },
      {
        id: "cinema-hindi",
        title: "Cinema: prefer Hindi audio",
        value: st.cinemaPreferHindiAudio,
        set: st.setCinemaPreferHindiAudio,
      },
      {
        id: "smarttube-sponsor",
        title: "SmartTube: sponsor block",
        value: st.smartTubeSponsorBlock,
        set: st.setSmartTubeSponsorBlock,
      },
    ];
    const toggles: HubToggleAction[] = [
      ...toggleSpecs.map((t) => ({
        id: t.id,
        title: t.title,
        value: t.value,
        onToggle: () => t.set(!t.value),
      })),
      ...BHAVIN_LANGUAGE_OPTIONS.map((opt) => ({
        id: `lang-${opt.code}`,
        title: `Language: ${opt.label}`,
        value: st.preferredLanguages.includes(opt.code),
        onToggle: () => st.togglePreferredLanguage(opt.code),
      })),
    ];

    const presets: HubPresetAction[] = [];
    const addPreset = (
      id: string,
      title: string,
      subtitle: string,
      active: boolean,
      apply: () => void,
      category: HubCategory = "Settings",
    ) => {
      presets.push({
        id,
        title,
        subtitle,
        category,
        active,
        run: () => {
          apply();
          return `Set: ${title}`;
        },
      });
    };

    [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].forEach((speed) => {
      addPreset(
        `speed-${speed}`,
        `Playback speed ${speed}×`,
        `Set player speed to ${speed}×`,
        Math.abs(st.playerPlaybackSpeed - speed) < 0.01,
        () => st.setPlayerPlaybackSpeed(speed),
      );
    });
    (["small", "medium", "large", "xlarge"] as const).forEach((size) => {
      addPreset(
        `sub-size-${size}`,
        `Subtitle size: ${size}`,
        "Change subtitle text size",
        st.subtitleSize === size,
        () => st.setSubtitleSize(size),
      );
    });
    (["white", "yellow", "cyan"] as const).forEach((color) => {
      addPreset(
        `sub-color-${color}`,
        `Subtitle color: ${color}`,
        "Change subtitle text color",
        st.subtitleColor === color,
        () => st.setSubtitleColor(color),
      );
    });
    [0, 25, 50, 75, 100].forEach((value) => {
      addPreset(
        `sub-bg-${value}`,
        `Subtitle background ${value}%`,
        "Change subtitle box opacity",
        st.subtitleBgOpacity === value,
        () => st.setSubtitleBgOpacity(value),
      );
    });
    (
      [
        ["stretch", "Stretch"],
        ["zoom", "Zoom"],
        ["fit", "Fit"],
      ] as const
    ).forEach(([value, label]) => {
      addPreset(
        `aspect-${value}`,
        `Video aspect: ${label}`,
        "Set default video aspect mode",
        st.videoAspectMode === value,
        () => st.setVideoAspectMode(value),
      );
    });
    (
      [
        ["pcm_32_192", "PCM 32-bit / 192 kHz"],
        ["hires_flac", "Hi-Res FLAC"],
      ] as const
    ).forEach(([value, label]) => {
      addPreset(
        `audio-output-${value}`,
        `Audio output: ${label}`,
        "Set audio output mode",
        st.audioOutputMode === value,
        () => st.setAudioOutputMode(value),
      );
    });
    (
      [
        ["off", "Off"],
        ["dolby_atmos", "Dolby Atmos"],
        ["sony_360", "Sony 360"],
      ] as const
    ).forEach(([value, label]) => {
      addPreset(
        `spatial-${value}`,
        `Spatial audio: ${label}`,
        "Set spatial audio mode",
        st.spatialAudioMode === value,
        () => st.setSpatialAudioMode(value),
      );
    });
    (
      [
        ["off", "Off"],
        ["http_only", "HTTP only"],
        ["all_streams", "All streams"],
        ["mediaflow_proxy", "MediaFlow proxy"],
      ] as const
    ).forEach(([value, label]) => {
      addPreset(
        `vpn-${value}`,
        `VPN mode: ${label}`,
        "Set VPN routing mode",
        st.vpnMode === value,
        () => st.setVpnMode(value),
      );
    });
    [0, 60, 100, 150, 180, 250, 300].forEach((ms) => {
      addPreset(
        `bt-lead-${ms}`,
        `Bluetooth sync lead ${ms} ms`,
        "Set Bluetooth sync lead time",
        st.btSyncLeadMs === ms,
        () => st.setBtSyncLeadMs(ms),
      );
    });
    [0, 1, 2, 3, 5, 7, 10].forEach((sec) => {
      addPreset(
        `sweet-fade-${sec}`,
        `Sweet fade ${sec} sec`,
        "Set music fade in and out time",
        st.sweetFadeSec === sec,
        () => st.setSweetFadeSec(sec),
      );
    });
    [1, 2, 5, 10, 20, 50, 100].forEach((gb) => {
      addPreset(
        `cache-${gb}`,
        `Offline cache cap ${gb} GB`,
        "Set music offline cache cap",
        st.offlineCacheCapGb === gb,
        () => st.setOfflineCacheCapGb(gb),
      );
    });
    [
      -3000, -2000, -1500, -1000, -500, -250, 0, 250, 500, 1000, 1500, 2000,
      3000,
    ].forEach((ms) => {
      addPreset(
        `lyrics-${ms}`,
        `Lyrics offset ${ms > 0 ? "+" : ""}${ms} ms`,
        "Shift lyrics timing in music player",
        st.lyricsOffsetMs === ms,
        () => st.setLyricsOffsetMs(ms),
        "Music",
      );
    });
    for (let h = -12; h <= 12; h += 1) {
      addPreset(
        `epg-offset-${h}`,
        `EPG offset ${h > 0 ? "+" : ""}${h} h`,
        "Shift the TV guide time zone",
        st.iptvEpgOffsetHours === h,
        () => st.setIptvEpgOffsetHours(h),
        "EPG",
      );
    }
    TRACK_CACHE_COUNTS.forEach((count) => {
      addPreset(
        `track-cache-${count}`,
        `Pre-cache ${count} tracks`,
        "Set how many next tracks get cached",
        appSt.trackCacheCount === count,
        () => useApp.getState().setTrackCacheCount(count),
        "Music",
      );
    });
    (
      [
        ["default", "Default"],
        ["az", "A–Z"],
        ["fav", "Favourites first"],
        ["num", "Channel number"],
      ] as const
    ).forEach(([value, label]) => {
      addPreset(
        `channel-sort-${value}`,
        `Channel sort: ${label}`,
        "Set Live TV channel order",
        st.iptvSortMode === value,
        () => st.setIptvSortMode(value),
        "Live TV",
      );
    });
    (
      [
        ["newest", "Newest first"],
        ["name", "Name A–Z"],
      ] as const
    ).forEach(([value, label]) => {
      addPreset(
        `dvr-sort-${value}`,
        `DVR sort: ${label}`,
        "Set DVR recording order",
        st.dvrSortMode === value,
        () => st.setDvrSortMode(value),
        "DVR",
      );
    });
    NUVIO_PROFILES.forEach((profile) => {
      addPreset(
        `nuvio-${profile.id}`,
        `Cinema profile: ${profile.label}`,
        "Switch active Cinema profile",
        st.nuvioProfile === profile.id,
        () => st.setNuvioProfile(profile.id),
        "Cinema",
      );
    });
    (["2", "4", "6", "9", "1+5"] as const).forEach((layout) => {
      addPreset(
        `multiview-${layout}`,
        `Multiview layout: ${layout}`,
        "Set Live TV Multiview tile layout",
        st.multiviewLayout === layout,
        () => st.setMultiviewLayout(layout),
        "Live TV",
      );
    });
    const subColors = [
      ["white", "White"],
      ["yellow", "Yellow"],
      ["cyan", "Cyan"],
    ] as const;
    const subSizes = [
      ["small", "Small"],
      ["medium", "Medium"],
      ["large", "Large"],
      ["xlarge", "XL"],
    ] as const;
    subColors.forEach(([color, colorLabel]) => {
      subSizes.forEach(([size, sizeLabel]) => {
        addPreset(
          `sub-style-${color}-${size}`,
          `Subtitle style: ${colorLabel} · ${sizeLabel}`,
          "Apply subtitle color and size together",
          st.subtitleColor === color && st.subtitleSize === size,
          () => {
            st.setSubtitleColor(color);
            st.setSubtitleSize(size);
          },
        );
      });
    });

    const clears: HubPickAction[] = [
      {
        id: "watchlist",
        category: "Cinema",
        title: "Clear all Watchlist",
        run: () => {
          useBhavinSettings.getState().replaceWatchlist([]);
          return "Watchlist cleared.";
        },
      },
      {
        id: "watchlist-movies",
        category: "Cinema",
        title: "Remove movies from Watchlist",
        run: () => {
          useBhavinSettings
            .getState()
            .replaceWatchlist(
              useBhavinSettings
                .getState()
                .watchlist.filter((w) => w.type !== "movie"),
            );
          return "Movies removed from Watchlist.";
        },
      },
      {
        id: "watchlist-series",
        category: "Cinema",
        title: "Remove series from Watchlist",
        run: () => {
          useBhavinSettings
            .getState()
            .replaceWatchlist(
              useBhavinSettings
                .getState()
                .watchlist.filter((w) => w.type !== "series"),
            );
          return "Series removed from Watchlist.";
        },
      },
      {
        id: "continue",
        category: "Cinema",
        title: "Clear Continue Watching",
        run: () => {
          useBhavinSettings.getState().clearContinueWatching();
          return "Continue Watching cleared.";
        },
      },
      {
        id: "continue-movies",
        category: "Cinema",
        title: "Remove movies from Continue Watching",
        run: () => {
          const cur = useBhavinSettings.getState().continueWatching;
          const next: typeof cur = {};
          for (const [key, value] of Object.entries(cur)) {
            if (value.type !== "movie") next[key] = value;
          }
          useBhavinSettings.getState().replaceContinueWatching(next);
          return "Movies removed from Continue Watching.";
        },
      },
      {
        id: "continue-series",
        category: "Cinema",
        title: "Remove series from Continue Watching",
        run: () => {
          const cur = useBhavinSettings.getState().continueWatching;
          const next: typeof cur = {};
          for (const [key, value] of Object.entries(cur)) {
            if (value.type !== "series") next[key] = value;
          }
          useBhavinSettings.getState().replaceContinueWatching(next);
          return "Series removed from Continue Watching.";
        },
      },
      {
        id: "recent-views",
        category: "Cinema",
        title: "Clear Recently Viewed",
        run: () => {
          useBhavinSettings.getState().clearRecentCinemaViews();
          return "Recently viewed cleared.";
        },
      },
      {
        id: "recent-searches",
        category: "Cinema",
        title: "Clear Recent Searches",
        run: () => {
          useBhavinSettings.getState().clearRecentCinemaSearches();
          return "Recent searches cleared.";
        },
      },
      {
        id: "cinema-reset",
        category: "Cinema",
        title: "Reset all Cinema data",
        run: () => {
          useBhavinSettings.getState().resetBhavinCinemaData();
          return "Cinema data reset.";
        },
      },
      {
        id: "favourites",
        category: "Live TV",
        title: "Clear favourite channels",
        run: () => {
          useBhavinSettings.getState().clearIptvFavorites();
          return "Favourite channels cleared.";
        },
      },
      {
        id: "recent-channels",
        category: "Live TV",
        title: "Clear recent channels",
        run: () => {
          useBhavinSettings.getState().clearIptvRecent();
          return "Recent channels cleared.";
        },
      },
      {
        id: "reminders",
        category: "Live TV",
        title: "Clear all channel reminders",
        run: () => {
          useBhavinSettings.getState().clearIptvReminders();
          return "Channel reminders cleared.";
        },
      },
      {
        id: "hidden-channels",
        category: "Live TV",
        title: "Restore hidden channels",
        run: () => {
          useBhavinSettings.getState().resetHiddenIptvChannels();
          return "Hidden channels restored.";
        },
      },
      {
        id: "hidden-groups",
        category: "Live TV",
        title: "Restore hidden groups",
        run: () => {
          useBhavinSettings.getState().setHiddenIptvGroups([]);
          return "Hidden groups restored.";
        },
      },
      {
        id: "channel-edits",
        category: "Live TV",
        title: "Clear all channel edits",
        run: () => {
          useBhavinSettings.getState().clearIptvChannelOverrides();
          return "Channel edits cleared.";
        },
      },
      {
        id: "livetv-reset",
        category: "Live TV",
        title: "Reset all Live TV data",
        run: () => {
          useBhavinSettings.getState().resetBhavinLiveTvData();
          return "Live TV data reset.";
        },
      },
      {
        id: "multiview",
        category: "Live TV",
        title: "Delete all Multiview presets",
        run: () => {
          const list = useBhavinSettings.getState().savedMultiviewPresets;
          for (const preset of list) {
            useBhavinSettings.getState().deleteMultiviewPreset(preset.id);
          }
          return `Deleted ${list.length} Multiview preset${list.length === 1 ? "" : "s"}.`;
        },
      },
      {
        id: "queue-upcoming",
        category: "Music",
        title: "Clear music upcoming queue",
        run: () => {
          useQueue.getState().clearUpcoming();
          return "Upcoming queue cleared.";
        },
      },
      {
        id: "queue-all",
        category: "Music",
        title: "Clear music queue",
        run: () => {
          useQueue.getState().clearQueue();
          return "Music queue cleared.";
        },
      },
      {
        id: "play-history",
        category: "Music",
        title: "Clear recently played",
        run: () => {
          usePlayHistory.getState().clearHistory();
          return "Recently played cleared.";
        },
      },
      {
        id: "music-reset",
        category: "Music",
        title: "Reset music tools",
        run: () => {
          useBhavinSettings.getState().setLyricsOffsetMs(0);
          useApp.getState().setTrackCacheCount(5);
          return "Music tools reset.";
        },
      },
    ];

    return buildBhavinHubActions({
      copy: hubCopy,
      share: hubShare,
      datasets,
      shareDatasetIds,
      picks,
      toggles,
      presets,
      clears,
    });
  };

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: Platform.OS === "ios" ? "#0b0b14" : "#0e1015",
        paddingTop: insets.top,
      }}
    >
      {/* Header + 4-Mode Super Switcher */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 8,
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{
                width: isTabletLayout ? 44 : 38,
                height: isTabletLayout ? 44 : 38,
                borderRadius: 13,
                backgroundColor: WATCH_ACCENT_SOFT,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Tv size={isTabletLayout ? 23 : 20} color={WATCH_ACCENT} />
            </View>
            <View>
              <Text
                style={{
                  color: "#fff",
                  fontSize: isTabletLayout ? 24 : 19,
                  fontWeight: "900",
                }}
              >
                Live TV & Cinema
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                {visibleChannels.length} channels · Favourites · Recent · EPG ·
                Multiview · DVR · Cinema
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Pressable
              onPress={() => setShowLangPicker((v) => !v)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: showLangPicker ? WATCH_ACCENT : "#1a1f2b",
                borderWidth: 1,
                borderColor: showLangPicker ? WATCH_ACCENT : "#2a3347",
              }}
            >
              <Globe size={13} color={showLangPicker ? "#000" : WATCH_ACCENT} />
              <Text
                style={{
                  color: showLangPicker ? "#000" : "#e5e7eb",
                  fontSize: 10.5,
                  fontWeight: "800",
                }}
              >
                {preferredLanguages.slice(0, 2).join("+").toUpperCase()}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void loadIptv(true);
                void loadCinema();
              }}
              style={{
                padding: 8,
                borderRadius: 999,
                backgroundColor: "#1a1f2b",
              }}
            >
              {iptvLoading || cinemaLoading ? (
                <ActivityIndicator size="small" color={WATCH_ACCENT} />
              ) : (
                <RefreshCw size={15} color="#e5e7eb" />
              )}
            </Pressable>
          </View>
        </View>

        {/* Multi-Language Profile Selector (Bhavin/Yatin/Kaizar Gujarati, Sharad Bhojpuri, Mrugesh Kannada + Hindi/English) */}
        {showLangPicker && (
          <View
            style={{
              backgroundColor: "#141925",
              borderRadius: 12,
              padding: 10,
              borderWidth: 1,
              borderColor: WATCH_ACCENT,
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text
                style={{ color: WATCH_ACCENT, fontSize: 11, fontWeight: "900" }}
              >
                LANGUAGE PROFILE (LIVE TV · CINEMA · AUDIO · AI)
              </Text>
              <Pressable onPress={() => setShowLangPicker(false)}>
                <X size={14} color="#9ca3af" />
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {[
                { label: "Gujarati + Hindi", langs: ["gu", "hi", "en"] },
                {
                  label: "Bihari / Bhojpuri + Hindi",
                  langs: ["bho", "hi", "en"],
                },
                { label: "Kannada + Hindi", langs: ["kn", "hi", "en"] },
                {
                  label: "All Indian + English",
                  langs: ["hi", "gu", "kn", "bho", "en"],
                },
              ].map((preset) => (
                <Pressable
                  key={preset.label}
                  onPress={() => setPreferredLanguages(preset.langs)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: "#1e293b",
                    borderWidth: 1,
                    borderColor: "#38bdf8",
                  }}
                >
                  <Text
                    style={{
                      color: "#bae6fd",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {BHAVIN_LANGUAGE_OPTIONS.map((opt) => {
                const active = preferredLanguages.includes(opt.code);
                return (
                  <Pressable
                    key={opt.code}
                    onPress={() => togglePreferredLanguage(opt.code)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: active ? WATCH_ACCENT : "#1b2130",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#000" : "#d1d5db",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {active ? "✓ " : ""}
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <Pressable
          onPress={() => setHubOpen(true)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            backgroundColor: "#fbbf24",
            borderRadius: 12,
            paddingVertical: 9,
            paddingHorizontal: 12,
            borderWidth: 1,
            borderColor: "#fde68a",
          }}
        >
          <Sparkles size={14} color="#1a1200" />
          <Text style={{ color: "#1a1200", fontSize: 12.5, fontWeight: "900" }}>
            Power Hub · 550+ tools at one tap
          </Text>
        </Pressable>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1,
            backgroundColor: "#161922",
            borderRadius: 12,
            padding: 4,
            gap: 4,
            borderWidth: 1,
            borderColor: "#232836",
          }}
        >
          {(
            [
              { id: "tonight", label: "Tonight", Icon: Moon },
              {
                id: "livetv",
                label: isTabletLayout ? "Live TV" : "Live",
                Icon: Tv,
              },
              {
                id: "epg",
                label: isTabletLayout ? "TV Guide" : "EPG",
                Icon: CalendarDays,
              },
              { id: "sports", label: "Sports", Icon: RadioIcon },
              {
                id: "calendar",
                label: isTabletLayout ? "Calendar" : "Cal",
                Icon: Clock,
              },
              {
                id: "cinema",
                label: isTabletLayout ? "On Demand" : "Cinema",
                Icon: Sparkles,
              },
              {
                id: "multiview",
                label: isTabletLayout ? "Multiview" : "9×",
                Icon: LayoutGrid,
              },
              { id: "dvr", label: "DVR", Icon: Circle },
              {
                id: "dashboard",
                label: isTabletLayout ? "Dashboard" : "Stats",
                Icon: ChartColumn,
              },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  setPreviewChannel(null);
                  setMode(id);
                }}
                style={{
                  flex: 1,
                  minWidth: 50,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 3,
                  paddingHorizontal: 7,
                  paddingVertical: 8,
                  borderRadius: 9,
                  backgroundColor: active ? WATCH_ACCENT : "transparent",
                }}
              >
                <Icon
                  size={12}
                  color={
                    active
                      ? "#000"
                      : id === "dvr"
                        ? "#ef4444"
                        : id === "dashboard"
                          ? "#38bdf8"
                          : "#9ca3af"
                  }
                />
                <Text
                  numberOfLines={1}
                  style={{
                    color: active ? "#000" : "#e5e7eb",
                    fontSize: 10.5,
                    fontWeight: "800",
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {dvrToast && (
          <Pressable
            onPress={() => {
              setDvrToast(null);
              setMode("dvr");
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              backgroundColor: "#291217",
              borderWidth: 1,
              borderColor: "#ef4444",
              borderRadius: 11,
              paddingHorizontal: 11,
              paddingVertical: 7,
            }}
          >
            <Text
              numberOfLines={2}
              style={{
                color: "#fecaca",
                fontSize: 11,
                fontWeight: "800",
                flex: 1,
              }}
            >
              {dvrToast}
            </Text>
            <Text
              style={{ color: WATCH_ACCENT, fontSize: 10.5, fontWeight: "900" }}
            >
              Open DVR →
            </Text>
          </Pressable>
        )}

        {/* TiviMate Active EPG Programme Reminder Banner */}
        {dueReminder && (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              backgroundColor: "#2b2109",
              borderWidth: 1,
              borderColor: "#f59e0b",
              borderRadius: 12,
              paddingHorizontal: 11,
              paddingVertical: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 7,
                flex: 1,
              }}
            >
              <Clock size={14} color="#f59e0b" />
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: "#fde68a", fontSize: 10, fontWeight: "900" }}
                >
                  STARTING NOW · {dueReminder.channelName}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 12, fontWeight: "800" }}
                >
                  {dueReminder.title}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={() => {
                const targetCh = visibleChannels.find(
                  (c) => c.id === dueReminder.channelId,
                );
                dismissIptvReminder(dueReminder.id);
                if (targetCh) openChannelPlayer(targetCh);
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: "#f59e0b",
              }}
            >
              <Text style={{ color: "#000", fontSize: 11, fontWeight: "900" }}>
                Zap Live
              </Text>
            </Pressable>
            <Pressable
              onPress={() => dismissIptvReminder(dueReminder.id)}
              hitSlop={8}
            >
              <X size={15} color="#fde68a" />
            </Pressable>
          </View>
        )}
      </View>

      {/* ==================== MODE 0: TONIGHT PLANNER ==================== */}
      {mode === "tonight" && (
        <BhavinTonightView
          visibleChannels={visibleChannels}
          bottomPad={bottomPad}
          favouriteIds={iptvFavoriteIds}
          recentIds={iptvRecentIds}
          reminders={iptvReminders}
          continueWatching={continueWatchingList}
          cinemaRows={orderedCinemaRows}
          watchlistCount={watchlist.length}
          onPlayChannel={(ch, matchOverlay) =>
            openChannelPlayer(ch, matchOverlay)
          }
          onAddToMultiview={addChannelToMultiview}
          onRecordChannel={(ch, title, startSec, stopSec) =>
            void handleScheduleDvr(ch, title, startSec, stopSec)
          }
          onOpenCinema={(card) => {
            setMode("cinema");
            void openCinemaDetail(card);
          }}
          onDismissReminder={(id) => dismissIptvReminder(id)}
          onOpenMode={(nextMode) => {
            setPreviewChannel(null);
            setMode(nextMode);
          }}
        />
      )}

      {/* ==================== MODE 1: TIVIMATE LIVE TV + MINI-PREVIEW + EPG ==================== */}
      {mode === "livetv" && (
        <View
          style={{
            flex: 1,
            flexDirection: isTabletLayout ? "row" : "column",
          }}
        >
          {/* iPad category rail (Nuvio-style two-pane Live TV) */}
          {isTabletLayout && (
            <View
              style={{
                width: 238,
                borderRightWidth: 1,
                borderRightColor: "#232836",
                paddingHorizontal: 12,
                paddingBottom: bottomPad,
              }}
            >
              <Text
                style={{
                  color: "#9ca3af",
                  fontSize: 11,
                  fontWeight: "900",
                  letterSpacing: 0.8,
                  marginBottom: 8,
                }}
              >
                CATEGORIES
              </Text>
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 5 }}
              >
                {liveGroupChips.map((chip) => {
                  const active = selectedGroup === chip.id;
                  const isGroupChip =
                    chip.id !== "ALL" &&
                    chip.id !== "FAVORITES" &&
                    chip.id !== "RECENT" &&
                    !chip.id.startsWith("FOLDER:");
                  return (
                    <Pressable
                      key={chip.id}
                      onPress={() => setSelectedGroup(chip.id)}
                      onLongPress={() => {
                        if (isGroupChip) togglePinnedIptvGroup(chip.id);
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: active ? WATCH_ACCENT : "#161922",
                        borderWidth: 1,
                        borderColor: active ? WATCH_ACCENT : "#232836",
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          color: active ? "#000" : "#e5e7eb",
                          fontSize: 13,
                          fontWeight: "800",
                        }}
                      >
                        {chip.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}
          <View style={{ flex: 1 }}>
            {/* TiviMate-Style Live Mini-Preview Window while browsing guide */}
            {previewChannel && !playerState.visible && (
              <View
                style={{
                  marginHorizontal: 16,
                  marginBottom: 8,
                  height: isTabletLayout ? 340 : 176,
                  borderRadius: 14,
                  overflow: "hidden",
                  backgroundColor: "#000",
                  borderWidth: 1.5,
                  borderColor: WATCH_ACCENT,
                }}
              >
                <BhavinPlayerView
                  style={{ flex: 1, width: "100%", height: "100%" }}
                  url={wrapLiveUrl(
                    previewChannel.streams[previewStreamIdx]?.url ??
                      previewChannel.streams[0]?.url,
                  )}
                  headersJson={headersForUrl(
                    wrapLiveUrl(
                      previewChannel.streams[previewStreamIdx]?.url ??
                        previewChannel.streams[0]?.url,
                    ),
                  )}
                  isLive
                  aspectMode="fit"
                  pinchZoomEnabled={false}
                  cutoutFullscreen={false}
                  onPlayerEvent={(ev) => {
                    try {
                      const m = JSON.parse(ev.nativeEvent.data) as {
                        type?: string;
                      };
                      if (m.type === "error") {
                        if (
                          previewStreamIdx + 1 <
                          previewChannel.streams.length
                        ) {
                          setPreviewStreamIdx((i) => i + 1);
                        }
                      }
                    } catch {
                      // ignore
                    }
                  }}
                />
                <View
                  style={{
                    position: "absolute",
                    left: 8,
                    right: 8,
                    bottom: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "rgba(0,0,0,0.74)",
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#fff",
                        fontSize: 12.5,
                        fontWeight: "800",
                      }}
                    >
                      {previewChannel.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{ color: WATCH_ACCENT, fontSize: 10.5 }}
                    >
                      {previewChannel.now?.title ?? previewChannel.group}
                      {previewChannel.next
                        ? `  ·  Next: ${previewChannel.next.title}`
                        : ""}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => openChannelPlayer(previewChannel)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: WATCH_ACCENT,
                    }}
                  >
                    <Maximize2 size={12} color="#000" />
                    <Text
                      style={{ color: "#000", fontSize: 11, fontWeight: "800" }}
                    >
                      Full
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setPreviewChannel(null)}
                    style={{
                      padding: 5,
                      borderRadius: 999,
                      backgroundColor: "#374151",
                    }}
                  >
                    <X size={13} color="#fff" />
                  </Pressable>
                </View>
              </View>
            )}

            <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  backgroundColor: "#121722",
                  borderRadius: 14,
                  padding: 11,
                  borderWidth: 1,
                  borderColor: "#232b3d",
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 12,
                    backgroundColor: WATCH_ACCENT_SOFT,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Tv size={19} color={WATCH_ACCENT} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontWeight: "900", fontSize: 13 }}
                  >
                    Bhavin profile
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#9ca3af", fontSize: 11 }}
                  >
                    {visibleChannels.length} channels · {iptvFavoriteIds.length}{" "}
                    favourites · {iptvRecentIds.length} recent
                    {iptvCustomM3uUrl ? " · Custom M3U" : ""}
                    {xtreamHost ? " · Xtream" : ""}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSelectedGroup("FAVORITES")}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: "#1b2130",
                  }}
                >
                  <Text
                    style={{
                      color: "#f59e0b",
                      fontWeight: "900",
                      fontSize: 11,
                    }}
                  >
                    ★ Favourites
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSelectedGroup("RECENT")}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: "#1b2130",
                  }}
                >
                  <Text
                    style={{
                      color: WATCH_ACCENT_TEXT,
                      fontWeight: "900",
                      fontSize: 11,
                    }}
                  >
                    Recent
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (vpnPermanent) {
                      showDvrToast(
                        "Permanent VPN is ON. Turn it off in Servers & Settings → VPN.",
                      );
                      return;
                    }
                    setVpnMode(vpnMode === "off" ? "all_streams" : "off");
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor:
                      vpnMode === "off" ? "#3a1d1d" : WATCH_ACCENT_SOFT,
                    borderWidth: 1,
                    borderColor: vpnMode === "off" ? "#7f1d1d" : WATCH_ACCENT,
                  }}
                >
                  <Text
                    style={{
                      color: vpnMode === "off" ? "#fca5a5" : WATCH_ACCENT_TEXT,
                      fontWeight: "900",
                      fontSize: 11,
                    }}
                  >
                    {vpnPermanent
                      ? "🛡 VPN: LOCKED ON"
                      : vpnMode === "off"
                        ? "🛡 VPN: OFF"
                        : "🛡 VPN: ON"}
                  </Text>
                </Pressable>
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  borderWidth: 1,
                  borderColor: "#242938",
                }}
              >
                <Search size={15} color="#9ca3af" />
                <TextInput
                  value={iptvQuery}
                  onChangeText={setIptvQuery}
                  placeholder="Search 576+ channels, Hindi, Gujarati, Sky Sports, shows..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    color: "#fff",
                    fontSize: 13.5,
                    paddingVertical: 9,
                    paddingHorizontal: 8,
                  }}
                />
                <Pressable
                  onPress={async () => {
                    const spoken = await startBhavinVoiceSearch(
                      "Speak TV channel, sport or show name...",
                    );
                    if (spoken) setIptvQuery(spoken);
                  }}
                  style={{ paddingHorizontal: 6, paddingVertical: 4 }}
                >
                  <Mic size={16} color={WATCH_ACCENT} />
                </Pressable>
                {iptvQuery ? (
                  <Pressable onPress={() => setIptvQuery("")}>
                    <X size={15} color="#9ca3af" />
                  </Pressable>
                ) : null}
              </View>

              {/* TiviMate Quick Action Bar: Last Ch · +Category · Multi-Hide */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {iptvRecentIds.length >= 1 &&
                  (() => {
                    const lastId = iptvRecentIds[1] ?? iptvRecentIds[0];
                    const lastCh = visibleChannels.find((c) => c.id === lastId);
                    if (!lastCh) return null;
                    return (
                      <Pressable
                        onPress={() => openChannelPlayer(lastCh)}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: WATCH_ACCENT_SOFT,
                          borderWidth: 1,
                          borderColor: WATCH_ACCENT,
                        }}
                      >
                        <RotateCcw size={11} color={WATCH_ACCENT} />
                        <Text
                          numberOfLines={1}
                          style={{
                            color: WATCH_ACCENT_TEXT,
                            fontSize: 10.5,
                            fontWeight: "900",
                            maxWidth: 130,
                          }}
                        >
                          Last: {lastCh.name}
                        </Text>
                      </Pressable>
                    );
                  })()}
                {lastWatchedChannel ? (
                  <Pressable
                    onPress={() => void openChannelPlayer(lastWatchedChannel)}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#1b1f2e",
                      borderWidth: 1,
                      borderColor: "#38bdf8",
                    }}
                  >
                    <Text
                      style={{
                        color: "#bae6fd",
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      Last · {lastWatchedChannel.name}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => {
                    const ch = pickRandomFromRows([{ items: visibleChannels }]);
                    if (!ch) {
                      showDvrToast("No channels to pick from yet.");
                      return;
                    }
                    void openChannelPlayer(ch);
                  }}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: "#1b1f2e",
                    borderWidth: 1,
                    borderColor: "#f59e0b",
                  }}
                >
                  <Text
                    style={{
                      color: "#fde68a",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    Random
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setChannelJumpDraft("");
                    setChannelJumpOpen(true);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: "#1b1f2e",
                    borderWidth: 1,
                    borderColor: "#38bdf8",
                  }}
                >
                  <Text
                    style={{
                      color: "#bae6fd",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    Go to #
                  </Text>
                </Pressable>
                {selectedGroup === "RECENT" ? (
                  <Pressable
                    onPress={clearIptvRecent}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#1b1f2e",
                      borderWidth: 1,
                      borderColor: "#f59e0b",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fde68a",
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      Clear Recent
                    </Text>
                  </Pressable>
                ) : null}
                {selectedGroup === "FAVORITES" ? (
                  <Pressable
                    onPress={() => {
                      Alert.alert(
                        "Clear favourites?",
                        "Remove all favourite channels on this device?",
                        [
                          { text: "Cancel", style: "cancel" },
                          {
                            text: "Clear",
                            style: "destructive",
                            onPress: () => {
                              clearIptvFavorites();
                              showDvrToast("Favourites cleared.");
                            },
                          },
                        ],
                      );
                    }}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#1b1f2e",
                      borderWidth: 1,
                      borderColor: "#f59e0b",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fde68a",
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      Clear Favourites
                    </Text>
                  </Pressable>
                ) : null}
                {!kidsProfileActive &&
                (adultUnlocked || (iptvLockAdult && hasLockedAdultChannels)) ? (
                  <Pressable
                    onPress={() => {
                      if (adultUnlocked) {
                        setAdultUnlocked(false);
                        return;
                      }
                      if (!parentalPinHash) {
                        setAdultUnlocked(true);
                        return;
                      }
                      setAdultPinDraft("");
                      setAdultPinError(null);
                      setAdultPinOpen(true);
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: adultUnlocked ? "#2b2109" : "#1b1f2e",
                      borderWidth: 1,
                      borderColor: adultUnlocked ? "#f59e0b" : "#f472b6",
                    }}
                  >
                    <Text
                      style={{
                        color: adultUnlocked ? "#fde68a" : "#f9a8d4",
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      {adultUnlocked
                        ? "Lock Adult Channels"
                        : parentalPinHash
                          ? "Unlock Adult (PIN)"
                          : "Show Adult Channels"}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setChannelEditorOpen(true)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: "#1b1f2e",
                    borderWidth: 1,
                    borderColor: "#a78bfa",
                  }}
                >
                  <Text
                    style={{
                      color: "#ddd6fe",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    ✎ Edit Channels
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setCategoryBuilderOpen(true)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: "#1a2232",
                    borderWidth: 1,
                    borderColor: "#38bdf8",
                  }}
                >
                  <FolderPlus size={11} color="#38bdf8" />
                  <Text
                    style={{
                      color: "#bae6fd",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    + Category
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setMultiHideOpen(true)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: "#241d15",
                    borderWidth: 1,
                    borderColor: "#f59e0b",
                  }}
                >
                  <EyeOff size={11} color="#f59e0b" />
                  <Text
                    style={{
                      color: "#fde68a",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    Multi-Hide (
                    {iptvHiddenGroups.length + iptvHiddenChannelNames.length})
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() =>
                    setIptvSortMode(
                      iptvSortMode === "default"
                        ? "az"
                        : iptvSortMode === "az"
                          ? "fav"
                          : iptvSortMode === "fav"
                            ? "num"
                            : "default",
                    )
                  }
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: "#1b1f2e",
                    borderWidth: 1,
                    borderColor: "#38bdf8",
                  }}
                >
                  <Text
                    style={{
                      color: "#bae6fd",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    {iptvSortMode === "az"
                      ? "Sort: A–Z"
                      : iptvSortMode === "fav"
                        ? "Sort: ★ First"
                        : iptvSortMode === "num"
                          ? "Sort: Number"
                          : "Sort: Default"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setIptvOnNowOnly(!iptvOnNowOnly)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: iptvOnNowOnly
                      ? WATCH_ACCENT_SOFT
                      : "#1b1f2e",
                    borderWidth: 1,
                    borderColor: iptvOnNowOnly ? WATCH_ACCENT : "#38bdf8",
                  }}
                >
                  <Text
                    style={{
                      color: iptvOnNowOnly ? WATCH_ACCENT_TEXT : "#bae6fd",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    {iptvOnNowOnly ? "● On now only" : "On now only"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    if (filteredChannels.length === 0) return;
                    await Clipboard.setStringAsync(
                      formatChannelLines(filteredChannels),
                    );
                    showDvrToast(
                      `${filteredChannels.length} channels copied to clipboard.`,
                    );
                  }}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: "#1b1f2e",
                    borderWidth: 1,
                    borderColor: "#38bdf8",
                  }}
                >
                  <Text
                    style={{
                      color: "#bae6fd",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    Copy list
                  </Text>
                </Pressable>
                {iptvReminders.length > 0 ? (
                  <Pressable
                    onPress={() => {
                      clearIptvReminders();
                      showDvrToast("All reminders cleared.");
                    }}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#1b1f2e",
                      borderWidth: 1,
                      borderColor: "#f59e0b",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fde68a",
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      Clear reminders ({iptvReminders.length})
                    </Text>
                  </Pressable>
                ) : null}
              </ScrollView>
              <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                Showing {filteredChannels.length} of {visibleChannels.length}{" "}
                channels
                {iptvOnNowOnly ? " · Live now only" : ""}
              </Text>
              <BhavinActionDeck
                title="Live TV tools"
                actions={liveDeckActions}
              />

              {!isTabletLayout && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 7 }}
                >
                  {liveGroupChips.map((chip) => {
                    const active = selectedGroup === chip.id;
                    const isGroupChip =
                      chip.id !== "ALL" &&
                      chip.id !== "FAVORITES" &&
                      chip.id !== "RECENT" &&
                      !chip.id.startsWith("FOLDER:");
                    return (
                      <Pressable
                        key={chip.id}
                        onPress={() => setSelectedGroup(chip.id)}
                        onLongPress={() => {
                          if (isGroupChip) togglePinnedIptvGroup(chip.id);
                        }}
                        style={{
                          paddingHorizontal: 11,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: active ? WATCH_ACCENT : "#181c26",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#d1d5db",
                            fontSize: 11.5,
                            fontWeight: "700",
                          }}
                        >
                          {chip.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}
            </View>

            <FlatList
              style={{ flex: 1 }}
              data={
                iptvLoading && channels.length === 0 ? [] : filteredChannels
              }
              keyExtractor={(ch) => ch.id}
              initialNumToRender={18}
              maxToRenderPerBatch={18}
              windowSize={9}
              removeClippedSubviews
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingBottom: bottomPad,
                gap: 9,
                width: "100%",
                maxWidth: isTabletLayout ? 1180 : undefined,
                alignSelf: "center",
              }}
              ListEmptyComponent={
                iptvLoading && channels.length === 0 ? (
                  <View style={{ paddingVertical: 40, alignItems: "center" }}>
                    <ActivityIndicator size="large" color={WATCH_ACCENT} />
                    <Text
                      style={{ color: "#9ca3af", marginTop: 10, fontSize: 13 }}
                    >
                      Loading channels and EPG…
                    </Text>
                  </View>
                ) : (
                  <View
                    style={{
                      paddingVertical: 40,
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Tv size={28} color="#374151" />
                    <Text style={{ color: "#e5e7eb", fontWeight: "800" }}>
                      No channels here yet
                    </Text>
                    <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                      Try All Channels, another category, or refresh.
                    </Text>
                    <Pressable
                      onPress={() => {
                        setIptvQuery("");
                        setIptvOnNowOnly(false);
                        setSelectedGroup("ALL");
                      }}
                      style={{
                        marginTop: 4,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: WATCH_ACCENT_SOFT,
                        borderWidth: 1,
                        borderColor: WATCH_ACCENT,
                      }}
                    >
                      <Text
                        style={{
                          color: WATCH_ACCENT_TEXT,
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Reset filters
                      </Text>
                    </Pressable>
                  </View>
                )
              }
              renderItem={({ item: ch, index }) => {
                const isFav = iptvFavoriteIds.includes(ch.id);
                const isPreviewing = previewChannel?.id === ch.id;
                return (
                  <Pressable
                    key={ch.id}
                    onPress={() => openChannelPlayer(ch)}
                    onLongPress={() => {
                      setPreviewStreamIdx(0);
                      setPreviewChannel(ch);
                    }}
                    style={{
                      backgroundColor: isPreviewing
                        ? WATCH_ACCENT_SOFT
                        : "#161922",
                      borderRadius: 14,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: isPreviewing ? WATCH_ACCENT : "#232836",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 11,
                    }}
                  >
                    <Text
                      style={{
                        width: 30,
                        textAlign: "center",
                        color: "#6b7280",
                        fontWeight: "900",
                        fontSize: 12,
                      }}
                    >
                      {index + 1}
                    </Text>
                    {ch.logo ? (
                      <Image
                        source={{ uri: ch.logo }}
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 10,
                          backgroundColor: "#0e1015",
                        }}
                        resizeMode="contain"
                      />
                    ) : (
                      <View
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 10,
                          backgroundColor: "#1f2534",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Tv size={19} color={WATCH_ACCENT} />
                      </View>
                    )}

                    <View style={{ flex: 1, gap: 3 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 14,
                            fontWeight: "800",
                            flexShrink: 1,
                          }}
                        >
                          {ch.name}
                        </Text>
                        <View
                          style={{
                            backgroundColor: WATCH_ACCENT_SOFT,
                            paddingHorizontal: 5,
                            paddingVertical: 1.5,
                            borderRadius: 4,
                          }}
                        >
                          <Text
                            style={{
                              color: WATCH_ACCENT,
                              fontSize: 9,
                              fontWeight: "800",
                            }}
                          >
                            {ch.quality}
                          </Text>
                        </View>
                        {ch.backupCount > 0 && (
                          <View
                            style={{
                              backgroundColor: "#1e293b",
                              paddingHorizontal: 5,
                              paddingVertical: 1.5,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{
                                color: "#38bdf8",
                                fontSize: 9,
                                fontWeight: "800",
                              }}
                            >
                              +{ch.backupCount} BK
                              {(ch.providerCount ?? 0) > 1
                                ? ` · ${ch.providerCount}P`
                                : ""}
                            </Text>
                          </View>
                        )}
                      </View>

                      {iptvShowEpg && ch.now ? (
                        <View style={{ gap: 3 }}>
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <View
                              style={{
                                backgroundColor: "#ef4444",
                                paddingHorizontal: 5,
                                paddingVertical: 1,
                                borderRadius: 4,
                              }}
                            >
                              <Text
                                style={{
                                  color: "#fff",
                                  fontSize: 8.5,
                                  fontWeight: "900",
                                }}
                              >
                                LIVE
                              </Text>
                            </View>
                            <Text
                              style={{
                                color: "#9ca3af",
                                fontSize: 10,
                                fontWeight: "700",
                              }}
                            >
                              {formatClockTime(
                                ch.now.start,
                                iptvEpgOffsetHours,
                              )}
                              {ch.now.stop
                                ? ` – ${formatClockTime(ch.now.stop, iptvEpgOffsetHours)}`
                                : ""}
                            </Text>
                          </View>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#e5e7eb",
                              fontSize: 11.5,
                              fontWeight: "600",
                            }}
                          >
                            {ch.now.title}
                          </Text>
                          <View
                            style={{
                              height: 3.5,
                              borderRadius: 2,
                              backgroundColor: "#262d3d",
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                width: `${Math.round((ch.now.progress ?? 0) * 100)}%`,
                                height: "100%",
                                backgroundColor: WATCH_ACCENT,
                              }}
                            />
                          </View>
                          {ch.next ? (
                            <Text
                              numberOfLines={1}
                              style={{ color: "#6b7280", fontSize: 10 }}
                            >
                              Next: {ch.next.title} (
                              {formatClockTime(
                                ch.next.start,
                                iptvEpgOffsetHours,
                              )}
                              )
                            </Text>
                          ) : null}
                        </View>
                      ) : (
                        <Text
                          numberOfLines={1}
                          style={{ color: "#9ca3af", fontSize: 11 }}
                        >
                          {ch.group} · Hold for Mini-Preview
                        </Text>
                      )}
                    </View>

                    <View style={{ alignItems: "center", gap: 8 }}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          toggleIptvFavorite(ch.id);
                        }}
                        hitSlop={8}
                      >
                        <Star
                          size={17}
                          color={isFav ? "#f59e0b" : "#6b7280"}
                          fill={isFav ? "#f59e0b" : "none"}
                        />
                      </Pressable>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void handleScheduleDvr(
                            ch,
                            ch.now?.title || ch.name,
                            ch.now?.start,
                            ch.now?.stop,
                            false,
                          );
                        }}
                        hitSlop={8}
                      >
                        <Circle size={14} color="#ef4444" fill="#ef4444" />
                      </Pressable>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void openEpgGuide(ch);
                        }}
                        hitSlop={8}
                      >
                        <CalendarDays size={15} color="#9ca3af" />
                      </Pressable>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          setFolderModalChannel(ch);
                        }}
                        hitSlop={8}
                      >
                        <Folder size={14} color={WATCH_ACCENT} />
                      </Pressable>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          toggleHideIptvChannel(ch.name);
                        }}
                        hitSlop={8}
                      >
                        <EyeOff size={14} color="#6b7280" />
                      </Pressable>
                    </View>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      )}

      {/* ==================== MODE 1B: TIVIMATE 2D CABLE-STYLE EPG TIMELINE GRID + SEARCH ==================== */}
      {mode === "epg" && (
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 7 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#161922",
                borderRadius: 12,
                paddingHorizontal: 12,
                borderWidth: 1,
                borderColor: "#242938",
              }}
            >
              <Search size={15} color="#9ca3af" />
              <TextInput
                value={epgQuery}
                onChangeText={setEpgQuery}
                placeholder="Search EPG shows, movies, cricket, or channels..."
                placeholderTextColor="#6b7280"
                style={{
                  flex: 1,
                  color: "#fff",
                  fontSize: 13.5,
                  paddingVertical: 9,
                  paddingHorizontal: 8,
                }}
              />
              <Pressable
                onPress={async () => {
                  const spoken = await startBhavinVoiceSearch(
                    "Speak TV show, match, or channel name...",
                  );
                  if (spoken) setEpgQuery(spoken);
                }}
                style={{ paddingHorizontal: 6, paddingVertical: 4 }}
              >
                <Mic size={16} color={WATCH_ACCENT} />
              </Pressable>
              {epgQuery ? (
                <Pressable onPress={() => setEpgQuery("")}>
                  <X size={15} color="#9ca3af" />
                </Pressable>
              ) : null}
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                style={{
                  color: WATCH_ACCENT,
                  fontSize: 11.5,
                  fontWeight: "800",
                }}
              >
                24-HOUR CABLE EPG · {epgFilteredChannels.length} CHANNELS
                {epgGridLoading ? " · Loading 24h..." : ""}
                {iptvEpgOffsetHours !== 0
                  ? ` (${iptvEpgOffsetHours > 0 ? "+" : ""}${iptvEpgOffsetHours}h)`
                  : ""}
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                Scroll right for full 24h · ⏺ Rec / 🔁 Series
              </Text>
            </View>
            <Pressable
              onPress={async () => {
                const lines = epgFilteredChannels
                  .filter((ch) => ch.now)
                  .map(
                    (ch) =>
                      `${ch.name}: ${ch.now?.title ?? ""} (${formatClockTime(ch.now?.start ?? 0, iptvEpgOffsetHours)}–${formatClockTime(ch.now?.stop ?? 0, iptvEpgOffsetHours)})`,
                  );
                if (lines.length === 0) {
                  showDvrToast("No live guide entries to copy yet.");
                  return;
                }
                await Clipboard.setStringAsync(lines.join("\n"));
                showDvrToast("Now playing guide copied to clipboard.");
              }}
              style={{
                alignSelf: "flex-start",
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: "#1e2433",
                borderWidth: 1,
                borderColor: "#2d3548",
              }}
            >
              <Text
                style={{
                  color: WATCH_ACCENT_TEXT,
                  fontSize: 11,
                  fontWeight: "800",
                }}
              >
                Copy now playing
              </Text>
            </Pressable>
            <BhavinActionDeck title="EPG tools" actions={epgDeckActions} />
          </View>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 12,
              paddingBottom: bottomPad,
              gap: 7,
            }}
          >
            {epgFilteredChannels.map((ch) => (
              <Pressable
                key={`epg-${ch.id}`}
                onPress={() => openChannelPlayer(ch)}
                style={{
                  flexDirection: "row",
                  backgroundColor: "#141822",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#232836",
                  overflow: "hidden",
                }}
              >
                {/* Left Channel Column */}
                <View
                  style={{
                    width: 108,
                    padding: 9,
                    backgroundColor: "#10131b",
                    borderRightWidth: 1,
                    borderRightColor: "#232836",
                    justifyContent: "center",
                    gap: 4,
                  }}
                >
                  <Text
                    numberOfLines={2}
                    style={{
                      color: "#fff",
                      fontSize: 11.5,
                      fontWeight: "800",
                    }}
                  >
                    {ch.name}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#6b7280", fontSize: 9.5 }}
                  >
                    {ch.group}
                  </Text>
                </View>

                {/* Right Horizontal Programme Timeline */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{
                    padding: 7,
                    gap: 7,
                    alignItems: "stretch",
                  }}
                >
                  {ch.now && (
                    <Pressable
                      onPress={() => openChannelPlayer(ch)}
                      style={{
                        width: 190,
                        backgroundColor: WATCH_ACCENT_SOFT,
                        borderRadius: 9,
                        padding: 8,
                        borderWidth: 1,
                        borderColor: WATCH_ACCENT,
                        justifyContent: "space-between",
                        gap: 4,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: WATCH_ACCENT,
                            fontSize: 9.5,
                            fontWeight: "900",
                          }}
                        >
                          ● LIVE NOW
                        </Text>
                        <Text style={{ color: "#a7f3d0", fontSize: 9.5 }}>
                          {formatClockTime(ch.now.start, iptvEpgOffsetHours)}–
                          {formatClockTime(ch.now.stop, iptvEpgOffsetHours)}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={2}
                        style={{
                          color: "#fff",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        {ch.now.title}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginTop: 3,
                        }}
                      >
                        <View
                          style={{
                            flex: 1,
                            height: 3.5,
                            borderRadius: 2,
                            backgroundColor: "#0a221c",
                            overflow: "hidden",
                            marginRight: 6,
                          }}
                        >
                          <View
                            style={{
                              width: `${Math.round((ch.now.progress ?? 0.35) * 100)}%`,
                              height: "100%",
                              backgroundColor: WATCH_ACCENT,
                            }}
                          />
                        </View>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            void handleScheduleDvr(
                              ch,
                              ch.now?.title ?? ch.name,
                              ch.now?.start ?? 0,
                              ch.now?.stop ?? 0,
                              false,
                            );
                          }}
                          hitSlop={6}
                          style={{
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor: "#dc2626",
                          }}
                        >
                          <Text
                            style={{
                              color: "#fff",
                              fontSize: 8.5,
                              fontWeight: "900",
                            }}
                          >
                            ⏺ Rec
                          </Text>
                        </Pressable>
                      </View>
                    </Pressable>
                  )}

                  {ch.next &&
                    (() => {
                      const nextProg = ch.next;
                      const remId = `${ch.id}:${nextProg.start}`;
                      const isReminded = iptvReminders.some(
                        (r) => r.id === remId,
                      );
                      return (
                        <Pressable
                          onPress={() => void openEpgGuide(ch)}
                          style={{
                            width: 182,
                            backgroundColor: isReminded ? "#261e0c" : "#1a1f2c",
                            borderRadius: 9,
                            padding: 8,
                            borderWidth: 1,
                            borderColor: isReminded ? "#f59e0b" : "#283044",
                            justifyContent: "space-between",
                            gap: 4,
                          }}
                        >
                          <View
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <Text style={{ color: "#9ca3af", fontSize: 9.5 }}>
                              UP NEXT ·{" "}
                              {formatClockTime(
                                nextProg.start,
                                iptvEpgOffsetHours,
                              )}
                            </Text>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                toggleIptvReminder({
                                  id: remId,
                                  channelId: ch.id,
                                  channelName: ch.name,
                                  title: nextProg.title,
                                  startSec: nextProg.start,
                                });
                              }}
                              hitSlop={6}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 3,
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 999,
                                backgroundColor: isReminded
                                  ? "#f59e0b"
                                  : "#252c3e",
                              }}
                            >
                              <Clock
                                size={9}
                                color={isReminded ? "#000" : "#e5e7eb"}
                              />
                              <Text
                                style={{
                                  color: isReminded ? "#000" : "#e5e7eb",
                                  fontSize: 8.5,
                                  fontWeight: "900",
                                }}
                              >
                                {isReminded ? "Set" : "Remind"}
                              </Text>
                            </Pressable>
                          </View>
                          <Text
                            numberOfLines={2}
                            style={{
                              color: "#e5e7eb",
                              fontSize: 11,
                              fontWeight: "700",
                            }}
                          >
                            {nextProg.title}
                          </Text>
                          <View
                            style={{
                              flexDirection: "row",
                              gap: 4,
                              marginTop: 3,
                            }}
                          >
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleScheduleDvr(
                                  ch,
                                  nextProg.title,
                                  nextProg.start,
                                  nextProg.stop,
                                  false,
                                );
                              }}
                              hitSlop={5}
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 999,
                                backgroundColor: "#7f1d1d",
                              }}
                            >
                              <Text
                                style={{
                                  color: "#fecaca",
                                  fontSize: 8.5,
                                  fontWeight: "900",
                                }}
                              >
                                ⏺ Rec
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleScheduleDvr(
                                  ch,
                                  nextProg.title,
                                  nextProg.start,
                                  nextProg.stop,
                                  true,
                                );
                              }}
                              hitSlop={5}
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 999,
                                backgroundColor: WATCH_ACCENT_SOFT,
                              }}
                            >
                              <Text
                                style={{
                                  color: WATCH_ACCENT_TEXT,
                                  fontSize: 8.5,
                                  fontWeight: "900",
                                }}
                              >
                                🔁 Series
                              </Text>
                            </Pressable>
                          </View>
                        </Pressable>
                      );
                    })()}
                  {/* Full 24-Hour Horizontal EPG Slots beyond Up Next */}
                  {(epgGrid24h[ch.id] ?? [])
                    .filter(
                      (p) =>
                        !p.isLive && (!ch.next || p.start !== ch.next.start),
                    )
                    .slice(0, 22)
                    .map((prog, pidx) => {
                      const remId = `${ch.id}:${prog.start}`;
                      const isReminded = iptvReminders.some(
                        (r) => r.id === remId,
                      );
                      return (
                        <Pressable
                          key={`24h-${ch.id}-${prog.start}-${pidx}`}
                          onPress={() => void openEpgGuide(ch)}
                          style={{
                            width: 176,
                            backgroundColor: isReminded ? "#261e0c" : "#161b27",
                            borderRadius: 9,
                            padding: 8,
                            borderWidth: 1,
                            borderColor: isReminded ? "#f59e0b" : "#252c3e",
                            justifyContent: "space-between",
                            gap: 4,
                          }}
                        >
                          <View
                            style={{
                              flexDirection: "row",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <Text style={{ color: "#9ca3af", fontSize: 9 }}>
                              {formatClockTime(prog.start, iptvEpgOffsetHours)}–
                              {formatClockTime(prog.stop, iptvEpgOffsetHours)}
                            </Text>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                toggleIptvReminder({
                                  id: remId,
                                  channelId: ch.id,
                                  channelName: ch.name,
                                  title: prog.title,
                                  startSec: prog.start,
                                });
                              }}
                              hitSlop={5}
                              style={{
                                paddingHorizontal: 5,
                                paddingVertical: 1.5,
                                borderRadius: 999,
                                backgroundColor: isReminded
                                  ? "#f59e0b"
                                  : "#252c3e",
                              }}
                            >
                              <Text
                                style={{
                                  color: isReminded ? "#000" : "#e5e7eb",
                                  fontSize: 8,
                                  fontWeight: "900",
                                }}
                              >
                                {isReminded ? "Set" : "Remind"}
                              </Text>
                            </Pressable>
                          </View>
                          <Text
                            numberOfLines={2}
                            style={{
                              color: "#e5e7eb",
                              fontSize: 10.5,
                              fontWeight: "700",
                            }}
                          >
                            {prog.title}
                          </Text>
                          <View style={{ flexDirection: "row", gap: 4 }}>
                            {prog.stop <= nowSec && iptvCatchupEnabled && (
                              <Pressable
                                onPress={(e) => {
                                  e.stopPropagation();
                                  playCatchup(ch, prog);
                                }}
                                hitSlop={4}
                                style={{
                                  paddingHorizontal: 6,
                                  paddingVertical: 2,
                                  borderRadius: 999,
                                  backgroundColor: "#1e3a8a",
                                }}
                              >
                                <Text
                                  style={{
                                    color: "#bfdbfe",
                                    fontSize: 8,
                                    fontWeight: "900",
                                  }}
                                >
                                  ▶ Replay
                                </Text>
                              </Pressable>
                            )}
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleScheduleDvr(
                                  ch,
                                  prog.title,
                                  prog.start,
                                  prog.stop,
                                  false,
                                );
                              }}
                              hitSlop={4}
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 999,
                                backgroundColor: "#7f1d1d",
                              }}
                            >
                              <Text
                                style={{
                                  color: "#fecaca",
                                  fontSize: 8,
                                  fontWeight: "900",
                                }}
                              >
                                ⏺ Rec
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleScheduleDvr(
                                  ch,
                                  prog.title,
                                  prog.start,
                                  prog.stop,
                                  true,
                                );
                              }}
                              hitSlop={4}
                              style={{
                                paddingHorizontal: 6,
                                paddingVertical: 2,
                                borderRadius: 999,
                                backgroundColor: WATCH_ACCENT_SOFT,
                              }}
                            >
                              <Text
                                style={{
                                  color: WATCH_ACCENT_TEXT,
                                  fontSize: 8,
                                  fontWeight: "900",
                                }}
                              >
                                🔁 Series
                              </Text>
                            </Pressable>
                          </View>
                        </Pressable>
                      );
                    })}
                </ScrollView>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ==================== MODE 2: NUVIO CINEMA (4 PROFILES + 4K RD STREAMS) ==================== */}
      {mode === "cinema" && (
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  borderWidth: 1,
                  borderColor: "#242938",
                }}
              >
                <Search size={15} color="#9ca3af" />
                <TextInput
                  value={cinemaQuery}
                  onChangeText={setCinemaQuery}
                  onSubmitEditing={() => void runCinemaSearch()}
                  placeholder="Search Bollywood, Gujarati, Hollywood movies & series..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    color: "#fff",
                    fontSize: 13.5,
                    paddingVertical: 9,
                    paddingHorizontal: 8,
                  }}
                />
                <Pressable
                  onPress={async () => {
                    const spoken = await startBhavinVoiceSearch(
                      "Speak movie or web series name...",
                    );
                    if (spoken) {
                      setCinemaQuery(spoken);
                      void runCinemaSearch(spoken);
                    }
                  }}
                  style={{ paddingHorizontal: 6, paddingVertical: 4 }}
                >
                  <Mic size={16} color={WATCH_ACCENT} />
                </Pressable>
                {cinemaQuery ? (
                  <Pressable
                    onPress={() => {
                      setCinemaQuery("");
                      setCinemaSearchResults(null);
                    }}
                  >
                    <X size={15} color="#9ca3af" />
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                onPress={() => void runCinemaSearch()}
                disabled={cinemaSearching}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: WATCH_ACCENT,
                }}
              >
                {cinemaSearching ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "800" }}
                  >
                    Go
                  </Text>
                )}
              </Pressable>
            </View>

            {bhavinRecentCinemaSearches.length > 0 && !cinemaSearchResults && (
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6, alignItems: "center" }}
                  style={{ flex: 1 }}
                >
                  <Text
                    style={{
                      color: "#6b7280",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    RECENT
                  </Text>
                  {bhavinRecentCinemaSearches.map((q) => (
                    <Pressable
                      key={q}
                      onPress={() => {
                        setCinemaQuery(q);
                        void runCinemaSearch(q);
                      }}
                      onLongPress={() => removeRecentCinemaSearch(q)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: "#181c26",
                        borderWidth: 1,
                        borderColor: "#242938",
                      }}
                    >
                      <Text style={{ color: "#cbd5e1", fontSize: 11 }}>
                        {q}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <Pressable
                  onPress={async () => {
                    if (bhavinRecentCinemaSearches.length === 0) return;
                    await Clipboard.setStringAsync(
                      bhavinRecentCinemaSearches.join("\n"),
                    );
                    showDvrToast("Recent searches copied to clipboard.");
                  }}
                  hitSlop={6}
                >
                  <Text
                    style={{
                      color: "#9ca3af",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    Copy
                  </Text>
                </Pressable>
                <Pressable onPress={clearRecentCinemaSearches} hitSlop={6}>
                  <Text
                    style={{
                      color: "#6b7280",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    Clear
                  </Text>
                </Pressable>
              </View>
            )}
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable
                onPress={() => {
                  const card = pickRandomFromRows(
                    orderedCinemaRows.length > 0
                      ? orderedCinemaRows
                      : cinemaRows,
                    { excludeIds: recentCinemaPicksRef.current.slice(-8) },
                  );
                  if (!card) {
                    showDvrToast(
                      "Cinema is still loading. Try again in a moment.",
                    );
                    return;
                  }
                  recentCinemaPicksRef.current = [
                    ...recentCinemaPicksRef.current,
                    card.id,
                  ].slice(-8);
                  setCinemaSearchResults(null);
                  void openCinemaDetail(card);
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: "#1e2433",
                  borderWidth: 1,
                  borderColor: WATCH_ACCENT,
                }}
              >
                <Text
                  style={{
                    color: WATCH_ACCENT_TEXT,
                    fontSize: 11.5,
                    fontWeight: "800",
                  }}
                >
                  Pick for me
                </Text>
              </Pressable>
            </View>

            {/* 4 Nuvio Profile Presets imported from user's backup */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7 }}
            >
              {NUVIO_PROFILES.map((prof) => {
                const active = nuvioProfile === prof.id;
                return (
                  <Pressable
                    key={prof.id}
                    onPress={() => setNuvioProfile(prof.id)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: active ? WATCH_ACCENT : "#181c26",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#000" : "#d1d5db",
                        fontSize: 11.5,
                        fontWeight: "700",
                      }}
                    >
                      {prof.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <BhavinActionDeck
              title="Cinema tools"
              actions={cinemaDeckActions}
            />
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingBottom: bottomPad,
              gap: 18,
            }}
          >
            {cinemaSearchDisplay && (
              <View style={{ gap: 14 }}>
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 16,
                  }}
                >
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "movie", label: "Movies" },
                      { id: "series", label: "Series" },
                    ] as const
                  ).map((f) => {
                    const active = cinemaSearchType === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => setCinemaSearchType(f.id)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: active ? WATCH_ACCENT : "#181c26",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#d1d5db",
                            fontSize: 11,
                            fontWeight: "800",
                          }}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() =>
                      setCinemaSearchSort((v) =>
                        v === "rating"
                          ? "year"
                          : v === "year"
                            ? "name"
                            : "rating",
                      )
                    }
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: "#1e2433",
                      borderWidth: 1,
                      borderColor: "#2d3548",
                    }}
                  >
                    <Text
                      style={{
                        color: WATCH_ACCENT_TEXT,
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {cinemaSearchSort === "rating"
                        ? "Sort: Rating"
                        : cinemaSearchSort === "year"
                          ? "Sort: Year"
                          : "Sort: A–Z"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      const lines = [
                        ...cinemaSearchDisplay.movies.map(
                          (c) =>
                            `${c.name}${c.year ? ` (${c.year})` : ""} · Movie`,
                        ),
                        ...cinemaSearchDisplay.series.map(
                          (c) =>
                            `${c.name}${c.year ? ` (${c.year})` : ""} · Series`,
                        ),
                      ];
                      if (lines.length === 0) return;
                      await Clipboard.setStringAsync(lines.join("\n"));
                      showDvrToast("Search results copied to clipboard.");
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: "#1e2433",
                      borderWidth: 1,
                      borderColor: "#2d3548",
                    }}
                  >
                    <Text
                      style={{
                        color: "#e5e7eb",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      Copy results
                    </Text>
                  </Pressable>
                </View>
                {[
                  { title: "Movies Found", items: cinemaSearchDisplay.movies },
                  { title: "Series Found", items: cinemaSearchDisplay.series },
                ].map((grp) =>
                  grp.items.length > 0 ? (
                    <View key={grp.title} style={{ gap: 8 }}>
                      <Text
                        style={{
                          color: WATCH_ACCENT,
                          fontSize: 14,
                          fontWeight: "800",
                          paddingHorizontal: 16,
                        }}
                      >
                        {grp.title} ({grp.items.length})
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{
                          paddingHorizontal: 16,
                          gap: 10,
                        }}
                      >
                        {grp.items.map((item) => (
                          <Pressable
                            key={`${item.type}-${item.id}`}
                            onPress={() => void openCinemaDetail(item)}
                            style={{ width: 118, gap: 5 }}
                          >
                            <Image
                              source={
                                item.poster ? { uri: item.poster } : undefined
                              }
                              style={{
                                width: 118,
                                height: 174,
                                borderRadius: 10,
                                backgroundColor: "#1b2130",
                              }}
                            />
                            <Text
                              numberOfLines={1}
                              style={{
                                color: "#fff",
                                fontSize: 12,
                                fontWeight: "700",
                              }}
                            >
                              {item.name}
                            </Text>
                            <Text style={{ color: "#9ca3af", fontSize: 10 }}>
                              {[
                                item.year,
                                item.imdbRating ? `★ ${item.imdbRating}` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null,
                )}
              </View>
            )}

            {continueWatchingList.length > 0 && !cinemaSearchResults && (
              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 16,
                  }}
                >
                  <Text
                    style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                  >
                    Continue Watching
                  </Text>
                  <Pressable onPress={clearContinueWatching} hitSlop={8}>
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      Clear
                    </Text>
                  </Pressable>
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    paddingHorizontal: 16,
                  }}
                >
                  <Pressable
                    onPress={async () => {
                      if (continueWatchingList.length === 0) return;
                      await Clipboard.setStringAsync(
                        continueWatchingDisplayed
                          .map(
                            (cw) =>
                              `${cw.name}${cw.season && cw.episode ? ` S${cw.season}E${cw.episode}` : ""} · ${continueProgressPct(cw)}%`,
                          )
                          .join("\n"),
                      );
                      showDvrToast("Continue Watching copied to clipboard.");
                    }}
                    hitSlop={6}
                  >
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      Copy
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setContinueSort((v) =>
                        v === "recent" ? "progress" : "recent",
                      )
                    }
                    hitSlop={6}
                  >
                    <Text
                      style={{
                        color: WATCH_ACCENT_TEXT,
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {continueSort === "progress"
                        ? "Sort: Progress"
                        : "Sort: Recent"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const ids = finishedContinueIds(continueWatchingList);
                      if (ids.length === 0) {
                        showDvrToast(
                          "No finished titles (95% or more) to clear.",
                        );
                        return;
                      }
                      for (const id of ids) removeContinueWatching(id);
                      showDvrToast(
                        `Cleared ${ids.length} finished title${ids.length === 1 ? "" : "s"}.`,
                      );
                    }}
                    hitSlop={6}
                  >
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      Clear finished
                    </Text>
                  </Pressable>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                >
                  {continueWatchingDisplayed.map((cw) => {
                    const pct =
                      cw.durationMs > 0 ? continueProgressPct(cw) : 10;
                    return (
                      <Pressable
                        key={cw.id}
                        onPress={() =>
                          void openCinemaDetail({
                            id: cw.id,
                            imdbId: cw.id,
                            type: cw.type,
                            name: cw.name,
                            poster: cw.poster,
                            background: cw.poster,
                            year: "",
                            imdbRating: "",
                            genres: [],
                            description: "",
                          })
                        }
                        style={{ width: 126, gap: 4 }}
                      >
                        <View style={{ position: "relative" }}>
                          <Image
                            source={cw.poster ? { uri: cw.poster } : undefined}
                            style={{
                              width: 126,
                              height: 180,
                              borderRadius: 10,
                              backgroundColor: "#1b2130",
                            }}
                          />
                          <View
                            style={{
                              position: "absolute",
                              left: 6,
                              right: 6,
                              bottom: 6,
                              height: 4,
                              borderRadius: 2,
                              backgroundColor: "rgba(0,0,0,0.65)",
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                width: `${pct}%`,
                                height: "100%",
                                backgroundColor: WATCH_ACCENT,
                              }}
                            />
                          </View>
                          <Pressable
                            onPress={() => removeContinueWatching(cw.id)}
                            hitSlop={6}
                            style={{
                              position: "absolute",
                              top: 4,
                              right: 4,
                              width: 22,
                              height: 22,
                              borderRadius: 11,
                              backgroundColor: "rgba(0,0,0,0.72)",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <X size={12} color="#fff" />
                          </Pressable>
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {cw.name}
                        </Text>
                        <Text style={{ color: WATCH_ACCENT, fontSize: 10 }}>
                          {cw.season && cw.episode
                            ? `S${cw.season}E${cw.episode} · ${pct}%`
                            : `Resume ${pct}%`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {bhavinRecentCinemaViews.length > 0 && !cinemaSearchResults && (
              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 16,
                  }}
                >
                  <Text
                    style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                  >
                    Recently Viewed
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <Pressable
                      onPress={async () => {
                        if (bhavinRecentCinemaViews.length === 0) return;
                        await Clipboard.setStringAsync(
                          bhavinRecentCinemaViews
                            .map(
                              (rv) =>
                                `${rv.name}${rv.year ? ` (${rv.year})` : ""}`,
                            )
                            .join("\n"),
                        );
                        showDvrToast("Recently Viewed copied to clipboard.");
                      }}
                      hitSlop={6}
                    >
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Copy
                      </Text>
                    </Pressable>
                    <Pressable onPress={clearRecentCinemaViews} hitSlop={8}>
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Clear
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                >
                  {bhavinRecentCinemaViews.map((rv) => (
                    <Pressable
                      key={`${rv.type}-${rv.id}`}
                      onPress={() =>
                        void openCinemaDetail({
                          id: rv.id,
                          imdbId: rv.imdbId,
                          type: rv.type,
                          name: rv.name,
                          poster: rv.poster,
                          background: rv.poster,
                          year: rv.year,
                          imdbRating: rv.imdbRating,
                          genres: [],
                          description: "",
                        })
                      }
                      style={{ width: 112, gap: 4 }}
                    >
                      <View style={{ position: "relative" }}>
                        <Image
                          source={rv.poster ? { uri: rv.poster } : undefined}
                          style={{
                            width: 112,
                            height: 164,
                            borderRadius: 10,
                            backgroundColor: "#1b2130",
                          }}
                        />
                        <Pressable
                          onPress={() => removeRecentCinemaView(rv.id, rv.type)}
                          hitSlop={6}
                          style={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            width: 22,
                            height: 22,
                            borderRadius: 11,
                            backgroundColor: "rgba(0,0,0,0.72)",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <X size={12} color="#fff" />
                        </Pressable>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 11.5,
                          fontWeight: "700",
                        }}
                      >
                        {rv.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {watchlist.length > 0 && !cinemaSearchResults && (
              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 16,
                  }}
                >
                  <Text
                    style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                  >
                    My Watchlist ({watchlist.length})
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <Pressable
                      onPress={async () => {
                        if (displayedWatchlist.length === 0) return;
                        await Clipboard.setStringAsync(
                          displayedWatchlist
                            .map(
                              (w) => `${w.name}${w.year ? ` (${w.year})` : ""}`,
                            )
                            .join("\n"),
                        );
                        showDvrToast("Watchlist copied to clipboard.");
                      }}
                      hitSlop={6}
                    >
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Copy
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        setWatchlistSort((v) =>
                          v === "recent"
                            ? "az"
                            : v === "az"
                              ? "rating"
                              : v === "rating"
                                ? "year"
                                : "recent",
                        )
                      }
                      hitSlop={6}
                    >
                      <Text
                        style={{
                          color: WATCH_ACCENT_TEXT,
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        {watchlistSort === "az"
                          ? "Sort: A–Z"
                          : watchlistSort === "rating"
                            ? "Sort: Top rated"
                            : watchlistSort === "year"
                              ? "Sort: Year"
                              : "Sort: Newest"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        Alert.alert(
                          "Clear watchlist?",
                          "Remove all titles from My Watchlist on this device?",
                          [
                            { text: "Cancel", style: "cancel" },
                            {
                              text: "Clear",
                              style: "destructive",
                              onPress: () => replaceWatchlist([]),
                            },
                          ],
                        );
                      }}
                      hitSlop={6}
                    >
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Clear All
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 11,
                    paddingHorizontal: 16,
                  }}
                >
                  {watchlistSummary.text}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 6,
                    paddingHorizontal: 16,
                  }}
                >
                  {(
                    [
                      { id: "all", label: `All (${watchlist.length})` },
                      {
                        id: "movie",
                        label: `Movies (${watchlistSummary.movies})`,
                      },
                      {
                        id: "series",
                        label: `Series (${watchlistSummary.series})`,
                      },
                    ] as const
                  ).map((f) => {
                    const active = watchlistTypeFilter === f.id;
                    return (
                      <Pressable
                        key={f.id}
                        onPress={() => setWatchlistTypeFilter(f.id)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: active ? WATCH_ACCENT : "#181c26",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#d1d5db",
                            fontSize: 10.5,
                            fontWeight: "800",
                          }}
                        >
                          {f.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => {
                      if (displayedWatchlist.length === 0) {
                        showDvrToast("No saved titles in this filter.");
                        return;
                      }
                      const pick =
                        displayedWatchlist[
                          Math.floor(Math.random() * displayedWatchlist.length)
                        ];
                      if (!pick) return;
                      void openCinemaDetail({
                        id: pick.id,
                        imdbId: pick.id,
                        type: pick.type,
                        name: pick.name,
                        poster: pick.poster,
                        background: pick.poster,
                        year: pick.year || "",
                        imdbRating: pick.imdbRating || "",
                        genres: [],
                        description: "",
                      });
                    }}
                    style={{
                      marginLeft: "auto",
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#1e2433",
                      borderWidth: 1,
                      borderColor: WATCH_ACCENT,
                    }}
                  >
                    <Text
                      style={{
                        color: WATCH_ACCENT_TEXT,
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      Pick
                    </Text>
                  </Pressable>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                >
                  {displayedWatchlist.map((wl) => (
                    <Pressable
                      key={wl.id}
                      onPress={() =>
                        void openCinemaDetail({
                          id: wl.id,
                          imdbId: wl.id,
                          type: wl.type,
                          name: wl.name,
                          poster: wl.poster,
                          background: wl.poster,
                          year: wl.year || "",
                          imdbRating: wl.imdbRating || "",
                          genres: [],
                          description: "",
                        })
                      }
                      style={{ width: 112, gap: 4 }}
                    >
                      <View style={{ position: "relative" }}>
                        <Image
                          source={wl.poster ? { uri: wl.poster } : undefined}
                          style={{
                            width: 112,
                            height: 164,
                            borderRadius: 10,
                            backgroundColor: "#1b2130",
                          }}
                        />
                        <Pressable
                          onPress={() => toggleWatchlist(wl)}
                          hitSlop={6}
                          style={{
                            position: "absolute",
                            top: 4,
                            right: 4,
                            width: 22,
                            height: 22,
                            borderRadius: 11,
                            backgroundColor: "rgba(0,0,0,0.72)",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <X size={12} color="#fff" />
                        </Pressable>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 11.5,
                          fontWeight: "700",
                        }}
                      >
                        {wl.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {cinemaLoading && orderedCinemaRows.length === 0 ? (
              <View style={{ paddingVertical: 40, alignItems: "center" }}>
                <ActivityIndicator size="large" color={WATCH_ACCENT} />
                <Text style={{ color: "#9ca3af", marginTop: 10, fontSize: 13 }}>
                  Loading Bollywood, Gujarati & 4K Global Cinema...
                </Text>
              </View>
            ) : (
              orderedCinemaRows.map((row) => (
                <View key={row.id} style={{ gap: 8 }}>
                  <Text
                    style={{
                      color: "#fff",
                      fontSize: 15,
                      fontWeight: "800",
                      paddingHorizontal: 16,
                    }}
                  >
                    {row.title}
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                  >
                    {row.items.map((item) => (
                      <Pressable
                        key={`${row.id}-${item.id}`}
                        onPress={() => void openCinemaDetail(item)}
                        style={{ width: 118, gap: 4 }}
                      >
                        <Image
                          source={
                            item.poster ? { uri: item.poster } : undefined
                          }
                          style={{
                            width: 118,
                            height: 174,
                            borderRadius: 10,
                            backgroundColor: "#1b2130",
                          }}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {item.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{ color: "#9ca3af", fontSize: 10 }}
                        >
                          {[
                            item.year,
                            item.imdbRating ? `★ ${item.imdbRating}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      )}

      {/* ==================== MODE 3: NUVIO+IPTV / MYTVONLINE3 GAME DAY SPORTS HUB ==================== */}
      {mode === "sports" && (
        <BhavinSportsHubView
          visibleChannels={visibleChannels}
          sportsChannels={sportsChannels}
          bottomPad={bottomPad}
          onPlayChannel={(ch, matchOverlay) =>
            openChannelPlayer(ch, matchOverlay)
          }
          onAddToMultiview={addChannelToMultiview}
          onRecordChannel={(ch, title, startSec, stopSec) =>
            void handleScheduleDvr(ch, title, startSec, stopSec)
          }
          onLaunchSixSports={() => {
            fillSixMultiview("sports");
            setMultiviewLayout("1+5");
            setMode("multiview");
          }}
          onPlayHighlight={(query, title) =>
            setSmartTubeState({
              visible: true,
              highlightQuery: query,
              title,
              subtitle: "Official Sports Highlights · SmartTube In-App",
            })
          }
        />
      )}

      {/* ==================== MODE 3B: NUVIO+IPTV ONE CALENDAR ==================== */}
      {mode === "calendar" && (
        <BhavinOneCalendarView
          visibleChannels={visibleChannels}
          bottomPad={bottomPad}
          onPlayChannel={(ch) => openChannelPlayer(ch)}
          onOpenCinema={(card) => {
            setMode("cinema");
            void openCinemaDetail(card);
          }}
        />
      )}

      {/* ==================== MODE 4: 6-SCREEN SIMULTANEOUS IPTV MULTIVIEW ==================== */}
      {mode === "multiview" && (
        <View
          style={{
            flex: 1,
            paddingHorizontal: 10,
            paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 72,
            gap: 8,
          }}
        >
          {/* Layout & Quick-Fill Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 6, alignItems: "center" }}
          >
            {MULTIVIEW_LAYOUTS.map((l) => {
              const active = multiviewLayout === l.id;
              return (
                <Pressable
                  key={l.id}
                  onPress={() => setMultiviewLayout(l.id)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: active ? WATCH_ACCENT : "#181c26",
                  }}
                >
                  <Text
                    style={{
                      color: active ? "#000" : "#e5e7eb",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    {l.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => fillSixMultiview("sports")}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: WATCH_ACCENT_SOFT,
                borderWidth: 1,
                borderColor: WATCH_ACCENT,
              }}
            >
              <Text
                style={{ color: WATCH_ACCENT, fontSize: 11, fontWeight: "800" }}
              >
                Fill 6× Sports
              </Text>
            </Pressable>
            <Pressable
              onPress={() => fillSixMultiview("indian")}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: "#1f2534",
              }}
            >
              <Text
                style={{ color: "#e5e7eb", fontSize: 11, fontWeight: "700" }}
              >
                Fill 6× Indian
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSaveMultiModalOpen(true)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: "#261e0c",
                borderWidth: 1,
                borderColor: "#f59e0b",
              }}
            >
              <Save size={11} color="#f59e0b" />
              <Text
                style={{ color: "#fde68a", fontSize: 11, fontWeight: "800" }}
              >
                Saved ({savedMultiviewPresets.length}/20)
              </Text>
            </Pressable>
          </ScrollView>

          {/* 1-Tap Saved Multiview Presets Strip (up to 20 saved lineups!) */}
          {savedMultiviewPresets.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 6, alignItems: "center" }}
            >
              {savedMultiviewPresets.map((pr) => (
                <Pressable
                  key={pr.id}
                  onPress={() => handleLoadMultiviewPreset(pr)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: "#161d2b",
                    borderWidth: 1,
                    borderColor: "#2e3a52",
                  }}
                >
                  <Text
                    style={{
                      color: "#e5e7eb",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    ★ {pr.name} ({pr.layout})
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}

          {/* 2-Screen Layout */}
          {multiviewLayout === "2" && (
            <View
              style={{
                flex: 1,
                flexDirection: isWide ? "row" : "column",
                gap: 6,
              }}
            >
              {renderMultiviewPane(0)}
              {renderMultiviewPane(1)}
            </View>
          )}

          {/* 4-Screen 2x2 Grid */}
          {multiviewLayout === "4" && (
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                {renderMultiviewPane(0, true)}
                {renderMultiviewPane(1, true)}
              </View>
              <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                {renderMultiviewPane(2, true)}
                {renderMultiviewPane(3, true)}
              </View>
            </View>
          )}

          {/* 6-Screen Simultaneous Grid (3x2 landscape/TV, 2x3 portrait phone!) */}
          {multiviewLayout === "6" &&
            (isWide ? (
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                  {renderMultiviewPane(0, true)}
                  {renderMultiviewPane(1, true)}
                  {renderMultiviewPane(2, true)}
                </View>
                <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                  {renderMultiviewPane(3, true)}
                  {renderMultiviewPane(4, true)}
                  {renderMultiviewPane(5, true)}
                </View>
              </View>
            ) : (
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                  {renderMultiviewPane(0, true)}
                  {renderMultiviewPane(1, true)}
                </View>
                <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                  {renderMultiviewPane(2, true)}
                  {renderMultiviewPane(3, true)}
                </View>
                <View style={{ flex: 1, flexDirection: "row", gap: 6 }}>
                  {renderMultiviewPane(4, true)}
                  {renderMultiviewPane(5, true)}
                </View>
              </View>
            ))}

          {/* 9-Screen OTT Navigator Studio Mode (3x3 Simultaneous Live Wall!) */}
          {multiviewLayout === "9" && (
            <View style={{ flex: 1, gap: 5 }}>
              <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
                {renderMultiviewPane(0, true)}
                {renderMultiviewPane(1, true)}
                {renderMultiviewPane(2, true)}
              </View>
              <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
                {renderMultiviewPane(3, true)}
                {renderMultiviewPane(4, true)}
                {renderMultiviewPane(5, true)}
              </View>
              <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
                {renderMultiviewPane(6, true)}
                {renderMultiviewPane(7, true)}
                {renderMultiviewPane(8, true)}
              </View>
            </View>
          )}

          {/* 1+5 Focus Layout: Big Main Screen + 5 Simultaneous Side/Bottom Screens */}
          {multiviewLayout === "1+5" && (
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ flex: 1.5 }}>{renderMultiviewPane(0)}</View>
              <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
                {renderMultiviewPane(1, true)}
                {renderMultiviewPane(2, true)}
                {renderMultiviewPane(3, true)}
              </View>
              <View style={{ flex: 1, flexDirection: "row", gap: 5 }}>
                {renderMultiviewPane(4, true)}
                {renderMultiviewPane(5, true)}
              </View>
            </View>
          )}
        </View>
      )}

      {/* ==================== MODE 5: TIVIMATE PREMIUM + NUVIO CLOUD & LOCAL DVR LIBRARY ==================== */}
      {mode === "dvr" && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: bottomPad,
            gap: 14,
          }}
        >
          {/* Header Summary Card */}
          <View
            style={{
              backgroundColor: "#141925",
              borderRadius: 14,
              padding: 13,
              borderWidth: 1,
              borderColor: "#ef4444",
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 7,
                  flex: 1,
                }}
              >
                <HardDrive size={17} color="#ef4444" />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 14.5, fontWeight: "900" }}
                  >
                    TeleDrive Cloud DVR + Device PVR
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    Auto-Archives to TeleDrive (/Bhavin-DVR) · Series Auto-Rec ·{" "}
                    {iptvRecordAdFree
                      ? "Ad-free: exact EPG window (0 min pad)"
                      : "±3 min padding"}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => void loadDvrLibrary()}
                style={{
                  padding: 8,
                  borderRadius: 999,
                  backgroundColor: "#1e2636",
                }}
              >
                {dvrLoading ? (
                  <ActivityIndicator size="small" color={WATCH_ACCENT} />
                ) : (
                  <RefreshCw size={14} color={WATCH_ACCENT} />
                )}
              </Pressable>
            </View>
            <Text style={{ color: "#cbd5e1", fontSize: 11, lineHeight: 16 }}>
              Tap{" "}
              <Text style={{ color: "#f87171", fontWeight: "900" }}>⏺ Rec</Text>{" "}
              on any Live TV channel, EPG show, or Full Guide to record on VPS 1
              (keeps recording even when phone is off!), or tap{" "}
              <Text style={{ color: WATCH_ACCENT_TEXT, fontWeight: "900" }}>
                🔁 Series
              </Text>{" "}
              to auto-record every airing automatically.
            </Text>
            <Pressable
              onPress={() => {
                setCustomDvrTitle("");
                setCustomDvrChannelQuery("");
                setCustomDvrStartMin("5");
                setCustomDvrDurationMin("60");
                setCustomDvrOpen(true);
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 9,
                borderRadius: 10,
                backgroundColor: "#1f2937",
                borderWidth: 1,
                borderColor: "#f59e0b",
              }}
            >
              <Text
                style={{ color: "#fbbf24", fontSize: 12, fontWeight: "900" }}
              >
                Schedule Custom-Time Recording
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                const lines = formatDvrLibraryText([
                  ...serverRecordings.map((r) => ({
                    title: r.title,
                    channel_name: r.channel_name,
                    status: r.status,
                  })),
                  ...localRecordings.map((r) => ({
                    title: r.name,
                    channel_name: "Device PVR",
                    status: "local",
                  })),
                ]);
                if (!lines) {
                  showDvrToast("No recordings to copy yet.");
                  return;
                }
                await Clipboard.setStringAsync(lines);
                showDvrToast("DVR library copied to clipboard.");
              }}
              style={{
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: "#1f2937",
                alignItems: "center",
              }}
            >
              <Text
                style={{ color: "#e5e7eb", fontSize: 11.5, fontWeight: "800" }}
              >
                Copy library
              </Text>
            </Pressable>
          </View>

          {/* DVR search & sort */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#161922",
                borderRadius: 10,
                paddingHorizontal: 10,
                borderWidth: 1,
                borderColor: "#242938",
              }}
            >
              <Search size={14} color="#9ca3af" />
              <TextInput
                value={dvrQuery}
                onChangeText={setDvrQuery}
                placeholder="Search DVR recordings..."
                placeholderTextColor="#6b7280"
                style={{
                  flex: 1,
                  color: "#fff",
                  fontSize: 12.5,
                  paddingVertical: 8,
                  paddingHorizontal: 6,
                }}
              />
              {dvrQuery ? (
                <Pressable onPress={() => setDvrQuery("")}>
                  <X size={14} color="#9ca3af" />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={() =>
                setDvrSortMode(dvrSortMode === "newest" ? "name" : "newest")
              }
              style={{
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: "#1e2433",
                borderWidth: 1,
                borderColor: "#2d3548",
              }}
            >
              <Text
                style={{
                  color: WATCH_ACCENT_TEXT,
                  fontSize: 11,
                  fontWeight: "800",
                }}
              >
                {dvrSortMode === "name" ? "Sort: A–Z" : "Sort: Newest"}
              </Text>
            </Pressable>
          </View>

          <BhavinActionDeck title="DVR tools" actions={dvrDeckActions} />

          {/* Active & Scheduled Server Recordings */}
          {(() => {
            const activeRecs = filterDvrItems(
              serverRecordings.filter(
                (r) => r.status === "recording" || r.status === "scheduled",
              ),
              dvrQuery,
            );
            return (
              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text
                    style={{
                      color: "#f87171",
                      fontSize: 11.5,
                      fontWeight: "900",
                      textTransform: "uppercase",
                    }}
                  >
                    Active & Scheduled ({activeRecs.length})
                  </Text>
                  <Pressable
                    onPress={async () => {
                      const lines = formatDvrLibraryText(activeRecs);
                      if (!lines) {
                        showDvrToast("No active recordings to copy.");
                        return;
                      }
                      await Clipboard.setStringAsync(lines);
                      showDvrToast("Active DVR list copied to clipboard.");
                    }}
                    hitSlop={6}
                  >
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      Copy active
                    </Text>
                  </Pressable>
                </View>
                {activeRecs.length === 0 ? (
                  <View
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: "#232836",
                    }}
                  >
                    <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                      No active or scheduled recordings yet. Tap ⏺ on any Live
                      channel or EPG show!
                    </Text>
                  </View>
                ) : (
                  activeRecs.map((rec) => {
                    const isLiveRec = rec.status === "recording";
                    const mb = ((rec.bytes || 0) / (1024 * 1024)).toFixed(1);
                    return (
                      <View
                        key={rec.id}
                        style={{
                          backgroundColor: isLiveRec ? "#2a1216" : "#181d29",
                          borderRadius: 12,
                          padding: 12,
                          borderWidth: 1,
                          borderColor: isLiveRec ? "#ef4444" : "#f59e0b",
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text
                            style={{
                              color: isLiveRec ? "#f87171" : "#fbbf24",
                              fontSize: 10,
                              fontWeight: "900",
                            }}
                          >
                            {isLiveRec
                              ? `● RECORDING LIVE · ${mb} MB`
                              : `⏰ SCHEDULED · ${formatClockTime(rec.start_ts, iptvEpgOffsetHours)} – ${formatClockTime(rec.stop_ts, iptvEpgOffsetHours)}`}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#fff",
                              fontSize: 13.5,
                              fontWeight: "800",
                            }}
                          >
                            {rec.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{ color: "#9ca3af", fontSize: 11 }}
                          >
                            {rec.channel_name}
                            {rec.series_rule_id ? " · 🔁 Auto-Series" : ""}
                          </Text>
                        </View>
                        {isLiveRec ? (
                          <Pressable
                            onPress={async () => {
                              const stopRes = await stopBhavinDvrDetailed(
                                rec.id,
                              );
                              showDvrToast(
                                stopRes.ok
                                  ? `Stopped recording "${rec.title}" — saved to TeleDrive Cloud DVR!`
                                  : (stopRes.error ??
                                      "Could not stop recording — it may still be recording."),
                              );
                              setTimeout(() => void loadDvrLibrary(), 1200);
                            }}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 4,
                              paddingHorizontal: 10,
                              paddingVertical: 7,
                              borderRadius: 9,
                              backgroundColor: "#dc2626",
                            }}
                          >
                            <Square size={11} color="#fff" fill="#fff" />
                            <Text
                              style={{
                                color: "#fff",
                                fontSize: 11,
                                fontWeight: "900",
                              }}
                            >
                              Stop
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={async () => {
                              const delRes = await deleteBhavinDvrDetailed(
                                rec.id,
                              );
                              if (!delRes.ok) {
                                showDvrToast(
                                  delRes.error ??
                                    "Could not delete — recording kept.",
                                );
                              }
                              void loadDvrLibrary();
                            }}
                            style={{
                              padding: 8,
                              borderRadius: 9,
                              backgroundColor: "#262c3d",
                            }}
                          >
                            <Trash2 size={14} color="#f87171" />
                          </Pressable>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            );
          })()}

          {/* Series Auto-Recording Rules */}
          <View style={{ gap: 8 }}>
            <Text
              style={{
                color: WATCH_ACCENT,
                fontSize: 11.5,
                fontWeight: "900",
                textTransform: "uppercase",
              }}
            >
              Series Auto-Record Rules ({seriesRules.length})
            </Text>
            {seriesRules.length === 0 ? (
              <Text style={{ color: "#6b7280", fontSize: 11.5 }}>
                Tap "🔁 Series" on any show in EPG to auto-record every episode
                or match automatically.
              </Text>
            ) : (
              seriesRules.map((rule) => (
                <View
                  key={rule.id}
                  style={{
                    backgroundColor: "#122420",
                    borderRadius: 12,
                    padding: 11,
                    borderWidth: 1,
                    borderColor: WATCH_ACCENT,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      flex: 1,
                    }}
                  >
                    <Repeat size={15} color={WATCH_ACCENT} />
                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 13,
                          fontWeight: "800",
                        }}
                      >
                        {rule.keyword}
                      </Text>
                      <Text style={{ color: "#a7f3d0", fontSize: 10.5 }}>
                        {rule.channel_name || "Any matching channel"} · ±
                        {rule.padding_min}m pad
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={async () => {
                      const delRes = await deleteBhavinDvrDetailed(rule.id);
                      if (!delRes.ok) {
                        showDvrToast(
                          delRes.error ?? "Could not delete — rule kept.",
                        );
                      }
                      void loadDvrLibrary();
                    }}
                    style={{
                      padding: 7,
                      borderRadius: 8,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Trash2 size={14} color="#f87171" />
                  </Pressable>
                </View>
              ))
            )}
          </View>

          {/* Completed Server Cloud DVR Recordings */}
          {(() => {
            const doneRecs = sortDvrItems(
              filterDvrItems(
                serverRecordings.filter(
                  (r) =>
                    r.status === "completed" ||
                    (r.status === "failed" && !dvrHideFailed),
                ),
                dvrQuery,
              ),
              dvrSortMode,
            );
            return (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: "#38bdf8",
                    fontSize: 11.5,
                    fontWeight: "900",
                    textTransform: "uppercase",
                  }}
                >
                  Server Cloud DVR Library ({doneRecs.length})
                </Text>
                {doneRecs.length === 0 ? (
                  <Text style={{ color: "#6b7280", fontSize: 11.5 }}>
                    Completed Server DVR recordings appear here — playable on
                    Phone, TV, Firestick, iPhone, Windows & Mac!
                  </Text>
                ) : (
                  doneRecs.map((rec) => {
                    const mb = ((rec.bytes || 0) / (1024 * 1024)).toFixed(1);
                    const canPlay =
                      rec.status === "completed" && Boolean(rec.playUrl);
                    return (
                      <Pressable
                        key={rec.id}
                        disabled={!canPlay}
                        onPress={() => {
                          if (!rec.playUrl) return;
                          trailerOpenRef.current = false;
                          setSmartTubeState({ visible: false });
                          setPlayerState({
                            visible: true,
                            title: rec.title,
                            subtitle: `Cloud DVR · ${rec.channel_name} · ${mb} MB`,
                            isLive: false,
                            sources: [
                              {
                                url: rec.playUrl,
                                label: `Cloud DVR · ${mb} MB`,
                                subtitle: rec.channel_name,
                                quality: "DVR",
                              },
                            ],
                            initialSourceIdx: 0,
                            startPositionMs: 0,
                            externalSubtitles: [],
                          });
                        }}
                        style={{
                          backgroundColor: "#161922",
                          borderRadius: 12,
                          padding: 12,
                          borderWidth: 1,
                          borderColor: canPlay ? "#263348" : "#3f1f24",
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <View
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: 10,
                            backgroundColor: canPlay
                              ? WATCH_ACCENT_SOFT
                              : "#2f181c",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Play
                            size={16}
                            color={canPlay ? WATCH_ACCENT : "#f87171"}
                            fill={canPlay ? WATCH_ACCENT : "none"}
                          />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#fff",
                              fontSize: 13.5,
                              fontWeight: "800",
                            }}
                          >
                            {rec.title}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{ color: "#9ca3af", fontSize: 11 }}
                          >
                            {rec.channel_name} · {mb} MB ·{" "}
                            {rec.storage === "teledrive"
                              ? "☁️ Saved on TeleDrive"
                              : rec.storage === "uploading_teledrive"
                                ? "⬆ Archiving to TeleDrive..."
                                : rec.status === "completed"
                                  ? "Ready to Play"
                                  : rec.error_msg || "Failed"}
                          </Text>
                        </View>
                        <Pressable
                          onPress={async (e) => {
                            e.stopPropagation();
                            const delRes = await deleteBhavinDvrDetailed(
                              rec.id,
                            );
                            if (!delRes.ok) {
                              showDvrToast(
                                delRes.error ??
                                  "Could not delete — recording kept on TeleDrive.",
                              );
                            }
                            void loadDvrLibrary();
                          }}
                          style={{
                            padding: 8,
                            borderRadius: 8,
                            backgroundColor: "#1f2534",
                          }}
                        >
                          <Trash2 size={14} color="#f87171" />
                        </Pressable>
                      </Pressable>
                    );
                  })
                )}
              </View>
            );
          })()}

          {/* On-Device Local PVR Recordings (Movies/BhavinPVR/*.ts) */}
          <View style={{ gap: 8 }}>
            <Text
              style={{
                color: "#a78bfa",
                fontSize: 11.5,
                fontWeight: "900",
                textTransform: "uppercase",
              }}
            >
              On-Device PVR Recordings ({localRecordings.length})
            </Text>
            {localRecordings.length === 0 ? (
              <Text style={{ color: "#6b7280", fontSize: 11.5 }}>
                Recordings captured with the live player REC button are saved to
                Movies/BhavinPVR and appear right here for offline playback!
              </Text>
            ) : (
              [...localRecordings]
                .filter((lrec) =>
                  dvrQuery.trim()
                    ? `${lrec.name} device pvr`
                        .toLowerCase()
                        .includes(dvrQuery.trim().toLowerCase())
                    : true,
                )
                .sort((a, b) =>
                  dvrSortMode === "name" ? a.name.localeCompare(b.name) : 0,
                )
                .map((lrec) => {
                  const mb = (lrec.bytes / (1024 * 1024)).toFixed(1);
                  return (
                    <Pressable
                      key={lrec.path}
                      onPress={() => {
                        trailerOpenRef.current = false;
                        setSmartTubeState({ visible: false });
                        setPlayerState({
                          visible: true,
                          title: lrec.name.replace(/\.ts$/i, ""),
                          subtitle: `Device PVR · ${mb} MB`,
                          isLive: false,
                          sources: [
                            {
                              url: lrec.uri,
                              label: `Local PVR · ${mb} MB`,
                              subtitle: "Movies/BhavinPVR",
                              quality: "PVR",
                            },
                          ],
                          initialSourceIdx: 0,
                          startPositionMs: 0,
                          externalSubtitles: [],
                        });
                      }}
                      style={{
                        backgroundColor: "#161922",
                        borderRadius: 12,
                        padding: 12,
                        borderWidth: 1,
                        borderColor: "#2e2744",
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          backgroundColor: "#241942",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Play size={16} color="#a78bfa" fill="#a78bfa" />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 13,
                            fontWeight: "800",
                          }}
                        >
                          {lrec.name.replace(/\.ts$/i, "")}
                        </Text>
                        <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                          {mb} MB · {new Date(lrec.modifiedMs).toLocaleString()}
                        </Text>
                      </View>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          deleteBhavinPvrRecording(lrec.path);
                          setLocalRecordings(listBhavinPvrRecordings());
                        }}
                        style={{
                          padding: 8,
                          borderRadius: 8,
                          backgroundColor: "#1f2534",
                        }}
                      >
                        <Trash2 size={14} color="#f87171" />
                      </Pressable>
                    </Pressable>
                  );
                })
            )}
          </View>
        </ScrollView>
      )}

      {/* ==================== MODE 6: TRAKT + WATCH DASHBOARD ==================== */}
      {mode === "dashboard" && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: bottomPad,
            gap: 14,
          }}
        >
          <View
            style={{
              backgroundColor: "#141925",
              borderRadius: 14,
              padding: 13,
              borderWidth: 1,
              borderColor: "#38bdf8",
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  flex: 1,
                }}
              >
                <ChartColumn size={18} color="#38bdf8" />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 15, fontWeight: "900" }}
                  >
                    Dashboard
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    {traktAccessToken
                      ? `Trakt${traktUsername ? ` · ${traktUsername}` : ""}${traktLastSyncAt ? ` · synced ${new Date(traktLastSyncAt).toLocaleString()}` : ""}`
                      : "Local stats · Connect Trakt in Servers & Settings"}
                  </Text>
                </View>
              </View>
              {traktAccessToken ? (
                <Pressable
                  onPress={() => void refreshDashboard()}
                  style={{
                    padding: 8,
                    borderRadius: 999,
                    backgroundColor: "#1e2636",
                  }}
                >
                  {dashLoading ? (
                    <ActivityIndicator size="small" color="#38bdf8" />
                  ) : (
                    <RefreshCw size={14} color="#38bdf8" />
                  )}
                </Pressable>
              ) : null}
            </View>
            {dashError ? (
              <Text style={{ color: "#fca5a5", fontSize: 11.5 }}>
                {dashError}
              </Text>
            ) : null}
            {!traktAccessToken ? (
              <Text style={{ color: "#cbd5e1", fontSize: 11, lineHeight: 16 }}>
                Open Servers &amp; Settings → Trakt Sync &amp; Dashboard to
                connect. Playback progress scrobbles to Trakt automatically once
                connected.
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Pressable
                onPress={async () => {
                  await Clipboard.setStringAsync(
                    formatTraktStatsSummary(dashStats),
                  );
                  showDvrToast("Stats copied to clipboard.");
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: "#1e2433",
                  borderWidth: 1,
                  borderColor: "#38bdf8",
                }}
              >
                <Text
                  style={{
                    color: "#bae6fd",
                    fontSize: 11,
                    fontWeight: "800",
                  }}
                >
                  Copy stats
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void Share.share({
                    message: formatTraktStatsSummary(dashStats),
                  }).catch(() => {});
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: "#1e2433",
                  borderWidth: 1,
                  borderColor: "#2d3548",
                }}
              >
                <Text
                  style={{
                    color: "#e5e7eb",
                    fontSize: 11,
                    fontWeight: "800",
                  }}
                >
                  Share stats
                </Text>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (dashHistory.length === 0) {
                    showDvrToast("No history to copy.");
                    return;
                  }
                  const lines = dashHistory.slice(0, 50).map((item) => {
                    const title =
                      item.movie?.title ?? item.show?.title ?? "Untitled";
                    const sub =
                      item.type === "episode"
                        ? `S${item.episode?.season ?? "?"}E${item.episode?.number ?? "?"}`
                        : "Movie";
                    return `${title} (${sub})${item.watched_at ? ` — ${new Date(item.watched_at).toLocaleDateString()}` : ""}`;
                  });
                  await Clipboard.setStringAsync(lines.join("\n"));
                  showDvrToast("History copied to clipboard.");
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: "#1e2433",
                  borderWidth: 1,
                  borderColor: "#2d3548",
                }}
              >
                <Text
                  style={{
                    color: "#e5e7eb",
                    fontSize: 11,
                    fontWeight: "800",
                  }}
                >
                  Copy history
                </Text>
              </Pressable>
            </View>
          </View>

          <BhavinActionDeck
            title="Dashboard tools"
            actions={dashboardDeckActions}
          />

          {traktAccessToken ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[
                {
                  label: "Movies watched",
                  value: dashStats?.movies?.watched ?? 0,
                },
                {
                  label: "Episodes watched",
                  value: dashStats?.episodes?.watched ?? 0,
                },
                {
                  label: "Shows watched",
                  value: dashStats?.shows?.watched ?? 0,
                },
                {
                  label: "Movie hours",
                  value: Math.round((dashStats?.movies?.minutes ?? 0) / 60),
                },
                {
                  label: "Episode hours",
                  value: Math.round((dashStats?.episodes?.minutes ?? 0) / 60),
                },
              ].map((card) => (
                <View
                  key={card.label}
                  style={{
                    flexGrow: 1,
                    minWidth: 100,
                    backgroundColor: "#161922",
                    borderRadius: 12,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: "#232836",
                  }}
                >
                  <Text
                    style={{
                      color: "#38bdf8",
                      fontSize: 20,
                      fontWeight: "900",
                    }}
                  >
                    {card.value}
                  </Text>
                  <Text
                    style={{
                      color: "#9ca3af",
                      fontSize: 10.5,
                      fontWeight: "700",
                    }}
                  >
                    {card.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <View
            style={{
              backgroundColor: "#161922",
              borderRadius: 12,
              padding: 12,
              borderWidth: 1,
              borderColor: "#232836",
              gap: 6,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text
                style={{
                  color: WATCH_ACCENT,
                  fontSize: 11.5,
                  fontWeight: "900",
                  textTransform: "uppercase",
                }}
              >
                Bhavin Library
              </Text>
              <Pressable
                onPress={async () => {
                  await Clipboard.setStringAsync(
                    `${visibleChannels.length} channels · ${iptvFavoriteIds.length} favourites · ${continueWatchingList.length} continue watching · ${watchlist.length} watchlist · ${localRecordings.length} device PVR · ${serverRecordings.length} cloud DVR`,
                  );
                  showDvrToast("Library summary copied to clipboard.");
                }}
                hitSlop={6}
              >
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 10.5,
                    fontWeight: "800",
                  }}
                >
                  Copy
                </Text>
              </Pressable>
            </View>
            <Text style={{ color: "#cbd5e1", fontSize: 12, lineHeight: 18 }}>
              {visibleChannels.length} channels · {iptvFavoriteIds.length}{" "}
              favourites · {continueWatchingList.length} continue watching ·{" "}
              {watchlist.length} watchlist · {localRecordings.length} device PVR
              · {serverRecordings.length} cloud DVR
            </Text>
          </View>

          {traktAccessToken && dashHistory.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text
                style={{
                  color: "#38bdf8",
                  fontSize: 11.5,
                  fontWeight: "900",
                  textTransform: "uppercase",
                }}
              >
                Recent Trakt History ({dashHistory.length})
              </Text>
              {dashHistory.slice(0, 15).map((item) => {
                const title =
                  item.movie?.title ?? item.show?.title ?? "Untitled";
                const sub =
                  item.type === "episode"
                    ? `S${item.episode?.season ?? "?"}E${item.episode?.number ?? "?"}${item.episode?.title ? ` · ${item.episode.title}` : ""}`
                    : `Movie${item.movie?.year ? ` · ${item.movie.year}` : ""}`;
                return (
                  <View
                    key={`trakt-${item.id}`}
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 10,
                      padding: 10,
                      borderWidth: 1,
                      borderColor: "#232836",
                      gap: 2,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: "800",
                      }}
                    >
                      {title}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{ color: "#9ca3af", fontSize: 11 }}
                    >
                      {sub} ·{" "}
                      {item.watched_at
                        ? new Date(item.watched_at).toLocaleString()
                        : ""}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {continueWatchingList.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text
                style={{
                  color: WATCH_ACCENT,
                  fontSize: 11.5,
                  fontWeight: "900",
                  textTransform: "uppercase",
                }}
              >
                Continue Watching ({continueWatchingList.length})
              </Text>
              {continueWatchingList.slice(0, 8).map((cw) => {
                const pct =
                  cw.durationMs > 0
                    ? Math.min(
                        100,
                        Math.round((cw.positionMs / cw.durationMs) * 100),
                      )
                    : 0;
                return (
                  <Pressable
                    key={cw.id}
                    onPress={() =>
                      void openCinemaDetail({
                        id: cw.id,
                        imdbId: cw.imdbId ?? cw.id,
                        type: cw.type,
                        name: cw.name,
                        poster: cw.poster,
                        background: "",
                        year: "",
                        imdbRating: "",
                        genres: [],
                        description: "",
                      })
                    }
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 10,
                      padding: 10,
                      borderWidth: 1,
                      borderColor: "#232836",
                      gap: 3,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: "800",
                      }}
                    >
                      {cw.name}
                    </Text>
                    <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                      {cw.type === "series" && cw.season
                        ? `S${cw.season}E${cw.episode ?? "?"} · `
                        : ""}
                      {pct}% watched
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {watchlist.length > 0 ? (
            <View style={{ gap: 8 }}>
              <Text
                style={{
                  color: "#f59e0b",
                  fontSize: 11.5,
                  fontWeight: "900",
                  textTransform: "uppercase",
                }}
              >
                Watchlist ({watchlist.length})
              </Text>
              {watchlist.slice(0, 12).map((w) => (
                <View
                  key={w.id}
                  style={{
                    backgroundColor: "#161922",
                    borderRadius: 10,
                    padding: 10,
                    borderWidth: 1,
                    borderColor: "#232836",
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                  >
                    {w.name}
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    {w.type === "series" ? "Series" : "Movie"}
                    {w.year ? ` · ${w.year}` : ""}
                    {w.imdbRating ? ` · IMDb ${w.imdbRating}` : ""}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      )}

      {/* ==================== EPG TIMELINE MODAL ==================== */}
      <Modal
        visible={epgModalChannel != null}
        animationType="slide"
        transparent
        onRequestClose={() => setEpgModalChannel(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.75)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              maxHeight: "78%",
              backgroundColor: "#12151d",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}
                >
                  {epgModalChannel?.name} · TV Guide
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                  {epgModalChannel?.group} ·{" "}
                  {epgModalChannel?.streams.length ?? 0} stream links
                  {(epgModalChannel?.providerCount ?? 0) > 1
                    ? ` · ${epgModalChannel?.providerCount} providers`
                    : ""}
                </Text>
              </View>
              <Pressable
                onPress={async () => {
                  if (!epgModalChannel || epgTimeline.length === 0) return;
                  const lines = epgTimeline.map(
                    (p) =>
                      `${p.isLive ? "● " : ""}${formatClockTime(p.start, iptvEpgOffsetHours)}–${formatClockTime(p.stop, iptvEpgOffsetHours)} ${p.title}`,
                  );
                  await Clipboard.setStringAsync(
                    `${epgModalChannel.name} TV Guide\n${lines.join("\n")}`,
                  );
                  showDvrToast("TV guide copied to clipboard.");
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: "#1e2433",
                }}
              >
                <Text
                  style={{
                    color: WATCH_ACCENT_TEXT,
                    fontSize: 11,
                    fontWeight: "800",
                  }}
                >
                  Copy guide
                </Text>
              </Pressable>
              <Pressable onPress={() => setEpgModalChannel(null)}>
                <X size={20} color="#fff" />
              </Pressable>
            </View>
            <BhavinActionDeck
              title="Guide tools"
              actions={epgModalDeckActions}
            />
            {epgLoading ? (
              <ActivityIndicator size="large" color={WATCH_ACCENT} />
            ) : epgTimeline.length === 0 ? (
              <Text style={{ color: "#9ca3af", paddingVertical: 20 }}>
                No EPG guide entries available for this channel right now.
              </Text>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 24 }}>
                {epgTimeline.map((p, idx) => (
                  <View
                    key={`${p.start}-${idx}`}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: p.isLive ? WATCH_ACCENT_SOFT : "#181d28",
                      borderWidth: 1,
                      borderColor: p.isLive ? WATCH_ACCENT : "#242a3a",
                      gap: 3,
                    }}
                  >
                    <Text
                      style={{
                        color: p.isLive ? WATCH_ACCENT : "#9ca3af",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {p.isLive ? "● ON NOW · " : ""}
                      {formatClockTime(p.start)} – {formatClockTime(p.stop)}
                    </Text>
                    <Text
                      style={{ color: "#fff", fontSize: 14, fontWeight: "700" }}
                    >
                      {p.title}
                    </Text>
                    {p.desc ? (
                      <Text
                        numberOfLines={2}
                        style={{ color: "#9ca3af", fontSize: 11.5 }}
                      >
                        {p.desc}
                      </Text>
                    ) : null}
                    {epgModalChannel && (
                      <View
                        style={{
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 6,
                          marginTop: 6,
                        }}
                      >
                        {p.stop <= nowSec &&
                          iptvCatchupEnabled &&
                          resolveBhavinCatchupUrl(
                            epgModalChannel,
                            { start: p.start, stop: p.stop, title: p.title },
                            {
                              enabled: iptvCatchupEnabled,
                              maxDays: iptvCatchupDays,
                              nowSec,
                              xtreamHost,
                              xtreamUser,
                              xtreamPass,
                              template: iptvCatchupTemplate,
                            },
                          ) && (
                            <Pressable
                              onPress={() => playCatchup(epgModalChannel, p)}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                backgroundColor: "#1e3a8a",
                                borderWidth: 1,
                                borderColor: "#3b82f6",
                              }}
                            >
                              <Text
                                style={{
                                  color: "#bfdbfe",
                                  fontSize: 10.5,
                                  fontWeight: "900",
                                }}
                              >
                                ▶ Catch-up
                              </Text>
                            </Pressable>
                          )}
                        {p.stop > nowSec && (
                          <>
                            <Pressable
                              onPress={() => {
                                void handleScheduleDvr(
                                  epgModalChannel,
                                  p.title,
                                  p.start,
                                  p.stop,
                                  false,
                                );
                              }}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                backgroundColor: "#7f1d1d",
                              }}
                            >
                              <Text
                                style={{
                                  color: "#fecaca",
                                  fontSize: 10.5,
                                  fontWeight: "900",
                                }}
                              >
                                ⏺ {p.isLive ? "Record Now" : "Schedule DVR"}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                void handleScheduleDvr(
                                  epgModalChannel,
                                  p.title,
                                  p.start,
                                  p.stop,
                                  true,
                                );
                              }}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                backgroundColor: WATCH_ACCENT_SOFT,
                                borderWidth: 1,
                                borderColor: WATCH_ACCENT,
                              }}
                            >
                              <Text
                                style={{
                                  color: WATCH_ACCENT_TEXT,
                                  fontSize: 10.5,
                                  fontWeight: "900",
                                }}
                              >
                                🔁 Auto-Series
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                if (!epgModalChannel) return;
                                void Share.share({
                                  message: `${p.title}\n${formatClockTime(p.start, iptvEpgOffsetHours)}–${formatClockTime(p.stop, iptvEpgOffsetHours)} · ${epgModalChannel.name}${p.desc ? `\n${p.desc}` : ""}`,
                                }).catch(() => {});
                              }}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                backgroundColor: "#1e2433",
                                borderWidth: 1,
                                borderColor: "#2d3548",
                              }}
                            >
                              <Text
                                style={{
                                  color: "#e5e7eb",
                                  fontSize: 10.5,
                                  fontWeight: "900",
                                }}
                              >
                                Share
                              </Text>
                            </Pressable>
                          </>
                        )}
                      </View>
                    )}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ==================== 6-SCREEN MULTIVIEW CHANNEL PICKER MODAL ==================== */}
      <Modal
        visible={multiPickerSlot != null}
        animationType="slide"
        transparent
        onRequestClose={() => setMultiPickerSlot(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.8)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              height: "75%",
              backgroundColor: "#12151d",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              gap: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}>
                Pick Channel for Screen {(multiPickerSlot ?? 0) + 1}
              </Text>
              <Pressable onPress={() => setMultiPickerSlot(null)}>
                <X size={20} color="#fff" />
              </Pressable>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#181d28",
                borderRadius: 10,
                paddingHorizontal: 10,
              }}
            >
              <TextInput
                value={multiPickerQuery}
                onChangeText={setMultiPickerQuery}
                placeholder="Filter 576+ channels (typos ok)..."
                placeholderTextColor="#6b7280"
                style={{
                  flex: 1,
                  color: "#fff",
                  paddingVertical: 9,
                  fontSize: 13,
                }}
              />
              <Pressable
                onPress={async () => {
                  const spoken = await startBhavinVoiceSearch(
                    "Speak channel name...",
                  );
                  if (spoken) setMultiPickerQuery(spoken);
                }}
                style={{ paddingHorizontal: 6, paddingVertical: 4 }}
              >
                <Mic size={16} color={WATCH_ACCENT} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {visibleChannels
                .filter((c) =>
                  fuzzyMatch(`${c.name} ${c.group}`, multiPickerQuery),
                )
                .slice(0, 100)
                .map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      if (multiPickerSlot != null) {
                        const slotIdx = multiPickerSlot;
                        setMultiSlots((prev) => {
                          const next = [...prev];
                          next[slotIdx] = c;
                          persistMultiLineup(next);
                          return next;
                        });
                        setMultiStreamIdxs((prev) => {
                          const next = [...prev];
                          next[slotIdx] = 0;
                          return next;
                        });
                      }
                      setMultiPickerSlot(null);
                    }}
                    style={{
                      padding: 11,
                      borderRadius: 10,
                      backgroundColor: "#181d28",
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text
                      style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                    >
                      {c.name}
                    </Text>
                    <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                      {c.group}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==================== CINEMA DETAIL & 4K STREAM PICKER MODAL ==================== */}
      <Modal
        visible={detailCard != null}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          autoPlayCancelledRef.current = true;
          setDetailCard(null);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0e1015",
            paddingTop: insets.top,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: "#fff",
                fontSize: 17,
                fontWeight: "800",
                flex: 1,
              }}
            >
              {detailMeta?.name || detailCard?.name}
            </Text>
            <Pressable
              onPress={() => {
                autoPlayCancelledRef.current = true;
                setDetailCard(null);
              }}
              style={{
                padding: 8,
                borderRadius: 999,
                backgroundColor: "#1e2433",
              }}
            >
              <X size={18} color="#fff" />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              padding: 16,
              paddingBottom: insets.bottom + 40,
              gap: 16,
            }}
          >
            <View style={{ flexDirection: "row", gap: 14 }}>
              <Image
                source={
                  detailMeta?.poster || detailCard?.poster
                    ? { uri: detailMeta?.poster || detailCard?.poster }
                    : undefined
                }
                style={{
                  width: 116,
                  height: 172,
                  borderRadius: 12,
                  backgroundColor: "#1b2130",
                }}
              />
              <View style={{ flex: 1, gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 18, fontWeight: "800" }}
                >
                  {detailMeta?.name || detailCard?.name}
                </Text>
                <Text
                  style={{
                    color: WATCH_ACCENT,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  {[
                    detailMeta?.year || detailCard?.year,
                    detailMeta?.imdbRating || detailCard?.imdbRating
                      ? `★ ${detailMeta?.imdbRating || detailCard?.imdbRating}`
                      : null,
                    detailMeta?.runtime,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {(detailMeta?.genres?.length || 0) > 0 && (
                  <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
                    {detailMeta?.genres.slice(0, 4).join(" · ")}
                    {detailMeta?.certification
                      ? ` · ${detailMeta.certification}`
                      : ""}
                  </Text>
                )}

                {/* Multi-Platform ERDB / IMDb / TMDB Ratings Pills */}
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}
                >
                  {(detailMeta?.ratings?.imdb || detailMeta?.imdbRating) && (
                    <View
                      style={{
                        backgroundColor: "#2b2109",
                        paddingHorizontal: 7,
                        paddingVertical: 2.5,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: "#f59e0b",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fde68a",
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        IMDb ★{" "}
                        {detailMeta?.ratings?.imdb || detailMeta?.imdbRating}
                      </Text>
                    </View>
                  )}
                  {detailMeta?.ratings?.tmdb ? (
                    <View
                      style={{
                        backgroundColor: "#0e2a36",
                        paddingHorizontal: 7,
                        paddingVertical: 2.5,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: "#38bdf8",
                      }}
                    >
                      <Text
                        style={{
                          color: "#7dd3fc",
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        TMDB {detailMeta.ratings.tmdb}
                      </Text>
                    </View>
                  ) : null}
                  {mdblistRatings.map((r) => (
                    <View
                      key={r.source}
                      style={{
                        backgroundColor: "#1e293b",
                        paddingHorizontal: 7,
                        paddingVertical: 2.5,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: "#334155",
                      }}
                    >
                      <Text
                        style={{
                          color: "#cbd5e1",
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        {r.label} {r.value}
                      </Text>
                    </View>
                  ))}
                  {detailMeta?.ratings?.erdbPoster && (
                    <View
                      style={{
                        backgroundColor: WATCH_ACCENT_SOFT,
                        paddingHorizontal: 7,
                        paddingVertical: 2.5,
                        borderRadius: 6,
                      }}
                    >
                      <Text
                        style={{
                          color: WATCH_ACCENT_TEXT,
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        ERDB Rated
                      </Text>
                    </View>
                  )}
                </View>

                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 7,
                    marginTop: 4,
                  }}
                >
                  <Pressable
                    onPress={() => launchCinemaStream(resolvedStreams, 0)}
                    disabled={streamsLoading || resolvedStreams.length === 0}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 999,
                      backgroundColor: WATCH_ACCENT,
                      opacity:
                        streamsLoading || resolvedStreams.length === 0
                          ? 0.5
                          : 1,
                    }}
                  >
                    <Play size={14} color="#000" fill="#000" />
                    <Text
                      style={{
                        color: "#000",
                        fontSize: 12.5,
                        fontWeight: "800",
                      }}
                    >
                      Play Max Quality
                    </Text>
                  </Pressable>
                  {detailMeta?.trailers?.[0]?.ytId && (
                    <Pressable
                      onPress={() => {
                        trailerOpenRef.current = true;
                        autoPlayCancelledRef.current = true;
                        setPlayerState((p) => ({ ...p, visible: false }));
                        setSmartTubeState({
                          visible: true,
                          videoId: detailMeta.trailers?.[0]?.ytId ?? "",
                          title: `${detailMeta.name} · ${detailMeta.trailers?.[0]?.name ?? ""}`,
                          subtitle: "Official Trailer · SmartTube In-App",
                        });
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#3b171b",
                        borderWidth: 1,
                        borderColor: "#ef4444",
                      }}
                    >
                      <Play size={12} color="#fca5a5" fill="#fca5a5" />
                      <Text
                        style={{
                          color: "#fca5a5",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Trailer
                      </Text>
                    </Pressable>
                  )}
                  {detailCard && (
                    <Pressable
                      onPress={() =>
                        toggleWatchlist({
                          id: detailCard.id,
                          type: detailCard.type,
                          name: detailMeta?.name || detailCard.name,
                          poster: detailMeta?.poster || detailCard.poster,
                          year: detailMeta?.year || detailCard.year,
                          imdbRating:
                            detailMeta?.imdbRating || detailCard.imdbRating,
                        })
                      }
                      style={{
                        padding: 9,
                        borderRadius: 999,
                        backgroundColor: watchlist.some(
                          (w) => w.id === detailCard.id,
                        )
                          ? WATCH_ACCENT_SOFT
                          : "#1e2433",
                        borderWidth: 1,
                        borderColor: watchlist.some(
                          (w) => w.id === detailCard.id,
                        )
                          ? WATCH_ACCENT
                          : "#2d3548",
                      }}
                    >
                      <Bookmark
                        size={16}
                        color={
                          watchlist.some((w) => w.id === detailCard.id)
                            ? WATCH_ACCENT
                            : "#fff"
                        }
                      />
                    </Pressable>
                  )}
                  {detailCard ? (
                    <Pressable
                      onPress={() => {
                        const title = detailMeta?.name || detailCard.name;
                        const year = detailMeta?.year || detailCard.year;
                        const imdb = detailMeta?.imdbId || detailCard.imdbId;
                        const link = /^tt\d+$/i.test(imdb)
                          ? `https://www.imdb.com/title/${imdb}/`
                          : "";
                        void Share.share({
                          message: `${title}${year ? ` (${year})` : ""}${link ? `\n${link}` : ""}`,
                        }).catch(() => {});
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#1e2433",
                        borderWidth: 1,
                        borderColor: "#2d3548",
                      }}
                    >
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        Share
                      </Text>
                    </Pressable>
                  ) : null}
                  {detailCard &&
                  /^tt\d+$/i.test(detailMeta?.imdbId || detailCard.imdbId) ? (
                    <Pressable
                      onPress={() => {
                        const imdb = detailMeta?.imdbId || detailCard.imdbId;
                        void Linking.openURL(
                          `https://www.imdb.com/title/${imdb}/`,
                        ).catch(() => {});
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#1e2433",
                        borderWidth: 1,
                        borderColor: "#f5c518",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fde68a",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        IMDb
                      </Text>
                    </Pressable>
                  ) : null}
                  {detailCard ? (
                    <Pressable
                      onPress={async () => {
                        const title = detailMeta?.name || detailCard.name;
                        const year = detailMeta?.year || detailCard.year;
                        await Clipboard.setStringAsync(
                          `${title}${year ? ` (${year})` : ""}`,
                        );
                        showDvrToast("Title copied to clipboard.");
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#1e2433",
                        borderWidth: 1,
                        borderColor: "#2d3548",
                      }}
                    >
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        Copy title
                      </Text>
                    </Pressable>
                  ) : null}
                  {detailCard &&
                  /^tt\d+$/i.test(detailMeta?.imdbId || detailCard.imdbId) ? (
                    <Pressable
                      onPress={async () => {
                        const imdb = detailMeta?.imdbId || detailCard.imdbId;
                        await Clipboard.setStringAsync(
                          `https://www.imdb.com/title/${imdb}/`,
                        );
                        showDvrToast("IMDb link copied to clipboard.");
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#1e2433",
                        borderWidth: 1,
                        borderColor: "#2d3548",
                      }}
                    >
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        Copy IMDb link
                      </Text>
                    </Pressable>
                  ) : null}
                  {detailCard &&
                  /^tt\d+$/i.test(detailMeta?.imdbId || detailCard.imdbId) ? (
                    <Pressable
                      onPress={async () => {
                        await Clipboard.setStringAsync(
                          detailMeta?.imdbId || detailCard.imdbId,
                        );
                        showDvrToast("IMDb ID copied to clipboard.");
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#1e2433",
                        borderWidth: 1,
                        borderColor: "#2d3548",
                      }}
                    >
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        Copy IMDb ID
                      </Text>
                    </Pressable>
                  ) : null}
                  {detailCard ? (
                    <Pressable
                      onPress={async () => {
                        const title = detailMeta?.name || detailCard.name;
                        const year = detailMeta?.year || detailCard.year;
                        const imdbId =
                          detailMeta?.imdbId || detailCard.imdbId || "";
                        const rating =
                          detailMeta?.imdbRating || detailCard.imdbRating || "";
                        const lines = [
                          `${title}${year ? ` (${year})` : ""}`,
                          rating ? `IMDb rating: ${rating}` : null,
                          /^tt\d+$/i.test(imdbId)
                            ? `https://www.imdb.com/title/${imdbId}/`
                            : null,
                          detailMeta?.description ||
                            detailCard.description ||
                            null,
                        ].filter(Boolean);
                        await Clipboard.setStringAsync(lines.join("\n"));
                        showDvrToast("Title details copied to clipboard.");
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: "#1e2433",
                        borderWidth: 1,
                        borderColor: "#2d3548",
                      }}
                    >
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        Copy details
                      </Text>
                    </Pressable>
                  ) : null}
                  {detailCard && simklConnected ? (
                    <>
                      <Pressable
                        disabled={simklSyncBusy !== null}
                        onPress={async () => {
                          if (!detailCard || simklSyncBusy) return;
                          setSimklSyncBusy("list");
                          const title = detailMeta?.name || detailCard.name;
                          const res = await simklAddToList(
                            {
                              imdbId: detailMeta?.imdbId || detailCard.imdbId,
                              fallbackId: detailCard.id,
                              type: detailCard.type,
                              title,
                              year:
                                Number.parseInt(
                                  detailMeta?.year || detailCard.year || "",
                                  10,
                                ) || undefined,
                            },
                            "plantowatch",
                          );
                          setSimklSyncBusy(null);
                          showDvrToast(
                            res.ok
                              ? `Added "${title}" to Simkl Plan to Watch.`
                              : (res.error ?? "Could not update Simkl."),
                          );
                        }}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          paddingHorizontal: 12,
                          paddingVertical: 9,
                          borderRadius: 999,
                          backgroundColor: "#1e2433",
                          borderWidth: 1,
                          borderColor: "#334155",
                          opacity: simklSyncBusy ? 0.6 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: "#e5e7eb",
                            fontSize: 11.5,
                            fontWeight: "800",
                          }}
                        >
                          {simklSyncBusy === "list"
                            ? "Saving..."
                            : "＋ Simkl Watchlist"}
                        </Text>
                      </Pressable>
                      {detailCard.type === "series"
                        ? (
                            [
                              {
                                id: "watching",
                                label: "▶ Simkl Watching",
                                status: "watching" as const,
                              },
                              {
                                id: "completed",
                                label: "✓ Simkl Completed",
                                status: "completed" as const,
                              },
                              {
                                id: "dropped",
                                label: "✕ Simkl Dropped",
                                status: "dropped" as const,
                              },
                            ] as const
                          ).map((s) => (
                            <Pressable
                              key={s.id}
                              disabled={simklSyncBusy !== null}
                              onPress={async () => {
                                if (!detailCard || simklSyncBusy) return;
                                setSimklSyncBusy(s.id);
                                const title =
                                  detailMeta?.name || detailCard.name;
                                const res = await simklAddToList(
                                  {
                                    imdbId:
                                      detailMeta?.imdbId || detailCard.imdbId,
                                    fallbackId: detailCard.id,
                                    type: "series",
                                    title,
                                  },
                                  s.status,
                                );
                                setSimklSyncBusy(null);
                                showDvrToast(
                                  res.ok
                                    ? `Simkl: "${title}" moved to ${s.status}.`
                                    : (res.error ?? "Could not update Simkl."),
                                );
                              }}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 5,
                                paddingHorizontal: 12,
                                paddingVertical: 9,
                                borderRadius: 999,
                                backgroundColor: WATCH_ACCENT_SOFT,
                                borderWidth: 1,
                                borderColor: WATCH_ACCENT,
                                opacity: simklSyncBusy ? 0.6 : 1,
                              }}
                            >
                              <Text
                                style={{
                                  color: WATCH_ACCENT_TEXT,
                                  fontSize: 11.5,
                                  fontWeight: "800",
                                }}
                              >
                                {simklSyncBusy === s.id ? "Saving..." : s.label}
                              </Text>
                            </Pressable>
                          ))
                        : null}
                      {detailCard.type === "movie" ? (
                        <Pressable
                          disabled={simklSyncBusy !== null}
                          onPress={async () => {
                            if (!detailCard || simklSyncBusy) return;
                            setSimklSyncBusy("watched");
                            const title = detailMeta?.name || detailCard.name;
                            const res = await simklMarkMovieWatched({
                              imdbId: detailMeta?.imdbId || detailCard.imdbId,
                              fallbackId: detailCard.id,
                              type: "movie",
                              title,
                              year:
                                Number.parseInt(
                                  detailMeta?.year || detailCard.year || "",
                                  10,
                                ) || undefined,
                            });
                            setSimklSyncBusy(null);
                            showDvrToast(
                              res.ok
                                ? `Marked "${title}" watched on Simkl.`
                                : (res.error ?? "Could not update Simkl."),
                            );
                          }}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderRadius: 999,
                            backgroundColor: "#3b171b",
                            borderWidth: 1,
                            borderColor: "#ef4444",
                            opacity: simklSyncBusy ? 0.6 : 1,
                          }}
                        >
                          <Text
                            style={{
                              color: "#fca5a5",
                              fontSize: 11.5,
                              fontWeight: "800",
                            }}
                          >
                            {simklSyncBusy === "watched"
                              ? "Saving..."
                              : "✓ Watched"}
                          </Text>
                        </Pressable>
                      ) : null}
                      {detailCard.type === "movie" ? (
                        <Pressable
                          disabled={simklSyncBusy !== null}
                          onPress={async () => {
                            if (!detailCard || simklSyncBusy) return;
                            setSimklSyncBusy("dropped");
                            const title = detailMeta?.name || detailCard.name;
                            const res = await simklAddToList(
                              {
                                imdbId: detailMeta?.imdbId || detailCard.imdbId,
                                fallbackId: detailCard.id,
                                type: "movie",
                                title,
                              },
                              "dropped",
                            );
                            setSimklSyncBusy(null);
                            showDvrToast(
                              res.ok
                                ? `Simkl: "${title}" moved to dropped.`
                                : (res.error ?? "Could not update Simkl."),
                            );
                          }}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 5,
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderRadius: 999,
                            backgroundColor: "#1e2433",
                            borderWidth: 1,
                            borderColor: "#475569",
                            opacity: simklSyncBusy ? 0.6 : 1,
                          }}
                        >
                          <Text
                            style={{
                              color: "#cbd5e1",
                              fontSize: 11.5,
                              fontWeight: "800",
                            }}
                          >
                            {simklSyncBusy === "dropped"
                              ? "Saving..."
                              : "✕ Simkl Dropped"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : null}
                </View>
              </View>
            </View>

            <BhavinActionDeck title="Title tools" actions={detailDeckActions} />

            {detailLoading && (
              <ActivityIndicator size="small" color={WATCH_ACCENT} />
            )}

            {detailMeta?.tagline ? (
              <Text
                style={{
                  color: WATCH_ACCENT_TEXT,
                  fontSize: 12.5,
                  fontStyle: "italic",
                  fontWeight: "700",
                }}
              >
                "{detailMeta.tagline}"
              </Text>
            ) : null}

            {detailMeta?.description || detailCard?.description ? (
              <Text style={{ color: "#d1d5db", fontSize: 13, lineHeight: 19 }}>
                {detailMeta?.description || detailCard?.description}
              </Text>
            ) : null}

            {/* Directors, Writers & Studios */}
            {((detailMeta?.directors?.length ?? 0) > 0 ||
              (detailMeta?.studios?.length ?? 0) > 0) && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(detailMeta?.directors ?? []).map((dir) => (
                  <Pressable
                    key={`dir-${dir.name}`}
                    onPress={() => void openActorProfile(dir)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: "#161d2b",
                      borderWidth: 1,
                      borderColor: "#2a354b",
                    }}
                  >
                    <Text
                      style={{
                        color: "#e5e7eb",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      🎬 Dir: {dir.name}
                    </Text>
                  </Pressable>
                ))}
                {(detailMeta?.studios ?? []).slice(0, 2).map((st) => (
                  <View
                    key={`st-${st}`}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: "#161922",
                    }}
                  >
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      {st}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Official Nuvio Clickable Actors & Cast Row with Headshots! */}
            {(detailMeta?.cast?.length ?? 0) > 0 && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 11.5,
                    fontWeight: "800",
                    textTransform: "uppercase",
                  }}
                >
                  Cast & Actors ({detailMeta?.cast?.length ?? 0}) · Tap for
                  Filmography
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  {(detailMeta?.cast ?? []).map((rawMember, idx) => {
                    const member =
                      typeof rawMember === "string"
                        ? {
                            name: rawMember,
                            character: "",
                            photo: "",
                            tmdbId: "",
                          }
                        : rawMember;
                    return (
                      <Pressable
                        key={`cast-${member.name}-${idx}`}
                        onPress={() => void openActorProfile(member)}
                        style={{ width: 82, alignItems: "center", gap: 4 }}
                      >
                        {member.photo ? (
                          <Image
                            source={{ uri: member.photo }}
                            style={{
                              width: 72,
                              height: 72,
                              borderRadius: 36,
                              backgroundColor: "#1c2231",
                              borderWidth: 1.5,
                              borderColor: "#2e3950",
                            }}
                          />
                        ) : (
                          <View
                            style={{
                              width: 72,
                              height: 72,
                              borderRadius: 36,
                              backgroundColor: "#1c2231",
                              alignItems: "center",
                              justifyContent: "center",
                              borderWidth: 1.5,
                              borderColor: "#2e3950",
                            }}
                          >
                            <User size={26} color="#9ca3af" />
                          </View>
                        )}
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 11,
                            fontWeight: "800",
                            textAlign: "center",
                          }}
                        >
                          {member.name}
                        </Text>
                        {member.character ? (
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#9ca3af",
                              fontSize: 9.5,
                              textAlign: "center",
                            }}
                          >
                            {member.character}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {detailCard?.type === "series" && seasonsList.length > 0 && (
              <View style={{ gap: 10 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {seasonsList.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => setSelectedSeason(s)}
                      style={{
                        paddingHorizontal: 13,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor:
                          selectedSeason === s ? WATCH_ACCENT : "#181d28",
                      }}
                    >
                      <Text
                        style={{
                          color: selectedSeason === s ? "#000" : "#e5e7eb",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Season {s}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {seasonEpisodes.map((ep) => {
                    const active = selectedEpisode?.id === ep.id;
                    return (
                      <Pressable
                        key={ep.id}
                        onPress={() => {
                          setSelectedEpisode(ep);
                          void loadStreamsForTarget("series", ep.id);
                        }}
                        style={{
                          width: 170,
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: active
                            ? WATCH_ACCENT_SOFT
                            : "#161922",
                          borderWidth: 1,
                          borderColor: active ? WATCH_ACCENT : "#242938",
                          gap: 4,
                        }}
                      >
                        <Text
                          style={{
                            color: WATCH_ACCENT,
                            fontSize: 11,
                            fontWeight: "800",
                          }}
                        >
                          E{ep.episode} · {ep.released}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={{
                            color: "#fff",
                            fontSize: 12.5,
                            fontWeight: "700",
                          }}
                        >
                          {ep.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <View style={{ gap: 8 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 12,
                    fontWeight: "800",
                    textTransform: "uppercase",
                  }}
                >
                  Available Streams ({resolvedStreams.length})
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Pressable
                    onPress={() =>
                      setCinemaPreferHindiAudio(!cinemaPreferHindiAudio)
                    }
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: cinemaPreferHindiAudio
                        ? WATCH_ACCENT_SOFT
                        : "#1f2636",
                      borderWidth: 1,
                      borderColor: cinemaPreferHindiAudio
                        ? WATCH_ACCENT
                        : "#2f384d",
                    }}
                  >
                    <Text
                      style={{
                        color: cinemaPreferHindiAudio
                          ? WATCH_ACCENT_TEXT
                          : "#9ca3af",
                        fontSize: 10,
                        fontWeight: "900",
                      }}
                    >
                      🇮🇳 Hindi/Guj {cinemaPreferHindiAudio ? "ON" : "OFF"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      setCinemaAutoPlayMaxQuality(!cinemaAutoPlayMaxQuality)
                    }
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: cinemaAutoPlayMaxQuality
                        ? WATCH_ACCENT
                        : "#1f2636",
                    }}
                  >
                    <Text
                      style={{
                        color: cinemaAutoPlayMaxQuality ? "#000" : "#9ca3af",
                        fontSize: 10,
                        fontWeight: "900",
                      }}
                    >
                      Auto-Best {cinemaAutoPlayMaxQuality ? "ON" : "OFF"}
                    </Text>
                  </Pressable>
                </View>
                {streamsLoading && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <ActivityIndicator size="small" color={WATCH_ACCENT} />
                    <Text style={{ color: WATCH_ACCENT, fontSize: 11 }}>
                      Resolving RD / 4K / Hindi...
                    </Text>
                  </View>
                )}
              </View>

              {!streamsLoading && resolvedStreams.length === 0 ? (
                <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
                  No direct HTTP streams returned for this title yet.
                </Text>
              ) : (
                resolvedStreams.map((st, idx) => (
                  <Pressable
                    key={`${st.url}-${idx}`}
                    onPress={() => launchCinemaStream(resolvedStreams, idx)}
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: idx === 0 ? WATCH_ACCENT : "#242938",
                      gap: 6,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <View
                        style={{
                          backgroundColor:
                            st.resolution === "4K" ? "#7c3aed" : "#1d4ed8",
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 5,
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            fontSize: 10,
                            fontWeight: "900",
                          }}
                        >
                          {st.resolution}
                        </Text>
                      </View>
                      {st.isUsenet ? (
                        <View
                          style={{
                            backgroundColor: "#2e1065",
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 5,
                            borderWidth: 1,
                            borderColor: "#a855f7",
                          }}
                        >
                          <Text
                            style={{
                              color: "#e9d5ff",
                              fontSize: 10,
                              fontWeight: "900",
                            }}
                          >
                            ⚡ USENET
                          </Text>
                        </View>
                      ) : st.cached ? (
                        <View
                          style={{
                            backgroundColor: WATCH_ACCENT_SOFT,
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              color: WATCH_ACCENT,
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            ⚡ INSTANT RD
                          </Text>
                        </View>
                      ) : null}
                      {st.hdr.map((h) => (
                        <View
                          key={h}
                          style={{
                            backgroundColor: "#422006",
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              color: "#fbbf24",
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            {h}
                          </Text>
                        </View>
                      ))}
                      {(st.languages ?? []).map((lang) => {
                        const isIndian =
                          /hindi|gujarati|kannada|bhojpuri|punjabi|tamil|telugu|marathi|dual|multi/i.test(
                            lang,
                          );
                        return (
                          <View
                            key={`lang-${lang}`}
                            style={{
                              backgroundColor: isIndian ? "#3b1735" : "#1e293b",
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                              borderRadius: 5,
                              borderWidth: 1,
                              borderColor: isIndian ? "#f472b6" : "#334155",
                            }}
                          >
                            <Text
                              style={{
                                color: isIndian ? "#fbcfe8" : "#cbd5e1",
                                fontSize: 10,
                                fontWeight: "900",
                              }}
                            >
                              {isIndian ? `🇮🇳 ${lang}` : `🔊 ${lang}`}
                            </Text>
                          </View>
                        );
                      })}
                      {st.audio
                        .filter((a) => !(st.languages ?? []).includes(a))
                        .map((a) => (
                          <View
                            key={a}
                            style={{
                              backgroundColor: "#1e293b",
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                              borderRadius: 5,
                            }}
                          >
                            <Text
                              style={{
                                color: "#38bdf8",
                                fontSize: 10,
                                fontWeight: "800",
                              }}
                            >
                              🔊 {a}
                            </Text>
                          </View>
                        ))}
                      {st.size ? (
                        <Text
                          style={{
                            color: "#9ca3af",
                            fontSize: 10.5,
                            fontWeight: "700",
                          }}
                        >
                          {st.size}
                        </Text>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={2}
                      style={{ color: "#e5e7eb", fontSize: 11.5 }}
                    >
                      {st.description || st.name}
                    </Text>
                  </Pressable>
                ))
              )}
            </View>
            {/* Similar / More Like This Row (Official Nuvio Style) */}
            {(detailMeta?.similar?.length ?? 0) > 0 && (
              <View style={{ gap: 8, marginTop: 4 }}>
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 11.5,
                    fontWeight: "800",
                    textTransform: "uppercase",
                  }}
                >
                  More Like This
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  {(detailMeta?.similar ?? []).map((sim) => (
                    <Pressable
                      key={`sim-${sim.id}`}
                      onPress={() => void openCinemaDetail(sim)}
                      style={{ width: 102, gap: 4 }}
                    >
                      <Image
                        source={sim.poster ? { uri: sim.poster } : undefined}
                        style={{
                          width: 102,
                          height: 150,
                          borderRadius: 10,
                          backgroundColor: "#1b2130",
                        }}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {sim.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* ==================== iMPLAYER CUSTOM FAVORITE FOLDERS MODAL ==================== */}
      <Modal
        visible={folderModalChannel != null}
        animationType="fade"
        transparent
        onRequestClose={() => setFolderModalChannel(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.75)",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: "#141822",
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: "#262d3d",
              gap: 10,
            }}
          >
            <Text style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}>
              Save to Favorite Folder
            </Text>
            <Text style={{ color: "#9ca3af", fontSize: 12 }}>
              {folderModalChannel?.name}
            </Text>
            {Object.entries(iptvFavoriteFolders).map(([fname, fids]) => {
              const inFolder = folderModalChannel
                ? fids.includes(folderModalChannel.id)
                : false;
              return (
                <Pressable
                  key={fname}
                  onPress={() => {
                    if (folderModalChannel) {
                      toggleChannelInFolder(fname, folderModalChannel.id);
                    }
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: inFolder ? WATCH_ACCENT_SOFT : "#1b2130",
                    borderWidth: 1,
                    borderColor: inFolder ? WATCH_ACCENT : "#283044",
                  }}
                >
                  <Text
                    style={{
                      color: inFolder ? WATCH_ACCENT : "#fff",
                      fontSize: 13,
                      fontWeight: "700",
                    }}
                  >
                    📁 {fname} ({fids.length})
                  </Text>
                  <Text
                    style={{
                      color: inFolder ? WATCH_ACCENT : "#6b7280",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    {inFolder ? "✓ Added" : "+ Add"}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setFolderModalChannel(null)}
              style={{
                marginTop: 4,
                paddingVertical: 10,
                borderRadius: 10,
                backgroundColor: WATCH_ACCENT,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#000", fontWeight: "800", fontSize: 13 }}>
                Done
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ==================== v6.0 PREMIUM MODALS: CATEGORY BUILDER, MULTI-HIDE, 20 SAVED MULTIVIEW, ACTOR FILMOGRAPHY & SMARTTUBE ==================== */}
      {/* Live TV channel number jump */}
      <Modal
        visible={channelJumpOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setChannelJumpOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.72)",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 340,
              backgroundColor: "#161922",
              borderRadius: 16,
              padding: 18,
              gap: 12,
              borderWidth: 1,
              borderColor: "#242938",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
              Go to Channel Number
            </Text>
            <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
              Enter the channel number and tap Go to play it now.
            </Text>
            <TextInput
              value={channelJumpDraft}
              onChangeText={setChannelJumpDraft}
              placeholder="Channel number"
              placeholderTextColor="#6b7280"
              keyboardType="number-pad"
              autoFocus
              maxLength={6}
              onSubmitEditing={() => {
                const target = findChannelByNumber(
                  visibleChannels,
                  channelJumpDraft,
                );
                if (!target) {
                  showDvrToast(
                    `No channel number ${channelJumpDraft.trim() || "?"}. Try another number.`,
                  );
                  return;
                }
                setChannelJumpOpen(false);
                setChannelJumpDraft("");
                void openChannelPlayer(target);
              }}
              style={{
                backgroundColor: "#0e1015",
                color: "#fff",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 18,
                fontWeight: "800",
                textAlign: "center",
                borderWidth: 1,
                borderColor: "#252b3b",
              }}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setChannelJumpOpen(false)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: "#cbd5e1",
                    fontSize: 12.5,
                    fontWeight: "800",
                  }}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const target = findChannelByNumber(
                    visibleChannels,
                    channelJumpDraft,
                  );
                  if (!target) {
                    showDvrToast(
                      `No channel number ${channelJumpDraft.trim() || "?"}. Try another number.`,
                    );
                    return;
                  }
                  setChannelJumpOpen(false);
                  setChannelJumpDraft("");
                  void openChannelPlayer(target);
                }}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#38bdf8",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 12.5, fontWeight: "900" }}
                >
                  Go
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Adult channel PIN unlock (Live TV) */}
      <Modal
        visible={adultPinOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAdultPinOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.72)",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 340,
              backgroundColor: "#161922",
              borderRadius: 16,
              padding: 18,
              gap: 12,
              borderWidth: 1,
              borderColor: "#242938",
            }}
          >
            <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
              Unlock Adult Channels
            </Text>
            <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
              Enter your Parental PIN to show adult channels until you leave
              this screen.
            </Text>
            <TextInput
              value={adultPinDraft}
              onChangeText={setAdultPinDraft}
              placeholder="PIN"
              placeholderTextColor="#6b7280"
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              style={{
                backgroundColor: "#0e1015",
                color: "#fff",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 14,
                borderWidth: 1,
                borderColor: "#252b3b",
              }}
            />
            {adultPinError ? (
              <Text style={{ color: "#f87171", fontSize: 11.5 }}>
                {adultPinError}
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setAdultPinOpen(false)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: "#cbd5e1",
                    fontSize: 12.5,
                    fontWeight: "800",
                  }}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (verifyParentalPin(adultPinDraft, parentalPinHash)) {
                    setAdultUnlocked(true);
                    setAdultPinOpen(false);
                    setAdultPinDraft("");
                    setAdultPinError(null);
                  } else {
                    setAdultPinError("Wrong PIN.");
                  }
                }}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#10b981",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 12.5, fontWeight: "900" }}
                >
                  Unlock
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Custom-time DVR scheduler */}
      <Modal
        visible={customDvrOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCustomDvrOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.78)",
            justifyContent: "center",
            padding: 18,
          }}
        >
          <View
            style={{
              maxHeight: "88%",
              backgroundColor: "#11151e",
              borderRadius: 18,
              padding: 16,
              borderWidth: 1,
              borderColor: "#f59e0b",
              gap: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={{ color: "#fff", fontSize: 15, fontWeight: "900" }}>
                Schedule Custom-Time Recording
              </Text>
              <Pressable
                onPress={() => setCustomDvrOpen(false)}
                style={{ padding: 6 }}
              >
                <X size={16} color="#9ca3af" />
              </Pressable>
            </View>
            <TextInput
              value={customDvrTitle}
              onChangeText={setCustomDvrTitle}
              placeholder="Recording title (e.g. Cricket final)"
              placeholderTextColor="#6b7280"
              style={{
                backgroundColor: "#0e1015",
                color: "#fff",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 12.5,
                borderWidth: 1,
                borderColor: "#252b3b",
              }}
            />
            <TextInput
              value={customDvrChannelQuery}
              onChangeText={setCustomDvrChannelQuery}
              placeholder="Search channel..."
              placeholderTextColor="#6b7280"
              style={{
                backgroundColor: "#0e1015",
                color: "#fff",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 12.5,
                borderWidth: 1,
                borderColor: "#252b3b",
              }}
            />
            <ScrollView
              style={{ maxHeight: 150 }}
              contentContainerStyle={{ gap: 6 }}
            >
              {(() => {
                const q = customDvrChannelQuery.trim().toLowerCase();
                const list = (
                  q
                    ? visibleChannels.filter((c) =>
                        `${c.name} ${c.group ?? ""}`.toLowerCase().includes(q),
                      )
                    : visibleChannels
                ).slice(0, 40);
                if (list.length === 0) {
                  return (
                    <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                      No channels found.
                    </Text>
                  );
                }
                return list.map((ch) => {
                  const active = customDvrChannel?.id === ch.id;
                  return (
                    <Pressable
                      key={ch.id}
                      onPress={() => setCustomDvrChannel(ch)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 9,
                        backgroundColor: active ? "#f59e0b" : "#161922",
                        borderWidth: 1,
                        borderColor: active ? "#f59e0b" : "#242938",
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#000" : "#e5e7eb",
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        {ch.name}
                      </Text>
                    </Pressable>
                  );
                });
              })()}
            </ScrollView>
            {customDvrChannel ? (
              <Text style={{ color: "#fbbf24", fontSize: 11.5 }}>
                Channel: {customDvrChannel.name}
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1, gap: 5 }}>
                <Text
                  style={{ color: "#cbd5e1", fontSize: 11, fontWeight: "700" }}
                >
                  Start in (minutes)
                </Text>
                <TextInput
                  value={customDvrStartMin}
                  onChangeText={setCustomDvrStartMin}
                  keyboardType="number-pad"
                  placeholder="5"
                  placeholderTextColor="#6b7280"
                  style={{
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    fontSize: 12.5,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}
                >
                  {[0, 5, 15, 30, 60].map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => setCustomDvrStartMin(String(n))}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor:
                          customDvrStartMin === String(n)
                            ? "#f59e0b"
                            : "#1f2937",
                      }}
                    >
                      <Text
                        style={{
                          color:
                            customDvrStartMin === String(n)
                              ? "#000"
                              : "#cbd5e1",
                          fontSize: 10.5,
                          fontWeight: "800",
                        }}
                      >
                        {n === 0 ? "Now" : `+${n}m`}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <Text
                  style={{ color: "#cbd5e1", fontSize: 11, fontWeight: "700" }}
                >
                  Duration (minutes)
                </Text>
                <TextInput
                  value={customDvrDurationMin}
                  onChangeText={setCustomDvrDurationMin}
                  keyboardType="number-pad"
                  placeholder="60"
                  placeholderTextColor="#6b7280"
                  style={{
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    fontSize: 12.5,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}
                >
                  {[30, 60, 120].map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => setCustomDvrDurationMin(String(n))}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor:
                          customDvrDurationMin === String(n)
                            ? "#f59e0b"
                            : "#1f2937",
                      }}
                    >
                      <Text
                        style={{
                          color:
                            customDvrDurationMin === String(n)
                              ? "#000"
                              : "#cbd5e1",
                          fontSize: 10.5,
                          fontWeight: "800",
                        }}
                      >
                        {n}m
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setCustomDvrOpen(false)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: "#cbd5e1",
                    fontSize: 12.5,
                    fontWeight: "800",
                  }}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                disabled={customDvrBusy}
                onPress={async () => {
                  if (customDvrBusy) return;
                  if (!customDvrChannel) {
                    showDvrToast("Pick a channel first.");
                    return;
                  }
                  const win = buildCustomDvrWindow({
                    nowSec: Math.floor(Date.now() / 1000),
                    startInMin: Number(customDvrStartMin),
                    durationMin: Number(customDvrDurationMin),
                  });
                  if (!win) {
                    showDvrToast(
                      "Start delay must be 0 to 10080 minutes, duration 1 to 720 minutes.",
                    );
                    return;
                  }
                  const title =
                    customDvrTitle.trim() ||
                    `${customDvrChannel.name} recording`;
                  setCustomDvrBusy(true);
                  await handleScheduleDvr(
                    customDvrChannel,
                    title,
                    win.startTs,
                    win.stopTs,
                    false,
                  );
                  setCustomDvrBusy(false);
                  setCustomDvrOpen(false);
                  setCustomDvrTitle("");
                  setCustomDvrChannel(null);
                  setCustomDvrChannelQuery("");
                }}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#f59e0b",
                  alignItems: "center",
                  opacity: customDvrBusy ? 0.6 : 1,
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 12.5, fontWeight: "900" }}
                >
                  {customDvrBusy ? "Scheduling..." : "Schedule"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <BhavinChannelEditorModal
        visible={channelEditorOpen}
        channels={channels}
        overrides={iptvChannelOverrides}
        onSave={setIptvChannelOverride}
        onClear={clearIptvChannelOverride}
        onClose={() => setChannelEditorOpen(false)}
      />

      <BhavinCategoryBuilderModal
        visible={categoryBuilderOpen}
        channels={visibleChannels}
        existingFolders={iptvFavoriteFolders}
        onSaveFolder={(name, ids) => setFolderChannels(name, ids)}
        onDeleteFolder={(name) => deleteFavoriteFolder(name)}
        onClose={() => setCategoryBuilderOpen(false)}
      />

      <BhavinMultiHideModal
        visible={multiHideOpen}
        groups={groups}
        allChannels={channels}
        hiddenGroups={iptvHiddenGroups}
        hiddenChannelNames={iptvHiddenChannelNames}
        onToggleHideGroup={(g) => toggleHideIptvGroup(g)}
        onToggleHideChannel={(n) => toggleHideIptvChannel(n)}
        onResetAll={() => resetHiddenIptvChannels()}
        onClose={() => setMultiHideOpen(false)}
      />

      <BhavinSaveMultiviewModal
        visible={saveMultiModalOpen}
        currentLayout={multiviewLayout}
        currentSlots={multiSlots}
        presets={savedMultiviewPresets}
        onSavePreset={(name) => {
          saveMultiviewPreset(
            name,
            multiviewLayout,
            multiSlots.map((c) => c?.id ?? ""),
          );
          if (nuvioAccessToken) {
            void nuvioCloudSyncNow().catch(() => {});
          }
        }}
        onLoadPreset={handleLoadMultiviewPreset}
        onDeletePreset={(id) => deleteMultiviewPreset(id)}
        onClose={() => setSaveMultiModalOpen(false)}
      />

      <BhavinActorFilmographyModal
        visible={actorModalOpen}
        loading={actorLoading}
        person={actorData}
        actorNameFallback={actorFallbackName}
        onSelectCredit={(card) => void openCinemaDetail(card)}
        onClose={() => setActorModalOpen(false)}
      />

      <BhavinSmartTubeModal
        visible={smartTubeState.visible}
        videoId={smartTubeState.videoId}
        highlightQuery={smartTubeState.highlightQuery}
        title={smartTubeState.title}
        subtitle={smartTubeState.subtitle}
        onClose={() => {
          trailerOpenRef.current = false;
          setSmartTubeState({ visible: false });
        }}
      />

      {/* ==================== UNIFIED NATIVE MEDIA3 PLAYER MODAL ==================== */}
      <BhavinNativePlayerModal
        visible={playerState.visible}
        title={playerState.title}
        subtitle={playerState.subtitle}
        isLive={playerState.isLive}
        sources={playerState.sources}
        initialSourceIdx={playerState.initialSourceIdx}
        startPositionMs={playerState.startPositionMs}
        externalSubtitles={playerState.externalSubtitles}
        imdbId={playerState.cinemaResumeKey?.id}
        season={playerState.cinemaResumeKey?.season}
        episode={playerState.cinemaResumeKey?.episode}
        nextEpisodeLabel={
          nextEpisode
            ? `S${nextEpisode.season}E${nextEpisode.episode} · ${nextEpisode.title}`
            : undefined
        }
        onPlayNextEpisode={
          nextEpisode ? () => void handlePlayNextEpisode() : undefined
        }
        liveMatchOverlay={playerState.liveMatchOverlay ?? null}
        recentChannels={playerState.isLive ? recentChannelItems : []}
        onSelectRecentChannel={
          playerState.isLive
            ? (cid) => {
                const found = visibleChannels.find((c) => c.id === cid);
                if (found) openChannelPlayer(found);
              }
            : undefined
        }
        onChannelStep={playerState.isLive ? handleChannelStep : undefined}
        channelDirectory={
          playerState.isLive
            ? visibleChannels.map((c) => ({
                id: c.id,
                name: c.name,
                group: c.group || "Other",
              }))
            : []
        }
        onSelectChannel={
          playerState.isLive
            ? (cid) => {
                const found = visibleChannels.find(
                  (c) => c.id === cid || (c.aliasIds ?? []).includes(cid),
                );
                if (found) openChannelPlayer(found);
              }
            : undefined
        }
        onRequestChannels={
          playerState.isLive ? () => void loadIptv(true) : undefined
        }
        onProgressSave={
          playerState.cinemaResumeKey
            ? (posMs, durMs) => {
                const key = playerState.cinemaResumeKey;
                if (!key) return;
                saveContinueWatching({
                  ...key,
                  positionMs: posMs,
                  durationMs: durMs,
                  updatedAt: Date.now(),
                });
                if (nuvioAccessToken) {
                  void nuvioCloudSyncNow().catch(() => {});
                }
                const traktItem = traktItemFromKey(key);
                if (traktItem) {
                  void traktScrobbleStop(traktItem, posMs, durMs);
                }
                const simklItem = simklItemFromKey(key);
                if (simklItem) {
                  void simklScrobbleStop(simklItem, posMs, durMs);
                }
              }
            : undefined
        }
        onScrobble={
          playerState.cinemaResumeKey
            ? (posMs, durMs) => {
                const traktItem = traktItemFromKey(playerState.cinemaResumeKey);
                if (traktItem) {
                  void traktScrobbleProgress(traktItem, posMs, durMs);
                }
                const simklItem = simklItemFromKey(playerState.cinemaResumeKey);
                if (simklItem) {
                  void simklScrobbleProgress(simklItem, posMs, durMs);
                }
              }
            : undefined
        }
        onClose={() => setPlayerState((p) => ({ ...p, visible: false }))}
      />
      <BhavinFeatureHub
        visible={hubOpen}
        onClose={() => setHubOpen(false)}
        buildActions={buildHubActions}
      />
    </View>
  );
}
