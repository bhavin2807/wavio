import * as Clipboard from "expo-clipboard";
import { type Href, useRouter } from "expo-router";
import AudioLines from "lucide-react-native/icons/audio-lines";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import ExternalLink from "lucide-react-native/icons/external-link";
import Link2 from "lucide-react-native/icons/link-2";
import Mic from "lucide-react-native/icons/mic";
import Minus from "lucide-react-native/icons/minus";
import Play from "lucide-react-native/icons/play";
import Plus from "lucide-react-native/icons/plus";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import Search from "lucide-react-native/icons/search";
import Server from "lucide-react-native/icons/server";
import Settings2 from "lucide-react-native/icons/settings-2";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Sparkles from "lucide-react-native/icons/sparkles";
import Tv from "lucide-react-native/icons/tv";
import WandSparkles from "lucide-react-native/icons/wand-sparkles";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  Switch,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BhavinActionDeck from "@/components/bhavin/BhavinActionDeck";
import BhavinBrowserModal from "@/components/bhavin/BhavinBrowserModal";
import BhavinConnectModal from "@/components/bhavin/BhavinConnectModal";
import BhavinHubModal from "@/components/bhavin/BhavinHubModal";
import ProviderBadge from "@/components/bhavin/ProviderBadge";
import { TAB_BAR_CONTENT_HEIGHT } from "@/components/FloatingPlayer";
import {
  BHAVIN_ALL_SERVICES,
  BHAVIN_CATEGORY_LABELS,
  BHAVIN_VPS_INFO,
  type BhavinServiceCategory,
  type BhavinServiceEntry,
  type BhavinVpsId,
} from "@/config/bhavinAllServers";
import { IS_PERSONAL_EDITION, isBhavinAdminUser } from "@/config/bhavinEdition";
import { usePlayingTrack } from "@/hooks/player";
import {
  BHAVIN_DSP_PRESETS,
  BHAVIN_EQ_LABELS,
  getActiveBhavinAudioOutput,
} from "@/modules/bhavin-dsp";
import { startBhavinVoiceSearch } from "@/modules/bhavin-player";
import {
  type BhavinAiAnalytics,
  type BhavinAiMix,
  fetchBhavinAiPlaylists,
  generateBhavinAiPromptMix,
} from "@/services/bhavinAi";
import {
  type BhavinBootstrapSummary,
  runBhavinAutoBootstrap,
} from "@/services/bhavinBootstrap";
import { formatBhavinDiagnostics } from "@/services/bhavinExtras";
import { sendBhavinHaWebhook } from "@/services/bhavinHomeAssistant";
import {
  isValidParentalPin,
  verifyParentalPin,
} from "@/services/bhavinParentalPin";
import { refreshBhavinPrivadoVpn } from "@/services/bhavinPrivadoVpn";
import {
  PRIVADO_VPN_ADMIN_URL,
  PRIVADO_VPN_VPS_IDS,
  PRIVADO_VPN_VPS_LABELS,
} from "@/services/bhavinPrivadoVpnCore";
import { fetchStalkerPortal } from "@/services/bhavinStalker";
import { fetchBhavinAiDj } from "@/services/bhavinV5Hub";
import {
  type BhavinVpnTestResult,
  testBhavinVpnTunnel,
} from "@/services/bhavinVpnCheck";
import { fetchMdbListRatings } from "@/services/mdblist";
import { nuvioCloudSignIn, nuvioCloudSyncNow } from "@/services/nuvioSync";
import { playTracks } from "@/services/player";
import {
  resolveSimklClientId,
  SIMKL_HAS_BUILTIN_APP,
  type SimklDeviceCode,
  simklPollDeviceToken,
  simklStartDeviceAuth,
} from "@/services/simkl";
import {
  TRAKT_HAS_BUILTIN_APP,
  traktFetchProfile,
  traktPollDeviceToken,
  traktStartDeviceAuth,
  traktSyncDashboard,
} from "@/services/trakt";
import useApp, { TRACK_CACHE_COUNTS } from "@/stores/app";
import useAudiobookshelf from "@/stores/audiobookshelf";
import useAudioMuse from "@/stores/audioMuse";
import useAuth from "@/stores/auth";
import useBhavinSettings, {
  BHAVIN_LANGUAGE_OPTIONS,
} from "@/stores/bhavinSettings";
import useLidarr from "@/stores/lidarr";
import useSoulSync from "@/stores/soulsync";
import { childToTrack } from "@/utils/childToTrack";

type HubTab = "ai" | "servers" | "controls";
type FilterValue = "all" | BhavinServiceCategory | BhavinVpsId;

const FILTER_CHIPS: { id: FilterValue; label: string }[] = [
  { id: "all", label: `All (${BHAVIN_ALL_SERVICES.length})` },
  { id: "music", label: "Music" },
  { id: "movies", label: "Movies & TV" },
  { id: "ai", label: "AI & Home" },
  { id: "cloud", label: "Cloud & Photos" },
  { id: "tools", label: "Finance & Tools" },
  { id: "admin", label: "Admin" },
  { id: "vps1", label: "VPS 1 · Media" },
  { id: "vps2", label: "VPS 2 · bhavin-2" },
  { id: "vps3", label: "VPS 3 · Kalpana" },
];

const QUICK_AI_PROMPTS = [
  "90s Bollywood Rainy Drive",
  "Gujarati Garba Energy",
  "Bhojpuri Party Hits (Pawan Singh)",
  "Kannada Melody Romance",
  "Late Night Arijit & Sufi",
  "Morning Bhakti & Gita",
];

const BT_LEAD_OPTIONS = [0, 100, 180, 250];
const BASS_BOOST_OPTIONS = [0, 25, 50, 75, 100];
const VIRTUALIZER_OPTIONS = [0, 25, 50, 75];
const PREAMP_DB_OPTIONS = [0, 2, 4, 6];

