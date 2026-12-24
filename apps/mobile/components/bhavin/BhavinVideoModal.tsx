import * as ScreenOrientation from "expo-screen-orientation";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Minimize2 from "lucide-react-native/icons/minimize-2";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Volume2 from "lucide-react-native/icons/volume-2";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BHAVIN_MA_SUBSONIC_URL } from "@/config/bhavinServers";
import {
  type BhavinPlayerEvent,
  BhavinPlayerView,
  getBhavinVideoCapabilities,
} from "@/modules/bhavin-player";
import {
  BhavinWebView,
  type BhavinWebViewMessageEvent,
  setImmersiveFullscreen,
} from "@/modules/bhavin-webview";
import { fetchBhavinAcousticSync } from "@/services/bhavinAi";
import {
  type BhavinYouTubeVideo,
  fetchBhavinEnrichment,
} from "@/services/bhavinMa";
import {
  type DirectYouTubeStream,
  resolveDirectYouTubeStream,
} from "@/services/bhavinYoutubeDirect";
import {
  getActivePlayer,
  getStreamStartOffset,
  pause as pauseAudioPlayer,
  play as playAudioPlayer,
  seekTo as seekAudioPlayer,
  togglePlayPause,
} from "@/services/player";
import useBhavinSettings from "@/stores/bhavinSettings";
import type { QueueTrack } from "@/stores/queue";

interface BhavinVideoModalProps {
  visible: boolean;
  track: QueueTrack | null;
  isPlaying: boolean;
  onClose: () => void;
}

type VideoEngine = "direct" | "vps_hls" | "webview";

