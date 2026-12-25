import * as ScreenOrientation from "expo-screen-orientation";
import AudioLines from "lucide-react-native/icons/audio-lines";
import BookHeadphones from "lucide-react-native/icons/book-headphones";
import Captions from "lucide-react-native/icons/captions";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Circle from "lucide-react-native/icons/circle";
import Download from "lucide-react-native/icons/download";
import Layers from "lucide-react-native/icons/layers";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Minimize2 from "lucide-react-native/icons/minimize-2";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import SkipForward from "lucide-react-native/icons/skip-forward";
import Square from "lucide-react-native/icons/square";
import Timer from "lucide-react-native/icons/timer";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Dimensions,
  FlatList,
  Linking,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  type BhavinPlayerAspectMode,
  type BhavinPlayerEvent,
  type BhavinPlayerTrackItem,
  BhavinPlayerView,
  enterBhavinPipMode,
  getBhavinPvrStatus,
  startBhavinPvrRecording,
  stopBhavinPvrRecording,
} from "@/modules/bhavin-player";
import { setImmersiveFullscreen } from "@/modules/bhavin-webview";
import { sendBhavinHaWebhook } from "@/services/bhavinHomeAssistant";
import {
  decideLiveFreezeRecovery,
  LIVE_FREEZE_HEALTHY_RESET_MS,
} from "@/services/bhavinLiveFreeze";
import { getBhavinMaSession } from "@/services/bhavinMa";
import {
  BHAVIN_IPTV_USER_AGENT,
  type BhavinCinemaSubtitle,
  describeStreamRoute,
  iosHlsVariantUrl,
  wrapBhavinVpnStreamUrl,
} from "@/services/bhavinMediaHub";
import { classifyBhavinPlaybackError } from "@/services/bhavinNetworkDiagnostics";
import { resolveActiveSkipPrompt } from "@/services/bhavinSkipSegments";
import {
  findTrackByLanguage,
  languageMatchesPreference,
  languagePreferenceFromTrack,
  streamHealthLine,
} from "@/services/bhavinTonight";
import { fetchIntroDbSegments, type IntroDbSegments } from "@/services/introDb";
import { pause as pauseMusicPlayer } from "@/services/player";
import useAuth from "@/stores/auth";
import useBhavinSettings from "@/stores/bhavinSettings";

export interface BhavinPlayableSource {
  url: string;
  label: string;
  subtitle?: string;
  quality?: string;
  headers?: Record<string, string>;
}

interface BhavinNativePlayerModalProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  isLive: boolean;
  sources: BhavinPlayableSource[];
  initialSourceIdx?: number;
  startPositionMs?: number;
  externalSubtitles?: BhavinCinemaSubtitle[];
  imdbId?: string;
  season?: number;
  episode?: number;
  nextEpisodeLabel?: string;
  onPlayNextEpisode?: () => void;
  liveMatchOverlay?: {
    league: string;
    homeTeam: string;
    awayTeam: string;
    homeScore: string;
    awayScore: string;
    statusText: string;
  } | null;
  recentChannels?: { id: string; name: string }[];
  onSelectRecentChannel?: (channelId: string) => void;
  onChannelStep?: (delta: -1 | 1) => void;
  /** Live TV channel directory (grouped) for the double-tap category list. */
  channelDirectory?: { id: string; name: string; group: string }[];
  onSelectChannel?: (channelId: string) => void;
  /** Refetch the live channel list when the directory is empty. */
  onRequestChannels?: () => void;
  onProgressSave?: (positionMs: number, durationMs: number) => void;
  /** Live playback progress (throttled) for Trakt scrobbling. */
  onScrobble?: (positionMs: number, durationMs: number) => void;
  onClose: () => void;
}

type DrawerMode =
  | "none"
  | "sources"
  | "audio"
  | "subtitles"
  | "speed"
  | "sleep";

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Nuvio-style violet accent on iPhone/iPad; Android keeps emerald.
const PLAYER_ACCENT = Platform.OS === "ios" ? "#8b7bff" : "#10b981";
const PLAYER_ACCENT_SOFT = Platform.OS === "ios" ? "#262052" : "#12352c";
const PLAYER_ACCENT_TEXT = Platform.OS === "ios" ? "#c4b5fd" : "#6ee7b7";