/** Focus-aware card wrapper so Android TV D-Pad highlights cleanly alongside mobile touch. */
function FocusCard({
  onPress,
  style,
  children,
}: {
  onPress?: () => void;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        {
          backgroundColor: "#161922",
          borderRadius: 14,
          padding: 14,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? "#10b981" : "#232836",
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

function bhavinDiagnosticsText(): string {
  const s = useBhavinSettings.getState();
  return formatBhavinDiagnostics({
    profiles: s.bhavinProfiles.length,
    activeProfileName:
      s.bhavinProfiles.find((p) => p.id === s.activeBhavinProfileId)?.name ??
      "?",
    kidsActive: s.bhavinProfiles.some(
      (p) => p.id === s.activeBhavinProfileId && p.kids,
    ),
    adultLock: s.iptvLockAdult,
    parentalPinSet: s.parentalPinEnabled && Boolean(s.parentalPinHash),
    stalkerConfigured: Boolean(s.stalkerPortalUrl),
    simklConnected: Boolean(s.simklAccessToken),
    mdblistSet: Boolean(s.mdblistApiKey),
    haOn: s.haWebhookEnabled && Boolean(s.haWebhookUrl),
    lyricsOffsetMs: s.lyricsOffsetMs,
    channelEdits: Object.keys(s.iptvChannelOverrides).length,
    watchlistCount: s.watchlist.length,
    continueCount: Object.keys(s.continueWatching).length,
    recentSearches: s.bhavinRecentCinemaSearches.length,
    recentlyViewed: s.bhavinRecentCinemaViews.length,
  });
}

export default function BhavinSuperHubScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const playingTrack = usePlayingTrack();

  const [hubTab, setHubTab] = useState<HubTab>("ai");

  // AI Analytics & Personalized Mixes state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<BhavinAiAnalytics | null>(null);
  const [mixes, setMixes] = useState<BhavinAiMix[]>([]);
  const [expandedMixId, setExpandedMixId] = useState<string | null>(null);
  const [promptInput, setPromptInput] = useState("");
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptStatus, setPromptStatus] = useState<string | null>(null);

  // All 3 Servers state
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [activeService, setActiveService] = useState<BhavinServiceEntry | null>(
    null,
  );
  const [showIrModal, setShowIrModal] = useState(false);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [checking, setChecking] = useState(false);
  const [statusMap, setStatusMap] = useState<Record<string, "up" | "down">>({});

  // Control Center / Integrations state
  const authUsername = useAuth((s) => s.username);
  const isAdmin = isBhavinAdminUser(authUsername);
  const audioMuseConnected = useAudioMuse((s) => s.isConnected);
  const lidarrConnected = useLidarr((s) => s.isConnected);
  const absConnected = useAudiobookshelf((s) => s.isConnected);
  const soulSyncConnected = useSoulSync((s) => s.isConnected);

  const audioOutputMode = useBhavinSettings((s) => s.audioOutputMode);
  const setAudioOutputMode = useBhavinSettings((s) => s.setAudioOutputMode);
  const videoMaxQuality = useBhavinSettings((s) => s.videoMaxQuality);
  const setVideoMaxQuality = useBhavinSettings((s) => s.setVideoMaxQuality);
  const videoStretchDefault = useBhavinSettings((s) => s.videoStretchDefault);
  const setVideoStretchDefault = useBhavinSettings(
    (s) => s.setVideoStretchDefault,
  );
  const videoAutoAcousticSync = useBhavinSettings(
    (s) => s.videoAutoAcousticSync,
  );
  const setVideoAutoAcousticSync = useBhavinSettings(
    (s) => s.setVideoAutoAcousticSync,
  );
  const btSyncLeadMs = useBhavinSettings((s) => s.btSyncLeadMs);
  const setBtSyncLeadMs = useBhavinSettings((s) => s.setBtSyncLeadMs);

  const iptvAutoBackup = useBhavinSettings((s) => s.iptvAutoBackup);
  const setIptvAutoBackup = useBhavinSettings((s) => s.setIptvAutoBackup);
  const iptvLowLatency = useBhavinSettings((s) => s.iptvLowLatency);
  const setIptvLowLatency = useBhavinSettings((s) => s.setIptvLowLatency);
  const iptvShowEpg = useBhavinSettings((s) => s.iptvShowEpg);
  const setIptvShowEpg = useBhavinSettings((s) => s.setIptvShowEpg);
  const iptvShowFrameRate = useBhavinSettings((s) => s.iptvShowFrameRate);
  const setIptvShowFrameRate = useBhavinSettings((s) => s.setIptvShowFrameRate);
  const iptvTimeshiftEnabled = useBhavinSettings((s) => s.iptvTimeshiftEnabled);
  const setIptvTimeshiftEnabled = useBhavinSettings(
    (s) => s.setIptvTimeshiftEnabled,
  );
  const iptvMergeAcePlaylist = useBhavinSettings((s) => s.iptvMergeAcePlaylist);
  const setIptvMergeAcePlaylist = useBhavinSettings(
    (s) => s.setIptvMergeAcePlaylist,
  );
  const iptvLockAdult = useBhavinSettings((s) => s.iptvLockAdult);
  const setIptvLockAdult = useBhavinSettings((s) => s.setIptvLockAdult);
  const parentalPinHash = useBhavinSettings((s) => s.parentalPinHash);
  const setParentalPin = useBhavinSettings((s) => s.setParentalPin);
  const parentalPinEnabled = useBhavinSettings((s) => s.parentalPinEnabled);
  const setParentalPinEnabled = useBhavinSettings(
    (s) => s.setParentalPinEnabled,
  );
  const haWebhookUrl = useBhavinSettings((s) => s.haWebhookUrl);
  const setHaWebhookUrl = useBhavinSettings((s) => s.setHaWebhookUrl);
  const haWebhookEnabled = useBhavinSettings((s) => s.haWebhookEnabled);
  const setHaWebhookEnabled = useBhavinSettings((s) => s.setHaWebhookEnabled);
  const iptvHiddenChannelNames = useBhavinSettings(
    (s) => s.iptvHiddenChannelNames,
  );
  const resetHiddenIptvChannels = useBhavinSettings(
    (s) => s.resetHiddenIptvChannels,
  );
  const iptvCustomM3uUrl = useBhavinSettings((s) => s.iptvCustomM3uUrl);
  const setIptvCustomM3uUrl = useBhavinSettings((s) => s.setIptvCustomM3uUrl);
  const cinemaExtraAddons = useBhavinSettings((s) => s.cinemaExtraAddons);
  const addCinemaExtraAddon = useBhavinSettings((s) => s.addCinemaExtraAddon);
  const removeCinemaExtraAddon = useBhavinSettings(
    (s) => s.removeCinemaExtraAddon,
  );

  // Symfonium Premium Hardware DSP state
  const dspEnabled = useBhavinSettings((s) => s.dspEnabled);
  const setDspEnabled = useBhavinSettings((s) => s.setDspEnabled);
  const dspPresetId = useBhavinSettings((s) => s.dspPresetId);
  const applyDspPreset = useBhavinSettings((s) => s.applyDspPreset);
  const dspBands = useBhavinSettings((s) => s.dspBands);
  const setDspBand = useBhavinSettings((s) => s.setDspBand);
  const dspBassBoost = useBhavinSettings((s) => s.dspBassBoost);
  const setDspBassBoost = useBhavinSettings((s) => s.setDspBassBoost);
  const dspVirtualizer = useBhavinSettings((s) => s.dspVirtualizer);
  const setDspVirtualizer = useBhavinSettings((s) => s.setDspVirtualizer);
  const dspPreampDb = useBhavinSettings((s) => s.dspPreampDb);
  const setDspPreampDb = useBhavinSettings((s) => s.setDspPreampDb);
  const dspAutoSwitchByOutput = useBhavinSettings(
    (s) => s.dspAutoSwitchByOutput,
  );
  const setDspAutoSwitchByOutput = useBhavinSettings(
    (s) => s.setDspAutoSwitchByOutput,
  );
  const syncDspForCurrentOutput = useBhavinSettings(
    (s) => s.syncDspForCurrentOutput,
  );
  const sweetFadeSec = useBhavinSettings((s) => s.sweetFadeSec);
  const setSweetFadeSec = useBhavinSettings((s) => s.setSweetFadeSec);
  const offlineCacheCapGb = useBhavinSettings((s) => s.offlineCacheCapGb);
  const setOfflineCacheCapGb = useBhavinSettings((s) => s.setOfflineCacheCapGb);
  const playlistMixMode = useBhavinSettings((s) => s.playlistMixMode);
  const setPlaylistMixMode = useBhavinSettings((s) => s.setPlaylistMixMode);
  const loudnessNormalization = useBhavinSettings(
    (s) => s.loudnessNormalization,
  );
  const setLoudnessNormalization = useBhavinSettings(
    (s) => s.setLoudnessNormalization,
  );
  const spatialAudioMode = useBhavinSettings((s) => s.spatialAudioMode);
  const setSpatialAudioMode = useBhavinSettings((s) => s.setSpatialAudioMode);
  const tasteExcludedArtists = useBhavinSettings((s) => s.tasteExcludedArtists);
  const tasteExcludedTrackIds = useBhavinSettings(
    (s) => s.tasteExcludedTrackIds,
  );
  const vpnMode = useBhavinSettings((s) => s.vpnMode);
  const setVpnMode = useBhavinSettings((s) => s.setVpnMode);
  const vpnPermanent = useBhavinSettings((s) => s.vpnPermanent);
  const setVpnPermanent = useBhavinSettings((s) => s.setVpnPermanent);
  const vpnAllowLan = useBhavinSettings((s) => s.vpnAllowLan);
  const setVpnAllowLan = useBhavinSettings((s) => s.setVpnAllowLan);
  const privadoVpnProfiles = useBhavinSettings((s) => s.privadoVpnProfiles);
  const activePrivadoVpnVps = useBhavinSettings((s) => s.activePrivadoVpnVps);
  const savePrivadoVpnProfile = useBhavinSettings(
    (s) => s.savePrivadoVpnProfile,
  );
  const removePrivadoVpnProfile = useBhavinSettings(
    (s) => s.removePrivadoVpnProfile,
  );
  const setActivePrivadoVpnVps = useBhavinSettings(
    (s) => s.setActivePrivadoVpnVps,
  );
  const setPrivadoVpnAutoRefresh = useBhavinSettings(
    (s) => s.setPrivadoVpnAutoRefresh,
  );
  const iptvRecordAdFree = useBhavinSettings((s) => s.iptvRecordAdFree);
  const setIptvRecordAdFree = useBhavinSettings((s) => s.setIptvRecordAdFree);
  const iptvEpgUrls = useBhavinSettings((s) => s.iptvEpgUrls);
  const addIptvEpgUrl = useBhavinSettings((s) => s.addIptvEpgUrl);
  const removeIptvEpgUrl = useBhavinSettings((s) => s.removeIptvEpgUrl);
  const iptvCatchupEnabled = useBhavinSettings((s) => s.iptvCatchupEnabled);
  const setIptvCatchupEnabled = useBhavinSettings(
    (s) => s.setIptvCatchupEnabled,
  );
  const iptvCatchupDays = useBhavinSettings((s) => s.iptvCatchupDays);
  const setIptvCatchupDays = useBhavinSettings((s) => s.setIptvCatchupDays);
  const iptvCatchupTemplate = useBhavinSettings((s) => s.iptvCatchupTemplate);
  const setIptvCatchupTemplate = useBhavinSettings(
    (s) => s.setIptvCatchupTemplate,
  );
  const traktClientId = useBhavinSettings((s) => s.traktClientId);
  const traktClientSecret = useBhavinSettings((s) => s.traktClientSecret);
  const traktAccessToken = useBhavinSettings((s) => s.traktAccessToken);
  const traktUsername = useBhavinSettings((s) => s.traktUsername);
  const traktLastSyncAt = useBhavinSettings((s) => s.traktLastSyncAt);
  const setTraktClient = useBhavinSettings((s) => s.setTraktClient);
  const clearTraktAuth = useBhavinSettings((s) => s.clearTraktAuth);
  const exportBackupJson = useBhavinSettings((s) => s.exportBackupJson);
  const importBackupJson = useBhavinSettings((s) => s.importBackupJson);

  const [djBusy, setDjBusy] = useState(false);
  const [djIntro, setDjIntro] = useState<string | null>(null);
  const [settingsSearch, setSettingsSearch] = useState("");
  const [backupDraft, setBackupDraft] = useState("");
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [haStatus, setHaStatus] = useState<string | null>(null);
  const [haBusy, setHaBusy] = useState(false);
  const [pinDraft, setPinDraft] = useState("");
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [unlockPromptVisible, setUnlockPromptVisible] = useState(false);
  const [unlockPinDraft, setUnlockPinDraft] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [profileName, setProfileName] = useState("");
  const [profileKids, setProfileKids] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profilePinPrompt, setProfilePinPrompt] = useState<string | null>(null);
  const [profilePinDraft, setProfilePinDraft] = useState("");
  const [profilePinError, setProfilePinError] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [utilMsg, setUtilMsg] = useState<string | null>(null);
  const [powerMsg, setPowerMsg] = useState<string | null>(null);
  const [stalkerUrlDraft, setStalkerUrlDraft] = useState("");
  const [stalkerMacDraft, setStalkerMacDraft] = useState("");
  const [stalkerMsg, setStalkerMsg] = useState<string | null>(null);
  const [simklCode, setSimklCode] = useState<SimklDeviceCode | null>(null);
  const [simklBusy, setSimklBusy] = useState(false);
  const [simklMsg, setSimklMsg] = useState<string | null>(null);
  const [stalkerTestBusy, setStalkerTestBusy] = useState(false);
  const [stalkerTestMsg, setStalkerTestMsg] = useState<string | null>(null);
  const [mdbTestBusy, setMdbTestBusy] = useState(false);
  const [mdbTestMsg, setMdbTestMsg] = useState<string | null>(null);

  // TiviMate AFR + Nuvio IntroDB + Xtream + EPG Offset
  const afrEnabled = useBhavinSettings((s) => s.afrEnabled);
  const setAfrEnabled = useBhavinSettings((s) => s.setAfrEnabled);
  const autoSkipIntro = useBhavinSettings((s) => s.autoSkipIntro);
  const setAutoSkipIntro = useBhavinSettings((s) => s.setAutoSkipIntro);
  const autoSkipRecap = useBhavinSettings((s) => s.autoSkipRecap);
  const setAutoSkipRecap = useBhavinSettings((s) => s.setAutoSkipRecap);
  const iptvEpgOffsetHours = useBhavinSettings((s) => s.iptvEpgOffsetHours);
  const setIptvEpgOffsetHours = useBhavinSettings(
    (s) => s.setIptvEpgOffsetHours,
  );
  const iptvCustomUserAgent = useBhavinSettings((s) => s.iptvCustomUserAgent);
  const setIptvCustomUserAgent = useBhavinSettings(
    (s) => s.setIptvCustomUserAgent,
  );
  const iptvCleanChannelNames = useBhavinSettings(
    (s) => s.iptvCleanChannelNames,
  );
  const setIptvCleanChannelNames = useBhavinSettings(
    (s) => s.setIptvCleanChannelNames,
  );
  const bhavinProfiles = useBhavinSettings((s) => s.bhavinProfiles);
  const activeBhavinProfileId = useBhavinSettings(
    (s) => s.activeBhavinProfileId,
  );
  const addBhavinProfile = useBhavinSettings((s) => s.addBhavinProfile);
  const removeBhavinProfile = useBhavinSettings((s) => s.removeBhavinProfile);
  const selectBhavinProfile = useBhavinSettings((s) => s.selectBhavinProfile);
  const activeProfileIsKids = useBhavinSettings((s) =>
    s.bhavinProfiles.some((p) => p.id === s.activeBhavinProfileId && p.kids),
  );
  const stalkerPortalUrl = useBhavinSettings((s) => s.stalkerPortalUrl);
  const stalkerMac = useBhavinSettings((s) => s.stalkerMac);
  const setStalkerConfig = useBhavinSettings((s) => s.setStalkerConfig);
  const simklClientId = useBhavinSettings((s) => s.simklClientId);
  const setSimklClientId = useBhavinSettings((s) => s.setSimklClientId);
  const simklAccessToken = useBhavinSettings((s) => s.simklAccessToken);
  const setSimklSession = useBhavinSettings((s) => s.setSimklSession);
  const clearSimklAuth = useBhavinSettings((s) => s.clearSimklAuth);
  const mdblistApiKey = useBhavinSettings((s) => s.mdblistApiKey);
  const setMdblistApiKey = useBhavinSettings((s) => s.setMdblistApiKey);
  const lyricsOffsetMs = useBhavinSettings((s) => s.lyricsOffsetMs);
  const setLyricsOffsetMs = useBhavinSettings((s) => s.setLyricsOffsetMs);
  const trackCacheCount = useApp((s) => s.trackCacheCount);
  const setTrackCacheCount = useApp((s) => s.setTrackCacheCount);
  const xtreamHost = useBhavinSettings((s) => s.xtreamHost);
  const xtreamUser = useBhavinSettings((s) => s.xtreamUser);
  const xtreamPass = useBhavinSettings((s) => s.xtreamPass);
  const setXtreamConfig = useBhavinSettings((s) => s.setXtreamConfig);

  // Nuvio Official Cross-Device Cloud Sync (Android + TV + iOS + Windows + Mac)
  const nuvioEmail = useBhavinSettings((s) => s.nuvioEmail);
  const nuvioAccessToken = useBhavinSettings((s) => s.nuvioAccessToken);
  const nuvioRemoteProfileId = useBhavinSettings((s) => s.nuvioRemoteProfileId);
  const setNuvioRemoteProfileId = useBhavinSettings(
    (s) => s.setNuvioRemoteProfileId,
  );
  const nuvioProfiles = useBhavinSettings((s) => s.nuvioProfiles);
  const nuvioLastSyncAt = useBhavinSettings((s) => s.nuvioLastSyncAt);
  const clearNuvioAuth = useBhavinSettings((s) => s.clearNuvioAuth);

  const [nuvioEmailInput, setNuvioEmailInput] = useState(nuvioEmail);
  const [nuvioPassInput, setNuvioPassInput] = useState("");
  const [nuvioBusy, setNuvioBusy] = useState(false);
  const [nuvioMsg, setNuvioMsg] = useState<string | null>(null);
  const [dspSearch, setDspSearch] = useState("");
  const [activeAudioOut, setActiveAudioOut] = useState(() =>
    getActiveBhavinAudioOutput(),
  );

  const filteredDspPresets = useMemo(() => {
    const q = dspSearch.trim().toLowerCase();
    if (!q) return BHAVIN_DSP_PRESETS;
    return BHAVIN_DSP_PRESETS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.tag.toLowerCase().includes(q),
    );
  }, [dspSearch]);

  const [addonDraft, setAddonDraft] = useState("");
  const [epgUrlDraft, setEpgUrlDraft] = useState("");
  const [showExternalAccounts, setShowExternalAccounts] = useState(false);
  const [traktBusy, setTraktBusy] = useState(false);
  const [traktSyncing, setTraktSyncing] = useState(false);
  const [traktMsg, setTraktMsg] = useState<string | null>(null);
  const [traktDevice, setTraktDevice] = useState<{
    deviceCode: string;
    userCode: string;
    verificationUrl: string;
    expiresAt: number;
  } | null>(null);

  const [vpnTestBusy, setVpnTestBusy] = useState(false);
  const [vpnTestResult, setVpnTestResult] =
    useState<BhavinVpnTestResult | null>(null);

  const runVpnTest = useCallback(async () => {
    setVpnTestBusy(true);
    try {
      setVpnTestResult(await testBhavinVpnTunnel());
    } catch {
      setVpnTestResult({
        ok: false,
        status: "unreachable",
        message: "Could not run the VPN test.",
      });
    } finally {
      setVpnTestBusy(false);
    }
  }, []);

  const [privadoEmailDraft, setPrivadoEmailDraft] = useState("");
  const [privadoPassDraft, setPrivadoPassDraft] = useState("");
  const [privadoAutoRefresh, setPrivadoAutoRefresh] = useState(true);
  const [privadoBusy, setPrivadoBusy] = useState(false);
  const [privadoMsg, setPrivadoMsg] = useState<string | null>(null);
  const activePrivadoProfile =
    privadoVpnProfiles.find((p) => p.vps === activePrivadoVpnVps) ?? null;

  useEffect(() => {
    const saved = privadoVpnProfiles.find((p) => p.vps === activePrivadoVpnVps);
    setPrivadoEmailDraft(saved?.email ?? "");
    setPrivadoPassDraft(saved?.password ?? "");
    setPrivadoAutoRefresh(saved?.autoRefresh ?? true);
  }, [activePrivadoVpnVps, privadoVpnProfiles]);

  const handleSavePrivadoProfile = useCallback(() => {
    const res = savePrivadoVpnProfile({
      vps: activePrivadoVpnVps,
      email: privadoEmailDraft,
      password: privadoPassDraft,
      autoRefresh: privadoAutoRefresh,
    });
    setPrivadoMsg(res.message);
  }, [
    activePrivadoVpnVps,
    privadoAutoRefresh,
    privadoEmailDraft,
    privadoPassDraft,
    savePrivadoVpnProfile,
  ]);

  const handlePrivadoLogin = useCallback(async () => {
    if (privadoBusy) return;
    const saved = savePrivadoVpnProfile({
      vps: activePrivadoVpnVps,
      email: privadoEmailDraft,
      password: privadoPassDraft,
      autoRefresh: privadoAutoRefresh,
    });
    if (!saved.ok) {
      setPrivadoMsg(saved.message);
      return;
    }
    setPrivadoBusy(true);
    setPrivadoMsg("Logging in to PrivadoVPN on the server...");
    try {
      const res = await refreshBhavinPrivadoVpn(activePrivadoVpnVps, {
        force: true,
      });
      setPrivadoMsg(res.message);
      if (res.ok) {
        setVpnTestBusy(true);
        try {
          setVpnTestResult(await testBhavinVpnTunnel({ autoRefresh: false }));
        } finally {
          setVpnTestBusy(false);
        }
      }
    } finally {
      setPrivadoBusy(false);
    }
  }, [
    activePrivadoVpnVps,
    privadoAutoRefresh,
    privadoBusy,
    privadoEmailDraft,
    privadoPassDraft,
    savePrivadoVpnProfile,
  ]);

  const startTraktConnect = useCallback(async () => {
    setTraktMsg(null);
    setTraktBusy(true);
    try {
      const res = await traktStartDeviceAuth();
      if (!res.ok || !res.code) {
        setTraktMsg(res.error ?? "Could not start Trakt sign-in.");
        return;
      }
      setTraktDevice({
        deviceCode: res.code.device_code,
        userCode: res.code.user_code,
        verificationUrl: res.code.verification_url,
        expiresAt: Date.now() + (res.code.expires_in || 600) * 1000,
      });
      try {
        await Clipboard.setStringAsync(res.code.user_code);
      } catch {
        // Clipboard can fail on restricted devices; the code stays on screen.
      }
      if (/^https:\/\//i.test(res.code.verification_url)) {
        void Linking.openURL(res.code.verification_url).catch(() => {});
      }
      setTraktMsg("Code copied. Enter it on the Trakt page to finish login.");
    } finally {
      setTraktBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!traktDevice) return;
    let cancelled = false;
    let polling = false;
    const id = setInterval(() => {
      if (cancelled || polling) return;
      if (Date.now() > traktDevice.expiresAt) {
        setTraktDevice(null);
        setTraktMsg("Trakt code expired. Start again.");
        return;
      }
      polling = true;
      void traktPollDeviceToken(traktDevice.deviceCode)
        .then(async (res) => {
          if (cancelled) return;
          if (res.status === "ok") {
            setTraktDevice(null);
            setTraktMsg("Connected to Trakt. Loading dashboard...");
            const [username] = await Promise.all([
              traktFetchProfile(),
              traktSyncDashboard(),
            ]);
            if (!cancelled) {
              setTraktMsg(
                username
                  ? `Connected to Trakt as ${username}.`
                  : "Connected to Trakt.",
              );
            }
          } else if (
            res.status === "expired" ||
            res.status === "denied" ||
            res.status === "error"
          ) {
            setTraktDevice(null);
            setTraktMsg(res.message ?? "Trakt sign-in failed.");
          }
        })
        .finally(() => {
          polling = false;
        });
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [traktDevice]);

  const syncTraktNow = useCallback(async () => {
    setTraktSyncing(true);
    setTraktMsg(null);
    try {
      const res = await traktSyncDashboard();
      setTraktMsg(
        res.ok
          ? "Trakt dashboard synced."
          : (res.error ?? "Trakt sync failed."),
      );
    } finally {
      setTraktSyncing(false);
    }
  }, []);

  const preferredLanguages = useBhavinSettings((s) => s.preferredLanguages);
  const setPreferredLanguages = useBhavinSettings(
    (s) => s.setPreferredLanguages,
  );
  const togglePreferredLanguage = useBhavinSettings(
    (s) => s.togglePreferredLanguage,
  );
  const smartTubeSponsorBlock = useBhavinSettings(
    (s) => s.smartTubeSponsorBlock,
  );
  const setSmartTubeSponsorBlock = useBhavinSettings(
    (s) => s.setSmartTubeSponsorBlock,
  );

  const [bootstrapping, setBootstrapping] = useState(false);
  const [bootstrapResult, setBootstrapResult] =
    useState<BhavinBootstrapSummary | null>(null);

  const loadAiPlaylists = useCallback(async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const langs = useBhavinSettings.getState().preferredLanguages;
      const data = await fetchBhavinAiPlaylists(langs);
      if (data) {
        setAnalytics(data.analytics);
        setMixes(data.mixes ?? []);
      } else {
        setAiError("Sign in to ma.bhavin.lat to unlock AI Taste Analytics.");
      }
    } catch {
      setAiError("Could not reach AI playlist engine on ma.bhavin.lat.");
    } finally {
      setAiLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAiPlaylists();
  }, [loadAiPlaylists]);

  useEffect(() => {
    if (!isAdmin && hubTab === "servers") {
      setHubTab("ai");
    }
  }, [isAdmin, hubTab]);

  const handlePlayMix = useCallback((mix: BhavinAiMix, startIndex = 0) => {
    if (!mix.tracks?.length) return;
    const queueTracks = mix.tracks.map(childToTrack);
    playTracks(queueTracks, startIndex, {
      source: { type: "mix", name: mix.title },
    });
  }, []);

  const handleLaunchAiDj = useCallback(
    async (vibe: string) => {
      if (djBusy) return;
      setDjBusy(true);
      setDjIntro("DJ Bhavin is curating your Hi-Res set...");
      try {
        const res = await fetchBhavinAiDj({
          vibe,
          excludeIds: tasteExcludedTrackIds,
          excludeArtists: tasteExcludedArtists,
          langs: useBhavinSettings.getState().preferredLanguages,
        });
        if (res?.mix?.tracks?.length) {
          setDjIntro(res.djIntro);
          setMixes((prev) => [
            res.mix,
            ...prev.filter((m) => m.id !== res.mix.id),
          ]);
          handlePlayMix(res.mix, 0);
        } else {
          setDjIntro("Could not reach DJ Bhavin — check ma.bhavin.lat login.");
        }
      } finally {
        setDjBusy(false);
      }
    },
    [djBusy, tasteExcludedTrackIds, tasteExcludedArtists, handlePlayMix],
  );

  const ctrlMatches = useCallback(
    (keywords: string) => {
      const q = settingsSearch.trim().toLowerCase();
      if (!q) return true;
      return keywords.toLowerCase().includes(q);
    },
    [settingsSearch],
  );

  const handleAdultLockToggle = useCallback(
    (next: boolean) => {
      if (!next && parentalPinEnabled && parentalPinHash) {
        setUnlockPinDraft("");
        setUnlockError(null);
        setUnlockPromptVisible(true);
        return;
      }
      setIptvLockAdult(next);
    },
    [parentalPinEnabled, parentalPinHash, setIptvLockAdult],
  );

  useEffect(() => {
    setStalkerUrlDraft(stalkerPortalUrl);
    setStalkerMacDraft(stalkerMac);
  }, [stalkerPortalUrl, stalkerMac]);

  const activeProfile = bhavinProfiles.find(
    (p) => p.id === activeBhavinProfileId,
  );

  useEffect(() => {
    setRenameDraft(
      activeProfile && activeProfile.id !== "main" ? activeProfile.name : "",
    );
  }, [activeProfile]);

  useEffect(() => {
    if (!simklCode) return;
    let cancelled = false;
    const expiresAt = Date.now() + simklCode.expiresInSec * 1000;
    const timer = setInterval(async () => {
      if (cancelled) return;
      if (Date.now() > expiresAt) {
        setSimklCode(null);
        setSimklMsg("Simkl code expired. Try again.");
        return;
      }
      const res = await simklPollDeviceToken(
        useBhavinSettings.getState().simklClientId,
        simklCode.deviceCode,
      );
      if (cancelled) return;
      if (res.status === "ok" && res.accessToken) {
        setSimklSession(res.accessToken);
        setSimklCode(null);
        setSimklMsg("Connected to Simkl.");
      } else if (res.status === "error") {
        setSimklCode(null);
        setSimklMsg(res.error ?? "Simkl login failed.");
      }
    }, Math.max(5, simklCode.intervalSec) * 1000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [simklCode, setSimklSession]);

  const handleCreatePromptMix = useCallback(
    async (rawPrompt?: string) => {
      const text = (rawPrompt ?? promptInput).trim();
      if (!text || promptLoading) return;
      setPromptLoading(true);
      setPromptStatus(`Building "${text}" in Hi-Res...`);
      try {
        const mix = await generateBhavinAiPromptMix(text, {
          langs: useBhavinSettings.getState().preferredLanguages,
          mode: "playlist",
        });
        if (mix && mix.tracks?.length > 0) {
          setMixes((prev) => [mix, ...prev.filter((m) => m.id !== mix.id)]);
          setPromptStatus(`Playing ${mix.tracks.length} Hi-Res tracks!`);
          setPromptInput("");
          handlePlayMix(mix, 0);
        } else {
          setPromptStatus("No tracks matched — try another mood or artist.");
        }
      } catch {
        setPromptStatus("AI generator failed — please try again.");
      } finally {
        setPromptLoading(false);
      }
    },
    [promptInput, promptLoading, handlePlayMix],
  );

  const handleAutoBootstrap = useCallback(async () => {
    if (bootstrapping) return;
    setBootstrapping(true);
    try {
      const res = await runBhavinAutoBootstrap(true);
      setBootstrapResult(res);
    } finally {
      setBootstrapping(false);
    }
  }, [bootstrapping]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BHAVIN_ALL_SERVICES.filter((svc) => {
      if (filter !== "all") {
        if (filter === "vps1" || filter === "vps2" || filter === "vps3") {
          if (svc.vps !== filter) return false;
        } else if (svc.category !== filter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        svc.name.toLowerCase().includes(q) ||
        svc.subtitle.toLowerCase().includes(q) ||
        svc.url.toLowerCase().includes(q) ||
        BHAVIN_VPS_INFO[svc.vps].label.toLowerCase().includes(q)
      );
    });
  }, [query, filter]);

  const checkAllStatus = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    const next: Record<string, "up" | "down"> = {};
    const list = filtered.slice(0, 30);
    await Promise.all(
      list.map(async (svc) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        try {
          const rsp = await fetch(svc.url, {
            method: "HEAD",
            signal: ctrl.signal,
          });
          next[svc.id] = rsp.status < 500 ? "up" : "down";
        } catch {
          next[svc.id] = "down";
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    setStatusMap((prev) => ({ ...prev, ...next }));
    setChecking(false);
  }, [checking, filtered]);

  const bottomPad = insets.bottom + TAB_BAR_CONTENT_HEIGHT + 96;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#0e1015",
        paddingTop: insets.top,
      }}
    >
      {/* Top Header + 3-Tab Switcher */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 10,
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
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              marginRight: 8,
            }}
          >
            <Sparkles size={22} color="#10b981" />
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>
                Bhavin Hub
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                {isAdmin
                  ? `AI Taste · 3 VPS (${BHAVIN_ALL_SERVICES.length} apps) · 32-bit Hi-Res · Mobile & TV`
                  : "AI Taste · 32-bit Hi-Res · 4K Cinema · Live TV"}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Pressable
              onPress={() => setShowConnectModal(true)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: "#12352c",
                borderWidth: 1,
                borderColor: "#10b981",
              }}
            >
              <Link2 size={14} color="#10b981" />
              <Text
                style={{ color: "#10b981", fontSize: 12, fontWeight: "700" }}
              >
                Connect
              </Text>
            </Pressable>
            {isAdmin && (
              <Pressable
                onPress={() => setShowIrModal(true)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: "#12352c",
                  borderWidth: 1,
                  borderColor: "#10b981",
                }}
              >
                <RadioIcon size={14} color="#10b981" />
                <Text
                  style={{
                    color: "#10b981",
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  Amp IR
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Segmented Super-Hub Tabs */}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: "#161922",
            borderRadius: 12,
            padding: 4,
            gap: 4,
            borderWidth: 1,
            borderColor: "#232836",
          }}
        >
          {[
            { id: "ai" as HubTab, label: "AI For You", Icon: Sparkles },
            ...(isAdmin
              ? [
                  {
                    id: "servers" as HubTab,
                    label: `3 Servers (${BHAVIN_ALL_SERVICES.length})`,
                    Icon: Server,
                  },
                ]
              : []),
            { id: "controls" as HubTab, label: "Controls", Icon: Settings2 },
          ].map(({ id, label, Icon }) => {
            const active = hubTab === id;
            return (
              <Pressable
                key={id}
                onPress={() => setHubTab(id)}
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  paddingVertical: 9,
                  borderRadius: 9,
                  backgroundColor: active ? "#10b981" : "transparent",
                }}
              >
                <Icon size={14} color={active ? "#000" : "#9ca3af"} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: active ? "#000" : "#e5e7eb",
                    fontSize: 12,
                    fontWeight: "800",
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ==================== TAB 1: AI ANALYTICS & PERSONALIZED PLAYLISTS ==================== */}
      {hubTab === "ai" && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: bottomPad,
            gap: 14,
          }}
        >
          {/* Taste DNA Analytics Card */}
          <View
            style={{
              backgroundColor: "#141a24",
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: "#1f3530",
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{
                    color: "#10b981",
                    fontSize: 11,
                    fontWeight: "800",
                    letterSpacing: 0.8,
                    textTransform: "uppercase",
                  }}
                >
                  AI Taste DNA · {analytics?.username ?? authUsername ?? "You"}
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 17, fontWeight: "800" }}
                >
                  {analytics?.personality ??
                    "Analysing your listening profile..."}
                </Text>
              </View>
              <Pressable
                onPress={() => void loadAiPlaylists()}
                disabled={aiLoading}
                style={{
                  padding: 8,
                  borderRadius: 999,
                  backgroundColor: "#1d2433",
                }}
              >
                {aiLoading ? (
                  <ActivityIndicator size="small" color="#10b981" />
                ) : (
                  <RefreshCw size={15} color="#e5e7eb" />
                )}
              </Pressable>
            </View>

            {analytics && (
              <>
                {/* Key Stats Row */}
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {[
                    {
                      label: "Plays",
                      value: String(analytics.totalPlayed),
                    },
                    {
                      label: "Favorites",
                      value: String(analytics.favoritesCount),
                    },
                    {
                      label: "Hi-Res FLAC",
                      value: `${analytics.hiresPercent}%`,
                    },
                  ].map((st) => (
                    <View
                      key={st.label}
                      style={{
                        flex: 1,
                        backgroundColor: "#0e1219",
                        borderRadius: 10,
                        paddingVertical: 10,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#10b981",
                          fontSize: 18,
                          fontWeight: "800",
                        }}
                      >
                        {st.value}
                      </Text>
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 11,
                          fontWeight: "600",
                        }}
                      >
                        {st.label}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Top Artists % Bars */}
                {analytics.topArtists?.length > 0 && (
                  <View style={{ gap: 6 }}>
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11,
                        fontWeight: "700",
                        textTransform: "uppercase",
                      }}
                    >
                      Top Artists Match
                    </Text>
                    {analytics.topArtists.slice(0, 5).map((art) => (
                      <View key={art.name} style={{ gap: 3 }}>
                        <View
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                          }}
                        >
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#f3f4f6",
                              fontSize: 12,
                              fontWeight: "600",
                              flex: 1,
                            }}
                          >
                            {art.name}
                          </Text>
                          <Text
                            style={{
                              color: "#10b981",
                              fontSize: 12,
                              fontWeight: "700",
                            }}
                          >
                            {art.pct}%
                          </Text>
                        </View>
                        <View
                          style={{
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: "#1f2735",
                            overflow: "hidden",
                          }}
                        >
                          <View
                            style={{
                              width: `${Math.min(100, Math.max(8, art.pct))}%`,
                              height: "100%",
                              borderRadius: 3,
                              backgroundColor: "#10b981",
                            }}
                          />
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {/* Top Genres */}
                {analytics.topGenres?.length > 0 && (
                  <View
                    style={{
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 6,
                    }}
                  >
                    {analytics.topGenres.slice(0, 8).map((g) => (
                      <View
                        key={g}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: "#1b2432",
                        }}
                      >
                        <Text
                          style={{
                            color: "#d1d5db",
                            fontSize: 11,
                            fontWeight: "600",
                          }}
                        >
                          {g}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}

            {aiError && (
              <Text style={{ color: "#f87171", fontSize: 12 }}>{aiError}</Text>
            )}
          </View>

          {/* Spotify AI DJ ("DJ Bhavin") Interactive Card */}
          <View
            style={{
              backgroundColor: "#11241e",
              borderRadius: 16,
              padding: 15,
              borderWidth: 1.5,
              borderColor: "#10b981",
              gap: 10,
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
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: "#6ee7b7",
                    fontSize: 10,
                    fontWeight: "900",
                    letterSpacing: 0.7,
                  }}
                >
                  SPOTIFY AI DJ · TIDAL & QOBUZ HI-RES
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}
                >
                  DJ Bhavin — Live Personal Radio
                </Text>
              </View>
              <Pressable
                onPress={() => void handleLaunchAiDj("auto")}
                disabled={djBusy}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 999,
                  backgroundColor: "#10b981",
                }}
              >
                {djBusy ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Play size={13} color="#000" fill="#000" />
                )}
                <Text
                  style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                >
                  Spin DJ
                </Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {[
                { id: "auto", label: "Auto Vibe" },
                { id: "upbeat", label: "Bollywood Party" },
                { id: "bollywood90s", label: "90s Gold" },
                { id: "gujarati", label: "Gujarati Garba" },
                { id: "sufi", label: "Sufi Unplugged" },
                { id: "workout", label: "Workout Bass" },
                { id: "chill", label: "Late Night Chill" },
              ].map((v) => (
                <Pressable
                  key={v.id}
                  onPress={() => void handleLaunchAiDj(v.id)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: "#0c1b16",
                    borderWidth: 1,
                    borderColor: "#1a4d3c",
                  }}
                >
                  <Text
                    style={{
                      color: "#d1fae5",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    {v.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            {djIntro && (
              <Text
                style={{
                  color: "#a7f3d0",
                  fontSize: 12,
                  lineHeight: 17,
                  fontWeight: "600",
                }}
              >
                🎙️ {djIntro}
              </Text>
            )}
            {(tasteExcludedArtists.length > 0 ||
              tasteExcludedTrackIds.length > 0) && (
              <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                Taste Exclusions active: {tasteExcludedArtists.length} artists ·{" "}
                {tasteExcludedTrackIds.length} tracks skipped by DJ
              </Text>
            )}
          </View>

          {/* Custom AI Prompt Playlist Builder */}
          <View
            style={{
              backgroundColor: "#161922",
              borderRadius: 16,
              padding: 14,
              borderWidth: 1,
              borderColor: "#242938",
              gap: 10,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <WandSparkles size={16} color="#10b981" />
              <Text style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}>
                AI Mood & Prompt Playlist Generator
              </Text>
            </View>
            <View
              style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#0e1015",
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              >
                <TextInput
                  value={promptInput}
                  onChangeText={setPromptInput}
                  onSubmitEditing={() => void handleCreatePromptMix()}
                  placeholder="Speak or type: Rainy drive Arijit, Gujarati Garba, 90s..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    color: "#fff",
                    paddingVertical: 9,
                    fontSize: 13,
                  }}
                />
                <Pressable
                  disabled={promptLoading}
                  onPress={async () => {
                    const spoken = await startBhavinVoiceSearch(
                      "Speak your AI playlist mood, artist, or vibe...",
                    );
                    if (spoken) {
                      setPromptInput(spoken);
                      void handleCreatePromptMix(spoken);
                    }
                  }}
                  style={{ paddingHorizontal: 6, paddingVertical: 4 }}
                >
                  <Mic size={17} color="#10b981" />
                </Pressable>
              </View>
              <Pressable
                onPress={() => void handleCreatePromptMix()}
                disabled={promptLoading || !promptInput.trim()}
                style={{
                  backgroundColor: "#10b981",
                  borderRadius: 10,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  justifyContent: "center",
                  alignItems: "center",
                  opacity: promptLoading || !promptInput.trim() ? 0.55 : 1,
                }}
              >
                {promptLoading ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text
                    style={{ color: "#000", fontWeight: "800", fontSize: 12 }}
                  >
                    Play
                  </Text>
                )}
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {QUICK_AI_PROMPTS.map((chip) => (
                <Pressable
                  key={chip}
                  onPress={() => void handleCreatePromptMix(chip)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: "#1f2534",
                  }}
                >
                  <Text
                    style={{
                      color: "#d1d5db",
                      fontSize: 11,
                      fontWeight: "600",
                    }}
                  >
                    {chip}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            {promptStatus && (
              <Text
                style={{ color: "#10b981", fontSize: 11, fontWeight: "600" }}
              >
                {promptStatus}
              </Text>
            )}
          </View>

          {/* Personalized AI Mixes */}
          <Text
            style={{
              color: "#9ca3af",
              fontSize: 12,
              fontWeight: "800",
              textTransform: "uppercase",
              letterSpacing: 0.6,
            }}
          >
            Made For Your Taste ({mixes.length} Hi-Res Mixes)
          </Text>

          {aiLoading && mixes.length === 0 ? (
            <View style={{ paddingVertical: 30, alignItems: "center", gap: 8 }}>
              <ActivityIndicator size="large" color="#10b981" />
              <Text style={{ color: "#9ca3af", fontSize: 13 }}>
                Curating personalized Hi-Res Bollywood & Gujarati mixes...
              </Text>
            </View>
          ) : (
            mixes.map((mix) => {
              const expanded = expandedMixId === mix.id;
              return (
                <FocusCard
                  key={mix.id}
                  onPress={() => setExpandedMixId(expanded ? null : mix.id)}
                  style={{ gap: 10 }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        alignSelf: "stretch",
                        borderRadius: 4,
                        backgroundColor: mix.accent || "#10b981",
                      }}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 15,
                          fontWeight: "800",
                        }}
                      >
                        {mix.title}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={{ color: "#9ca3af", fontSize: 12 }}
                      >
                        {mix.subtitle}
                      </Text>
                      <Text
                        style={{
                          color: "#10b981",
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {mix.tracks.length} Hi-Res tracks · Tap to{" "}
                        {expanded ? "collapse" : "preview"}
                      </Text>
                    </View>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        handlePlayMix(mix, 0);
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 13,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: mix.accent || "#10b981",
                      }}
                    >
                      <Play size={14} color="#000" fill="#000" />
                      <Text
                        style={{
                          color: "#000",
                          fontWeight: "800",
                          fontSize: 12,
                        }}
                      >
                        Play
                      </Text>
                    </Pressable>
                  </View>

                  {expanded && (
                    <View
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: "#232836",
                        paddingTop: 8,
                        gap: 8,
                      }}
                    >
                      {mix.tracks.slice(0, 12).map((tr, idx) => (
                        <Pressable
                          key={`${mix.id}-${tr.id}-${idx}`}
                          onPress={() => handlePlayMix(mix, idx)}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 8,
                            paddingVertical: 3,
                          }}
                        >
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text
                              numberOfLines={1}
                              style={{
                                color: "#f3f4f6",
                                fontSize: 13,
                                fontWeight: "600",
                              }}
                            >
                              {idx + 1}. {tr.title}
                            </Text>
                            <View
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                              }}
                            >
                              <ProviderBadge item={tr} />
                              <Text
                                numberOfLines={1}
                                style={{
                                  color: "#9ca3af",
                                  fontSize: 11,
                                  flex: 1,
                                }}
                              >
                                {tr.artist}
                              </Text>
                            </View>
                          </View>
                          <Play size={14} color="#10b981" />
                        </Pressable>
                      ))}
                    </View>
                  )}
                </FocusCard>
              );
            })
          )}
        </ScrollView>
      )}

      {/* ==================== TAB 2: ALL 3 SERVERS (ADMIN ONLY) ==================== */}
      {isAdmin && hubTab === "servers" && (
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 10 }}>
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
                <Search size={16} color="#9ca3af" />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search apps, movies, AI, Immich, Home Assistant..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    color: "#fff",
                    fontSize: 14,
                    paddingVertical: 9,
                    paddingHorizontal: 8,
                  }}
                />
                <Pressable
                  onPress={async () => {
                    const spoken = await startBhavinVoiceSearch(
                      "Speak server or app name...",
                    );
                    if (spoken) setQuery(spoken);
                  }}
                  style={{ paddingHorizontal: 5, paddingVertical: 4 }}
                >
                  <Mic size={16} color="#10b981" />
                </Pressable>
              </View>
              <Pressable
                onPress={() => void checkAllStatus()}
                disabled={checking}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: "#1a1f2b",
                }}
              >
                {checking ? (
                  <ActivityIndicator size="small" color="#10b981" />
                ) : (
                  <RefreshCw size={14} color="#e5e7eb" />
                )}
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "700" }}
                >
                  Ping
                </Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
            >
              {FILTER_CHIPS.map((chip) => {
                const active = filter === chip.id;
                return (
                  <Pressable
                    key={chip.id}
                    onPress={() => setFilter(chip.id)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? "#10b981" : "#181c26",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#000" : "#d1d5db",
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: bottomPad,
              gap: 10,
            }}
          >
            {filtered.map((svc) => {
              const st = statusMap[svc.id];
              return (
                <FocusCard
                  key={svc.id}
                  onPress={() => setActiveService(svc)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <View
                    style={{
                      width: 6,
                      alignSelf: "stretch",
                      borderRadius: 4,
                      backgroundColor: svc.accent,
                    }}
                  />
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
                          fontSize: 15,
                          fontWeight: "700",
                          flexShrink: 1,
                        }}
                      >
                        {svc.name}
                      </Text>
                      {st && (
                        <View
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 4,
                            backgroundColor:
                              st === "up" ? "#22c55e" : "#f59e0b",
                          }}
                        />
                      )}
                    </View>
                    <Text
                      numberOfLines={2}
                      style={{ color: "#9ca3af", fontSize: 12 }}
                    >
                      {svc.subtitle}
                    </Text>
                    <Text
                      style={{
                        color: "#6b7280",
                        fontSize: 11,
                        fontWeight: "600",
                        marginTop: 2,
                      }}
                    >
                      {BHAVIN_VPS_INFO[svc.vps].label} ·{" "}
                      {BHAVIN_CATEGORY_LABELS[svc.category]}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 6 }}>
                    <ExternalLink size={16} color="#9ca3af" />
                    {svc.nativeRoute && (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          router.push(svc.nativeRoute as Href);
                        }}
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 6,
                          backgroundColor: "#12352c",
                        }}
                      >
                        <Text
                          style={{
                            color: "#10b981",
                            fontSize: 10,
                            fontWeight: "700",
                          }}
                        >
                          Native
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </FocusCard>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* ==================== TAB 3: UNIFIED CONTROL CENTER (INTEGRATIONS + AUDIO/VIDEO) ==================== */}
      {hubTab === "controls" && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: bottomPad,
            gap: 14,
          }}
        >
          {/* Nuvio+IPTV Search Settings Bar */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#161922",
              borderRadius: 12,
              paddingHorizontal: 12,
              borderWidth: 1,
              borderColor: "#252b3b",
            }}
          >
            <Search size={15} color="#10b981" />
            <TextInput
              value={settingsSearch}
              onChangeText={setSettingsSearch}
              placeholder="Search settings: DSP, EQ, Atmos, Mix, VPN, AFR, Nuvio, Backup..."
              placeholderTextColor="#6b7280"
              style={{
                flex: 1,
                color: "#fff",
                fontSize: 13,
                paddingVertical: 9,
                paddingHorizontal: 8,
              }}
            />
            <Pressable
              onPress={async () => {
                const spoken = await startBhavinVoiceSearch(
                  "Speak setting name (EQ, VPN, DVR, Audio, Nuvio)...",
                );
                if (spoken) setSettingsSearch(spoken);
              }}
              style={{ paddingHorizontal: 5, paddingVertical: 4 }}
            >
              <Mic size={16} color="#10b981" />
            </Pressable>
          </View>

          {/* Connected Systems Status Dashboard (Zero Setup Clutter) */}
          {ctrlMatches("status ready sync v5 nuvio iptv roon plexamp") && (
            <View
              style={{
                backgroundColor: "#11241e",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#10b981",
                gap: 11,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <ShieldCheck size={16} color="#10b981" />
                    <Text
                      style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                    >
                      All Systems Ready (v6.5{" "}
                      {IS_PERSONAL_EDITION ? "Personal" : "Friends"})
                    </Text>
                  </View>
                  <Text style={{ color: "#a7f3d0", fontSize: 11 }}>
                    Android TV D-Pad Remote · 100% MediaFlow Proxy · TeleDrive
                    Cloud DVR · 24h EPG · 1,246+ Live Channels · Symfonium DSP.
                  </Text>
                </View>
                <Pressable
                  onPress={() => void handleAutoBootstrap()}
                  disabled={bootstrapping}
                  style={{
                    paddingHorizontal: 13,
                    paddingVertical: 9,
                    borderRadius: 999,
                    backgroundColor: "#10b981",
                  }}
                >
                  {bootstrapping ? (
                    <ActivityIndicator size="small" color="#000" />
                  ) : (
                    <Text
                      style={{ color: "#000", fontWeight: "800", fontSize: 12 }}
                    >
                      Re-Sync
                    </Text>
                  )}
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[
                  "MA 32-bit Hi-Res",
                  "Roon Signal Path",
                  "IPTV 576+ ch",
                  "9× Studio Multi",
                  "Audio-Only TV",
                  "EPG Reminders",
                  "4K RD Cinema",
                  "Auto-Next Ep",
                  "AI Taste DNA",
                  "Hardware DSP",
                  ...(isAdmin && lidarrConnected ? ["Lidarr"] : []),
                  ...(absConnected ? ["Audiobookshelf"] : []),
                  ...(isAdmin && audioMuseConnected ? ["AudioMuse-AI"] : []),
                  ...(isAdmin && soulSyncConnected ? ["SoulSync"] : []),
                ].map((pill) => (
                  <View
                    key={pill}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#0c1b16",
                      borderWidth: 1,
                      borderColor: "#1a4d3c",
                    }}
                  >
                    <Check size={10} color="#10b981" />
                    <Text
                      style={{
                        color: "#6ee7b7",
                        fontSize: 10,
                        fontWeight: "800",
                      }}
                    >
                      {pill}
                    </Text>
                  </View>
                ))}
              </View>

              {bootstrapResult && (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "600" }}
                >
                  Synced:{" "}
                  {bootstrapResult.connected.length > 0
                    ? bootstrapResult.connected.join(", ")
                    : "Core Bhavin services active"}
                </Text>
              )}
            </View>
          )}

          {/* Multi-Language & SmartTube Profile Card */}
          {ctrlMatches(
            "language gujarati hindi kannada bihari bhojpuri english smarttube sponsorblock",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#10b981",
                gap: 10,
              }}
            >
              <View style={{ gap: 2 }}>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "800" }}
                >
                  LANGUAGE PROFILE & SMARTTUBE ENGINE
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Preferred Languages (
                  {preferredLanguages.join(", ").toUpperCase()})
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Customizes Live TV groups, 4K Cinema rows & audio track
                  selection, and AI Music playlists.
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                {[
                  {
                    label: "Bhavin/Yatin/Kaizar (Guj+Hin)",
                    langs: ["gu", "hi", "en"],
                  },
                  {
                    label: "Sharad (Bihari/Bhojpuri+Hin)",
                    langs: ["bho", "hi", "en"],
                  },
                  { label: "Mrugesh (Kannada+Hin)", langs: ["kn", "hi", "en"] },
                  {
                    label: "All Indian + English",
                    langs: ["hi", "gu", "kn", "bho", "en"],
                  },
                ].map((pr) => (
                  <Pressable
                    key={pr.label}
                    onPress={() => setPreferredLanguages(pr.langs)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: "#1a2436",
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
                      {pr.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {BHAVIN_LANGUAGE_OPTIONS.map((opt) => {
                  const act = preferredLanguages.includes(opt.code);
                  return (
                    <Pressable
                      key={opt.code}
                      onPress={() => togglePreferredLanguage(opt.code)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: act ? "#10b981" : "#1d2230",
                      }}
                    >
                      <Text
                        style={{
                          color: act ? "#000" : "#e5e7eb",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        {act ? "✓ " : ""}
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                onPress={() => setSmartTubeSponsorBlock(!smartTubeSponsorBlock)}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingTop: 4,
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "700" }}
                >
                  SmartTube SponsorBlock Auto-Skip (Highlights & Trailers)
                </Text>
                <Text
                  style={{
                    color: smartTubeSponsorBlock ? "#10b981" : "#9ca3af",
                    fontSize: 11.5,
                    fontWeight: "900",
                  }}
                >
                  {smartTubeSponsorBlock ? "ON" : "OFF"}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Nuvio Official Cloud Sync (Android + TV + iPhone/iPad + PC + MacBook) */}
          {ctrlMatches("nuvio cloud sync account profile login") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: nuvioAccessToken ? "#10b981" : "#242938",
                gap: 11,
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
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    NUVIO CLOUD SYNC · ALL 5 PLATFORMS IN SYNC
                  </Text>
                  <Text
                    style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                  >
                    {nuvioAccessToken
                      ? `Synced · ${nuvioEmail || "Nuvio Account"}`
                      : "Sign In with Nuvio Account"}
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    Syncs Watch Progress, Watchlist, IPTV Folders, 9× Multiview
                    & DSP across Android, TV, iOS, Windows & Mac.
                  </Text>
                </View>
              </View>

              {nuvioAccessToken ? (
                <View style={{ gap: 9 }}>
                  {nuvioProfiles.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {nuvioProfiles.map((p) => {
                        const active = nuvioRemoteProfileId === p.profileIndex;
                        return (
                          <Pressable
                            key={p.profileIndex}
                            onPress={() =>
                              setNuvioRemoteProfileId(p.profileIndex)
                            }
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 999,
                              backgroundColor: active ? "#10b981" : "#0e1015",
                              borderWidth: 1,
                              borderColor: active ? "#10b981" : "#262c3c",
                            }}
                          >
                            <Text
                              style={{
                                color: active ? "#000" : "#e5e7eb",
                                fontSize: 11,
                                fontWeight: "800",
                              }}
                            >
                              {p.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  )}
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={async () => {
                        setNuvioBusy(true);
                        setNuvioMsg("Syncing with Nuvio Cloud...");
                        const res = await nuvioCloudSyncNow();
                        setNuvioMsg(res.message);
                        setNuvioBusy(false);
                      }}
                      disabled={nuvioBusy}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#10b981",
                        alignItems: "center",
                      }}
                    >
                      {nuvioBusy ? (
                        <ActivityIndicator size="small" color="#000" />
                      ) : (
                        <Text
                          style={{
                            color: "#000",
                            fontSize: 12,
                            fontWeight: "800",
                          }}
                        >
                          Sync Now
                        </Text>
                      )}
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        clearNuvioAuth();
                        setNuvioMsg("Signed out of Nuvio Cloud.");
                      }}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#1f2534",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#f87171",
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Sign Out
                      </Text>
                    </Pressable>
                  </View>
                  {nuvioLastSyncAt > 0 && (
                    <Text style={{ color: "#6ee7b7", fontSize: 10.5 }}>
                      Last synced:{" "}
                      {new Date(nuvioLastSyncAt).toLocaleTimeString()}
                    </Text>
                  )}
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <TextInput
                    value={nuvioEmailInput}
                    onChangeText={setNuvioEmailInput}
                    placeholder="Nuvio account email"
                    placeholderTextColor="#6b7280"
                    autoCapitalize="none"
                    keyboardType="email-address"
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
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput
                      value={nuvioPassInput}
                      onChangeText={setNuvioPassInput}
                      placeholder="Nuvio password"
                      placeholderTextColor="#6b7280"
                      secureTextEntry
                      style={{
                        flex: 1,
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
                    <Pressable
                      onPress={async () => {
                        setNuvioBusy(true);
                        setNuvioMsg("Connecting to api.nuvio.tv...");
                        const res = await nuvioCloudSignIn(
                          nuvioEmailInput,
                          nuvioPassInput,
                        );
                        setNuvioMsg(res.message);
                        if (res.ok) setNuvioPassInput("");
                        setNuvioBusy(false);
                      }}
                      disabled={nuvioBusy}
                      style={{
                        paddingHorizontal: 14,
                        borderRadius: 10,
                        backgroundColor: "#10b981",
                        justifyContent: "center",
                        alignItems: "center",
                      }}
                    >
                      {nuvioBusy ? (
                        <ActivityIndicator size="small" color="#000" />
                      ) : (
                        <Text
                          style={{
                            color: "#000",
                            fontSize: 12,
                            fontWeight: "900",
                          }}
                        >
                          Sync
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              )}
              {nuvioMsg && (
                <Text
                  style={{ color: "#10b981", fontSize: 11, fontWeight: "600" }}
                >
                  {nuvioMsg}
                </Text>
              )}
            </View>
          )}

          {/* Symfonium Premium Native Hardware DSP & 10-Band AutoEQ Console */}
          {ctrlMatches(
            "symfonium dsp eq equalizer autoeq bass spatial preamp dac",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: dspEnabled ? "#10b981" : "#242938",
                gap: 13,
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
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    SYMFONIUM AUDIOPHILE HARDWARE DSP
                  </Text>
                  <Text
                    style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                  >
                    10-Band EQ · AutoEQ · Bass · 3D Spatial
                  </Text>
                </View>
                <Pressable
                  onPress={() => applyDspPreset("flat")}
                  style={{
                    padding: 7,
                    borderRadius: 999,
                    backgroundColor: "#1e2433",
                  }}
                >
                  <RotateCcw size={14} color="#9ca3af" />
                </Pressable>
                <Switch
                  value={dspEnabled}
                  onValueChange={setDspEnabled}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={dspEnabled ? "#ecfdf5" : "#9ca3af"}
                />
              </View>

              {/* Symfonium Per-Output Device Detector & Auto-Switch Memory */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: "#0e1015",
                  borderRadius: 10,
                  paddingHorizontal: 11,
                  paddingVertical: 8,
                  borderWidth: 1,
                  borderColor: "#222836",
                  gap: 8,
                }}
              >
                <Pressable
                  onPress={() => setActiveAudioOut(syncDspForCurrentOutput())}
                  style={{ flex: 1 }}
                >
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    OUTPUT: {activeAudioOut.name.toUpperCase()} (TAP DETECT)
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10 }}>
                    Remembers separate AutoEQ per USB DAC / BT / Wired / Speaker
                  </Text>
                </Pressable>
                <Switch
                  value={dspAutoSwitchByOutput}
                  onValueChange={setDspAutoSwitchByOutput}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={dspAutoSwitchByOutput ? "#ecfdf5" : "#9ca3af"}
                />
              </View>

              {/* Searchable 36+ AutoEQ Headphone / IEM / Speaker Profiles */}
              <TextInput
                value={dspSearch}
                onChangeText={setDspSearch}
                placeholder="Search 36 AutoEQ profiles (Sony XM5, AirPods, Bose, HD600, Sundara...)"
                placeholderTextColor="#6b7280"
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 11,
                  paddingVertical: 7,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 7 }}
              >
                {filteredDspPresets.map((preset) => {
                  const active = dspPresetId === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => applyDspPreset(preset.id)}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderRadius: 10,
                        backgroundColor: active ? "#10b981" : "#0e1015",
                        borderWidth: 1,
                        borderColor: active ? "#10b981" : "#262c3c",
                        gap: 1,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#000" : "#fff",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        {preset.name}
                      </Text>
                      <Text
                        style={{
                          color: active ? "#064e3b" : "#6b7280",
                          fontSize: 9,
                          fontWeight: "700",
                        }}
                      >
                        {preset.tag}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Compact Interactive 10-Band Graphic Equalizer */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
              >
                {BHAVIN_EQ_LABELS.map((freq, idx) => {
                  const val = dspBands[idx] ?? 0;
                  const fillPct = Math.round(((val + 12) / 24) * 100);
                  return (
                    <View
                      key={freq}
                      style={{
                        width: 44,
                        backgroundColor: "#0e1015",
                        borderRadius: 10,
                        paddingVertical: 6,
                        alignItems: "center",
                        gap: 5,
                        borderWidth: 1,
                        borderColor: "#222836",
                      }}
                    >
                      <Pressable
                        onPress={() => setDspBand(idx, val + 1)}
                        style={{
                          width: 28,
                          height: 24,
                          borderRadius: 6,
                          backgroundColor: "#1b2130",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Plus size={12} color="#e5e7eb" />
                      </Pressable>
                      <View
                        style={{
                          width: 8,
                          height: 56,
                          borderRadius: 4,
                          backgroundColor: "#1f2735",
                          justifyContent: "flex-end",
                          overflow: "hidden",
                        }}
                      >
                        <View
                          style={{
                            width: "100%",
                            height: `${Math.max(6, Math.min(100, fillPct))}%`,
                            backgroundColor: dspEnabled ? "#10b981" : "#4b5563",
                            borderRadius: 4,
                          }}
                        />
                      </View>
                      <Text
                        style={{
                          color: val === 0 ? "#9ca3af" : "#10b981",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        {val > 0 ? `+${val}` : String(val)}
                      </Text>
                      <Pressable
                        onPress={() => setDspBand(idx, val - 1)}
                        style={{
                          width: 28,
                          height: 24,
                          borderRadius: 6,
                          backgroundColor: "#1b2130",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Minus size={12} color="#e5e7eb" />
                      </Pressable>
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 9,
                          fontWeight: "700",
                        }}
                      >
                        {freq}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>

              {/* Bass Boost, 3D Spatializer & Loudness Preamp */}
              <View style={{ gap: 9 }}>
                <View style={{ gap: 5 }}>
                  <Text
                    style={{
                      color: "#d1d5db",
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    Hardware Bass Boost ({dspBassBoost}%)
                  </Text>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {BASS_BOOST_OPTIONS.map((pct) => {
                      const active = dspBassBoost === pct;
                      return (
                        <Pressable
                          key={pct}
                          onPress={() => setDspBassBoost(pct)}
                          style={{
                            flex: 1,
                            paddingVertical: 7,
                            borderRadius: 9,
                            alignItems: "center",
                            backgroundColor: active ? "#10b981" : "#0e1015",
                            borderWidth: 1,
                            borderColor: active ? "#10b981" : "#262c3c",
                          }}
                        >
                          <Text
                            style={{
                              color: active ? "#000" : "#e5e7eb",
                              fontSize: 11,
                              fontWeight: "800",
                            }}
                          >
                            {pct}%
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text
                      style={{
                        color: "#d1d5db",
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      3D Spatial ({dspVirtualizer}%)
                    </Text>
                    <View style={{ flexDirection: "row", gap: 4 }}>
                      {VIRTUALIZER_OPTIONS.map((pct) => {
                        const active = dspVirtualizer === pct;
                        return (
                          <Pressable
                            key={pct}
                            onPress={() => setDspVirtualizer(pct)}
                            style={{
                              flex: 1,
                              paddingVertical: 7,
                              borderRadius: 8,
                              alignItems: "center",
                              backgroundColor: active ? "#10b981" : "#0e1015",
                              borderWidth: 1,
                              borderColor: active ? "#10b981" : "#262c3c",
                            }}
                          >
                            <Text
                              style={{
                                color: active ? "#000" : "#e5e7eb",
                                fontSize: 10,
                                fontWeight: "800",
                              }}
                            >
                              {pct}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ flex: 1, gap: 5 }}>
                    <Text
                      style={{
                        color: "#d1d5db",
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      Preamp (+{dspPreampDb} dB)
                    </Text>
                    <View style={{ flexDirection: "row", gap: 4 }}>
                      {PREAMP_DB_OPTIONS.map((db) => {
                        const active = Math.round(dspPreampDb) === db;
                        return (
                          <Pressable
                            key={db}
                            onPress={() => setDspPreampDb(db)}
                            style={{
                              flex: 1,
                              paddingVertical: 7,
                              borderRadius: 8,
                              alignItems: "center",
                              backgroundColor: active ? "#10b981" : "#0e1015",
                              borderWidth: 1,
                              borderColor: active ? "#10b981" : "#262c3c",
                            }}
                          >
                            <Text
                              style={{
                                color: active ? "#000" : "#e5e7eb",
                                fontSize: 10,
                                fontWeight: "800",
                              }}
                            >
                              +{db}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* Hi-Res 32-bit/192kHz Audio Engine */}
          {ctrlMatches(
            "hires audio 32 bit 192 flac pcm sweet fade mix atmos sony 360 loudness cache spotify tidal qobuz amazon",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#242938",
                gap: 12,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <AudioLines size={18} color="#10b981" />
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Audiophile Hi-Res Engine (32-bit / 192 kHz)
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {(
                  [
                    {
                      id: "pcm_32_192",
                      title: "32-bit / 192 kHz",
                      sub: "Float PCM · large stream, can lag",
                    },
                    {
                      id: "hires_flac",
                      title: "24-bit / 192 kHz",
                      sub: "Native Lossless FLAC",
                    },
                  ] as const
                ).map((opt) => {
                  const active = audioOutputMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setAudioOutputMode(opt.id)}
                      style={{
                        flex: 1,
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor: active ? "#12352c" : "#0e1015",
                        borderWidth: 1.5,
                        borderColor: active ? "#10b981" : "#262c3c",
                        gap: 2,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#10b981" : "#fff",
                          fontSize: 13,
                          fontWeight: "800",
                        }}
                      >
                        {opt.title}
                      </Text>
                      <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                        {opt.sub}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Plexamp Sweet Fades */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                >
                  Plexamp Sweet Fades (
                  {sweetFadeSec === 0 ? "Off" : `${sweetFadeSec}s Crossfade`})
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {[0, 3, 5, 8].map((sec) => {
                    const active = sweetFadeSec === sec;
                    return (
                      <Pressable
                        key={sec}
                        onPress={() => setSweetFadeSec(sec)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 9,
                          alignItems: "center",
                          backgroundColor: active ? "#10b981" : "#0e1015",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#262c3c",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#e5e7eb",
                            fontSize: 11.5,
                            fontWeight: "800",
                          }}
                        >
                          {sec === 0 ? "Off" : `${sec}s`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Symfonium Smart Rolling Offline Cache Cap */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                >
                  Symfonium Rolling Offline Cache (
                  {offlineCacheCapGb === 0
                    ? "Unlimited"
                    : `${offlineCacheCapGb} GB Cap`}
                  )
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {[2, 5, 10, 0].map((gb) => {
                    const active = offlineCacheCapGb === gb;
                    return (
                      <Pressable
                        key={gb}
                        onPress={() => setOfflineCacheCapGb(gb)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 9,
                          alignItems: "center",
                          backgroundColor: active ? "#10b981" : "#0e1015",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#262c3c",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#e5e7eb",
                            fontSize: 11.5,
                            fontWeight: "800",
                          }}
                        >
                          {gb === 0 ? "∞ Unlim" : `${gb} GB`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Spotify Playlist Mix Mode */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                >
                  Spotify Playlist Mix Transitions (
                  {playlistMixMode.toUpperCase()})
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {(["off", "auto", "smooth", "club"] as const).map((m) => {
                    const active = playlistMixMode === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => setPlaylistMixMode(m)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 9,
                          alignItems: "center",
                          backgroundColor: active ? "#10b981" : "#0e1015",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#262c3c",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#e5e7eb",
                            fontSize: 11,
                            fontWeight: "800",
                            textTransform: "capitalize",
                          }}
                        >
                          {m}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Tidal & Amazon Spatial Audio (Dolby Atmos / Sony 360) */}
              <View style={{ gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                >
                  Tidal / Amazon Immersive Spatial Audio
                </Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {(
                    [
                      { id: "off", label: "Stereo Pure" },
                      { id: "dolby_atmos", label: "Dolby Atmos" },
                      { id: "sony_360", label: "Sony 360" },
                    ] as const
                  ).map((sp) => {
                    const active = spatialAudioMode === sp.id;
                    return (
                      <Pressable
                        key={sp.id}
                        onPress={() => setSpatialAudioMode(sp.id)}
                        style={{
                          flex: 1,
                          paddingVertical: 7,
                          borderRadius: 9,
                          alignItems: "center",
                          backgroundColor: active ? "#10b981" : "#0e1015",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#262c3c",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#e5e7eb",
                            fontSize: 11,
                            fontWeight: "800",
                          }}
                        >
                          {sp.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Tidal / Spotify / Amazon Loudness Normalization */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Loudness Normalization (ReplayGain)
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    Keeps volume consistent across Spotify, Tidal, Qobuz & FLAC
                  </Text>
                </View>
                <Switch
                  value={loudnessNormalization}
                  onValueChange={setLoudnessNormalization}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={loudnessNormalization ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
            </View>
          )}

          {/* Video Quality, Stretch-Ignore-Notch & 100% Acoustic Sync */}
          <View
            style={{
              backgroundColor: "#161922",
              borderRadius: 16,
              padding: 15,
              borderWidth: 1,
              borderColor: "#242938",
              gap: 14,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Tv size={18} color="#10b981" />
              <Text style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}>
                Video & 100% Acoustic Sync Defaults
              </Text>
            </View>

            {[
              {
                label: "Default Max Video Quality (4K / 1080p)",
                desc: "Always request highest YouTube resolution on launch",
                value: videoMaxQuality,
                onChange: setVideoMaxQuality,
              },
              {
                label: "Stretch Video & Ignore Camera Hole/Notch",
                desc: "Edge-to-edge full display fill by default (double-tap toggles)",
                value: videoStretchDefault,
                onChange: setVideoStretchDefault,
              },
              {
                label: "100% Acoustic Waveform Sync (±20ms FFT)",
                desc: "Matches MA FLAC audio to YouTube video waveform automatically",
                value: videoAutoAcousticSync,
                onChange: setVideoAutoAcousticSync,
              },
            ].map((row) => (
              <View
                key={row.label}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                  >
                    {row.label}
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    {row.desc}
                  </Text>
                </View>
                <Switch
                  value={row.value}
                  onValueChange={row.onChange}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={row.value ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
            ))}

            {/* Bluetooth / DAC Latency Compensation */}
            <View style={{ gap: 6 }}>
              <Text style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>
                Bluetooth / DAC Output Latency Lead ({btSyncLeadMs} ms)
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                Use 0 ms for wired/USB DAC, 180 ms for Bluetooth headphones.
              </Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 2 }}>
                {BT_LEAD_OPTIONS.map((ms) => {
                  const active = btSyncLeadMs === ms;
                  return (
                    <Pressable
                      key={ms}
                      onPress={() => setBtSyncLeadMs(ms)}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        alignItems: "center",
                        backgroundColor: active ? "#10b981" : "#0e1015",
                        borderWidth: 1,
                        borderColor: active ? "#10b981" : "#262c3c",
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#000" : "#e5e7eb",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        {ms}ms
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Pre-Wired Nuvio + IPTV Settings */}
          <View
            style={{
              backgroundColor: "#161922",
              borderRadius: 16,
              padding: 15,
              borderWidth: 1,
              borderColor: "#242938",
              gap: 13,
            }}
          >
            <View style={{ gap: 2 }}>
              <Text
                style={{ color: "#10b981", fontSize: 11, fontWeight: "800" }}
              >
                TIVIMATE PREMIUM + NUVIO · PRE-IMPORTED FROM YOUR BACKUP
              </Text>
              <Text style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}>
                6× Multiview · Live IPTV · 4K Cinema Engine
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                Wired to your AIOStreams (RD 4K), AIOMetadata, HDHub4u, 3 live
                IPTV playlists (play.m3u + backups.m3u + ace.bhavin.lat) + EPG.
              </Text>
            </View>

            {[
              {
                label: "TiviMate Auto Frame Rate (AFR · 24/50/60Hz)",
                desc: "Matches screen refresh rate to live sports & cinema fps (zero judder)",
                value: afrEnabled,
                onChange: setAfrEnabled,
              },
              {
                label: "Nuvio IntroDB Auto-Skip Intro",
                desc: "Automatically jumps past TV show openings via api.introdb.app",
                value: autoSkipIntro,
                onChange: setAutoSkipIntro,
              },
              {
                label: "Nuvio IntroDB Auto-Skip Recap",
                desc: "Automatically skips 'Previously on...' recaps on series episodes",
                value: autoSkipRecap,
                onChange: setAutoSkipRecap,
              },
              {
                label: "Instant 401 / Error Auto-Backup & Next Channel",
                desc: "Switches backups on HTTP 401/error and advances channel if dead",
                value: iptvAutoBackup,
                onChange: setIptvAutoBackup,
              },
              {
                label: "TiviMate 2-Min Live Timeshift & Rewind",
                desc: "Pause, rewind -10s/+10s and jump back to ● LIVE on IPTV",
                value: iptvTimeshiftEnabled,
                onChange: setIptvTimeshiftEnabled,
              },
              {
                label: "Merge ace.bhavin.lat/play.m3u (3rd Playlist)",
                desc: "Auto-imports your AceFootball & live sports channels from backup",
                value: iptvMergeAcePlaylist,
                onChange: setIptvMergeAcePlaylist,
              },
              {
                label: "Ultra-Low-Latency Live Buffer",
                desc: "350ms playback start for instant channel zapping & 6× Multiview",
                value: iptvLowLatency,
                onChange: setIptvLowLatency,
              },
              {
                label: "Live EPG Programme Guide & Progress",
                desc: "Now & Next TV schedule from Live XMLTV",
                value: iptvShowEpg,
                onChange: setIptvShowEpg,
              },
              {
                label: "Adult Content Lock",
                desc: "Hides adult/18+ IPTV groups automatically. With PIN lock ON, a PIN is needed to turn this off.",
                value: iptvLockAdult,
                onChange: handleAdultLockToggle,
              },
              {
                label: "Clean Channel Names (strip quality tags)",
                desc: 'Shows "Star Plus" instead of "123 | Star Plus HD [Backup]" in Live TV',
                value: iptvCleanChannelNames,
                onChange: setIptvCleanChannelNames,
              },
              {
                label: "Show Resolution & FPS Badge in Player",
                desc: "Display live 2160p / 1080p · 50/60fps readout",
                value: iptvShowFrameRate,
                onChange: setIptvShowFrameRate,
              },
              {
                label: "TiviMate Catch-up TV (replay past shows)",
                desc: "Tap ▶ Catch-up on finished EPG programmes (Xtream timeshift or catch-up template)",
                value: iptvCatchupEnabled,
                onChange: setIptvCatchupEnabled,
              },
              {
                label: "Ad-free DVR Recording (0 min padding)",
                desc: "Records only the exact EPG show window, so ads before and after the show are not recorded",
                value: iptvRecordAdFree,
                onChange: setIptvRecordAdFree,
              },
            ].map((row) => (
              <View
                key={row.label}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                  >
                    {row.label}
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    {row.desc}
                  </Text>
                </View>
                <Switch
                  value={row.value}
                  onValueChange={row.onChange}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={row.value ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
            ))}

            {/* Hidden Channels Restore Bar (Pre-imported from Nuvio Backup) */}
            {iptvHiddenChannelNames.length > 0 && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: "#0e1015",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              >
                <Text style={{ color: "#9ca3af", fontSize: 11, flex: 1 }}>
                  {iptvHiddenChannelNames.length} hidden channels (synced from
                  Nuvio backup)
                </Text>
                <Pressable
                  onPress={resetHiddenIptvChannels}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                    backgroundColor: "#1f2735",
                  }}
                >
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    Restore All
                  </Text>
                </Pressable>
              </View>
            )}

            {/* TiviMate EPG Time-Shift Offset (-12h .. +12h) */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor: "#0e1015",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderWidth: 1,
                borderColor: "#252b3b",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                >
                  EPG Time-Shift Offset (
                  {iptvEpgOffsetHours >= 0
                    ? `+${iptvEpgOffsetHours}`
                    : iptvEpgOffsetHours}
                  h)
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                  Adjust guide clock for UK / India / custom timezones
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Pressable
                  onPress={() => setIptvEpgOffsetHours(iptvEpgOffsetHours - 1)}
                  style={{
                    width: 30,
                    height: 28,
                    borderRadius: 7,
                    backgroundColor: "#1f2735",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Minus size={13} color="#fff" />
                </Pressable>
                <Pressable
                  onPress={() => setIptvEpgOffsetHours(0)}
                  style={{
                    paddingHorizontal: 8,
                    height: 28,
                    borderRadius: 7,
                    backgroundColor: "#1f2735",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    0h
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setIptvEpgOffsetHours(iptvEpgOffsetHours + 1)}
                  style={{
                    width: 30,
                    height: 28,
                    borderRadius: 7,
                    backgroundColor: "#1f2735",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Plus size={13} color="#fff" />
                </Pressable>
              </View>
            </View>

            {/* TiviMate Custom IPTV User-Agent */}
            <View style={{ gap: 5 }}>
              <Text
                style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
              >
                Custom IPTV User-Agent (Optional)
              </Text>
              <TextInput
                value={iptvCustomUserAgent}
                onChangeText={setIptvCustomUserAgent}
                placeholder="Default: IPTVSmartersPro / TiviMate"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
            </View>

            {/* TiviMate Xtream Codes Playlist Merger */}
            <View style={{ gap: 6 }}>
              <Text
                style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
              >
                Optional Xtream Codes Playlist (Host · User · Pass)
              </Text>
              <TextInput
                value={xtreamHost}
                onChangeText={(v) => setXtreamConfig(v, xtreamUser, xtreamPass)}
                placeholder="http://portal.example.com:8080"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={xtreamUser}
                  onChangeText={(v) =>
                    setXtreamConfig(xtreamHost, v, xtreamPass)
                  }
                  placeholder="Username"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <TextInput
                  value={xtreamPass}
                  onChangeText={(v) =>
                    setXtreamConfig(xtreamHost, xtreamUser, v)
                  }
                  placeholder="Password"
                  placeholderTextColor="#6b7280"
                  secureTextEntry
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
              </View>
            </View>

            {/* Optional Extra M3U Playlist URL */}
            <View style={{ gap: 5 }}>
              <Text
                style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
              >
                Optional Extra M3U Playlist URL
              </Text>
              <TextInput
                value={iptvCustomM3uUrl}
                onChangeText={setIptvCustomM3uUrl}
                placeholder="https://... (leave blank to use built-in auto-updated IPTV)"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
            </View>

            {/* Custom XMLTV EPG URLs + Catch-up TV settings */}
            <View style={{ gap: 6 }}>
              <Text
                style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
              >
                Custom XMLTV EPG URLs (Guide data)
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                Add XMLTV links (.xml). Matched channels use this guide for Now
                &amp; Next, the EPG grid and Catch-up.
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={epgUrlDraft}
                  onChangeText={setEpgUrlDraft}
                  placeholder="https://.../epg.xml"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <Pressable
                  onPress={() => {
                    if (epgUrlDraft.trim()) {
                      addIptvEpgUrl(epgUrlDraft.trim());
                      setEpgUrlDraft("");
                    }
                  }}
                  style={{
                    backgroundColor: "#10b981",
                    borderRadius: 10,
                    paddingHorizontal: 14,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "800" }}
                  >
                    Add
                  </Text>
                </Pressable>
              </View>
              {iptvEpgUrls.map((u) => (
                <View
                  key={u}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "#0e1015",
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ color: "#9ca3af", fontSize: 11, flex: 1 }}
                  >
                    {u}
                  </Text>
                  <Pressable onPress={() => removeIptvEpgUrl(u)}>
                    <Text
                      style={{
                        color: "#f87171",
                        fontSize: 11,
                        fontWeight: "700",
                        marginLeft: 8,
                      }}
                    >
                      Remove
                    </Text>
                  </Pressable>
                </View>
              ))}
              <Text
                style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
              >
                Catch-up URL Template (Optional)
              </Text>
              <TextInput
                value={iptvCatchupTemplate}
                onChangeText={setIptvCatchupTemplate}
                placeholder="http://host/timeshift/{user}/{pass}/{duration}/{start}/{streamId}.ts"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
              <Text style={{ color: "#6b7280", fontSize: 10 }}>
                {
                  "{start} / {end} = epoch seconds, {startUtc} = Xtream time, {duration} = minutes, {streamId}, {user}, {pass}, {host}. Leave blank to use Xtream timeshift automatically."
                }
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: "#0e1015",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Catch-up days ({iptvCatchupDays})
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    How far back past programmes can be replayed
                  </Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Pressable
                    onPress={() => setIptvCatchupDays(iptvCatchupDays - 1)}
                    style={{
                      width: 30,
                      height: 28,
                      borderRadius: 7,
                      backgroundColor: "#1f2735",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Minus size={13} color="#fff" />
                  </Pressable>
                  <Pressable
                    onPress={() => setIptvCatchupDays(iptvCatchupDays + 1)}
                    style={{
                      width: 30,
                      height: 28,
                      borderRadius: 7,
                      backgroundColor: "#1f2735",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Plus size={13} color="#fff" />
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Optional Extra Stremio Addon URL */}
            <View style={{ gap: 6 }}>
              <Text
                style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
              >
                Optional Extra Stremio / Nuvio Addon Manifest
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={addonDraft}
                  onChangeText={setAddonDraft}
                  placeholder="https://.../manifest.json"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <Pressable
                  onPress={() => {
                    if (addonDraft.trim()) {
                      addCinemaExtraAddon(addonDraft.trim());
                      setAddonDraft("");
                    }
                  }}
                  style={{
                    backgroundColor: "#10b981",
                    borderRadius: 10,
                    paddingHorizontal: 14,
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "800" }}
                  >
                    Add
                  </Text>
                </Pressable>
              </View>
              {cinemaExtraAddons.map((u) => (
                <View
                  key={u}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "#0e1015",
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ color: "#9ca3af", fontSize: 11, flex: 1 }}
                  >
                    {u}
                  </Text>
                  <Pressable onPress={() => removeCinemaExtraAddon(u)}>
                    <Text
                      style={{
                        color: "#f87171",
                        fontSize: 11,
                        fontWeight: "700",
                        marginLeft: 8,
                      }}
                    >
                      Remove
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>

          {/* Full Wavio Settings Card + Clean Collapsible Optional External Accounts */}
          <View style={{ gap: 10 }}>
            <FocusCard
              onPress={() =>
                router.push("/(app)/(tabs)/(home)/settings" as Href)
              }
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                borderColor: "#1f3d33",
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}
                >
                  All Wavio & Player Settings
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Offline auto-downloads, Android Auto, Karaoke lyrics,
                  ReplayGain, backups & casting
                </Text>
              </View>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: "#12352c",
                  }}
                >
                  <Check size={11} color="#10b981" />
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    Ready
                  </Text>
                </View>
                <ChevronRight size={16} color="#9ca3af" />
              </View>
            </FocusCard>

            {/* Collapsible Optional External Accounts (keeps screen clutter-free!) */}
            <Pressable
              onPress={() => setShowExternalAccounts((v) => !v)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderRadius: 14,
                backgroundColor: "#141820",
                borderWidth: 1,
                borderColor: "#232836",
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  style={{ color: "#d1d5db", fontSize: 13, fontWeight: "700" }}
                >
                  Optional External Accounts
                </Text>
                <Text style={{ color: "#6b7280", fontSize: 11 }}>
                  {isAdmin
                    ? "Lidarr · Audiobookshelf · AudioMuse-AI · SoulSync · Last.fm · ListenBrainz"
                    : "Audiobookshelf · Last.fm · ListenBrainz"}
                </Text>
              </View>
              {showExternalAccounts ? (
                <ChevronUp size={16} color="#9ca3af" />
              ) : (
                <ChevronDown size={16} color="#9ca3af" />
              )}
            </Pressable>

            {showExternalAccounts &&
              [
                ...(isAdmin
                  ? [
                      {
                        name: "Lidarr (FLAC Auto-Downloader)",
                        sub: "lidarr.bhavin.lat · Auto-wired",
                        connected: lidarrConnected,
                        route: "/(app)/(tabs)/(home)/downloaders/lidarr",
                      },
                    ]
                  : []),
                {
                  name: "Audiobookshelf (Gita & Audiobooks)",
                  sub: "audiobookshelf.bhavin.lat · Auto-login with MA",
                  connected: absConnected,
                  route: "/(app)/(tabs)/(home)/integrations/audiobookshelf",
                },
                ...(isAdmin
                  ? [
                      {
                        name: "AudioMuse-AI (Sonic & Mood AI)",
                        sub: "audiomuse.bhavin.lat · Optional API key",
                        connected: audioMuseConnected,
                        route: "/(app)/(tabs)/(home)/integrations/audiomuse",
                      },
                      {
                        name: "SoulSync (Music Discovery & Sync)",
                        sub: "soulsync.bhavin.lat · Optional login",
                        connected: soulSyncConnected,
                        route: "/(app)/(tabs)/(home)/downloaders/soulsync",
                      },
                    ]
                  : []),
                {
                  name: "Last.fm Scrobbling",
                  sub: "Optional scrobble account",
                  connected: false,
                  route: "/(app)/(tabs)/(home)/integrations/lastfm",
                },
                {
                  name: "ListenBrainz Stats",
                  sub: "Optional open-source stats",
                  connected: false,
                  route: "/(app)/(tabs)/(home)/integrations/listenbrainz",
                },
              ].map((item) => (
                <FocusCard
                  key={item.name}
                  onPress={() => router.push(item.route as Href)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text
                      style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                    >
                      {item.name}
                    </Text>
                    <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                      {item.sub}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    {item.connected ? (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: "#12352c",
                        }}
                      >
                        <Check size={11} color="#10b981" />
                        <Text
                          style={{
                            color: "#10b981",
                            fontSize: 10,
                            fontWeight: "800",
                          }}
                        >
                          Ready
                        </Text>
                      </View>
                    ) : (
                      <Text
                        style={{
                          color: "#6b7280",
                          fontSize: 11,
                          fontWeight: "600",
                        }}
                      >
                        Optional
                      </Text>
                    )}
                    <ChevronRight size={15} color="#9ca3af" />
                  </View>
                </FocusCard>
              ))}
          </View>

          {/* Nuvio+IPTV Built-in VPN / Proxy Routing Control */}
          {ctrlMatches(
            "vpn proxy wireguard openvpn mediaflow lan network privado login vps",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: vpnMode !== "off" ? "#10b981" : "#242938",
                gap: 11,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  PRIVADOVPN LIVE TUNNEL · STREAM PRIVACY & PROXY
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Built-In PrivadoVPN (All Streams)
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  {
                    "Routes http:// and https:// IPTV & cinema streams through the PrivadoVPN tunnel on your server (ma.bhavin.lat). The tunnel runs on the server, not on this phone. Streams fall back to direct if the tunnel refuses them."
                  }
                </Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {(
                  [
                    { id: "all_streams", label: "🔒 PrivadoVPN ON ✓" },
                    { id: "http_only", label: "HTTP only (legacy)" },
                    { id: "mediaflow_proxy", label: "MediaFlow Only" },
                    {
                      id: "off",
                      label: vpnPermanent
                        ? "Direct (Off · locked)"
                        : "Direct (Off)",
                    },
                  ] as const
                ).map((opt) => {
                  const active = vpnMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => setVpnMode(opt.id)}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderRadius: 9,
                        backgroundColor: active ? "#10b981" : "#0e1015",
                        borderWidth: 1,
                        borderColor: active ? "#10b981" : "#262c3c",
                        opacity: opt.id === "off" && vpnPermanent ? 0.4 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#000" : "#e5e7eb",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Permanent VPN (always on)
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    Locks the VPN on across restarts. The Live TV VPN button
                    cannot turn it off.
                  </Text>
                </View>
                <Switch
                  value={vpnPermanent}
                  onValueChange={setVpnPermanent}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={vpnPermanent ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Allow Local LAN & Home Devices
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    Keeps Chromecast, UPnP & local servers reachable
                  </Text>
                </View>
                <Switch
                  value={vpnAllowLan}
                  onValueChange={setVpnAllowLan}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={vpnAllowLan ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
              <View
                style={{
                  gap: 6,
                  borderTopWidth: 1,
                  borderTopColor: "#242938",
                  paddingTop: 10,
                }}
              >
                <Pressable
                  onPress={() => void runVpnTest()}
                  disabled={vpnTestBusy}
                  style={{
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: "#0e1015",
                    borderWidth: 1,
                    borderColor: "#3b82f6",
                    alignItems: "center",
                    opacity: vpnTestBusy ? 0.6 : 1,
                  }}
                >
                  <Text
                    style={{
                      color: "#93c5fd",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    {vpnTestBusy ? "Testing VPN..." : "Test VPN connection"}
                  </Text>
                </Pressable>
                {vpnTestResult ? (
                  <Text
                    style={{
                      color: vpnTestResult.ok ? "#a7f3d0" : "#fca5a5",
                      fontSize: 11.5,
                    }}
                  >
                    {vpnTestResult.ok ? "✓ " : "✕ "}
                    {vpnTestResult.message}
                  </Text>
                ) : null}
                {vpnTestResult && !vpnTestResult.ok ? (
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    {
                      "The PrivadoVPN tunnel runs on the server. If this test fails, save your PrivadoVPN VPS login below: the app logs in again and restarts the tunnel. You can also open the PrivadoVPN admin panel to refresh the WireGuard config on ma.bhavin.lat."
                    }
                  </Text>
                ) : null}
                <View
                  style={{
                    gap: 8,
                    borderTopWidth: 1,
                    borderTopColor: "#242938",
                    paddingTop: 10,
                  }}
                >
                  <Text
                    style={{
                      color: "#a78bfa",
                      fontSize: 10,
                      fontWeight: "900",
                    }}
                  >
                    PRIVADOVPN LOGIN · VPS PROFILE (AUTO RELOGIN)
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    {
                      "Use your PrivadoVPN username or email and password for a VPS. The app logs in again and restarts the tunnel when the test fails, and once a day when you open the app, so the tunnel does not stop after a few days."
                    }
                  </Text>
                  <View
                    style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                  >
                    {PRIVADO_VPN_VPS_IDS.map((vps) => {
                      const active = activePrivadoVpnVps === vps;
                      const hasLogin = privadoVpnProfiles.some(
                        (p) => p.vps === vps,
                      );
                      return (
                        <Pressable
                          key={vps}
                          onPress={() => {
                            setActivePrivadoVpnVps(vps);
                            setPrivadoMsg(null);
                          }}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 6,
                            borderRadius: 9,
                            backgroundColor: active ? "#7c3aed" : "#0e1015",
                            borderWidth: 1,
                            borderColor: active ? "#8b5cf6" : "#262c3c",
                          }}
                        >
                          <Text
                            style={{
                              color: active ? "#fff" : "#e5e7eb",
                              fontSize: 11,
                              fontWeight: "800",
                            }}
                          >
                            {PRIVADO_VPN_VPS_LABELS[vps]}
                            {hasLogin ? " ✓" : ""}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    value={privadoEmailDraft}
                    onChangeText={setPrivadoEmailDraft}
                    placeholder="PrivadoVPN username or email"
                    placeholderTextColor="#6b7280"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    style={{
                      backgroundColor: "#0e1015",
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: "#262c3c",
                      color: "#fff",
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      fontSize: 12.5,
                    }}
                  />
                  <TextInput
                    value={privadoPassDraft}
                    onChangeText={setPrivadoPassDraft}
                    placeholder="PrivadoVPN password"
                    placeholderTextColor="#6b7280"
                    autoCapitalize="none"
                    autoCorrect={false}
                    secureTextEntry
                    style={{
                      backgroundColor: "#0e1015",
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: "#262c3c",
                      color: "#fff",
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      fontSize: 12.5,
                    }}
                  />
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 12.5,
                          fontWeight: "700",
                        }}
                      >
                        Auto-relogin every day
                      </Text>
                      <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                        {activePrivadoProfile?.lastLoginAt
                          ? `Last refreshed: ${new Date(activePrivadoProfile.lastLoginAt).toLocaleString()}`
                          : "Keeps the PrivadoVPN tunnel alive after the few-day cutoff."}
                      </Text>
                    </View>
                    <Switch
                      value={privadoAutoRefresh}
                      onValueChange={(v) => {
                        setPrivadoAutoRefresh(v);
                        if (activePrivadoProfile) {
                          setPrivadoVpnAutoRefresh(activePrivadoVpnVps, v);
                        }
                      }}
                      trackColor={{ false: "#2b3242", true: "#7c3aed" }}
                      thumbColor={privadoAutoRefresh ? "#ede9fe" : "#9ca3af"}
                    />
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={handleSavePrivadoProfile}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#1f2937",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Save VPS login
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handlePrivadoLogin()}
                      disabled={privadoBusy}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#8b5cf6",
                        alignItems: "center",
                        opacity: privadoBusy ? 0.6 : 1,
                      }}
                    >
                      <Text
                        style={{
                          color: "#000",
                          fontSize: 12,
                          fontWeight: "900",
                        }}
                      >
                        {privadoBusy ? "Logging in..." : "Login & refresh VPN"}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        void Linking.openURL(PRIVADO_VPN_ADMIN_URL).catch(
                          () => {},
                        );
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        backgroundColor: "#0e1015",
                        borderWidth: 1,
                        borderColor: "#3b3260",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#c4b5fd",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        Open PrivadoVPN admin panel
                      </Text>
                    </Pressable>
                    {activePrivadoProfile ? (
                      <Pressable
                        onPress={() => {
                          removePrivadoVpnProfile(activePrivadoVpnVps);
                          setPrivadoMsg(
                            "PrivadoVPN login removed for this VPS.",
                          );
                        }}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          borderRadius: 10,
                          backgroundColor: "#1f2937",
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            color: "#f87171",
                            fontSize: 11.5,
                            fontWeight: "800",
                          }}
                        >
                          Remove
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {(privadoMsg ?? activePrivadoProfile?.lastMessage) ? (
                    <Text
                      style={{
                        color: "#c4b5fd",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      {privadoMsg ?? activePrivadoProfile?.lastMessage}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          )}

          {/* User Profiles & Kids Mode */}
          {ctrlMatches("profiles kids child family user switch") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  IMPLAYER + REELY · USER PROFILES
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Profiles & Kids Mode
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Tap a profile to switch. A Kids profile always keeps the Adult
                  Content Lock on.
                </Text>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
                {bhavinProfiles.map((p) => {
                  const active = p.id === activeBhavinProfileId;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        if (p.id === activeBhavinProfileId) return;
                        if (
                          activeProfileIsKids &&
                          parentalPinEnabled &&
                          parentalPinHash &&
                          !p.kids
                        ) {
                          setProfilePinDraft("");
                          setProfilePinError(null);
                          setProfilePinPrompt(p.id);
                          return;
                        }
                        selectBhavinProfile(p.id);
                        setProfileMsg(
                          `Switched to ${p.name}${p.kids ? " · Kids mode: adult content locked" : ""}`,
                        );
                      }}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: active ? p.color : "#0e1015",
                        borderWidth: 1,
                        borderColor: active ? p.color : "#262c3c",
                      }}
                    >
                      <Text
                        style={{
                          color: active ? "#000" : "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        {p.name}
                        {p.kids ? " · Kids" : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {activeBhavinProfileId !== "main" ? (
                  <Pressable
                    onPress={() => {
                      if (
                        activeProfileIsKids &&
                        parentalPinEnabled &&
                        parentalPinHash
                      ) {
                        setProfilePinDraft("");
                        setProfilePinError(null);
                        setProfilePinPrompt("main");
                        return;
                      }
                      selectBhavinProfile("main");
                      setProfileMsg("Switched to Main profile.");
                    }}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#1f2937",
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: "#a7f3d0",
                        fontSize: 12,
                        fontWeight: "800",
                      }}
                    >
                      Switch to Main
                    </Text>
                  </Pressable>
                ) : null}
              </View>
              {activeBhavinProfileId !== "main" ? (
                <View
                  style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
                >
                  <TextInput
                    value={renameDraft}
                    onChangeText={setRenameDraft}
                    placeholder="Rename active profile"
                    placeholderTextColor="#6b7280"
                    style={{
                      flex: 1,
                      backgroundColor: "#0e1015",
                      color: "#fff",
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      fontSize: 12,
                      borderWidth: 1,
                      borderColor: "#252b3b",
                    }}
                  />
                  <Pressable
                    onPress={() => {
                      const res = useBhavinSettings
                        .getState()
                        .renameBhavinProfile(
                          activeBhavinProfileId,
                          renameDraft,
                        );
                      setProfileMsg(res.message);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: "#a78bfa",
                    }}
                  >
                    <Text
                      style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                    >
                      Rename
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              {activeBhavinProfileId !== "main" ? (
                <Pressable
                  onPress={() => {
                    Alert.alert(
                      "Remove profile?",
                      `Remove "${activeProfile?.name ?? "this profile"}"?`,
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Remove",
                          style: "destructive",
                          onPress: () => {
                            removeBhavinProfile(activeBhavinProfileId);
                            setProfileMsg("Profile removed.");
                          },
                        },
                      ],
                    );
                  }}
                  style={{
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#f87171",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Remove Active Profile
                  </Text>
                </Pressable>
              ) : null}
              <View
                style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
              >
                <TextInput
                  value={profileName}
                  onChangeText={setProfileName}
                  placeholder="New profile name"
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <Pressable
                  onPress={() => setProfileKids(!profileKids)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: profileKids ? "#7c3aed" : "#1f2937",
                  }}
                >
                  <Text
                    style={{
                      color: profileKids ? "#fff" : "#cbd5e1",
                      fontSize: 11.5,
                      fontWeight: "800",
                    }}
                  >
                    Kids {profileKids ? "ON" : "OFF"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const res = addBhavinProfile(profileName, profileKids);
                    setProfileMsg(res.message);
                    if (res.ok) {
                      setProfileName("");
                      setProfileKids(false);
                    }
                  }}
                  disabled={!profileName.trim()}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#10b981",
                    opacity: profileName.trim() ? 1 : 0.5,
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                  >
                    Add
                  </Text>
                </Pressable>
              </View>
              {profileMsg ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {profileMsg}
                </Text>
              ) : null}
            </View>
          )}

          {/* Stalker / Ministra Portal */}
          {ctrlMatches("stalker ministra portal mac") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: stalkerPortalUrl ? "#10b981" : "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  NUVIO + IPTV · STALKER / MINISTRA PORTAL
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Stalker Portal Source
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Load live channels from a Stalker or Ministra portal. Enter
                  the portal URL and the MAC address your provider gave you. Tap
                  Save, then open Live TV and refresh.
                </Text>
              </View>
              <TextInput
                value={stalkerUrlDraft}
                onChangeText={setStalkerUrlDraft}
                placeholder="http://portal.example.com:8080"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
              <TextInput
                value={stalkerMacDraft}
                onChangeText={setStalkerMacDraft}
                placeholder="MAC address e.g. 00:1A:79:00:00:00"
                placeholderTextColor="#6b7280"
                autoCapitalize="characters"
                autoCorrect={false}
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
              <Pressable
                disabled={
                  stalkerTestBusy ||
                  !stalkerUrlDraft.trim() ||
                  !stalkerMacDraft.trim()
                }
                onPress={async () => {
                  setStalkerTestBusy(true);
                  setStalkerTestMsg(null);
                  const res = await fetchStalkerPortal(
                    stalkerUrlDraft.trim(),
                    stalkerMacDraft.trim(),
                  );
                  setStalkerTestBusy(false);
                  setStalkerTestMsg(
                    res.ok
                      ? `Portal OK · ${res.channels?.length ?? 0} channels found.`
                      : (res.error ?? "Portal test failed."),
                  );
                }}
                style={{
                  paddingVertical: 8,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                  opacity:
                    stalkerTestBusy ||
                    !stalkerUrlDraft.trim() ||
                    !stalkerMacDraft.trim()
                      ? 0.5
                      : 1,
                }}
              >
                <Text
                  style={{ color: "#bae6fd", fontSize: 12, fontWeight: "800" }}
                >
                  {stalkerTestBusy ? "Testing portal..." : "Test Portal"}
                </Text>
              </Pressable>
              {stalkerTestMsg ? (
                <Text
                  style={{ color: "#bae6fd", fontSize: 11, fontWeight: "700" }}
                >
                  {stalkerTestMsg}
                </Text>
              ) : null}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => {
                    setStalkerConfig(
                      stalkerUrlDraft.trim(),
                      stalkerMacDraft.trim(),
                    );
                    setStalkerMsg(
                      "Saved. Open Live TV and refresh to load portal channels.",
                    );
                  }}
                  disabled={!stalkerUrlDraft.trim() || !stalkerMacDraft.trim()}
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: "#10b981",
                    alignItems: "center",
                    opacity:
                      stalkerUrlDraft.trim() && stalkerMacDraft.trim()
                        ? 1
                        : 0.5,
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                  >
                    Save Portal
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setStalkerConfig("", "");
                    setStalkerUrlDraft("");
                    setStalkerMacDraft("");
                    setStalkerMsg("Stalker portal cleared.");
                  }}
                  style={{
                    paddingHorizontal: 14,
                    justifyContent: "center",
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                  }}
                >
                  <Text
                    style={{
                      color: "#f87171",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Clear
                  </Text>
                </Pressable>
              </View>
              {stalkerMsg ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {stalkerMsg}
                </Text>
              ) : null}
            </View>
          )}

          {/* Simkl Sync */}
          {ctrlMatches("simkl scrobble anime sync") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: simklAccessToken ? "#10b981" : "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  SIMKL · SCROBBLE & PROGRESS
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Simkl Sync
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  {SIMKL_HAS_BUILTIN_APP
                    ? "Sends movie and episode progress to Simkl while you watch. Tap Login with Simkl and approve the code on simkl.com/pin."
                    : "Sends movie and episode progress to Simkl while you watch. Create a free Simkl API app at simkl.com/settings/developer with the device/PIN flow, then paste its Client ID."}
                </Text>
              </View>
              {simklAccessToken ? (
                <>
                  <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                    Connected to Simkl
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        clearSimklAuth();
                        setSimklMsg("Disconnected from Simkl.");
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#1f2937",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#f87171",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Disconnect Simkl
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  {!SIMKL_HAS_BUILTIN_APP ? (
                    <TextInput
                      value={simklClientId}
                      onChangeText={setSimklClientId}
                      placeholder="Simkl Client ID"
                      placeholderTextColor="#6b7280"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={{
                        backgroundColor: "#0e1015",
                        color: "#fff",
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        fontSize: 12,
                        borderWidth: 1,
                        borderColor: "#252b3b",
                      }}
                    />
                  ) : null}
                  <Pressable
                    disabled={simklBusy || !resolveSimklClientId(simklClientId)}
                    onPress={async () => {
                      setSimklBusy(true);
                      setSimklMsg(null);
                      const res = await simklStartDeviceAuth(
                        useBhavinSettings.getState().simklClientId,
                      );
                      setSimklBusy(false);
                      if (!res.ok || !res.code) {
                        setSimklMsg(res.error ?? "Simkl login failed.");
                        return;
                      }
                      setSimklCode(res.code);
                      setSimklMsg(
                        `Enter code ${res.code.userCode} on simkl.com/pin. This screen checks automatically.`,
                      );
                      Linking.openURL(res.code.verificationUriComplete).catch(
                        () => {},
                      );
                    }}
                    style={{
                      paddingVertical: 10,
                      borderRadius: 10,
                      backgroundColor: "#10b981",
                      alignItems: "center",
                      opacity:
                        simklBusy || !resolveSimklClientId(simklClientId)
                          ? 0.5
                          : 1,
                    }}
                  >
                    <Text
                      style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                    >
                      {simklBusy ? "Starting..." : "Login with Simkl"}
                    </Text>
                  </Pressable>
                  {simklCode ? (
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 18,
                        fontWeight: "900",
                        textAlign: "center",
                        letterSpacing: 1,
                      }}
                    >
                      {simklCode.userCode}
                    </Text>
                  ) : null}
                </>
              )}
              {simklMsg ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {simklMsg}
                </Text>
              ) : null}
            </View>
          )}

          {/* MDBList Ratings */}
          {ctrlMatches(
            "mdblist ratings imdb rt tomato metacritic letterboxd",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: mdblistApiKey.trim() ? "#10b981" : "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  NUVIO · MDBLIST RATINGS
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  MDBList Ratings
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Add your free MDBList API key to show IMDb, RT, Metacritic,
                  Trakt and Letterboxd ratings on movie and series pages. The
                  key stays on this device and is left out of backups.
                </Text>
              </View>
              <TextInput
                value={mdblistApiKey}
                onChangeText={setMdblistApiKey}
                placeholder="MDBList API key"
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
              <Pressable
                disabled={mdbTestBusy || !mdblistApiKey.trim()}
                onPress={async () => {
                  setMdbTestBusy(true);
                  setMdbTestMsg(null);
                  const ratings = await fetchMdbListRatings(
                    "tt1375666",
                    "movie",
                    mdblistApiKey,
                  );
                  setMdbTestBusy(false);
                  setMdbTestMsg(
                    ratings.length > 0
                      ? `Key works · ${ratings.length} rating sources found.`
                      : "No ratings came back. Check the key and your connection.",
                  );
                }}
                style={{
                  paddingVertical: 8,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                  opacity: mdbTestBusy || !mdblistApiKey.trim() ? 0.5 : 1,
                }}
              >
                <Text
                  style={{ color: "#a7f3d0", fontSize: 12, fontWeight: "800" }}
                >
                  {mdbTestBusy ? "Testing key..." : "Test Key"}
                </Text>
              </Pressable>
              {mdbTestMsg ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {mdbTestMsg}
                </Text>
              ) : null}
              {mdblistApiKey.trim() ? (
                <Pressable
                  onPress={() => {
                    setMdblistApiKey("");
                    setMdbTestMsg("MDBList key cleared.");
                  }}
                  style={{
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#f87171",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Clear Key
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}

          {/* Music Tools: Lyrics Offset & Queue Pre-cache */}
          {ctrlMatches("music tools lyrics offset queue pre-cache cache") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#242938",
                gap: 11,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  SYMFONIUM + PLEXAMP · MUSIC TOOLS
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Lyrics Offset & Queue Pre-cache
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Shift synced lyrics when they run early or late, and pick how
                  many upcoming tracks stay ready on this device.
                </Text>
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Lyrics offset
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    Positive shows lines later. Current:{" "}
                    {(lyricsOffsetMs / 1000).toFixed(2)}s
                  </Text>
                </View>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  <Pressable
                    onPress={() => setLyricsOffsetMs(lyricsOffsetMs - 100)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      -0.1s
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setLyricsOffsetMs(lyricsOffsetMs - 500)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      -0.5s
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setLyricsOffsetMs(0)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Text
                      style={{
                        color: "#cbd5e1",
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      0
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setLyricsOffsetMs(lyricsOffsetMs + 500)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      +0.5s
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setLyricsOffsetMs(lyricsOffsetMs + 100)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      +0.1s
                    </Text>
                  </Pressable>
                </View>
              </View>
              <View style={{ gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                >
                  Pre-cache next tracks
                </Text>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {TRACK_CACHE_COUNTS.map((n) => {
                    const active = trackCacheCount === n;
                    return (
                      <Pressable
                        key={n}
                        onPress={() => setTrackCacheCount(n)}
                        style={{
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderRadius: 999,
                          backgroundColor: active ? "#10b981" : "#0e1015",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#262c3c",
                        }}
                      >
                        <Text
                          style={{
                            color: active ? "#000" : "#e5e7eb",
                            fontSize: 11.5,
                            fontWeight: "800",
                          }}
                        >
                          {n} tracks
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          {/* Bhavin Utilities: Diagnostics & Local Data Reset */}
          {ctrlMatches(
            "utilities diagnostics reset local data cleanup tools",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#242938",
                gap: 9,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  BHAVIN · UTILITIES
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Diagnostics & Local Data
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Share a short diagnostics summary, or clear local data.
                  Secrets are never shared.
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  void Share.share({ message: bhavinDiagnosticsText() }).catch(
                    () => {},
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#bae6fd", fontSize: 12, fontWeight: "800" }}
                >
                  Share Diagnostics
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Alert.alert(
                    "Reset Cinema local data?",
                    "This removes your watchlist, Continue Watching, Recently Viewed and recent searches on this device.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Reset",
                        style: "destructive",
                        onPress: () => {
                          useBhavinSettings.getState().resetBhavinCinemaData();
                          setUtilMsg("Cinema local data cleared.");
                        },
                      },
                    ],
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#fca5a5", fontSize: 12, fontWeight: "800" }}
                >
                  Reset Cinema Data
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Alert.alert(
                    "Reset Live TV local data?",
                    "This removes favourites, recent channels, reminders, hidden channels and channel edits on this device.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Reset",
                        style: "destructive",
                        onPress: () => {
                          useBhavinSettings.getState().resetBhavinLiveTvData();
                          setUtilMsg("Live TV local data cleared.");
                        },
                      },
                    ],
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#fca5a5", fontSize: 12, fontWeight: "800" }}
                >
                  Reset Live TV Data
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Alert.alert(
                    "Clear hidden channels & groups?",
                    "Hidden channels and hidden groups will show again.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Clear",
                        style: "destructive",
                        onPress: () => {
                          resetHiddenIptvChannels();
                          useBhavinSettings.getState().setHiddenIptvGroups([]);
                          setUtilMsg("Hidden channels & groups cleared.");
                        },
                      },
                    ],
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "800" }}
                >
                  Clear Hidden Channels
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
                        onPress: () => {
                          useBhavinSettings.getState().replaceWatchlist([]);
                          setUtilMsg("Watchlist cleared.");
                        },
                      },
                    ],
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "800" }}
                >
                  Clear Watchlist
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  Alert.alert(
                    "Clear Continue Watching?",
                    "Remove all continue watching progress on this device?",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Clear",
                        style: "destructive",
                        onPress: () => {
                          useBhavinSettings.getState().clearContinueWatching();
                          setUtilMsg("Continue Watching cleared.");
                        },
                      },
                    ],
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "800" }}
                >
                  Clear Continue Watching
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  useBhavinSettings.getState().clearIptvReminders();
                  setUtilMsg("All channel reminders cleared.");
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "800" }}
                >
                  Clear All Reminders
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setLyricsOffsetMs(0);
                  setTrackCacheCount(5);
                  setUtilMsg(
                    "Music tools reset: lyrics offset 0, pre-cache 5 tracks.",
                  );
                }}
                style={{
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: "#1f2937",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "800" }}
                >
                  Reset Music Tools
                </Text>
              </Pressable>
              {utilMsg ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {utilMsg}
                </Text>
              ) : null}
            </View>
          )}

          {/* Bhavin Power Tools */}
          {ctrlMatches("power tools extras utilities shortcuts leaf") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  BHAVIN · POWER TOOLS
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Quick Settings Tools
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  One-tap open and reset actions for music, portals and
                  protection settings.
                </Text>
              </View>
              <BhavinActionDeck
                actions={[
                  {
                    id: "offset-minus-1",
                    label: "Lyrics −1s",
                    onPress: () => {
                      setLyricsOffsetMs(lyricsOffsetMs - 1000);
                      setPowerMsg("Lyrics offset moved 1 second earlier.");
                    },
                  },
                  {
                    id: "offset-plus-1",
                    label: "Lyrics +1s",
                    onPress: () => {
                      setLyricsOffsetMs(lyricsOffsetMs + 1000);
                      setPowerMsg("Lyrics offset moved 1 second later.");
                    },
                  },
                  {
                    id: "clear-simkl-client",
                    label: "Clear Simkl Client ID",
                    onPress: () => {
                      if (!simklClientId) {
                        setPowerMsg("No custom Simkl Client ID is saved.");
                        return;
                      }
                      setSimklClientId("");
                      setSimklMsg("Custom Simkl Client ID cleared.");
                      setPowerMsg("Custom Simkl Client ID cleared.");
                    },
                  },
                  {
                    id: "open-mdblist",
                    label: "Open MDBList",
                    onPress: () => {
                      void Linking.openURL("https://mdblist.com/").catch(
                        () => {},
                      );
                    },
                  },
                  {
                    id: "open-simkl",
                    label: "Open Simkl",
                    onPress: () => {
                      void Linking.openURL("https://simkl.com/").catch(
                        () => {},
                      );
                    },
                  },
                  {
                    id: "open-trakt",
                    label: "Open Trakt",
                    onPress: () => {
                      void Linking.openURL("https://trakt.tv/").catch(() => {});
                    },
                  },
                  {
                    id: "reset-hidden-groups",
                    label: "Reset hidden groups",
                    onPress: () => {
                      useBhavinSettings.getState().setHiddenIptvGroups([]);
                      setUtilMsg("Hidden groups cleared.");
                      setPowerMsg(
                        "Hidden groups cleared. Hidden channels stay hidden.",
                      );
                    },
                  },
                  {
                    id: "clear-channel-edits",
                    label: "Clear channel edits",
                    onPress: () => {
                      useBhavinSettings.getState().clearIptvChannelOverrides();
                      setUtilMsg("Channel edits cleared.");
                      setPowerMsg("All channel edits cleared.");
                    },
                  },
                ]}
              />
              {powerMsg ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {powerMsg}
                </Text>
              ) : null}
            </View>
          )}

          {/* Home Assistant Webhooks */}
          {ctrlMatches(
            "home assistant ha webhook automation smart home events",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor:
                  haWebhookEnabled && haWebhookUrl.trim()
                    ? "#10b981"
                    : "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  SMART HOME AUTOMATION · PLAYBACK EVENTS
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Home Assistant Webhooks
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Sends an event to Home Assistant when the video player starts
                  and stops. Make a webhook automation in Home Assistant, then
                  paste its webhook URL here.
                </Text>
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Send playback events
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    Fires when a channel or movie opens and closes.
                  </Text>
                </View>
                <Switch
                  value={haWebhookEnabled}
                  onValueChange={setHaWebhookEnabled}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={haWebhookEnabled ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
              <TextInput
                value={haWebhookUrl}
                onChangeText={setHaWebhookUrl}
                placeholder="http://homeassistant.local:8123/api/webhook/..."
                placeholderTextColor="#6b7280"
                autoCapitalize="none"
                autoCorrect={false}
                style={{
                  backgroundColor: "#0e1015",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  fontSize: 12,
                  borderWidth: 1,
                  borderColor: "#252b3b",
                }}
              />
              <Pressable
                onPress={async () => {
                  if (haBusy) return;
                  setHaBusy(true);
                  setHaStatus("Sending test event...");
                  const res = await sendBhavinHaWebhook(haWebhookUrl, "test");
                  setHaStatus(
                    res.ok
                      ? "✓ Test event sent to Home Assistant."
                      : `✕ ${res.error ?? "Webhook failed."}`,
                  );
                  setHaBusy(false);
                }}
                disabled={haBusy || !haWebhookUrl.trim()}
                style={{
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#1e293b",
                  alignItems: "center",
                  opacity: haBusy || !haWebhookUrl.trim() ? 0.5 : 1,
                }}
              >
                <Text
                  style={{ color: "#10b981", fontSize: 12, fontWeight: "900" }}
                >
                  {haBusy ? "Sending..." : "Send Test Event"}
                </Text>
              </Pressable>
              {haStatus ? (
                <Text
                  style={{
                    color: haStatus.startsWith("✓") ? "#6ee7b7" : "#f87171",
                    fontSize: 11,
                    fontWeight: "700",
                  }}
                >
                  {haStatus}
                </Text>
              ) : null}
            </View>
          )}

          {/* Parental PIN Lock */}
          {ctrlMatches("parental pin lock adult kids child safety control") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: parentalPinHash ? "#10b981" : "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  NUVIO + TIVIMATE · PARENTAL CONTROLS
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Parental PIN Lock
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  {parentalPinHash
                    ? "A PIN is saved on this device. The PIN itself is never stored or backed up."
                    : "Set a 4 to 6 digit PIN to protect the Adult Content Lock."}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "700" }}
                  >
                    Require PIN to turn off Adult Content Lock
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                    A wrong PIN keeps the adult channels hidden.
                  </Text>
                </View>
                <Switch
                  value={parentalPinEnabled}
                  onValueChange={(next) => {
                    if (next && !parentalPinHash) {
                      setPinStatus("Set a PIN first.");
                      return;
                    }
                    setParentalPinEnabled(next);
                    setPinStatus(next ? "PIN lock is ON." : "PIN lock is OFF.");
                  }}
                  trackColor={{ false: "#2b3242", true: "#059669" }}
                  thumbColor={parentalPinEnabled ? "#ecfdf5" : "#9ca3af"}
                />
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={pinDraft}
                  onChangeText={setPinDraft}
                  placeholder={
                    parentalPinHash ? "New 4-6 digit PIN" : "Set 4-6 digit PIN"
                  }
                  placeholderTextColor="#6b7280"
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={6}
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <Pressable
                  onPress={() => {
                    if (!isValidParentalPin(pinDraft)) {
                      setPinStatus("PIN must be 4 to 6 digits.");
                      return;
                    }
                    setParentalPin(pinDraft);
                    setPinDraft("");
                    setPinStatus("PIN saved. Turn on the PIN lock above.");
                  }}
                  disabled={!pinDraft.trim()}
                  style={{
                    paddingHorizontal: 14,
                    borderRadius: 10,
                    backgroundColor: "#10b981",
                    justifyContent: "center",
                    opacity: pinDraft.trim() ? 1 : 0.5,
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                  >
                    Save PIN
                  </Text>
                </Pressable>
              </View>
              {parentalPinHash ? (
                <Pressable
                  onPress={() => {
                    if (!pinDraft.trim()) {
                      setPinStatus("Enter the PIN above to check it.");
                      return;
                    }
                    setPinStatus(
                      verifyParentalPin(pinDraft, parentalPinHash)
                        ? "✓ PIN matches the saved PIN."
                        : "✕ PIN does not match the saved PIN.",
                    );
                  }}
                  style={{
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#bae6fd",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Check PIN
                  </Text>
                </Pressable>
              ) : null}
              {parentalPinHash ? (
                <Pressable
                  onPress={() => {
                    setParentalPin("");
                    setPinDraft("");
                    setPinStatus("PIN removed. PIN lock is OFF.");
                  }}
                  style={{
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#f87171",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Remove PIN
                  </Text>
                </Pressable>
              ) : null}
              {pinStatus ? (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {pinStatus}
                </Text>
              ) : null}
            </View>
          )}

          {/* Trakt Sync + Dashboard */}
          {ctrlMatches("trakt dashboard scrobble stats history watchlist") && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: traktAccessToken ? "#38bdf8" : "#242938",
                gap: 11,
              }}
            >
              <View>
                <Text
                  style={{ color: "#38bdf8", fontSize: 10, fontWeight: "900" }}
                >
                  TRAKT SYNC · SCROBBLE & DASHBOARD
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Trakt.tv Progress Sync
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  {TRAKT_HAS_BUILTIN_APP
                    ? "Sends movie and episode progress to Trakt and shows your Trakt stats and history in the Dashboard tab. Tap Login with Trakt, then approve the code on trakt.tv."
                    : "Sends movie and episode progress to Trakt and shows your Trakt stats and history in the Dashboard tab. Create a free Trakt API app at trakt.tv/settings/apps and paste its Client ID. Client Secret is optional (new Trakt apps do not get one)."}
                </Text>
              </View>
              {traktAccessToken ? (
                <>
                  <Text style={{ color: "#a7f3d0", fontSize: 12.5 }}>
                    Connected{traktUsername ? ` as ${traktUsername}` : ""}
                    {traktLastSyncAt
                      ? ` · last sync ${new Date(traktLastSyncAt).toLocaleString()}`
                      : ""}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => void syncTraktNow()}
                      disabled={traktSyncing}
                      style={{
                        flex: 1,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#0ea5e9",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#000",
                          fontSize: 12,
                          fontWeight: "900",
                        }}
                      >
                        {traktSyncing ? "Syncing..." : "Sync now"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        clearTraktAuth();
                        setTraktMsg("Disconnected from Trakt.");
                      }}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 9,
                        borderRadius: 10,
                        backgroundColor: "#1f2937",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fca5a5",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Disconnect
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  {!TRAKT_HAS_BUILTIN_APP && (
                    <>
                      <TextInput
                        value={traktClientId}
                        onChangeText={(v) =>
                          setTraktClient(v, traktClientSecret)
                        }
                        placeholder="Trakt Client ID"
                        placeholderTextColor="#6b7280"
                        autoCapitalize="none"
                        style={{
                          backgroundColor: "#0e1015",
                          color: "#fff",
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          fontSize: 12,
                          borderWidth: 1,
                          borderColor: "#252b3b",
                        }}
                      />
                      <TextInput
                        value={traktClientSecret}
                        onChangeText={(v) => setTraktClient(traktClientId, v)}
                        placeholder="Trakt Client Secret (optional)"
                        placeholderTextColor="#6b7280"
                        autoCapitalize="none"
                        secureTextEntry
                        style={{
                          backgroundColor: "#0e1015",
                          color: "#fff",
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 8,
                          fontSize: 12,
                          borderWidth: 1,
                          borderColor: "#252b3b",
                        }}
                      />
                    </>
                  )}
                  {traktDevice ? (
                    <View
                      style={{
                        backgroundColor: "#0b1622",
                        borderRadius: 12,
                        padding: 12,
                        borderWidth: 1,
                        borderColor: "#38bdf8",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                        Enter this code on Trakt:
                      </Text>
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 26,
                          fontWeight: "900",
                          letterSpacing: 3,
                        }}
                      >
                        {traktDevice.userCode}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <Pressable
                          onPress={() =>
                            void Linking.openURL(traktDevice.verificationUrl)
                          }
                          style={{
                            paddingHorizontal: 12,
                            paddingVertical: 7,
                            borderRadius: 9,
                            backgroundColor: "#38bdf8",
                          }}
                        >
                          <Text
                            style={{
                              color: "#000",
                              fontSize: 11.5,
                              fontWeight: "900",
                            }}
                          >
                            Open Trakt page
                          </Text>
                        </Pressable>
                      </View>
                      <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                        Waiting for approval… this screen updates automatically.
                      </Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => void startTraktConnect()}
                      disabled={traktBusy}
                      style={{
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: "#38bdf8",
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          color: "#000",
                          fontSize: 12.5,
                          fontWeight: "900",
                        }}
                      >
                        {traktBusy
                          ? "Starting..."
                          : TRAKT_HAS_BUILTIN_APP
                            ? "Login with Trakt"
                            : "Connect with Trakt"}
                      </Text>
                    </Pressable>
                  )}
                </>
              )}
              {traktMsg ? (
                <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
                  {traktMsg}
                </Text>
              ) : null}
            </View>
          )}

          {/* MYTVOnline3 / Nuvio Full Backup & Restore (JSON) */}
          {ctrlMatches(
            "backup restore export import json settings transfer teledrive main cloud google drive",
          ) && (
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 16,
                padding: 15,
                borderWidth: 1,
                borderColor: "#242938",
                gap: 10,
              }}
            >
              <View>
                <Text
                  style={{ color: "#10b981", fontSize: 10, fontWeight: "900" }}
                >
                  MYTVONLINE3 · FULL BACKUP & RESTORE
                </Text>
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "800" }}
                >
                  Export / Restore All Settings & Favorites
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                  Transfers EQ, Pinned Groups, Sports Teams, Reminders, Folders
                  & Watchlist in 1 tap. Main cloud backup is Google Drive in
                  Settings → Backup & restore — Google Drive is optional only
                  and never used automatically.
                </Text>
              </View>
              <Pressable
                onPress={async () => {
                  const json = exportBackupJson();
                  await Clipboard.setStringAsync(json);
                  setBackupStatus(
                    `Copied full v5.0 backup (${json.length} chars) to clipboard!`,
                  );
                }}
                style={{
                  paddingVertical: 10,
                  borderRadius: 10,
                  backgroundColor: "#10b981",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 12.5, fontWeight: "900" }}
                >
                  Copy Full Backup JSON
                </Text>
              </Pressable>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={backupDraft}
                  onChangeText={setBackupDraft}
                  placeholder="Paste backup JSON here to restore..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    backgroundColor: "#0e1015",
                    color: "#fff",
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                    borderWidth: 1,
                    borderColor: "#252b3b",
                  }}
                />
                <Pressable
                  onPress={() => {
                    const res = importBackupJson(backupDraft);
                    setBackupStatus(res.message);
                    if (res.ok) setBackupDraft("");
                  }}
                  disabled={!backupDraft.trim()}
                  style={{
                    paddingHorizontal: 14,
                    borderRadius: 10,
                    backgroundColor: "#1e293b",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 12,
                      fontWeight: "900",
                    }}
                  >
                    Restore
                  </Text>
                </Pressable>
              </View>
              {backupStatus && (
                <Text
                  style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "700" }}
                >
                  {backupStatus}
                </Text>
              )}
            </View>
          )}
        </ScrollView>
      )}

      <Modal
        visible={unlockPromptVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setUnlockPromptVisible(false)}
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
              Enter Parental PIN
            </Text>
            <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
              Enter your PIN to turn off the Adult Content Lock.
            </Text>
            <TextInput
              value={unlockPinDraft}
              onChangeText={setUnlockPinDraft}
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
            {unlockError ? (
              <Text style={{ color: "#f87171", fontSize: 11.5 }}>
                {unlockError}
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setUnlockPromptVisible(false)}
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
                  if (verifyParentalPin(unlockPinDraft, parentalPinHash)) {
                    setIptvLockAdult(false);
                    setUnlockPromptVisible(false);
                    setUnlockPinDraft("");
                    setUnlockError(null);
                    setPinStatus("Adult Content Lock turned off.");
                  } else {
                    setUnlockError("Wrong PIN. Adult Content Lock stays on.");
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

      <Modal
        visible={profilePinPrompt !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setProfilePinPrompt(null)}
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
              Enter Parental PIN
            </Text>
            <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
              Enter your PIN to leave the Kids profile.
            </Text>
            <TextInput
              value={profilePinDraft}
              onChangeText={setProfilePinDraft}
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
            {profilePinError ? (
              <Text style={{ color: "#f87171", fontSize: 11.5 }}>
                {profilePinError}
              </Text>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setProfilePinPrompt(null)}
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
                  const targetId = profilePinPrompt;
                  if (!targetId) return;
                  if (!verifyParentalPin(profilePinDraft, parentalPinHash)) {
                    setProfilePinError("Wrong PIN. Kids profile stays active.");
                    return;
                  }
                  const target = bhavinProfiles.find((p) => p.id === targetId);
                  selectBhavinProfile(targetId);
                  setProfilePinPrompt(null);
                  setProfilePinDraft("");
                  setProfilePinError(null);
                  if (target) {
                    setProfileMsg(
                      `Switched to ${target.name}${target.kids ? " · Kids mode: adult content locked" : ""}`,
                    );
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

      <BhavinConnectModal
        visible={showConnectModal}
        onClose={() => setShowConnectModal(false)}
      />

      {isAdmin && (
        <BhavinBrowserModal
          service={activeService}
          onClose={() => setActiveService(null)}
        />
      )}
      {isAdmin && (
        <BhavinHubModal
          visible={showIrModal}
          track={playingTrack ?? null}
          initialTab="ir"
          onClose={() => setShowIrModal(false)}
        />
      )}
    </View>
  );
}