export default function BhavinVideoModal({
  visible,
  track,
  isPlaying,
  onClose,
}: BhavinVideoModalProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const videoMaxQuality = useBhavinSettings((s) => s.videoMaxQuality);
  const videoStretchDefault = useBhavinSettings((s) => s.videoStretchDefault);
  const videoAutoAcousticSync = useBhavinSettings(
    (s) => s.videoAutoAcousticSync,
  );
  const btSyncLeadMs = useBhavinSettings((s) => s.btSyncLeadMs);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videos, setVideos] = useState<BhavinYouTubeVideo[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [engine, setEngine] = useState<VideoEngine>("direct");
  const [directStream, setDirectStream] = useState<DirectYouTubeStream | null>(
    null,
  );
  const [resolvingDirect, setResolvingDirect] = useState(false);
  const [nativeBuffering, setNativeBuffering] = useState(true);
  const [bufferingShown, setBufferingShown] = useState(false);
  const [audioMode, setAudioMode] = useState<"flac" | "yt">("yt");
  const [ytFreePlaying, setYtFreePlaying] = useState(true);
  const [stretchMode, setStretchMode] = useState(videoStretchDefault);
  const [acousticOffset, setAcousticOffset] = useState<number | null>(null);
  const [acousticConf, setAcousticConf] = useState<number>(0);
  const [syncAnalyzing, setSyncAnalyzing] = useState(false);
  const [driftMs, setDriftMs] = useState<number | null>(null);
  const [activeQuality, setActiveQuality] = useState<string>("");
  const [playerCmd, setPlayerCmd] = useState<string>("");
  const [jsCommand, setJsCommand] = useState<string>("");
  const [showHud, setShowHud] = useState(true);
  const [, setHudTouchTick] = useState(0);

  // Auto-hide landscape HUD panel after 5 seconds (tap anywhere on screen to bring it back)
  useEffect(() => {
    if (!visible || !isLandscape || !showHud) return;
    const timer = setTimeout(() => setShowHud(false), 5000);
    return () => clearTimeout(timer);
  }, [visible, isLandscape, showHud]);

  // The buffering overlay only appears once buffering has lasted a moment, so
  // a short re-buffer between segments does not flash a spinner over the video.
  useEffect(() => {
    if (!nativeBuffering) {
      setBufferingShown(false);
      return;
    }
    const timer = setTimeout(() => setBufferingShown(true), 900);
    return () => clearTimeout(timer);
  }, [nativeBuffering]);

  const cmdSeqRef = useRef(0);
  const nativeSeqRef = useRef(0);
  const didInitialReadySyncRef = useRef<string>("");
  const lastLoadedTrackKeyRef = useRef<string>("");
  const lastSampleRef = useRef<{ pos: number; ts: number }>({ pos: 0, ts: 0 });
  const ytCurRef = useRef<number>(0);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const ytFreePlayingRef = useRef(ytFreePlaying);
  ytFreePlayingRef.current = ytFreePlaying;
  const nativeStartedAtRef = useRef(Date.now());
  const nativeReadyRef = useRef(false);
  const nativeEndedRef = useRef(false);
  const nativeLastFrameAtRef = useRef(0);
  const nativeWatchPausedRef = useRef(false);
  // Playback liveness that works for every renderer: the position (and buffer)
  // moving forward. Software-decoder renderers never report a frame age.
  const nativeLastProgressAtRef = useRef(0);
  const nativeLastPosRef = useRef(0);
  const nativeBufferedRef = useRef(0);
  const nativeFrameReportedRef = useRef(false);
  const musicPausedByVideoRef = useRef(false);
  const resumeOnActiveRef = useRef<() => void>(() => {});
  const audioModeRef = useRef(audioMode);
  audioModeRef.current = audioMode;
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const btSyncLeadMsRef = useRef(btSyncLeadMs);
  btSyncLeadMsRef.current = btSyncLeadMs;

  useEffect(() => {
    if (visible) {
      setStretchMode(videoStretchDefault);
    }
  }, [visible, videoStretchDefault]);

  useEffect(() => {
    if (!visible) {
      setAudioMode("yt");
      setYtFreePlaying(true);
      return;
    }
    if (isPlayingRef.current) {
      musicPausedByVideoRef.current = true;
      try {
        pauseAudioPlayer();
      } catch {
        // ignore
      }
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        resumeOnActiveRef.current();
      } else {
        nativeWatchPausedRef.current = true;
      }
    });
    return () => sub.remove();
  }, [visible]);

  const selectedVideo = videos[selectedIdx] ?? null;
  const activeVideoId = selectedVideo?.id ?? "";
  const effectiveAutoOffset =
    acousticOffset != null ? acousticOffset : (selectedVideo?.auto_offset ?? 0);

  const sendNativeCmd = useCallback((cmd: string) => {
    nativeSeqRef.current += 1;
    setPlayerCmd(`${nativeSeqRef.current}:${cmd}`);
  }, []);

  const sendJs = useCallback((code: string) => {
    cmdSeqRef.current += 1;
    setJsCommand(`${cmdSeqRef.current}:${code}`);
  }, []);

  const computeInterpolatedAudioPos = useCallback((): {
    pos: number;
    playing: boolean;
  } => {
    const player = getActivePlayer();
    const rawPos = (player.currentTime || 0) + getStreamStartOffset();
    const playing = player.playing || isPlayingRef.current;
    const now = Date.now();
    const prev = lastSampleRef.current;
    if (Math.abs(rawPos - prev.pos) > 0.005 || !playing) {
      lastSampleRef.current = { pos: rawPos, ts: now };
      return { pos: rawPos, playing };
    }
    const elapsed = Math.min(0.35, Math.max(0, (now - prev.ts) / 1000));
    return { pos: prev.pos + elapsed, playing };
  }, []);

  const isNativeEngine = (eng: VideoEngine) =>
    eng === "direct" || eng === "vps_hls";

  // Seamless Audio Switch: Hi-Res FLAC <-> YouTube Audio (clean Android AudioFocus handoff!)
  const handleToggleAudioMode = useCallback(() => {
    const next = audioModeRef.current === "flac" ? "yt" : "flac";
    setAudioMode(next);
    if (next === "yt") {
      musicPausedByVideoRef.current = true;
      try {
        pauseAudioPlayer();
      } catch {
        // ignore
      }
      setYtFreePlaying(true);
      if (isNativeEngine(engineRef.current)) {
        setTimeout(() => sendNativeCmd("speed:1.0"), 40);
        setTimeout(() => sendNativeCmd("play"), 90);
      } else {
        setTimeout(() => {
          sendJs("window.__bhavinYtFree && window.__bhavinYtFree(true);");
        }, 80);
      }
    } else {
      musicPausedByVideoRef.current = false;
      const resumeFlacSec = Math.max(0, ytCurRef.current - effectiveAutoOffset);
      try {
        getActivePlayer().muted = false;
        if (resumeFlacSec > 0.5) {
          seekAudioPlayer(resumeFlacSec);
        }
        playAudioPlayer();
      } catch {
        // ignore
      }
      const lead = btSyncLeadMsRef.current / 1000;
      const target = Math.max(0, resumeFlacSec + effectiveAutoOffset + lead);
      if (isNativeEngine(engineRef.current)) {
        sendNativeCmd(`syncTo:${Math.round(target * 1000)}:true:force`);
      } else {
        sendJs(
          `window.__bhavinSync && window.__bhavinSync(${target.toFixed(3)}, true);`,
        );
      }
    }
  }, [effectiveAutoOffset, sendNativeCmd, sendJs, isNativeEngine]);

  // Unified Play/Pause button works in BOTH Hi-Res FLAC mode AND YT Audio mode
  const handleTogglePlayback = useCallback(() => {
    if (audioModeRef.current === "yt") {
      const next = !ytFreePlaying;
      setYtFreePlaying(next);
      if (isNativeEngine(engineRef.current)) {
        sendNativeCmd(next ? "play" : "pause");
      } else {
        sendJs(
          `window.__bhavinYtFree && window.__bhavinYtFree(${next ? "true" : "false"});`,
        );
      }
    } else {
      togglePlayPause();
    }
  }, [ytFreePlaying, sendNativeCmd, sendJs, isNativeEngine]);

  const cleanupAndClose = useCallback(() => {
    sendNativeCmd("pause");
    sendJs("window.__bhavinStop && window.__bhavinStop();");
    if (musicPausedByVideoRef.current) {
      musicPausedByVideoRef.current = false;
      try {
        getActivePlayer().muted = false;
        const resumeSec = Math.max(0, ytCurRef.current - effectiveAutoOffset);
        if (resumeSec > 0.5) seekAudioPlayer(resumeSec);
        playAudioPlayer();
      } catch {
        // ignore
      }
    }
    setImmersiveFullscreen(false);
    void ScreenOrientation.unlockAsync().catch(() => {});
    onClose();
  }, [onClose, sendNativeCmd, sendJs, effectiveAutoOffset]);

  // Always ignore camera punch-hole/notch in landscape & stretch mode
  useEffect(() => {
    if (!visible) {
      setImmersiveFullscreen(false);
      return;
    }
    setImmersiveFullscreen(isLandscape || stretchMode);
    return () => {
      setImmersiveFullscreen(false);
    };
  }, [visible, isLandscape, stretchMode]);

  // Fetch ranked YouTube candidates when track changes
  useEffect(() => {
    if (!visible || !track?.title) return;
    const key = `${track.id}|${track.title}|${track.artist ?? ""}`;
    if (key === lastLoadedTrackKeyRef.current && videos.length > 0) return;
    lastLoadedTrackKeyRef.current = key;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedIdx(0);
    setEngine("direct");
    setDirectStream(null);
    setNativeBuffering(true);
    setAcousticOffset(null);
    setAcousticConf(0);
    setDriftMs(null);
    setActiveQuality("");

    fetchBhavinEnrichment({
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
    })
      .then((res) => {
        if (cancelled) return;
        const list = res.videos ?? [];
        setVideos(list);
        if (!list[0]?.id) {
          setError("No matching YouTube music video found for this track.");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not fetch music video from ma.bhavin.lat.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    track?.id,
    track?.title,
    track?.artist,
    track?.album,
    track?.duration,
    videos.length,
  ]);

  // Tier 1: Ultra-fast ~210ms client-side Direct YouTube 4K/1080p InnerTube resolver (from phone's own IP!)
  useEffect(() => {
    if (!visible || !activeVideoId) return;
    let cancelled = false;
    setDirectStream(null);
    setResolvingDirect(true);
    setEngine("direct");
    setNativeBuffering(true);

    resolveDirectYouTubeStream(
      activeVideoId,
      videoMaxQuality ? 2160 : 1080,
      getBhavinVideoCapabilities(),
    )
      .then((stream) => {
        if (cancelled) return;
        if (stream?.videoUrl) {
          setDirectStream(stream);
          setActiveQuality(stream.qualityLabel);
          setEngine("direct");
        } else {
          // Instant failover to Tier 2 (VPS HLS) -> Tier 3 (WebView)
          setEngine("vps_hls");
        }
      })
      .catch(() => {
        if (!cancelled) setEngine("vps_hls");
      })
      .finally(() => {
        if (!cancelled) setResolvingDirect(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, activeVideoId, videoMaxQuality]);

  // Instant in-place Video Switch
  const handleSelectVideoVersion = useCallback(
    (idx: number) => {
      const targetVid = videos[idx];
      if (!targetVid?.id) return;
      setSelectedIdx(idx);
      setEngine("direct");
      setDirectStream(null);
      setNativeBuffering(true);
      setAcousticOffset(null);
      setAcousticConf(0);
      setDriftMs(null);
      setActiveQuality("");
    },
    [videos],
  );

  // Run +/-20ms server-side Acoustic FFT Cross-Correlation sync for 100% lip-sync
  useEffect(() => {
    if (!visible || !videoAutoAcousticSync || !track?.id || !selectedVideo?.id)
      return;
    let cancelled = false;
    setSyncAnalyzing(true);
    const alts = videos
      .filter((v) => v.id !== selectedVideo.id)
      .slice(0, 2)
      .map((v) => v.id);

    fetchBhavinAcousticSync({
      trackId: track.id,
      videoId: selectedVideo.id,
      altVideoIds: alts,
    })
      .then((sync) => {
        if (cancelled || !sync?.ok) return;
        if (sync.confidence >= 0.22) {
          setAcousticOffset(sync.offset_sec);
          setAcousticConf(sync.confidence);
          if (sync.best_video_id && sync.best_video_id !== selectedVideo.id) {
            const betterIdx = videos.findIndex(
              (v) => v.id === sync.best_video_id,
            );
            if (betterIdx >= 0) {
              setSelectedIdx(betterIdx);
              return;
            }
          }
          if (audioModeRef.current === "flac") {
            const { pos } = computeInterpolatedAudioPos();
            const lead = btSyncLeadMsRef.current / 1000;
            const snapTarget = Math.max(0, pos + sync.offset_sec + lead);
            if (isNativeEngine(engineRef.current)) {
              sendNativeCmd(
                `syncTo:${Math.round(snapTarget * 1000)}:true:force`,
              );
            } else {
              sendJs(
                `window.__bhavinForceSeek && window.__bhavinForceSeek(${snapTarget.toFixed(3)});`,
              );
            }
          }
        }
      })
      .finally(() => {
        if (!cancelled) setSyncAnalyzing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    videoAutoAcousticSync,
    track?.id,
    selectedVideo?.id,
    videos,
    computeInterpolatedAudioPos,
    sendNativeCmd,
    sendJs,
    isNativeEngine,
  ]);

  const forceResyncNow = useCallback(() => {
    if (audioModeRef.current === "yt") {
      if (isNativeEngine(engineRef.current)) {
        sendNativeCmd(ytFreePlaying ? "play" : "pause");
      } else {
        sendJs(
          `window.__bhavinYtFree && window.__bhavinYtFree(${ytFreePlaying ? "true" : "false"});`,
        );
      }
      return;
    }
    try {
      const { pos } = computeInterpolatedAudioPos();
      const lead = btSyncLeadMs / 1000;
      const target = Math.max(0, pos + effectiveAutoOffset + lead);
      if (isNativeEngine(engineRef.current)) {
        sendNativeCmd(`syncTo:${Math.round(target * 1000)}:true:force`);
      } else {
        sendJs(
          `window.__bhavinForceSeek && window.__bhavinForceSeek(${target.toFixed(3)});`,
        );
      }
    } catch {
      // ignore
    }
  }, [
    ytFreePlaying,
    computeInterpolatedAudioPos,
    btSyncLeadMs,
    effectiveAutoOffset,
    sendNativeCmd,
    sendJs,
    isNativeEngine,
  ]);

  resumeOnActiveRef.current = () => {
    nativeWatchPausedRef.current = true;
    nativeStartedAtRef.current = Date.now() - 2000;
    nativeLastFrameAtRef.current = Date.now();
    if (isNativeEngine(engineRef.current)) {
      sendNativeCmd("resumeFromPip");
      setTimeout(() => forceResyncNow(), 140);
    } else {
      forceResyncNow();
    }
  };

  // Continuous interpolated PLL sync loop (ONLY active in Hi-Res FLAC mode!)
  useEffect(() => {
    if (!visible || !selectedVideo || audioMode === "yt") return;
    const id = setInterval(() => {
      try {
        const { pos, playing } = computeInterpolatedAudioPos();
        const lead = btSyncLeadMs / 1000;
        const target = Math.max(0, pos + effectiveAutoOffset + lead);
        if (isNativeEngine(engineRef.current)) {
          sendNativeCmd(
            `syncTo:${Math.round(target * 1000)}:${playing ? "true" : "false"}`,
          );
        } else {
          sendJs(
            `window.__bhavinSync && window.__bhavinSync(${target.toFixed(3)},${playing ? "true" : "false"});`,
          );
        }
      } catch {
        // ignore
      }
    }, 500);
    return () => clearInterval(id);
  }, [
    visible,
    selectedVideo,
    audioMode,
    computeInterpolatedAudioPos,
    effectiveAutoOffset,
    btSyncLeadMs,
    sendNativeCmd,
    sendJs,
    isNativeEngine,
  ]);

  // The server's HLS playlist only has VP9 above 1080p, so 4K is offered to
  // the fallback players only when this phone decodes VP9 4K in hardware.
  // Software decoding 4K stalls as "buffering" on most phones.
  const canHardware4kFallback = useMemo(() => {
    if (!videoMaxQuality) return false;
    const vp9 = getBhavinVideoCapabilities()?.vp9;
    if (!vp9?.hardware) return false;
    return Math.min(vp9.maxHeight, vp9.maxHeight60 ?? vp9.maxHeight) >= 2160;
  }, [videoMaxQuality]);

  // Tier 2 VPS HLS fallback URL
  const vpsHlsUrl = useMemo(() => {
    if (!activeVideoId) return "";
    const safeId = activeVideoId.replace(/[^A-Za-z0-9_-]/g, "");
    return `${BHAVIN_MA_SUBSONIC_URL}/bhavin/yt-hls/master.m3u8?v=${encodeURIComponent(safeId)}&max=${canHardware4kFallback ? "1" : "0"}`;
  }, [activeVideoId, canHardware4kFallback]);

  // Tier 3 WebView fallback URL
  const ytPlayerUrl = useMemo(() => {
    if (!activeVideoId) return "";
    const safeId = activeVideoId.replace(/[^A-Za-z0-9_-]/g, "");
    const qHint = canHardware4kFallback ? "hd2160" : "hd1080";
    return `${BHAVIN_MA_SUBSONIC_URL}/bhavin/yt-player?v=${encodeURIComponent(safeId)}&q=${qHint}&max=${canHardware4kFallback ? "1" : "0"}`;
  }, [activeVideoId, canHardware4kFallback]);

  // Start position for initial native load so video jumps right to the live FLAC timestamp!
  const initialStartPosMs = useMemo(() => {
    if (!activeVideoId) return 0;
    const { pos } = computeInterpolatedAudioPos();
    return Math.max(
      0,
      Math.round((pos + (selectedVideo?.auto_offset ?? 0)) * 1000),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoId, selectedVideo?.auto_offset, computeInterpolatedAudioPos]);

  const handleNativeEvent = useCallback(
    (ev: BhavinPlayerEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          positionMs?: number;
          durationMs?: number;
          bufferedMs?: number;
          isBuffering?: boolean;
          height?: number;
          driftMs?: number;
          state?: string;
          videoFrameAgeMs?: number;
        };
        if (msg.type === "progress") {
          if (typeof msg.positionMs === "number" && msg.positionMs > 0) {
            ytCurRef.current = msg.positionMs / 1000;
          }
          const now = Date.now();
          if (typeof msg.positionMs === "number") {
            if (
              msg.positionMs > 0 &&
              msg.positionMs !== nativeLastPosRef.current
            ) {
              nativeLastProgressAtRef.current = now;
            }
            nativeLastPosRef.current = msg.positionMs;
          }
          if (typeof msg.bufferedMs === "number") {
            if (msg.bufferedMs > nativeBufferedRef.current + 100) {
              nativeLastProgressAtRef.current = now;
            }
            nativeBufferedRef.current = msg.bufferedMs;
          }
          if (
            typeof msg.videoFrameAgeMs === "number" &&
            msg.videoFrameAgeMs >= 0
          ) {
            // Only the default MediaCodec renderer reports frame ages; when it
            // does, a stale age is a real stall. A software decoder reports
            // none, so playback position is the liveness signal there.
            nativeFrameReportedRef.current = true;
            if (msg.videoFrameAgeMs < 2500) {
              nativeLastFrameAtRef.current = now;
            }
          }
          if (
            typeof msg.durationMs === "number" &&
            msg.durationMs > 0 &&
            typeof msg.positionMs === "number" &&
            msg.positionMs >= msg.durationMs - 1500
          ) {
            nativeEndedRef.current = true;
          }
          if (typeof msg.isBuffering === "boolean") {
            setNativeBuffering(msg.isBuffering);
          }
          if (typeof msg.height === "number" && msg.height > 0) {
            const label =
              msg.height >= 2160
                ? "4K 2160P"
                : msg.height >= 1440
                  ? "1440P QHD"
                  : msg.height >= 1080
                    ? "FHD 1080P"
                    : msg.height >= 720
                      ? "HD 720P"
                      : `${msg.height}P`;
            setActiveQuality(label);
          }
          if (typeof msg.driftMs === "number") {
            setDriftMs(msg.driftMs);
          }
        } else if (msg.type === "state") {
          if (msg.state === "ready") {
            nativeReadyRef.current = true;
            nativeLastProgressAtRef.current = Date.now();
            setNativeBuffering(false);
            const readyKey = `${activeVideoId}:${engineRef.current}`;
            if (
              audioModeRef.current === "flac" &&
              didInitialReadySyncRef.current !== readyKey
            ) {
              didInitialReadySyncRef.current = readyKey;
              const { pos } = computeInterpolatedAudioPos();
              const target = Math.max(0, pos + effectiveAutoOffset);
              if (Math.abs(target - ytCurRef.current) > 0.9) {
                forceResyncNow();
              }
            }
          } else if (msg.state === "buffering") {
            setNativeBuffering(true);
          } else if (msg.state === "ended") {
            nativeEndedRef.current = true;
          }
        } else if (msg.type === "error") {
          // 3-tier automatic cascade: Direct InnerTube -> VPS HLS -> Patched WebView
          setNativeBuffering(false);
          if (engineRef.current === "direct") {
            setEngine("vps_hls");
          } else if (engineRef.current === "vps_hls") {
            setEngine("webview");
          }
        }
      } catch {
        // ignore
      }
    },
    [
      forceResyncNow,
      activeVideoId,
      computeInterpolatedAudioPos,
      effectiveAutoOffset,
    ],
  );

  // Native video watchdog: move to the next engine (direct -> VPS HLS ->
  // WebView) only when the player is genuinely stalled. A slow software decoder
  // gets a long startup budget and any forward progress (position or buffer
  // growth) resets it; once ready, only a renderer that reports frame ages is
  // judged by them, otherwise a music video with an FFmpeg-decoded stream would
  // be flipped to another engine every few seconds while it plays fine.
  useEffect(() => {
    if (!visible || !isNativeEngine(engine)) return;
    nativeStartedAtRef.current = Date.now();
    nativeReadyRef.current = false;
    nativeEndedRef.current = false;
    nativeLastFrameAtRef.current = 0;
    nativeWatchPausedRef.current = false;
    nativeLastProgressAtRef.current = Date.now();
    nativeLastPosRef.current = 0;
    nativeBufferedRef.current = 0;
    nativeFrameReportedRef.current = false;
    const id = setInterval(() => {
      if (loading || resolvingDirect) return;
      if (AppState.currentState !== "active") {
        nativeWatchPausedRef.current = true;
        return;
      }
      const wantPlay =
        audioModeRef.current === "yt"
          ? ytFreePlayingRef.current
          : isPlayingRef.current;
      if (!wantPlay) {
        nativeWatchPausedRef.current = true;
        return;
      }
      if (nativeWatchPausedRef.current) {
        nativeWatchPausedRef.current = false;
        nativeLastFrameAtRef.current = Date.now();
        nativeLastProgressAtRef.current = Date.now();
        nativeStartedAtRef.current = Date.now() - 2000;
        return;
      }
      if (nativeEndedRef.current) return;
      const now = Date.now();
      const advance = () => {
        if (engineRef.current === "direct") {
          setNativeBuffering(true);
          setEngine("vps_hls");
        } else if (engineRef.current === "vps_hls") {
          setNativeBuffering(true);
          setEngine("webview");
        }
      };
      if (!nativeReadyRef.current) {
        const limit = engine === "direct" ? 20000 : 20000;
        const lastActivity = Math.max(
          nativeLastProgressAtRef.current,
          nativeLastFrameAtRef.current,
          nativeStartedAtRef.current,
        );
        if (
          now - nativeStartedAtRef.current > limit &&
          now - lastActivity > 8000
        ) {
          advance();
        }
        return;
      }
      if (nativeFrameReportedRef.current) {
        if (now - nativeLastFrameAtRef.current > 6000) advance();
      } else if (now - nativeLastProgressAtRef.current > 8000) {
        advance();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [visible, engine, loading, resolvingDirect, activeVideoId, selectedIdx]);

  // Keep fallback WebView alive across rotations
  useEffect(() => {
    if (!visible || engine !== "webview" || !ytPlayerUrl) return;
    const wantPlay =
      audioModeRef.current === "yt" ? ytFreePlaying : isPlayingRef.current;
    const kick = () => {
      const freePart =
        audioModeRef.current === "yt"
          ? `window.__bhavinYtFree && window.__bhavinYtFree(${wantPlay ? "true" : "false"}); `
          : "";
      sendJs(
        `${freePart}window.__bhavinResumeAfterRotate && window.__bhavinResumeAfterRotate(${wantPlay ? "true" : "false"});`,
      );
      if (audioModeRef.current === "flac" && wantPlay) {
        const { pos } = computeInterpolatedAudioPos();
        const lead = btSyncLeadMsRef.current / 1000;
        const target = Math.max(0, pos + effectiveAutoOffset + lead);
        sendJs(
          `window.__bhavinSync && window.__bhavinSync(${target.toFixed(3)}, true);`,
        );
      }
    };
    const t1 = setTimeout(kick, 180);
    const t2 = setTimeout(kick, 650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [
    visible,
    engine,
    ytPlayerUrl,
    ytFreePlaying,
    effectiveAutoOffset,
    computeInterpolatedAudioPos,
    sendJs,
  ]);

  const handleWebMessage = useCallback(
    (ev: BhavinWebViewMessageEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          cur?: number;
          drift?: number;
          quality?: string;
        };
        if (msg.type === "tick") {
          if (typeof msg.cur === "number" && msg.cur > 0) {
            ytCurRef.current = msg.cur;
          }
          if (typeof msg.drift === "number") setDriftMs(msg.drift);
          if (
            typeof msg.quality === "string" &&
            msg.quality &&
            msg.quality.toLowerCase() !== "unknown"
          ) {
            setActiveQuality(msg.quality.toUpperCase());
          }
        } else if (msg.type === "ready") {
          if (audioModeRef.current === "yt") {
            sendJs(
              `window.__bhavinYtFree && window.__bhavinYtFree(${ytFreePlayingRef.current ? "true" : "false"});`,
            );
          } else {
            forceResyncNow();
          }
        } else if (msg.type === "error") {
          const nextIdx = selectedIdx + 1;
          if (nextIdx < videos.length) {
            handleSelectVideoVersion(nextIdx);
          }
        }
      } catch {
        // ignore
      }
    },
    [
      videos.length,
      selectedIdx,
      forceResyncNow,
      handleSelectVideoVersion,
      sendJs,
    ],
  );

  const toggleOrientation = useCallback(() => {
    if (isLandscape) {
      void ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      );
    } else {
      void ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.LANDSCAPE,
      );
    }
  }, [isLandscape]);

  const effectivePlaying = audioMode === "yt" ? ytFreePlaying : isPlaying;
  const cleanQualityLabel =
    activeQuality && activeQuality !== "UNKNOWN"
      ? activeQuality
      : engine === "direct"
        ? "4K/HD DIRECT"
        : engine === "vps_hls"
          ? "HD HLS"
          : "HD";

  const nativeUrl =
    engine === "direct"
      ? (directStream?.videoUrl ?? "")
      : engine === "vps_hls"
        ? vpsHlsUrl
        : "";
  const nativeAudioUrl =
    engine === "direct" ? (directStream?.audioUrl ?? "") : "";
  const nativeHeadersJson =
    engine === "direct" ? (directStream?.headersJson ?? "{}") : "{}";

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={cleanupAndClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#000",
          paddingTop: isLandscape || stretchMode ? 0 : insets.top,
          paddingBottom: isLandscape ? 0 : insets.bottom,
        }}
      >
        {/* Video Viewport — Direct 210ms InnerTube + Native Media3 ExoPlayer MergingMediaSource */}
        <View
          style={
            isLandscape
              ? {
                  flex: 1,
                  width: "100%",
                  height: "100%",
                  backgroundColor: "#000",
                }
              : {
                  width: "100%",
                  aspectRatio: 16 / 9,
                  backgroundColor: "#000",
                  position: "relative",
                  overflow: "hidden",
                }
          }
        >
          {loading || resolvingDirect ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ActivityIndicator size="large" color="#10b981" />
              <Text style={{ color: "#d1d5db", marginTop: 10, fontSize: 13 }}>
                {loading
                  ? "Finding max-quality official video..."
                  : "Connecting direct 4K/HD video stream..."}
              </Text>
            </View>
          ) : error ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                padding: 20,
              }}
            >
              <Text style={{ color: "#f87171", textAlign: "center" }}>
                {error}
              </Text>
            </View>
          ) : isNativeEngine(engine) && nativeUrl ? (
            <>
              <BhavinPlayerView
                style={{ flex: 1, width: "100%", height: "100%" }}
                url={nativeUrl}
                audioTrackUrl={nativeAudioUrl || undefined}
                headersJson={nativeHeadersJson}
                muted={audioMode === "flac"}
                manageAudioFocus={false}
                startPositionMs={initialStartPosMs}
                aspectMode={stretchMode ? "stretch" : "fit"}
                pinchZoomEnabled
                cutoutFullscreen={isLandscape || stretchMode}
                command={playerCmd}
                onPlayerEvent={handleNativeEvent}
              />
              {bufferingShown && (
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
                    backgroundColor: "rgba(0,0,0,0.45)",
                  }}
                >
                  <ActivityIndicator size="large" color="#10b981" />
                  <Text
                    style={{
                      color: "#e5e7eb",
                      fontSize: 11.5,
                      fontWeight: "700",
                      marginTop: 8,
                    }}
                  >
                    Buffering Native {cleanQualityLabel} Video...
                  </Text>
                </View>
              )}
            </>
          ) : ytPlayerUrl ? (
            <BhavinWebView
              style={{ flex: 1, width: "100%", height: "100%" }}
              url={ytPlayerUrl}
              jsCommand={jsCommand}
              pinchZoomEnabled
              defaultStretch={stretchMode}
              onMessage={handleWebMessage}
            />
          ) : null}

          {/* Landscape full-screen tap catcher (toggles HUD & restarts 5s auto-hide timer) */}
          {isLandscape && !showHud && (
            <Pressable
              onPress={() => {
                setShowHud(true);
                setHudTouchTick((t) => t + 1);
              }}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: "transparent",
              }}
            />
          )}

          {/* Landscape overlay HUD (auto-hides in 5s) */}
          {isLandscape && showHud && (
            <Pressable
              onPress={() => setShowHud(false)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                paddingHorizontal: 20,
                paddingTop: 14,
                paddingBottom: 14,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor: "rgba(0,0,0,0.62)",
              }}
            >
              {showHud ? (
                <>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#fff",
                      fontWeight: "700",
                      fontSize: 15,
                      flex: 1,
                      marginRight: 10,
                    }}
                  >
                    {track?.title ?? "Music Video"}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {videos.length > 1 && (
                      <Pressable
                        onPress={() =>
                          handleSelectVideoVersion(
                            (selectedIdx + 1) % videos.length,
                          )
                        }
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: "#374151",
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            fontWeight: "700",
                            fontSize: 11,
                          }}
                        >
                          Video {selectedIdx + 1}/{videos.length}
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() => setStretchMode((v) => !v)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: stretchMode ? "#10b981" : "#374151",
                      }}
                    >
                      <Text
                        style={{
                          color: stretchMode ? "#000" : "#fff",
                          fontWeight: "700",
                          fontSize: 11,
                        }}
                      >
                        {stretchMode ? "Stretch ON" : "Fit"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={handleToggleAudioMode}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor:
                          audioMode === "flac" ? "#10b981" : "#3b82f6",
                      }}
                    >
                      <Text
                        style={{
                          color: "#000",
                          fontWeight: "700",
                          fontSize: 11,
                        }}
                      >
                        {audioMode === "flac" ? "Hi-Res FLAC" : "YT Audio"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={forceResyncNow}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <RefreshCw size={15} color="#fff" />
                    </Pressable>
                    <Pressable
                      onPress={handleTogglePlayback}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {effectivePlaying ? (
                        <Pause size={15} color="#fff" />
                      ) : (
                        <Play size={15} color="#fff" />
                      )}
                    </Pressable>
                    <Pressable
                      onPress={toggleOrientation}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Minimize2 size={15} color="#fff" />
                    </Pressable>
                    <Pressable
                      onPress={cleanupAndClose}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <X size={16} color="#fff" />
                    </Pressable>
                  </View>
                </>
              ) : (
                <View style={{ height: 28 }} />
              )}
            </Pressable>
          )}
        </View>

        {/* Portrait controls & video version switcher */}
        {!isLandscape && (
          <ScrollView
            style={{ flex: 1, backgroundColor: "#0e1015" }}
            contentContainerStyle={{ padding: 16, gap: 14 }}
          >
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
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 18, fontWeight: "700" }}
                >
                  {track?.title ?? "Music Video"}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: "#9ca3af", fontSize: 13, marginTop: 2 }}
                >
                  {track?.artist ?? ""}
                </Text>
              </View>
              <Pressable
                onPress={toggleOrientation}
                style={{
                  padding: 10,
                  borderRadius: 999,
                  backgroundColor: "#1f2430",
                }}
              >
                <Maximize2 size={18} color="#fff" />
              </Pressable>
              <Pressable
                onPress={cleanupAndClose}
                style={{
                  padding: 10,
                  borderRadius: 999,
                  backgroundColor: "#1f2430",
                }}
              >
                <X size={20} color="#fff" />
              </Pressable>
            </View>

            {/* Playback + Audio Switch + Stretch + Re-Sync */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <Pressable
                onPress={handleTogglePlayback}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: "#fff",
                }}
              >
                {effectivePlaying ? (
                  <Pause size={15} color="#000" />
                ) : (
                  <Play size={15} color="#000" />
                )}
                <Text
                  style={{ color: "#000", fontWeight: "700", fontSize: 13 }}
                >
                  {effectivePlaying ? "Pause" : "Play"}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleToggleAudioMode}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: audioMode === "flac" ? "#10b981" : "#3b82f6",
                }}
              >
                <Volume2 size={14} color="#000" />
                <Text
                  style={{ color: "#000", fontWeight: "700", fontSize: 12 }}
                >
                  {audioMode === "flac"
                    ? "Audio: Hi-Res FLAC"
                    : "Audio: YT Direct"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setStretchMode((v) => !v)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: stretchMode ? "#12352c" : "#1f2430",
                  borderWidth: 1,
                  borderColor: stretchMode ? "#10b981" : "#374151",
                }}
              >
                <Text
                  style={{
                    color: stretchMode ? "#10b981" : "#d1d5db",
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  {stretchMode ? "Stretch: ON" : "Stretch: Fit"}
                </Text>
              </Pressable>

              <Pressable
                onPress={forceResyncNow}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 11,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: "#1f2430",
                }}
              >
                <RefreshCw size={13} color="#fff" />
                <Text
                  style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}
                >
                  Re-Sync
                </Text>
              </Pressable>
            </View>

            {/* Acoustic Sync & Quality Status Banner */}
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 12,
                padding: 12,
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Text
                style={{
                  color: "#d1d5db",
                  fontSize: 12,
                  fontWeight: "700",
                  flex: 1,
                }}
              >
                {audioMode === "yt"
                  ? "Direct Native Audio Active (Zero Drift)"
                  : syncAnalyzing
                    ? "Locking ±20ms Acoustic Waveform..."
                    : acousticOffset != null
                      ? `Acoustic Lock (${Math.round(acousticConf * 100)}% match)`
                      : "Direct Native ExoPlayer Sync · Pinch to Zoom"}
              </Text>
              <Text
                style={{ color: "#10b981", fontSize: 12, fontWeight: "700" }}
              >
                {cleanQualityLabel}
                {audioMode === "yt"
                  ? " · DIRECT"
                  : driftMs != null && Math.abs(driftMs) <= 100
                    ? ` · ±${Math.abs(driftMs)}ms`
                    : acousticOffset != null
                      ? " · LOCKED"
                      : ""}
              </Text>
            </View>

            {/* Switch Video Version */}
            {videos.length > 1 && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 12,
                    fontWeight: "700",
                    textTransform: "uppercase",
                  }}
                >
                  Switch Video Version ({videos.length})
                </Text>
                {videos.slice(0, 5).map((v, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => handleSelectVideoVersion(idx)}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        backgroundColor: active ? "#12352c" : "#161922",
                        borderWidth: 1,
                        borderColor: active ? "#10b981" : "#242938",
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontWeight: "600",
                          fontSize: 13,
                        }}
                      >
                        {v.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{ color: "#9ca3af", fontSize: 11, marginTop: 2 }}
                      >
                        {[v.channel, v.duration ? String(v.duration) : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