export default function BhavinNativePlayerModal({
  visible,
  title,
  subtitle,
  isLive,
  sources,
  initialSourceIdx = 0,
  startPositionMs = 0,
  externalSubtitles = [],
  imdbId,
  season,
  episode,
  nextEpisodeLabel,
  onPlayNextEpisode,
  liveMatchOverlay,
  recentChannels = [],
  onSelectRecentChannel,
  onChannelStep,
  channelDirectory = [],
  onSelectChannel,
  onRequestChannels,
  onProgressSave,
  onScrobble,
  onClose,
}: BhavinNativePlayerModalProps) {
  const defaultAspect = useBhavinSettings((s) => s.videoAspectMode);
  const autoBackup = useBhavinSettings((s) => s.iptvAutoBackup);
  const recordIptvStreamHealth = useBhavinSettings(
    (s) => s.recordIptvStreamHealth,
  );
  const autoReconnect = useBhavinSettings((s) => s.iptvAutoReconnect);
  const showFrameRate = useBhavinSettings((s) => s.iptvShowFrameRate);
  const timeshiftEnabled = useBhavinSettings((s) => s.iptvTimeshiftEnabled);
  const afrEnabled = useBhavinSettings((s) => s.afrEnabled);
  const haWebhookEnabled = useBhavinSettings((s) => s.haWebhookEnabled);
  const haWebhookUrl = useBhavinSettings((s) => s.haWebhookUrl);
  const autoSkipIntro = useBhavinSettings((s) => s.autoSkipIntro);
  const autoSkipRecap = useBhavinSettings((s) => s.autoSkipRecap);
  const autoSkipOutro = useBhavinSettings((s) => s.autoSkipOutro);
  const nextEpisodeAutoPlay = useBhavinSettings((s) => s.nextEpisodeAutoPlay);
  const subtitleSize = useBhavinSettings((s) => s.subtitleSize);
  const setSubtitleSize = useBhavinSettings((s) => s.setSubtitleSize);
  const subtitleColor = useBhavinSettings((s) => s.subtitleColor);
  const setSubtitleColor = useBhavinSettings((s) => s.setSubtitleColor);
  const subtitleBgOpacity = useBhavinSettings((s) => s.subtitleBgOpacity);
  const setSubtitleBgOpacity = useBhavinSettings((s) => s.setSubtitleBgOpacity);
  const customUserAgent = useBhavinSettings((s) => s.iptvCustomUserAgent);
  const vpnMode = useBhavinSettings((s) => s.vpnMode);
  const vpnAllowLan = useBhavinSettings((s) => s.vpnAllowLan);
  const cinemaPreferHindiAudio = useBhavinSettings(
    (s) => s.cinemaPreferHindiAudio,
  );
  const preferredLanguages = useBhavinSettings((s) => s.preferredLanguages);
  const savedSpeed = useBhavinSettings((s) => s.playerPlaybackSpeed);
  const setSavedSpeed = useBhavinSettings((s) => s.setPlayerPlaybackSpeed);
  const savedSubtitleLanguage = useBhavinSettings(
    (s) => s.playerSubtitleLanguage,
  );
  const setSavedSubtitleLanguage = useBhavinSettings(
    (s) => s.setPlayerSubtitleLanguage,
  );
  const savedAudioLanguage = useBhavinSettings((s) => s.playerAudioLanguage);
  const setSavedAudioLanguage = useBhavinSettings(
    (s) => s.setPlayerAudioLanguage,
  );
  // Remembered audio language first, then the language profile order.
  const preferredAudioLangsCsv = useMemo(
    () =>
      [
        ...new Set([savedAudioLanguage, ...preferredLanguages].filter(Boolean)),
      ].join(","),
    [savedAudioLanguage, preferredLanguages],
  );
  const savedSpeedRef = useRef(savedSpeed);
  savedSpeedRef.current = savedSpeed;
  const authUsername = useAuth((s) => s.username);
  const authPassword = useAuth((s) => s.password);
  // MA session token authenticates /subsonic/bhavin/* (VPN proxy + bridge
  // streams). It is refreshed whenever the modal opens or credentials change.
  const [maToken, setMaToken] = useState("");
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void getBhavinMaSession().then((session) => {
      if (!cancelled) setMaToken(session?.token ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [visible, authUsername, authPassword]);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinLeft, setSleepMinLeft] = useState<number>(0);
  const [isRecording, setIsRecording] = useState(false);
  const lastScrobbleRef = useRef({ at: 0, posMs: 0 });
  useEffect(() => {
    if (visible) lastScrobbleRef.current = { at: 0, posMs: 0 };
  }, [visible, title]);
  const haWebhookRef = useRef({ enabled: false, url: "" });
  haWebhookRef.current = {
    enabled: haWebhookEnabled,
    url: haWebhookUrl.trim(),
  };
  useEffect(() => {
    const { enabled, url } = haWebhookRef.current;
    if (!enabled || !url || !visible || !title) return;
    void sendBhavinHaWebhook(url, "playback_started", {
      title,
      is_live: isLive,
    });
    return () => {
      void sendBhavinHaWebhook(url, "playback_stopped", {
        title,
        is_live: isLive,
      });
    };
  }, [visible, title, isLive]);
  const [recStats, setRecStats] = useState<{ mb: string; sec: number }>({
    mb: "0.0",
    sec: 0,
  });
  const [skipSegments, setSkipSegments] = useState<IntroDbSegments | null>(
    null,
  );
  const [audioOnly, setAudioOnly] = useState(false);
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const autoSkippedRef = useRef<Set<string>>(new Set());
  const autoPlayedNextRef = useRef(false);

  const [sourceIdx, setSourceIdx] = useState(initialSourceIdx);
  // iOS live route retry chain index (HLS/direct/VPN variants of one source).
  const [routeIdx, setRouteIdx] = useState(0);
  const [vpnFailedSourceUrl, setVpnFailedSourceUrl] = useState<string | null>(
    null,
  );
  const routeIdxRef = useRef(0);
  const routeSuccessShownRef = useRef(false);
  const [aspectMode, setAspectMode] =
    useState<BhavinPlayerAspectMode>(defaultAspect);
  const [showHud, setShowHud] = useState(true);
  const [drawer, setDrawer] = useState<DrawerMode>("none");
  // Double-tap channel list overlay (grouped by category).
  const [channelOverlay, setChannelOverlay] = useState(false);
  const [channelGroup, setChannelGroup] = useState("ALL");
  const lastTapAtRef = useRef(0);
  const [command, setCommand] = useState("");
  const [isPlaying, setIsPlaying] = useState(true);
  // User-intended pause (live timeshift). Distinct from native isPlaying,
  // which is also false while buffering: the stall watchdog / failover must
  // never fire while the user has deliberately paused or rewound live TV.
  const [userPaused, setUserPaused] = useState(false);
  const userPausedRef = useRef(false);
  const lastLiveSeekAtRef = useRef(0);
  const [liveOffsetMs, setLiveOffsetMs] = useState(-1);
  const [isBuffering, setIsBuffering] = useState(true);
  const [positionMs, setPositionMs] = useState(startPositionMs);
  const [durationMs, setDurationMs] = useState(0);
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  const scrubBarWidthRef = useRef(0);
  const scrubMsRef = useRef<number | null>(null);
  const slateSkippedUrlRef = useRef<string>("");
  const [hudTick, setHudTick] = useState(0);
  const [videoInfo, setVideoInfo] = useState("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [speed, setSpeed] = useState(savedSpeed);
  // Stream-health counters for the plain-English status line.
  const [bufferCount, setBufferCount] = useState(0);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [activeExtSubUrl, setActiveExtSubUrl] = useState<string | undefined>(
    undefined,
  );
  const [resumeOffsetMs, setResumeOffsetMs] = useState(startPositionMs);

  const [audioTracks, setAudioTracks] = useState<BhavinPlayerTrackItem[]>([]);
  const [videoTracks, setVideoTracks] = useState<BhavinPlayerTrackItem[]>([]);
  const [subTracks, setSubTracks] = useState<BhavinPlayerTrackItem[]>([]);

  const cmdSeqRef = useRef(0);
  const failCountRef = useRef(0);
  // Per-open health recording guards: one success / one failure per source
  // URL, so progress ticks and repeated watchdog fires cannot spam the
  // persisted health store. Reset when the modal opens a channel.
  const healthRecordedRef = useRef<Set<string>>(new Set());
  const consecutiveChannelFailsRef = useRef(0);
  const keepBannerOnNextResetRef = useRef(false);
  const prevBufferingRef = useRef(true);
  const hasPlayedRef = useRef(false);
  const audioLangAppliedKeyRef = useRef("");
  const subtitleLangAppliedKeyRef = useRef("");
  const posRef = useRef(startPositionMs);
  const durRef = useRef(0);
  // Live freeze watchdog: wall times of last position / rendered-frame
  // advance. The buffering watchdog below cannot see a READY-state freeze
  // (dead proxy socket, decoder stall with audio continuing), so this
  // tracks advance directly. See services/bhavinLiveFreeze.ts.
  const freezeLastPosAtRef = useRef(Date.now());
  const freezeLastPosValueRef = useRef(-1);
  const freezeLastFrameAtRef = useRef(Date.now());
  const freezeLastFrameValueRef = useRef(-1);
  const freezeFrameSeenRef = useRef(false);
  const freezeRouteStartedAtRef = useRef(Date.now());
  const freezeLastRecoveryAtRef = useRef(0);
  const freezeConsecutiveRef = useRef(0);
  const freezeHealthySinceRef = useRef<number | null>(null);
  const freezeFpsRef = useRef(0);
  const nativePlayWhenReadyRef = useRef(true);
  const freezeEffectUrlRef = useRef("");
  // Cinema / VOD auto-switcher: when playback has started but the position
  // stops moving (dead source, silent AVPlayer/ExoPlayer hang), move to the
  // next stream automatically — same idea as the live freeze watchdog.
  const vodLastPosAtRef = useRef(Date.now());
  const vodLastPosValueRef = useRef(-1);
  const resetVodWatch = useCallback(() => {
    vodLastPosAtRef.current = Date.now();
    vodLastPosValueRef.current = -1;
  }, []);
  const resetFreezeWatch = useCallback(() => {
    const now = Date.now();
    freezeLastPosAtRef.current = now;
    freezeLastPosValueRef.current = -1;
    freezeLastFrameAtRef.current = now;
    freezeLastFrameValueRef.current = -1;
    freezeFrameSeenRef.current = false;
    freezeRouteStartedAtRef.current = now;
    freezeHealthySinceRef.current = null;
  }, []);

  const sendCmd = useCallback((body: string) => {
    cmdSeqRef.current += 1;
    setCommand(`${cmdSeqRef.current}:${body}`);
  }, []);

  const togglePlayPause = useCallback(() => {
    const nextPaused = !userPausedRef.current;
    userPausedRef.current = nextPaused;
    setUserPaused(nextPaused);
    setIsPlaying(!nextPaused);
    // Resuming from a deliberate pause must not look like a freeze.
    if (!nextPaused) resetFreezeWatch();
    sendCmd(nextPaused ? "pause" : "play");
  }, [sendCmd, resetFreezeWatch]);

  const seekByLive = useCallback(
    (deltaMs: number) => {
      lastLiveSeekAtRef.current = Date.now();
      sendCmd(`seekBy:${deltaMs}`);
    },
    [sendCmd],
  );

  // Reset state whenever modal opens or content/channel changes
  useEffect(() => {
    if (!visible) {
      consecutiveChannelFailsRef.current = 0;
      return;
    }
    try {
      pauseMusicPlayer();
    } catch {
      // ignore
    }
    setSourceIdx(initialSourceIdx);
    setRouteIdx(0);
    routeIdxRef.current = 0;
    routeSuccessShownRef.current = false;
    setAspectMode(defaultAspect);
    setDrawer("none");
    setChannelOverlay(false);
    setChannelGroup("ALL");
    lastTapAtRef.current = 0;
    setShowHud(true);
    setUserPaused(false);
    userPausedRef.current = false;
    setLiveOffsetMs(-1);
    setIsBuffering(true);
    if (keepBannerOnNextResetRef.current) {
      // Auto channel-skip after failures: keep health counters running.
      keepBannerOnNextResetRef.current = false;
    } else {
      setStatusBanner(null);
      consecutiveChannelFailsRef.current = 0;
      setBufferCount(0);
      setReconnectCount(0);
    }
    prevBufferingRef.current = true;
    hasPlayedRef.current = false;
    audioLangAppliedKeyRef.current = "";
    subtitleLangAppliedKeyRef.current = "";
    // Remembered playback speed, not a reset to 1x.
    setSpeed(savedSpeedRef.current || 1);
    setAudioOnly(false);
    setUpNextDismissed(false);
    autoPlayedNextRef.current = false;
    setActiveExtSubUrl(undefined);
    setResumeOffsetMs(startPositionMs);
    setPositionMs(startPositionMs);
    posRef.current = startPositionMs;
    failCountRef.current = 0;
    healthRecordedRef.current = new Set();
    freezeConsecutiveRef.current = 0;
    freezeLastRecoveryAtRef.current = 0;
    resetVodWatch();
    resetFreezeWatch();
  }, [
    visible,
    title,
    initialSourceIdx,
    defaultAspect,
    startPositionMs,
    resetVodWatch,
    resetFreezeWatch,
  ]);

  // Fix PiP exit stopping playback: whenever returning from Android PiP (AppState active
  // or window expanding back from tiny PiP dimensions), rebind ExoPlayer surface & resume!
  const inPipRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      inPipRef.current = false;
      return;
    }
    const subApp = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        // JS timers pause in background/PiP; stale advance timestamps from
        // before would otherwise read as an instant freeze on return.
        resetFreezeWatch();
        setImmersiveFullscreen(true);
        sendCmd("resumeFromPip");
        inPipRef.current = false;
      }
    });
    const subDim = Dimensions.addEventListener(
      "change",
      ({ window }: { window: { width: number; height: number } }) => {
        const tinyPip = window.width < 420 && window.height < 320;
        if (tinyPip) {
          inPipRef.current = true;
        } else if (inPipRef.current) {
          inPipRef.current = false;
          setImmersiveFullscreen(true);
          sendCmd("resumeFromPip");
          setTimeout(() => sendCmd("resumeFromPip"), 220);
        }
      },
    );
    return () => {
      subApp.remove();
      subDim.remove();
    };
  }, [visible, sendCmd, resetFreezeWatch]);

  // Immersive landscape fullscreen ignoring camera hole/notch
  useEffect(() => {
    if (!visible) {
      setImmersiveFullscreen(false);
      return;
    }
    setImmersiveFullscreen(true);
    void ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE,
    ).catch(() => {});
    return () => {
      setImmersiveFullscreen(false);
      void ScreenOrientation.unlockAsync().catch(() => {});
    };
  }, [visible]);

  const activeSource = sources[sourceIdx] ?? sources[0] ?? null;
  // Ordered playback routes for the active source. Android/ExoPlayer plays
  // the raw stream (incl. MPEG-TS) — but a progressive TS window is not
  // seekable in ExoPlayer, so pause/rewind timeshift silently did nothing.
  // With timeshift enabled Android therefore tries the panel's HLS variant
  // first (seekable DVR window) and falls back to raw TS on error/stall via
  // the route chain below. Timeshift off keeps low-latency raw TS only.
  // iOS/AVPlayer cannot play raw TS and panels often whitelist only the
  // Android player's UA, so iOS tries: HLS variant (respecting VPN mode) →
  // original (respecting VPN mode) → HLS via VPN proxy → HLS direct →
  // original direct. Deduped, capped, advanced on error/stall before the
  // existing backup-source / next-channel failover.
  const playRoutes = useMemo<string[]>(() => {
    const raw = activeSource?.url ?? "";
    if (!raw) return [];
    const wrap = (u: string) =>
      wrapBhavinVpnStreamUrl(
        u,
        vpnMode,
        vpnAllowLan,
        authUsername,
        authPassword,
        maToken,
      );
    if (!isLive) {
      // Cinema / VOD / DVR: VPN when it is on, with the direct URL as the
      // fallback route (local file:// URLs are returned untouched by wrap).
      return [...new Set([wrap(raw), raw].filter(Boolean))];
    }
    const hls = iosHlsVariantUrl(raw);
    if (Platform.OS !== "ios") {
      // Android/ExoPlayer: timeshift-on starts with the seekable HLS variant,
      // then raw TS. Every VPN route is followed by its direct twin, so a
      // tunnel that fails or is blocked by the provider falls back to direct
      // playback instead of dead-ending ("VPN not working" before).
      const bases = timeshiftEnabled && hls ? [hls, raw] : [raw];
      // Direct HLS (the fastest route) goes first, then the VPN routes and
      // the remaining direct fallbacks.
      const routes =
        timeshiftEnabled && hls
          ? [hls, ...bases.map(wrap), ...bases]
          : [...bases.map(wrap), ...bases];
      return [...new Set(routes.filter(Boolean))];
    }
    // iOS/AVPlayer: HLS variant first when available (raw TS does not play),
    // then raw, each wrapped per the VPN setting with its direct twin after
    // it so a failed tunnel never dead-ends Live TV.
    const bases = hls ? [hls, raw] : [raw];
    return [...new Set([...bases.map(wrap), ...bases].filter(Boolean))];
  }, [
    activeSource?.url,
    isLive,
    timeshiftEnabled,
    vpnMode,
    vpnAllowLan,
    authUsername,
    authPassword,
    maToken,
  ]);
  const effectivePlayUrl =
    playRoutes[Math.min(routeIdx, Math.max(0, playRoutes.length - 1))] ?? "";
  const usingHttpsRelay =
    Boolean(effectivePlayUrl) && effectivePlayUrl !== activeSource?.url;
  const vpnFallbackActive =
    vpnMode !== "off" &&
    !usingHttpsRelay &&
    Boolean(activeSource?.url) &&
    /^https?:\/\//i.test(activeSource?.url ?? "") &&
    vpnFailedSourceUrl === activeSource?.url;
  const headersJson = useMemo(() => {
    const merged: Record<string, string> = { ...(activeSource?.headers ?? {}) };
    if (isLive && !merged["User-Agent"]) {
      // Always present the UA panels accept from the working Android player
      // (or the user's custom UA) — AVPlayer's default UA gets blocked.
      merged["User-Agent"] = customUserAgent.trim() || BHAVIN_IPTV_USER_AGENT;
    }
    // Only send the MA token to bhavin.lat (never to third-party panels).
    if (maToken && /bhavin\.lat/i.test(effectivePlayUrl)) {
      const hasAuth = Object.keys(merged).some(
        (k) => k.toLowerCase() === "authorization",
      );
      if (!hasAuth) merged.Authorization = `Bearer ${maToken}`;
    }
    return JSON.stringify(merged);
  }, [
    activeSource?.headers,
    isLive,
    customUserAgent,
    effectivePlayUrl,
    maToken,
  ]);

  // Auto-apply remembered playback speed once the native view has the
  // stream (and again after a source/route switch, where rate resets).
  useEffect(() => {
    // Speed is a VOD control (hidden for live), so never apply it to live.
    if (!visible || isLive || !effectivePlayUrl || speed === 1) return;
    const timer = setTimeout(() => sendCmd(`speed:${speed}`), 700);
    return () => clearTimeout(timer);
  }, [visible, isLive, effectivePlayUrl, speed, sendCmd]);

  // Fetch IntroDB Skip Intro / Recap / Outro timestamps for Cinema & Series
  useEffect(() => {
    autoSkippedRef.current.clear();
    setSkipSegments(null);
    if (!visible || isLive || !imdbId) return;
    let cancelled = false;
    void fetchIntroDbSegments({ imdbId, season, episode }).then((seg) => {
      if (!cancelled) setSkipSegments(seg);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, isLive, imdbId, season, episode]);

  // Poll live PVR recording size/duration while recording
  useEffect(() => {
    if (!isRecording) return;
    const id = setInterval(() => {
      const st = getBhavinPvrStatus();
      setRecStats({
        mb: (st.bytes / (1024 * 1024)).toFixed(1),
        sec: st.durationSec,
      });
      if (!st.active) setIsRecording(false);
    }, 1500);
    return () => clearInterval(id);
  }, [isRecording]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      const res = stopBhavinPvrRecording();
      setIsRecording(false);
      const mb = (res.bytes / (1024 * 1024)).toFixed(1);
      setStatusBanner(
        `PVR Saved (${mb} MB · ${res.durationSec}s) · Watch in TV & Film → DVR`,
      );
      setTimeout(() => setStatusBanner(null), 5000);
    } else if (activeSource?.url) {
      const ok = startBhavinPvrRecording(activeSource.url, headersJson, title);
      if (ok) {
        setIsRecording(true);
        setRecStats({ mb: "0.0", sec: 0 });
        setStatusBanner(`Recording ${title} to Movies/BhavinPVR...`);
        setTimeout(() => setStatusBanner(null), 3000);
      }
    }
  }, [isRecording, activeSource?.url, headersJson, title]);

  // Active IntroDB skip window (incl. skip-to-post-credits) at position
  const activeSkipPrompt = useMemo(
    () =>
      isLive
        ? null
        : resolveActiveSkipPrompt(skipSegments, positionMs, {
            autoSkipIntro,
            autoSkipRecap,
            autoSkipOutro,
          }),
    [
      isLive,
      skipSegments,
      positionMs,
      autoSkipIntro,
      autoSkipRecap,
      autoSkipOutro,
    ],
  );

  // Auto-skip intro/recap/outro seamlessly when enabled
  useEffect(() => {
    if (!visible || !activeSkipPrompt?.auto) return;
    if (autoSkippedRef.current.has(activeSkipPrompt.key)) return;
    autoSkippedRef.current.add(activeSkipPrompt.key);
    sendCmd(`seek:${activeSkipPrompt.endMs}`);
    setStatusBanner(`Auto-skipped ${activeSkipPrompt.key} (IntroDB)`);
    setTimeout(() => setStatusBanner(null), 2500);
  }, [visible, activeSkipPrompt, sendCmd]);

  const handleClose = useCallback(() => {
    if (!isLive && onProgressSave && posRef.current > 5000) {
      onProgressSave(posRef.current, durRef.current);
    }
    setAudioOnly(false);
    setImmersiveFullscreen(false);
    void ScreenOrientation.unlockAsync().catch(() => {});
    setSleepEndAt(null);
    onClose();
  }, [isLive, onProgressSave, onClose]);

  // OTT Navigator Audio-Only Live TV toggle (disables video decoder to save battery & mobile data)
  const toggleAudioOnly = useCallback(() => {
    setAudioOnly((prev) => {
      const next = !prev;
      sendCmd(next ? "videoEnabled:false" : "videoEnabled:true");
      setStatusBanner(
        next
          ? "Audio-Only TV Mode (Video off · saves battery & data)"
          : "Live Video restored",
      );
      setTimeout(() => setStatusBanner(null), 2800);
      return next;
    });
  }, [sendCmd]);

  // Nuvio Next Episode Auto-Play Countdown (last 22 seconds of episode)
  const upNextSecLeft = useMemo(() => {
    if (
      isLive ||
      !nextEpisodeLabel ||
      !onPlayNextEpisode ||
      upNextDismissed ||
      durationMs < 60000 ||
      positionMs < 15000
    ) {
      return null;
    }
    const remMs = durationMs - positionMs;
    if (remMs <= 22000 && remMs > 0) {
      return Math.max(1, Math.ceil(remMs / 1000));
    }
    return null;
  }, [
    isLive,
    nextEpisodeLabel,
    onPlayNextEpisode,
    upNextDismissed,
    durationMs,
    positionMs,
  ]);

  // TiviMate / Symfonium Sleep Timer countdown
  useEffect(() => {
    if (!visible || !sleepEndAt) {
      setSleepMinLeft(0);
      return;
    }
    const tick = () => {
      const rem = sleepEndAt - Date.now();
      if (rem <= 0) {
        setSleepEndAt(null);
        handleClose();
      } else {
        setSleepMinLeft(Math.ceil(rem / 60000));
      }
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, [visible, sleepEndAt, handleClose]);

  const switchSource = useCallback(
    (nextIdx: number, reason?: string) => {
      if (nextIdx < 0 || nextIdx >= sources.length) return;
      if (!isLive && posRef.current > 2000) {
        setResumeOffsetMs(posRef.current);
      }
      setUserPaused(false);
      userPausedRef.current = false;
      setLiveOffsetMs(-1);
      setSourceIdx(nextIdx);
      setRouteIdx(0);
      routeIdxRef.current = 0;
      routeSuccessShownRef.current = false;
      setIsBuffering(true);
      setDrawer("none");
      setStatusBanner(
        reason ?? `Switched to ${sources[nextIdx]?.label ?? "source"}`,
      );
      setTimeout(() => setStatusBanner(null), 3000);
      resetVodWatch();
      resetFreezeWatch();
    },
    [sources, isLive, resetVodWatch, resetFreezeWatch],
  );

  const triggerAutoFailover = useCallback(
    (errLabel: string) => {
      // Never fail over / skip channel while the user has paused (timeshift):
      // a paused live stream buffering or erroring is not a dead channel.
      if (userPausedRef.current) {
        setIsBuffering(false);
        setStatusBanner(`${errLabel} — paused, tap Play to resume.`);
        return;
      }
      // Layer 0 (live): same source, next route (HLS/direct/VPN variant)
      // before touching backup sources — format/UA blocks are route-specific.
      // Android uses this too now: HLS (timeshift) → raw TS fallback.
      // Applies to Live TV and Cinema/VOD alike: a failed VPN route falls back
      // to the direct route of the same source before trying backups.
      if (routeIdxRef.current + 1 < playRoutes.length) {
        const failedRoute = playRoutes[routeIdxRef.current] ?? "";
        const vpnFailed = failedRoute.includes("/bhavin/vpn-stream")
          ? " — HTTPS relay failed"
          : "";
        if (failedRoute.includes("/bhavin/vpn-stream")) {
          setVpnFailedSourceUrl(sources[sourceIdx]?.url ?? null);
        }
        const nextRoute = routeIdxRef.current + 1;
        routeIdxRef.current = nextRoute;
        setReconnectCount((c) => c + 1);
        setRouteIdx(nextRoute);
        setIsBuffering(true);
        resetVodWatch();
        setStatusBanner(
          `${errLabel}${vpnFailed} — trying route ${nextRoute + 1}/${playRoutes.length}: ${describeStreamRoute(playRoutes[nextRoute] ?? "")}…`,
        );
        return;
      }
      // Every route for this source failed (error, stall timeout or freeze
      // escalation): demote the link in the persisted health store so a
      // working provider leads next time. Route-only failures above do not
      // count against the provider.
      if (isLive) {
        const deadUrl = sources[sourceIdx]?.url;
        if (deadUrl && !healthRecordedRef.current.has(`fail:${deadUrl}`)) {
          healthRecordedRef.current.add(`fail:${deadUrl}`);
          recordIptvStreamHealth(deadUrl, false);
        }
      }
      // Layer 1: Try all remaining verified backups of the current channel/movie first
      if (
        autoBackup &&
        sources.length > 1 &&
        failCountRef.current < sources.length - 1
      ) {
        failCountRef.current += 1;
        setReconnectCount((c) => c + 1);
        const nextIdx = (sourceIdx + 1) % sources.length;
        switchSource(
          nextIdx,
          `${errLabel} — switching to ${sources[nextIdx]?.label ?? `Backup #${nextIdx}`}...`,
        );
        return;
      }

      // Layer 2: For Live TV, if every backup of this channel failed (401 or other error),
      // automatically switch to the next live channel (capped at 10 consecutive skips).
      // iOS: stay on the channel with the error visible instead of skipping
      // away — systemic route failures would otherwise burn through channels.
      if (
        Platform.OS !== "ios" &&
        isLive &&
        onChannelStep &&
        consecutiveChannelFailsRef.current < 10
      ) {
        consecutiveChannelFailsRef.current += 1;
        setReconnectCount((c) => c + 1);
        keepBannerOnNextResetRef.current = true;
        setStatusBanner(
          `${errLabel} on ${title} — auto-switching to next channel...`,
        );
        setTimeout(() => {
          onChannelStep(1);
        }, 350);
        return;
      }

      setIsBuffering(false);
      setStatusBanner(
        `${errLabel}. Tap ${isLive ? "Backups" : "Video"} or CH+ to try another stream.`,
      );
    },
    [
      autoBackup,
      sources,
      sourceIdx,
      switchSource,
      isLive,
      onChannelStep,
      title,
      playRoutes,
      recordIptvStreamHealth,
      resetVodWatch,
    ],
  );

  // Auto-hide full-screen HUD in 5 seconds (stays visible while dragging scrub bar or drawer is open)
  useEffect(() => {
    if (!visible || !showHud || drawer !== "none" || scrubMs !== null) return;
    const timer = setTimeout(() => setShowHud(false), 5000);
    return () => clearTimeout(timer);
  }, [visible, showHud, drawer, scrubMs, hudTick]);

  // Smooth draggable + tappable timeline scrubber for Nuvio 4K Movies & DVR Recordings
  const scrubPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (ev) => {
          const w = scrubBarWidthRef.current;
          const dur = durRef.current;
          if (w <= 0 || dur <= 0) return;
          const frac = Math.max(0, Math.min(1, ev.nativeEvent.locationX / w));
          const target = Math.round(frac * dur);
          scrubMsRef.current = target;
          setScrubMs(target);
        },
        onPanResponderMove: (ev) => {
          const w = scrubBarWidthRef.current;
          const dur = durRef.current;
          if (w <= 0 || dur <= 0) return;
          const frac = Math.max(0, Math.min(1, ev.nativeEvent.locationX / w));
          const target = Math.round(frac * dur);
          scrubMsRef.current = target;
          setScrubMs(target);
        },
        onPanResponderRelease: () => {
          const target = scrubMsRef.current;
          scrubMsRef.current = null;
          setScrubMs(null);
          setHudTick((t) => t + 1);
          if (typeof target === "number" && target >= 0) {
            posRef.current = target;
            setPositionMs(target);
            sendCmd(`seek:${target}`);
          }
        },
        onPanResponderTerminate: () => {
          scrubMsRef.current = null;
          setScrubMs(null);
        },
      }),
    [sendCmd],
  );

  // Buffering stall watchdog: live 9s, movies 14s (AVPlayer hangs on MKV
  // without an error event, so VOD needs this to fail over to next source).
  useEffect(() => {
    // User-paused (timeshift) live TV may sit in BUFFERING indefinitely
    // (seek while paused, paused during load) — that must not fail over.
    if (!visible || userPaused || !isBuffering || !activeSource?.url) return;
    // A deliberate seek-back re-buffers from the DVR window; give it longer
    // than a cold-start stall before failing over and losing the position.
    const seekGraceMs =
      isLive && Date.now() - lastLiveSeekAtRef.current < 15000
        ? 25000
        : // A freeze-watchdog reload of the same route gets time to
          // reconnect before this watchdog escalates to route/backup.
          isLive && Date.now() - freezeLastRecoveryAtRef.current < 30000
          ? 20000
          : 9000;
    const timer = setTimeout(
      () => {
        triggerAutoFailover("Stream timeout");
      },
      isLive ? seekGraceMs : 14000,
    );
    return () => clearTimeout(timer);
  }, [
    visible,
    userPaused,
    isLive,
    isBuffering,
    activeSource?.url,
    sourceIdx,
    // Restart the stall timer for each iOS route attempt.
    effectivePlayUrl,
    triggerAutoFailover,
  ]);

  // Freeze watchdog: position/frame not advancing while live and not
  // user-paused (incl. no progress events at all — this interval is
  // independent of native events). Recovery ladder: reload same
  // channel/route -> next route -> backup source -> backed-off reloads.
  // Never fights pause/timeshift (position advances when timeshifted-
  // playing; paused is exempt), an open drawer, or background/PiP.
  useEffect(() => {
    if (!visible || !isLive || !effectivePlayUrl) return;
    // Only a real route/source change resets the stale clocks; effect
    // re-runs from other deps (drawer, callbacks) must not, or a parent
    // re-render could keep postponing freeze detection forever.
    if (freezeEffectUrlRef.current !== effectivePlayUrl) {
      freezeEffectUrlRef.current = effectivePlayUrl;
      resetFreezeWatch();
    }
    const id = setInterval(() => {
      const now = Date.now();
      if (
        userPausedRef.current ||
        drawer !== "none" ||
        AppState.currentState !== "active" ||
        inPipRef.current ||
        !nativePlayWhenReadyRef.current
      ) {
        // Exempt right now: push the stale clocks forward so the end of
        // the exemption does not instantly read as a freeze.
        freezeLastPosAtRef.current = now;
        freezeLastFrameAtRef.current = now;
        freezeHealthySinceRef.current = null;
        return;
      }
      const advancing =
        now - freezeLastPosAtRef.current < 2000 &&
        (!freezeFrameSeenRef.current ||
          audioOnly ||
          now - freezeLastFrameAtRef.current < 2000);
      if (hasPlayedRef.current && advancing) {
        if (freezeHealthySinceRef.current === null) {
          freezeHealthySinceRef.current = now;
        } else if (
          now - freezeHealthySinceRef.current >=
          LIVE_FREEZE_HEALTHY_RESET_MS
        ) {
          freezeConsecutiveRef.current = 0;
          freezeHealthySinceRef.current = now;
        }
      } else if (now - freezeLastPosAtRef.current >= 3000) {
        freezeHealthySinceRef.current = null;
      }
      const decision = decideLiveFreezeRecovery({
        nowMs: now,
        lastPositionAdvanceAtMs: freezeLastPosAtRef.current,
        lastFrameAdvanceAtMs: freezeFrameSeenRef.current
          ? freezeLastFrameAtRef.current
          : null,
        frameSeen: freezeFrameSeenRef.current,
        fps: freezeFpsRef.current,
        audioOnly,
        userPaused: userPausedRef.current,
        isBuffering: prevBufferingRef.current,
        hasPlayed: hasPlayedRef.current,
        routeStartedAtMs: freezeRouteStartedAtRef.current,
        lastSeekAtMs: lastLiveSeekAtRef.current,
        lastRecoveryAtMs: freezeLastRecoveryAtRef.current,
        consecutiveRecoveries: freezeConsecutiveRef.current,
        hasNextRouteOrBackup:
          routeIdxRef.current + 1 < playRoutes.length ||
          (autoBackup &&
            sources.length > 1 &&
            failCountRef.current < sources.length - 1),
        autoReconnect,
        appActive: AppState.currentState === "active" && !inPipRef.current,
        drawerOpen: drawer !== "none",
      });
      if (decision.action === "none") return;
      const attempt = freezeConsecutiveRef.current + 1;
      freezeConsecutiveRef.current = attempt;
      freezeLastRecoveryAtRef.current = now;
      freezeHealthySinceRef.current = null;
      resetFreezeWatch();
      setIsBuffering(true);
      if (decision.action === "failover") {
        // Existing ladder: next route, then backup source.
        triggerAutoFailover("Frozen — reconnecting");
      } else {
        setReconnectCount((c) => c + 1);
        setStatusBanner(`Frozen — reconnecting… (attempt ${attempt})`);
        sendCmd("reload");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [
    visible,
    isLive,
    effectivePlayUrl,
    drawer,
    audioOnly,
    autoReconnect,
    autoBackup,
    playRoutes.length,
    sources.length,
    triggerAutoFailover,
    sendCmd,
    resetFreezeWatch,
  ]);

  // Cinema / VOD stuck-playback watchdog (auto-switcher): once playback has
  // begun, a position that does not advance for 15s means the stream is dead
  // (silent hang, no error/ended event) — fail over to the next stream.
  useEffect(() => {
    if (!visible || isLive || !effectivePlayUrl) return;
    const id = setInterval(() => {
      const now = Date.now();
      if (
        !hasPlayedRef.current ||
        userPausedRef.current ||
        AppState.currentState !== "active" ||
        inPipRef.current ||
        scrubMsRef.current !== null
      ) {
        vodLastPosAtRef.current = now;
        return;
      }
      if (
        vodLastPosValueRef.current < 0 ||
        now - vodLastPosAtRef.current < 15000
      ) {
        return;
      }
      vodLastPosAtRef.current = now;
      triggerAutoFailover("Playback stuck — switching stream");
    }, 2000);
    return () => clearInterval(id);
  }, [visible, isLive, effectivePlayUrl, triggerAutoFailover]);

  const handlePlayerEvent = useCallback(
    (ev: BhavinPlayerEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          positionMs?: number;
          durationMs?: number;
          isPlaying?: boolean;
          playWhenReady?: boolean;
          seekable?: boolean;
          liveOffsetMs?: number;
          isBuffering?: boolean;
          videoFrameMs?: number;
          width?: number;
          height?: number;
          fps?: number;
          mode?: BhavinPlayerAspectMode;
          audio?: BhavinPlayerTrackItem[];
          video?: BhavinPlayerTrackItem[];
          subtitles?: BhavinPlayerTrackItem[];
          httpStatus?: number;
          code?: string;
          message?: string;
          state?: string;
          key?: string;
        };
        if (msg.type === "progress") {
          const p = msg.positionMs ?? 0;
          const d = msg.durationMs ?? 0;
          // Freeze-watchdog advance tracking (live only).
          if (isLive) {
            const nowMs = Date.now();
            if (typeof msg.playWhenReady === "boolean") {
              nativePlayWhenReadyRef.current = msg.playWhenReady;
            }
            if (msg.fps && msg.fps > 0) freezeFpsRef.current = msg.fps;
            if (
              freezeLastPosValueRef.current < 0 ||
              p > freezeLastPosValueRef.current + 250 ||
              p < freezeLastPosValueRef.current - 5000
            ) {
              freezeLastPosValueRef.current = p;
              freezeLastPosAtRef.current = nowMs;
            }
            const frameMs = msg.videoFrameMs;
            if (typeof frameMs === "number" && frameMs >= 0) {
              if (
                !freezeFrameSeenRef.current ||
                frameMs > freezeLastFrameValueRef.current + 250 ||
                frameMs < freezeLastFrameValueRef.current - 5000
              ) {
                freezeFrameSeenRef.current = true;
                freezeLastFrameValueRef.current = frameMs;
                freezeLastFrameAtRef.current = nowMs;
              }
            }
          }
          if (!isLive) {
            const nowMs = Date.now();
            if (
              vodLastPosValueRef.current < 0 ||
              p > vodLastPosValueRef.current + 300 ||
              p < vodLastPosValueRef.current - 5000
            ) {
              vodLastPosValueRef.current = p;
              vodLastPosAtRef.current = nowMs;
            }
          }
          posRef.current = p;
          durRef.current = d;
          setPositionMs(p);
          setDurationMs(d);
          if (!isLive && onScrobble && d > 0 && p > 3000) {
            const nowMs = Date.now();
            const last = lastScrobbleRef.current;
            if (nowMs - last.at >= 15000 || Math.abs(p - last.posMs) >= 15000) {
              lastScrobbleRef.current = { at: nowMs, posMs: p };
              onScrobble(p, d);
            }
          }
          // Label reflects user intent: native isPlaying is false while
          // buffering, which flipped Pause→Play mid-stall and made the
          // button send a no-op "play" instead of pausing.
          setIsPlaying(!userPausedRef.current);
          if (typeof msg.liveOffsetMs === "number") {
            setLiveOffsetMs(msg.liveOffsetMs);
          }
          const bufferingNow = Boolean(msg.isBuffering);
          if (
            bufferingNow &&
            !prevBufferingRef.current &&
            hasPlayedRef.current
          ) {
            setBufferCount((c) => c + 1);
          }
          prevBufferingRef.current = bufferingNow;
          if (msg.isPlaying) hasPlayedRef.current = true;
          setIsBuffering(bufferingNow);
          if (msg.height && msg.height > 0) {
            const fpsStr =
              showFrameRate && msg.fps && msg.fps > 1
                ? ` · ${Math.round(msg.fps)}fps`
                : "";
            setVideoInfo(`${msg.height}p${fpsStr}`);
          }
          if (msg.isPlaying) {
            failCountRef.current = 0;
            consecutiveChannelFailsRef.current = 0;
            // Remember the working provider: this link leads next time.
            if (
              isLive &&
              activeSource?.url &&
              !healthRecordedRef.current.has(`ok:${activeSource.url}`)
            ) {
              healthRecordedRef.current.add(`ok:${activeSource.url}`);
              recordIptvStreamHealth(activeSource.url, true);
            }
            if (
              isLive &&
              routeIdxRef.current > 0 &&
              !routeSuccessShownRef.current
            ) {
              routeSuccessShownRef.current = true;
              setStatusBanner(
                `Playing ✓ via ${describeStreamRoute(effectivePlayUrl)} (route ${routeIdxRef.current + 1}/${playRoutes.length})`,
              );
              setTimeout(() => setStatusBanner(null), 4000);
            }
          }
          // Auto-detect & skip ElfHosted/Debrid "infringing_file" error slate videos (10-95s clip on a feature movie/episode)
          if (
            !isLive &&
            imdbId &&
            d > 4000 &&
            d < 95000 &&
            sources.length > 1 &&
            activeSource?.url &&
            slateSkippedUrlRef.current !== activeSource.url
          ) {
            slateSkippedUrlRef.current = activeSource.url;
            triggerAutoFailover("Debrid infringing_file slate skipped");
          }
        } else if (msg.type === "timeshiftUnavailable") {
          setStatusBanner(
            "Timeshift isn't available on this stream (no DVR window) — Pause still works, ● LIVE rejoins live.",
          );
          setTimeout(() => setStatusBanner(null), 4000);
        } else if (msg.type === "tracks") {
          setAudioTracks(msg.audio ?? []);
          setVideoTracks(msg.video ?? []);
          setSubTracks(msg.subtitles ?? []);
        } else if (msg.type === "aspectChanged" && msg.mode) {
          setAspectMode(msg.mode);
        } else if (msg.type === "state" && msg.state === "ended") {
          if (
            !isLive &&
            nextEpisodeAutoPlay &&
            !upNextDismissed &&
            onPlayNextEpisode &&
            !autoPlayedNextRef.current
          ) {
            autoPlayedNextRef.current = true;
            onPlayNextEpisode();
          }
        } else if (msg.type === "tv_key" && msg.key) {
          setHudTick((t) => t + 1);
          if (msg.key === "channel_up" && isLive && onChannelStep) {
            onChannelStep(-1);
          } else if (msg.key === "channel_down" && isLive && onChannelStep) {
            onChannelStep(1);
          } else if (msg.key === "play_pause") {
            togglePlayPause();
            setShowHud(true);
          } else if (msg.key === "ff" && isLive && timeshiftEnabled) {
            seekByLive(10000);
            setShowHud(true);
          } else if (msg.key === "rew" && isLive && timeshiftEnabled) {
            seekByLive(-10000);
            setShowHud(true);
          } else if (msg.key === "ff" && !isLive) {
            const target = Math.min(
              durRef.current || posRef.current + 15000,
              posRef.current + 15000,
            );
            posRef.current = target;
            setPositionMs(target);
            sendCmd(`seek:${target}`);
            setShowHud(true);
          } else if (msg.key === "rew" && !isLive) {
            const target = Math.max(0, posRef.current - 15000);
            posRef.current = target;
            setPositionMs(target);
            sendCmd(`seek:${target}`);
            setShowHud(true);
          } else if (msg.key === "menu") {
            if (isLive && channelDirectory.length > 0 && onSelectChannel) {
              setDrawer("none");
              setChannelGroup("ALL");
              setChannelOverlay((v) => !v);
              setShowHud(false);
            } else {
              setShowHud((v) => !v);
            }
          }
        } else if (msg.type === "state" && msg.state === "stalled") {
          if (isLive) {
            setStatusBanner(
              `Buffering… (${describeStreamRoute(effectivePlayUrl)})`,
            );
          }
        } else if (msg.type === "error") {
          const detail = (msg.message || "").trim();
          const diag = classifyBhavinPlaybackError({
            httpStatus: msg.httpStatus,
            code: msg.code,
            message: detail,
          });
          const statusNote =
            msg.httpStatus &&
            msg.httpStatus > 0 &&
            !diag.label.includes(`HTTP ${msg.httpStatus}`)
              ? ` (HTTP ${msg.httpStatus})`
              : "";
          const detailNote =
            !statusNote && detail && diag.kind !== "unknown"
              ? `: ${detail.slice(0, 60)}`
              : "";
          triggerAutoFailover(
            `${diag.label}${statusNote}${detailNote} — ${diag.hint}`.slice(
              0,
              150,
            ),
          );
        }
      } catch {
        // ignore
      }
    },
    [
      showFrameRate,
      triggerAutoFailover,
      isLive,
      onScrobble,
      imdbId,
      sources.length,
      activeSource?.url,
      nextEpisodeAutoPlay,
      upNextDismissed,
      onPlayNextEpisode,
      togglePlayPause,
      seekByLive,
      timeshiftEnabled,
      sendCmd,
      onChannelStep,
      effectivePlayUrl,
      playRoutes.length,
      recordIptvStreamHealth,
      channelDirectory,
      onSelectChannel,
    ],
  );

  const cycleAspect = useCallback(() => {
    setAspectMode((prev) =>
      prev === "stretch" ? "zoom" : prev === "zoom" ? "fit" : "stretch",
    );
  }, []);

  // Auto-apply remembered audio/subtitle language once per open/source,
  // as soon as the native track list (or external subtitles) is known.
  // Manual picks in the drawers update the saved preference and are not
  // fought: the applied-key for this source is already set by then.
  useEffect(() => {
    if (!visible) return;
    const key = `${title}|${sourceIdx}`;
    if (savedAudioLanguage && audioLangAppliedKeyRef.current !== key) {
      const track = findTrackByLanguage(audioTracks, savedAudioLanguage);
      if (track) {
        audioLangAppliedKeyRef.current = key;
        if (!track.selected) {
          sendCmd(`selectAudio:${track.groupIndex}:${track.trackIndex}`);
        }
      }
    }
    if (
      savedSubtitleLanguage &&
      savedSubtitleLanguage !== "auto" &&
      subtitleLangAppliedKeyRef.current !== key
    ) {
      if (savedSubtitleLanguage === "off") {
        subtitleLangAppliedKeyRef.current = key;
        setActiveExtSubUrl(undefined);
        sendCmd("selectSubtitle:off");
      } else {
        const embedded = findTrackByLanguage(subTracks, savedSubtitleLanguage);
        const external = externalSubtitles.find((es) =>
          languageMatchesPreference(es.lang, es.lang, savedSubtitleLanguage),
        );
        if (embedded) {
          subtitleLangAppliedKeyRef.current = key;
          setActiveExtSubUrl(undefined);
          if (!embedded.selected) {
            sendCmd(
              `selectSubtitle:${embedded.groupIndex}:${embedded.trackIndex}`,
            );
          }
        } else if (external) {
          subtitleLangAppliedKeyRef.current = key;
          setActiveExtSubUrl(external.url);
        } else if (subTracks.length > 0) {
          // Track list is known and has no match: stop retrying.
          subtitleLangAppliedKeyRef.current = key;
        }
      }
    }
  }, [
    visible,
    title,
    sourceIdx,
    savedAudioLanguage,
    savedSubtitleLanguage,
    audioTracks,
    subTracks,
    externalSubtitles,
    sendCmd,
  ]);

  const healthLine = streamHealthLine({
    routeLabel: effectivePlayUrl ? describeStreamRoute(effectivePlayUrl) : "",
    isBuffering,
    isPlaying,
    bufferCount,
    reconnectCount,
    sourceIndex: sourceIdx,
    sourceCount: sources.length,
    routeIndex: routeIdx,
    routeCount: playRoutes.length,
  });

  const channelGroups = useMemo(() => {
    const seen: string[] = [];
    for (const ch of channelDirectory) {
      if (!seen.includes(ch.group)) seen.push(ch.group);
    }
    return seen;
  }, [channelDirectory]);
  const visibleOverlayChannels = useMemo(
    () =>
      channelGroup === "ALL"
        ? channelDirectory
        : channelDirectory.filter((ch) => ch.group === channelGroup),
    [channelDirectory, channelGroup],
  );

  const displayPosMs = scrubMs !== null ? scrubMs : positionMs;
  const progressRatio =
    !isLive && durationMs > 0
      ? Math.max(0, Math.min(1, displayPosMs / durationMs))
      : 0;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      supportedOrientations={["landscape", "portrait"]}
      onRequestClose={handleClose}
    >
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        {effectivePlayUrl ? (
          <BhavinPlayerView
            style={{ flex: 1, width: "100%", height: "100%" }}
            url={effectivePlayUrl}
            headersJson={headersJson}
            isLive={isLive}
            afrEnabled={afrEnabled}
            startPositionMs={isLive ? 0 : resumeOffsetMs}
            subtitleUrl={activeExtSubUrl}
            subtitleSize={subtitleSize}
            subtitleColor={subtitleColor}
            subtitleBgOpacity={subtitleBgOpacity}
            aspectMode={aspectMode}
            preferHindiAudio={cinemaPreferHindiAudio}
            preferredAudioLangs={preferredAudioLangsCsv}
            pinchZoomEnabled
            cutoutFullscreen
            command={command}
            onPlayerEvent={handlePlayerEvent}
          />
        ) : null}

        {/* Tap overlay to toggle HUD */}
        <Pressable
          onPress={() => {
            if (channelOverlay) {
              setChannelOverlay(false);
              return;
            }
            const now = Date.now();
            const isDoubleTap = now - lastTapAtRef.current <= 420;
            lastTapAtRef.current = isDoubleTap ? 0 : now;
            if (isDoubleTap && isLive && onSelectChannel) {
              setDrawer("none");
              setChannelGroup("ALL");
              setChannelOverlay(true);
              setShowHud(false);
              if (channelDirectory.length === 0) onRequestChannels?.();
              return;
            }
            if (drawer !== "none") {
              setDrawer("none");
            } else {
              setShowHud((v) => !v);
            }
          }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            justifyContent: "space-between",
          }}
        >
          {/* Buffering Spinner */}
          {isBuffering && (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                paddingHorizontal: 24,
              }}
            >
              <ActivityIndicator size="large" color={PLAYER_ACCENT} />
              <Text
                style={{
                  color: "#d1d5db",
                  fontSize: 12,
                  fontWeight: "700",
                  textAlign: "center",
                }}
              >
                {healthLine}
              </Text>
            </View>
          )}

          {/* Nuvio+IPTV Live Game Score Panel Overlay */}
          {isLive && liveMatchOverlay && (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: 18,
                top: showHud ? 76 : 18,
                backgroundColor: "rgba(10, 14, 22, 0.88)",
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderWidth: 1,
                borderColor: PLAYER_ACCENT,
                gap: 2,
              }}
            >
              <Text
                style={{
                  color: PLAYER_ACCENT,
                  fontSize: 9.5,
                  fontWeight: "900",
                }}
              >
                ● {liveMatchOverlay.league} · {liveMatchOverlay.statusText}
              </Text>
              <Text
                style={{ color: "#fff", fontSize: 12.5, fontWeight: "900" }}
              >
                {liveMatchOverlay.homeTeam} {liveMatchOverlay.homeScore}
                {liveMatchOverlay.awayTeam
                  ? `  vs  ${liveMatchOverlay.awayTeam} ${liveMatchOverlay.awayScore}`
                  : ""}
              </Text>
            </View>
          )}

          {/* Status Toast */}
          {statusBanner && (
            <View
              style={{
                position: "absolute",
                top: 66,
                alignSelf: "center",
                backgroundColor:
                  Platform.OS === "ios"
                    ? "rgba(139, 123, 255, 0.94)"
                    : "rgba(16, 185, 129, 0.92)",
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 999,
              }}
            >
              <Text style={{ color: "#000", fontSize: 12, fontWeight: "800" }}>
                {statusBanner}
              </Text>
            </View>
          )}

          {/* OTT Navigator Audio-Only Live TV Overlay */}
          {audioOnly && isLive && (
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: "#0a0d14",
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                paddingHorizontal: 32,
              }}
            >
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                  backgroundColor: PLAYER_ACCENT_SOFT,
                  borderWidth: 2,
                  borderColor: PLAYER_ACCENT,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <BookHeadphones size={30} color={PLAYER_ACCENT} />
              </View>
              <Text style={{ color: "#fff", fontSize: 18, fontWeight: "900" }}>
                {title}
              </Text>
              <Text
                style={{
                  color: PLAYER_ACCENT_TEXT,
                  fontSize: 12,
                  fontWeight: "700",
                  textAlign: "center",
                }}
              >
                Audio-Only Live TV Mode · Video Decoder Off (Battery & Data
                Saver)
              </Text>
              <Pressable
                onPress={toggleAudioOnly}
                style={{
                  marginTop: 4,
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  borderRadius: 999,
                  backgroundColor: PLAYER_ACCENT,
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 12.5, fontWeight: "900" }}
                >
                  Restore Live Video
                </Text>
              </Pressable>
            </View>
          )}

          {/* Nuvio Next Episode Auto-Play Countdown Card */}
          {upNextSecLeft !== null && nextEpisodeLabel && onPlayNextEpisode && (
            <View
              style={{
                position: "absolute",
                right: 24,
                bottom: showHud ? 128 : 28,
                width: 280,
                backgroundColor: "rgba(15, 19, 28, 0.96)",
                borderRadius: 16,
                padding: 14,
                borderWidth: 1.5,
                borderColor: PLAYER_ACCENT,
                gap: 8,
              }}
            >
              <Text
                style={{
                  color: PLAYER_ACCENT,
                  fontSize: 10,
                  fontWeight: "900",
                  letterSpacing: 0.7,
                }}
              >
                {nextEpisodeAutoPlay
                  ? `UP NEXT IN ${upNextSecLeft}s`
                  : "UP NEXT EPISODE"}
              </Text>
              <Text
                numberOfLines={2}
                style={{ color: "#fff", fontSize: 13.5, fontWeight: "800" }}
              >
                {nextEpisodeLabel}
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => {
                    autoPlayedNextRef.current = true;
                    onPlayNextEpisode();
                  }}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 5,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: PLAYER_ACCENT,
                  }}
                >
                  <Play size={13} color="#000" fill="#000" />
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                  >
                    Play Next
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setUpNextDismissed(true)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    backgroundColor: "#1f2636",
                  }}
                >
                  <Text
                    style={{
                      color: "#d1d5db",
                      fontSize: 12,
                      fontWeight: "700",
                    }}
                  >
                    Cancel
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Nuvio IntroDB Floating Skip Intro / Recap / Outro Button */}
          {activeSkipPrompt && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={activeSkipPrompt.label}
              onPress={() => {
                autoSkippedRef.current.add(activeSkipPrompt.key);
                sendCmd(`seek:${activeSkipPrompt.endMs}`);
              }}
              style={{
                position: "absolute",
                right: 24,
                bottom: showHud ? 128 : 28,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 999,
                backgroundColor:
                  Platform.OS === "ios"
                    ? "rgba(139, 123, 255, 0.96)"
                    : "rgba(16, 185, 129, 0.95)",
                borderWidth: 1,
                borderColor: "#ecfdf5",
              }}
            >
              <SkipForward size={15} color="#000" />
              <Text style={{ color: "#000", fontSize: 13, fontWeight: "900" }}>
                {activeSkipPrompt.label}
              </Text>
            </Pressable>
          )}

          {/* Top Bar */}
          {showHud ? (
            <View
              style={{
                paddingHorizontal: 22,
                paddingTop: 14,
                paddingBottom: 14,
                backgroundColor: "rgba(0,0,0,0.68)",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flex: 1 }}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  {isLive && (
                    <View
                      style={{
                        backgroundColor: "#ef4444",
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 4,
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        LIVE
                      </Text>
                    </View>
                  )}
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#fff",
                      fontSize: 16,
                      fontWeight: "800",
                      flexShrink: 1,
                    }}
                  >
                    {title}
                  </Text>
                  {usingHttpsRelay && (
                    <View
                      style={{
                        backgroundColor: "#1e1b4b",
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 5,
                        borderWidth: 1,
                        borderColor: "#818cf8",
                      }}
                    >
                      <Text
                        style={{
                          color: "#c7d2fe",
                          fontSize: 9.5,
                          fontWeight: "900",
                        }}
                      >
                        🔒 HTTPS
                      </Text>
                    </View>
                  )}
                  {vpnFallbackActive && (
                    <View
                      style={{
                        backgroundColor: "#3a1d1d",
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 5,
                        borderWidth: 1,
                        borderColor: "#f87171",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fecaca",
                          fontSize: 9.5,
                          fontWeight: "900",
                        }}
                      >
                        ⚠ Relay failed · direct
                      </Text>
                    </View>
                  )}
                  {videoInfo ? (
                    <View
                      style={{
                        backgroundColor: PLAYER_ACCENT_SOFT,
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 5,
                      }}
                    >
                      <Text
                        style={{
                          color: PLAYER_ACCENT,
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        {videoInfo}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  numberOfLines={1}
                  style={{ color: "#d1d5db", fontSize: 12, marginTop: 2 }}
                >
                  {[subtitle, activeSource?.label].filter(Boolean).join(" · ")}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: PLAYER_ACCENT_TEXT,
                    fontSize: 10.5,
                    fontWeight: "700",
                    marginTop: 1,
                  }}
                >
                  {healthLine}
                </Text>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexShrink: 1 }}
                contentContainerStyle={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  paddingRight: 2,
                }}
              >
                <Pressable
                  onPress={cycleAspect}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor:
                      aspectMode !== "fit" ? PLAYER_ACCENT : "#374151",
                  }}
                >
                  <Maximize2
                    size={13}
                    color={aspectMode !== "fit" ? "#000" : "#fff"}
                  />
                  <Text
                    style={{
                      color: aspectMode !== "fit" ? "#000" : "#fff",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    {aspectMode === "stretch"
                      ? "Stretch"
                      : aspectMode === "zoom"
                        ? "Zoom"
                        : "Fit"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    setDrawer((d) => (d === "sources" ? "none" : "sources"))
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor:
                      drawer === "sources"
                        ? PLAYER_ACCENT
                        : "rgba(255,255,255,0.18)",
                  }}
                >
                  <Layers
                    size={13}
                    color={drawer === "sources" ? "#000" : "#fff"}
                  />
                  <Text
                    style={{
                      color: drawer === "sources" ? "#000" : "#fff",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    {isLive
                      ? `Backups (${sources.length})`
                      : `Video (${sources.length})`}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    setDrawer((d) => (d === "audio" ? "none" : "audio"))
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor:
                      drawer === "audio"
                        ? PLAYER_ACCENT
                        : "rgba(255,255,255,0.18)",
                  }}
                >
                  <AudioLines
                    size={13}
                    color={drawer === "audio" ? "#000" : "#fff"}
                  />
                  <Text
                    style={{
                      color: drawer === "audio" ? "#000" : "#fff",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    Audio ({audioTracks.length})
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    setDrawer((d) => (d === "subtitles" ? "none" : "subtitles"))
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor:
                      drawer === "subtitles"
                        ? PLAYER_ACCENT
                        : "rgba(255,255,255,0.18)",
                  }}
                >
                  <Captions
                    size={13}
                    color={drawer === "subtitles" ? "#000" : "#fff"}
                  />
                  <Text
                    style={{
                      color: drawer === "subtitles" ? "#000" : "#fff",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    Subs
                  </Text>
                </Pressable>

                {/* OTT Navigator Audio-Only Live TV Mode (Battery & Data Saver) */}
                {isLive && (
                  <Pressable
                    onPress={toggleAudioOnly}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: audioOnly
                        ? PLAYER_ACCENT
                        : "rgba(255,255,255,0.18)",
                    }}
                  >
                    <BookHeadphones
                      size={12}
                      color={audioOnly ? "#000" : "#fff"}
                    />
                    <Text
                      style={{
                        color: audioOnly ? "#000" : "#fff",
                        fontSize: 10,
                        fontWeight: "900",
                      }}
                    >
                      {audioOnly ? "Audio ON" : "Audio"}
                    </Text>
                  </Pressable>
                )}

                {/* OTT Navigator Local PVR Recording Button */}
                {isLive && (
                  <Pressable
                    onPress={toggleRecording}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 9,
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: isRecording
                        ? "#dc2626"
                        : "rgba(255,255,255,0.18)",
                    }}
                  >
                    {isRecording ? (
                      <Square size={11} color="#fff" fill="#fff" />
                    ) : (
                      <Circle size={11} color="#ef4444" fill="#ef4444" />
                    )}
                    <Text
                      style={{ color: "#fff", fontSize: 10, fontWeight: "900" }}
                    >
                      {isRecording ? `${recStats.mb}MB` : "REC"}
                    </Text>
                  </Pressable>
                )}

                {/* 1-Tap Last Channel Recall (TiviMate / MyTVOnline3) */}
                {isLive &&
                  recentChannels.length >= 2 &&
                  onSelectRecentChannel && (
                    <Pressable
                      onPress={() => {
                        const prevCh = recentChannels[1];
                        if (prevCh) onSelectRecentChannel(prevCh.id);
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 9,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor:
                          Platform.OS === "ios"
                            ? "rgba(139,123,255,0.30)"
                            : "rgba(16,185,129,0.28)",
                        borderWidth: 1,
                        borderColor: PLAYER_ACCENT,
                      }}
                    >
                      <RotateCcw size={12} color={PLAYER_ACCENT_TEXT} />
                      <Text
                        numberOfLines={1}
                        style={{
                          color: PLAYER_ACCENT_TEXT,
                          fontSize: 10,
                          fontWeight: "900",
                          maxWidth: 80,
                        }}
                      >
                        Last
                      </Text>
                    </Pressable>
                  )}

                {/* MyTVOnline+ / iMPlayer System Picture-in-Picture (PiP) */}
                <Pressable
                  onPress={() => {
                    inPipRef.current = true;
                    setShowHud(false);
                    setDrawer("none");
                    enterBhavinPipMode(16, 9);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 9,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: "rgba(255,255,255,0.18)",
                  }}
                >
                  <Minimize2 size={13} color="#fff" />
                  <Text
                    style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}
                  >
                    PiP
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() =>
                    setDrawer((d) => (d === "sleep" ? "none" : "sleep"))
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 4,
                    paddingHorizontal: 9,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor:
                      sleepMinLeft > 0
                        ? PLAYER_ACCENT
                        : "rgba(255,255,255,0.18)",
                  }}
                >
                  <Timer size={13} color={sleepMinLeft > 0 ? "#000" : "#fff"} />
                  {sleepMinLeft > 0 && (
                    <Text
                      style={{ color: "#000", fontSize: 10, fontWeight: "800" }}
                    >
                      {sleepMinLeft}m
                    </Text>
                  )}
                </Pressable>

                {!isLive && activeSource?.url && (
                  <Pressable
                    onPress={() => {
                      void Linking.openURL(activeSource.url).catch(() => {});
                    }}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: "rgba(255,255,255,0.18)",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Download size={14} color="#fff" />
                  </Pressable>
                )}

                <Pressable
                  onPress={() => {
                    resetFreezeWatch();
                    sendCmd("reload");
                  }}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: "rgba(255,255,255,0.18)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <RefreshCw size={15} color="#fff" />
                </Pressable>

                <Pressable
                  onPress={handleClose}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: "rgba(239,68,68,0.85)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <X size={17} color="#fff" />
                </Pressable>
              </ScrollView>
            </View>
          ) : (
            <View />
          )}

          {/* Bottom Controls */}
          {showHud ? (
            <View
              style={{
                paddingHorizontal: 24,
                paddingTop: 12,
                paddingBottom: 18,
                backgroundColor: "rgba(0,0,0,0.72)",
                gap: 10,
              }}
            >
              {/* Full Draggable & Tappable Timeline Scrubber for Cinema VOD & DVR Recordings */}
              {!isLive && durationMs > 0 && (
                <View style={{ gap: 2 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        color: scrubMs !== null ? PLAYER_ACCENT : "#fff",
                        fontSize: 12,
                        fontWeight: "900",
                      }}
                    >
                      {formatMs(displayPosMs)}
                      {scrubMs !== null ? "  (Dragging — release to jump)" : ""}
                    </Text>
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11.5,
                        fontWeight: "700",
                      }}
                    >
                      {formatMs(durationMs)}
                    </Text>
                  </View>
                  <View
                    onLayout={(e) => {
                      scrubBarWidthRef.current = e.nativeEvent.layout.width;
                    }}
                    {...scrubPanResponder.panHandlers}
                    style={{
                      height: 34,
                      justifyContent: "center",
                      position: "relative",
                    }}
                  >
                    <View
                      pointerEvents="none"
                      style={{
                        height: scrubMs !== null ? 9 : 6,
                        borderRadius: 5,
                        backgroundColor: "rgba(255,255,255,0.24)",
                        overflow: "hidden",
                      }}
                    >
                      <View
                        style={{
                          width: `${(progressRatio * 100).toFixed(2)}%`,
                          height: "100%",
                          backgroundColor: PLAYER_ACCENT,
                        }}
                      />
                    </View>
                    <View
                      pointerEvents="none"
                      style={{
                        position: "absolute",
                        left: `${(progressRatio * 100).toFixed(2)}%`,
                        marginLeft: scrubMs !== null ? -11 : -8,
                        width: scrubMs !== null ? 22 : 16,
                        height: scrubMs !== null ? 22 : 16,
                        borderRadius: 11,
                        backgroundColor: PLAYER_ACCENT,
                        borderWidth: 2.5,
                        borderColor: "#fff",
                      }}
                    />
                  </View>
                </View>
              )}

              {/* Sparkle TV / TiviMate 20-Channel Recent History Strip */}
              {isLive && recentChannels.length > 1 && onSelectRecentChannel && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {recentChannels.slice(0, 20).map((rc) => (
                    <Pressable
                      key={rc.id}
                      onPress={() => onSelectRecentChannel(rc.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor:
                          rc.name === title
                            ? PLAYER_ACCENT
                            : "rgba(255,255,255,0.14)",
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          color: rc.name === title ? "#000" : "#e5e7eb",
                          fontSize: 10.5,
                          fontWeight: "700",
                          maxWidth: 130,
                        }}
                      >
                        {rc.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              )}

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  {(!isLive || timeshiftEnabled) && (
                    <Pressable
                      onPress={() =>
                        isLive
                          ? seekByLive(-10000)
                          : sendCmd(`seek:${Math.max(0, positionMs - 15000)}`)
                      }
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: "rgba(255,255,255,0.16)",
                      }}
                    >
                      <RotateCcw size={14} color="#fff" />
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {isLive ? "-10s" : "-15s"}
                      </Text>
                    </Pressable>
                  )}

                  <Pressable
                    onPress={togglePlayPause}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: 999,
                      backgroundColor: PLAYER_ACCENT,
                    }}
                  >
                    {isPlaying ? (
                      <Pause size={16} color="#000" fill="#000" />
                    ) : (
                      <Play size={16} color="#000" fill="#000" />
                    )}
                    <Text
                      style={{ color: "#000", fontSize: 13, fontWeight: "800" }}
                    >
                      {isPlaying ? "Pause" : "Play"}
                    </Text>
                  </Pressable>

                  {(!isLive || timeshiftEnabled) && (
                    <Pressable
                      onPress={() =>
                        isLive
                          ? seekByLive(10000)
                          : sendCmd(
                              `seek:${Math.min(durationMs, positionMs + 15000)}`,
                            )
                      }
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: "rgba(255,255,255,0.16)",
                      }}
                    >
                      <RotateCw size={14} color="#fff" />
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: "700",
                        }}
                      >
                        {isLive ? "+10s" : "+15s"}
                      </Text>
                    </Pressable>
                  )}

                  {isLive && timeshiftEnabled && (
                    <Pressable
                      onPress={() => {
                        userPausedRef.current = false;
                        setUserPaused(false);
                        setIsPlaying(true);
                        lastLiveSeekAtRef.current = Date.now();
                        resetFreezeWatch();
                        sendCmd("liveEdge");
                      }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: "rgba(239,68,68,0.85)",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        {liveOffsetMs > 20000
                          ? `● LIVE -${Math.round(liveOffsetMs / 1000)}s`
                          : "● LIVE"}
                      </Text>
                    </Pressable>
                  )}

                  {!isLive && (
                    <Pressable
                      onPress={() =>
                        setDrawer((d) => (d === "speed" ? "none" : "speed"))
                      }
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: "rgba(255,255,255,0.16)",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        {speed}x
                      </Text>
                    </Pressable>
                  )}
                </View>

                {/* Live TV Channel list + Up / Down Zapping */}
                {isLive && (onChannelStep || onSelectChannel) && (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable
                      onPress={() => {
                        setDrawer("none");
                        setChannelGroup("ALL");
                        setChannelOverlay(true);
                        setShowHud(false);
                        if (channelDirectory.length === 0) {
                          onRequestChannels?.();
                        }
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 999,
                        backgroundColor: PLAYER_ACCENT,
                      }}
                    >
                      <Layers size={15} color="#000" />
                      <Text
                        style={{
                          color: "#000",
                          fontSize: 12,
                          fontWeight: "900",
                        }}
                      >
                        Channels
                      </Text>
                    </Pressable>
                    {onChannelStep ? (
                      <>
                        <Pressable
                          onPress={() => onChannelStep(-1)}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 999,
                            backgroundColor: "rgba(255,255,255,0.18)",
                          }}
                        >
                          <ChevronUp size={15} color="#fff" />
                          <Text
                            style={{
                              color: "#fff",
                              fontSize: 12,
                              fontWeight: "700",
                            }}
                          >
                            CH -
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => onChannelStep(1)}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 4,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderRadius: 999,
                            backgroundColor: "rgba(255,255,255,0.18)",
                          }}
                        >
                          <ChevronDown size={15} color="#fff" />
                          <Text
                            style={{
                              color: "#fff",
                              fontSize: 12,
                              fontWeight: "700",
                            }}
                          >
                            CH +
                          </Text>
                        </Pressable>
                      </>
                    ) : null}
                  </View>
                )}
              </View>
            </View>
          ) : (
            <View />
          )}
        </Pressable>

        {/* Side Drawer for Video/Backup Switcher, Audio Track Switcher, Subtitles, Speed */}
        {drawer !== "none" && (
          <View
            style={{
              position: "absolute",
              top: 64,
              right: 16,
              bottom: 72,
              width: 310,
              backgroundColor: "rgba(14, 16, 22, 0.95)",
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "#263042",
              padding: 14,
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
              <Text style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}>
                {drawer === "sources"
                  ? isLive
                    ? `Switch Backup Stream (${sources.length})`
                    : `Switch Video Stream (${sources.length})`
                  : drawer === "audio"
                    ? "Switch Audio Track"
                    : drawer === "subtitles"
                      ? "Subtitles"
                      : drawer === "sleep"
                        ? "Sleep Timer"
                        : "Playback Speed"}
              </Text>
              <Pressable onPress={() => setDrawer("none")}>
                <X size={18} color="#9ca3af" />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {drawer === "sources" && (
                <>
                  {videoTracks.length > 1 && (
                    <View style={{ gap: 6, marginBottom: 6 }}>
                      <Text
                        style={{
                          color: PLAYER_ACCENT,
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        HLS / ADAPTIVE RESOLUTIONS
                      </Text>
                      <Pressable
                        onPress={() => {
                          sendCmd("selectVideo:auto");
                          setDrawer("none");
                        }}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          backgroundColor: "#1b2130",
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          Auto (Highest Quality)
                        </Text>
                      </Pressable>
                      {videoTracks.map((vt) => (
                        <Pressable
                          key={`v-${vt.groupIndex}-${vt.trackIndex}`}
                          onPress={() => {
                            sendCmd(
                              `selectVideo:${vt.groupIndex}:${vt.trackIndex}`,
                            );
                            setDrawer("none");
                          }}
                          style={{
                            padding: 10,
                            borderRadius: 10,
                            backgroundColor: vt.selected
                              ? PLAYER_ACCENT_SOFT
                              : "#1b2130",
                            borderWidth: 1,
                            borderColor: vt.selected
                              ? PLAYER_ACCENT
                              : "#262d3d",
                          }}
                        >
                          <Text
                            style={{
                              color: "#fff",
                              fontSize: 12,
                              fontWeight: "700",
                            }}
                          >
                            {vt.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {sources.map((src, idx) => {
                    const active = idx === sourceIdx;
                    return (
                      <Pressable
                        key={`${src.url}-${idx}`}
                        onPress={() => switchSource(idx)}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          backgroundColor: active
                            ? PLAYER_ACCENT_SOFT
                            : "#1b2130",
                          borderWidth: 1,
                          borderColor: active ? PLAYER_ACCENT : "#262d3d",
                          gap: 2,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: active ? PLAYER_ACCENT : "#fff",
                            fontSize: 12,
                            fontWeight: "800",
                          }}
                        >
                          {idx + 1}. {src.label}
                        </Text>
                        {src.subtitle ? (
                          <Text
                            numberOfLines={2}
                            style={{ color: "#9ca3af", fontSize: 10 }}
                          >
                            {src.subtitle}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </>
              )}

              {drawer === "audio" && (
                <>
                  {audioTracks.length === 0 ? (
                    <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                      Single audio track detected on this stream.
                    </Text>
                  ) : (
                    audioTracks.map((at) => (
                      <Pressable
                        key={`a-${at.groupIndex}-${at.trackIndex}`}
                        onPress={() => {
                          sendCmd(
                            `selectAudio:${at.groupIndex}:${at.trackIndex}`,
                          );
                          setSavedAudioLanguage(
                            languagePreferenceFromTrack(at.language, at.label),
                          );
                          setDrawer("none");
                        }}
                        style={{
                          padding: 11,
                          borderRadius: 10,
                          backgroundColor: at.selected
                            ? PLAYER_ACCENT_SOFT
                            : "#1b2130",
                          borderWidth: 1,
                          borderColor: at.selected ? PLAYER_ACCENT : "#262d3d",
                        }}
                      >
                        <Text
                          style={{
                            color: at.selected ? PLAYER_ACCENT : "#fff",
                            fontSize: 13,
                            fontWeight: "700",
                          }}
                        >
                          {at.label}
                        </Text>
                      </Pressable>
                    ))
                  )}
                </>
              )}

              {drawer === "subtitles" && (
                <>
                  {/* Nuvio Styled Subtitles Quick Bar */}
                  <View
                    style={{
                      backgroundColor: "#141925",
                      borderRadius: 10,
                      padding: 10,
                      gap: 8,
                      borderWidth: 1,
                      borderColor: "#262d3d",
                    }}
                  >
                    <Text
                      style={{
                        color: PLAYER_ACCENT,
                        fontSize: 10,
                        fontWeight: "800",
                      }}
                    >
                      SUBTITLE STYLE (SIZE · COLOR · BG)
                    </Text>
                    <View style={{ flexDirection: "row", gap: 5 }}>
                      {(["small", "medium", "large", "xlarge"] as const).map(
                        (sz) => (
                          <Pressable
                            key={sz}
                            onPress={() => setSubtitleSize(sz)}
                            style={{
                              flex: 1,
                              paddingVertical: 5,
                              borderRadius: 7,
                              alignItems: "center",
                              backgroundColor:
                                subtitleSize === sz ? PLAYER_ACCENT : "#1f2735",
                            }}
                          >
                            <Text
                              style={{
                                color: subtitleSize === sz ? "#000" : "#e5e7eb",
                                fontSize: 10,
                                fontWeight: "800",
                              }}
                            >
                              {sz.toUpperCase()}
                            </Text>
                          </Pressable>
                        ),
                      )}
                    </View>
                    <View style={{ flexDirection: "row", gap: 5 }}>
                      {(["white", "yellow", "cyan"] as const).map((col) => (
                        <Pressable
                          key={col}
                          onPress={() => setSubtitleColor(col)}
                          style={{
                            flex: 1,
                            paddingVertical: 5,
                            borderRadius: 7,
                            alignItems: "center",
                            backgroundColor:
                              subtitleColor === col ? PLAYER_ACCENT : "#1f2735",
                          }}
                        >
                          <Text
                            style={{
                              color: subtitleColor === col ? "#000" : "#e5e7eb",
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            {col.toUpperCase()}
                          </Text>
                        </Pressable>
                      ))}
                      {[0, 55, 85].map((op) => (
                        <Pressable
                          key={op}
                          onPress={() => setSubtitleBgOpacity(op)}
                          style={{
                            flex: 1,
                            paddingVertical: 5,
                            borderRadius: 7,
                            alignItems: "center",
                            backgroundColor:
                              subtitleBgOpacity === op
                                ? PLAYER_ACCENT
                                : "#1f2735",
                          }}
                        >
                          <Text
                            style={{
                              color:
                                subtitleBgOpacity === op ? "#000" : "#e5e7eb",
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            {op === 0 ? "NoBG" : `${op}%`}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                  <Pressable
                    onPress={() => {
                      setActiveExtSubUrl(undefined);
                      sendCmd("selectSubtitle:off");
                      setSavedSubtitleLanguage("off");
                      setDrawer("none");
                    }}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: "#1b2130",
                    }}
                  >
                    <Text
                      style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}
                    >
                      Off (No Subtitles)
                    </Text>
                  </Pressable>
                  {subTracks.map((st) => (
                    <Pressable
                      key={`s-${st.groupIndex}-${st.trackIndex}`}
                      onPress={() => {
                        sendCmd(
                          `selectSubtitle:${st.groupIndex}:${st.trackIndex}`,
                        );
                        setActiveExtSubUrl(undefined);
                        setSavedSubtitleLanguage(
                          languagePreferenceFromTrack(st.language, st.label),
                        );
                        setDrawer("none");
                      }}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: st.selected
                          ? PLAYER_ACCENT_SOFT
                          : "#1b2130",
                        borderWidth: 1,
                        borderColor: st.selected ? PLAYER_ACCENT : "#262d3d",
                      }}
                    >
                      <Text
                        style={{
                          color: st.selected ? PLAYER_ACCENT : "#fff",
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Embedded · {st.label}
                      </Text>
                    </Pressable>
                  ))}
                  {externalSubtitles.map((es, i) => (
                    <Pressable
                      key={`ext-${es.id}-${i}`}
                      onPress={() => {
                        setActiveExtSubUrl(es.url);
                        setSavedSubtitleLanguage(es.lang);
                        setDrawer("none");
                      }}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor:
                          activeExtSubUrl === es.url
                            ? PLAYER_ACCENT_SOFT
                            : "#1b2130",
                        borderWidth: 1,
                        borderColor:
                          activeExtSubUrl === es.url
                            ? PLAYER_ACCENT
                            : "#262d3d",
                      }}
                    >
                      <Text
                        style={{
                          color:
                            activeExtSubUrl === es.url ? PLAYER_ACCENT : "#fff",
                          fontSize: 12,
                          fontWeight: "700",
                        }}
                      >
                        Online · {es.lang.toUpperCase()} #{i + 1}
                      </Text>
                    </Pressable>
                  ))}
                </>
              )}

              {drawer === "speed" &&
                [0.75, 1.0, 1.25, 1.5, 2.0].map((sp) => (
                  <Pressable
                    key={sp}
                    onPress={() => {
                      setSpeed(sp);
                      setSavedSpeed(sp);
                      sendCmd(`speed:${sp}`);
                      setDrawer("none");
                    }}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor:
                        speed === sp ? PLAYER_ACCENT_SOFT : "#1b2130",
                      borderWidth: 1,
                      borderColor: speed === sp ? PLAYER_ACCENT : "#262d3d",
                    }}
                  >
                    <Text
                      style={{
                        color: speed === sp ? PLAYER_ACCENT : "#fff",
                        fontSize: 13,
                        fontWeight: "800",
                      }}
                    >
                      {sp}x
                    </Text>
                  </Pressable>
                ))}

              {drawer === "sleep" &&
                [0, 15, 30, 45, 60, 90].map((mins) => (
                  <Pressable
                    key={mins}
                    onPress={() => {
                      setSleepEndAt(
                        mins > 0 ? Date.now() + mins * 60_000 : null,
                      );
                      setStatusBanner(
                        mins > 0
                          ? `Sleep timer on — playback stops in ${mins} minutes`
                          : "Sleep timer off",
                      );
                      setTimeout(() => setStatusBanner(null), 2800);
                      setDrawer("none");
                    }}
                    style={{
                      padding: 11,
                      borderRadius: 10,
                      backgroundColor:
                        (mins === 0 && !sleepEndAt) ||
                        (mins > 0 && sleepMinLeft === mins)
                          ? PLAYER_ACCENT_SOFT
                          : "#1b2130",
                      borderWidth: 1,
                      borderColor: "#262d3d",
                    }}
                  >
                    <Text
                      style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                    >
                      {mins === 0 ? "Off" : `Stop in ${mins} minutes`}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        )}

        {/* Double-tap Live TV channel list, grouped by category */}
        {channelOverlay && (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 40,
              elevation: 40,
              backgroundColor: "rgba(6, 9, 16, 0.96)",
              paddingHorizontal: 20,
              paddingTop: 24,
              paddingBottom: 20,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <Text style={{ color: "#fff", fontSize: 18, fontWeight: "900" }}>
                {channelDirectory.length > 0
                  ? `Channels (${channelDirectory.length})`
                  : "Channels"}
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {onRequestChannels ? (
                  <Pressable
                    onPress={() => onRequestChannels()}
                    hitSlop={12}
                    style={{
                      padding: 8,
                      borderRadius: 999,
                      backgroundColor: "#1b2130",
                      borderWidth: 1,
                      borderColor: "#262d3d",
                    }}
                  >
                    <RefreshCw size={18} color="#fff" />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => setChannelOverlay(false)}
                  hitSlop={12}
                  style={{
                    padding: 8,
                    borderRadius: 999,
                    backgroundColor: "#1b2130",
                    borderWidth: 1,
                    borderColor: "#262d3d",
                  }}
                >
                  <X size={18} color="#fff" />
                </Pressable>
              </View>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}
            >
              {["ALL", ...channelGroups].map((g) => (
                <Pressable
                  key={g}
                  onPress={() => setChannelGroup(g)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor:
                      channelGroup === g ? PLAYER_ACCENT_SOFT : "#1b2130",
                    borderWidth: 1,
                    borderColor: channelGroup === g ? PLAYER_ACCENT : "#262d3d",
                  }}
                >
                  <Text
                    style={{
                      color: channelGroup === g ? PLAYER_ACCENT : "#d1d5db",
                      fontSize: 12.5,
                      fontWeight: "800",
                    }}
                  >
                    {g === "ALL" ? "All" : g}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <FlatList
              data={visibleOverlayChannels}
              keyExtractor={(ch) => ch.id}
              showsVerticalScrollIndicator={false}
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
              initialNumToRender={16}
              maxToRenderPerBatch={20}
              windowSize={7}
              removeClippedSubviews
              renderItem={({ item: ch }) => (
                <Pressable
                  onPress={() => {
                    setChannelOverlay(false);
                    onSelectChannel?.(ch.id);
                  }}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    borderRadius: 12,
                    backgroundColor: "#121826",
                    borderWidth: 1,
                    borderColor: "#232b3d",
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#fff",
                      fontSize: 14,
                      fontWeight: "700",
                      flex: 1,
                    }}
                  >
                    {ch.name}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#8b93a7",
                      fontSize: 11,
                      fontWeight: "700",
                      marginLeft: 12,
                      maxWidth: 160,
                    }}
                  >
                    {ch.group}
                  </Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <View
                  style={{
                    paddingVertical: 40,
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <Text
                    style={{
                      color: "#9ca3af",
                      fontSize: 13,
                      fontWeight: "700",
                      textAlign: "center",
                    }}
                  >
                    {channelDirectory.length === 0
                      ? "Loading channels…"
                      : "No channels in this category."}
                  </Text>
                  {channelDirectory.length === 0 && onRequestChannels ? (
                    <Pressable
                      onPress={() => onRequestChannels()}
                      style={{
                        paddingHorizontal: 16,
                        paddingVertical: 9,
                        borderRadius: 999,
                        backgroundColor: PLAYER_ACCENT,
                      }}
                    >
                      <Text
                        style={{
                          color: "#000",
                          fontSize: 12.5,
                          fontWeight: "900",
                        }}
                      >
                        Load channels
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              }
            />
          </View>
        )}
      </View>
    </Modal>
  );
}
