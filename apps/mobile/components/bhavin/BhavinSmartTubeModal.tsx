import * as ScreenOrientation from "expo-screen-orientation";
import Gauge from "lucide-react-native/icons/gauge";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import Repeat from "lucide-react-native/icons/repeat";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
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
} from "@/modules/bhavin-player";
import {
  BhavinWebView,
  type BhavinWebViewMessageEvent,
  setImmersiveFullscreen,
} from "@/modules/bhavin-webview";
import {
  type BhavinHighlightVideo,
  type BhavinSmartTubeInfo,
  fetchBhavinSmartTubeInfo,
  fetchBhavinSportsHighlight,
} from "@/services/bhavinV5Hub";
import {
  type DirectYouTubeStream,
  resolveDirectYouTubeStream,
} from "@/services/bhavinYoutubeDirect";
import { pause as pauseMusicPlayer } from "@/services/player";
import useBhavinSettings from "@/stores/bhavinSettings";

export interface BhavinSmartTubeModalProps {
  visible: boolean;
  /** Direct YouTube video ID (e.g. Movie Trailer) */
  videoId?: string;
  /** Or Sports Official Highlight query to auto-resolve IN-APP */
  highlightQuery?: string;
  title?: string;
  subtitle?: string;
  onClose: () => void;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const QUALITY_OPTIONS: { id: string; label: string; maxH: number }[] = [
  { id: "highres", label: "4K Max", maxH: 2160 },
  { id: "hd1440", label: "1440p", maxH: 1440 },
  { id: "hd1080", label: "1080p", maxH: 1080 },
  { id: "hd720", label: "720p", maxH: 720 },
];

type SmartEngine = "direct" | "vps_hls" | "webview";

function fmtSec(s: number): string {
  const total = Math.max(0, Math.floor(s));
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function fmtCompact(n?: number): string {
  if (!n || n <= 0) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/**
 * In-App SmartTube Engine (inspired by yuliskov/SmartTube):
 * - Plays Official Sports Highlights & Movie Trailers 100% IN-APP via Direct 210ms InnerTube + Native Media3 ExoPlayer (+ VPS HLS & WebView fallback!)
 * - SponsorBlock Auto-Skip (Sponsor / Intro / Outro / Self-Promo)
 * - Return YouTube Dislike (Likes / Dislikes / Rating) & DeArrow Clean Titles
 * - 4K / 1440p / 1080p / 720p Quality Selector, Playback Speed (0.5x–2x), A-B Loop
 * - Stretch / Zoom / Fit + Edge-to-Edge Notch-Ignoring Fullscreen
 */
export default function BhavinSmartTubeModal({
  visible,
  videoId,
  highlightQuery,
  title,
  subtitle,
  onClose,
}: BhavinSmartTubeModalProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const sbEnabled = useBhavinSettings((s) => s.smartTubeSponsorBlock);
  const setSbEnabled = useBhavinSettings((s) => s.setSmartTubeSponsorBlock);
  const defaultStretch = useBhavinSettings((s) => s.videoStretchDefault);

  const [resolving, setResolving] = useState(false);
  const [candidates, setCandidates] = useState<BhavinHighlightVideo[]>([]);
  const [activeVideoId, setActiveVideoId] = useState("");
  const [activeTitle, setActiveTitle] = useState("");
  const [stInfo, setStInfo] = useState<BhavinSmartTubeInfo | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [engine, setEngine] = useState<SmartEngine>("direct");
  const [directStream, setDirectStream] = useState<DirectYouTubeStream | null>(
    null,
  );
  const [resolvingDirect, setResolvingDirect] = useState(false);
  const [nativeBuffering, setNativeBuffering] = useState(true);

  const [isPlaying, setIsPlaying] = useState(true);
  const [curSec, setCurSec] = useState(0);
  const [durSec, setDurSec] = useState(0);
  const [speed, setSpeed] = useState(1.0);
  // Phones start at 1080p (fast hardware decode); TV keeps 4K Max.
  const [quality, setQuality] = useState(() =>
    Platform.isTV ? "highres" : "hd1080",
  );
  const [aspect, setAspect] = useState<"stretch" | "zoom" | "fit">(
    defaultStretch ? "stretch" : "fit",
  );
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [showHud, setShowHud] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [playerCmd, setPlayerCmd] = useState("");
  const [jsCmd, setJsCmd] = useState("");

  const cmdSeqRef = useRef(0);
  const nativeSeqRef = useRef(0);
  const lastSkippedEndRef = useRef(-1);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const sbEnabledRef = useRef(sbEnabled);
  sbEnabledRef.current = sbEnabled;
  const stInfoRef = useRef(stInfo);
  stInfoRef.current = stInfo;
  const loopARef = useRef(loopA);
  loopARef.current = loopA;
  const loopBRef = useRef(loopB);
  loopBRef.current = loopB;

  const isNativeEngine = (eng: SmartEngine) =>
    eng === "direct" || eng === "vps_hls";

  const sendNativeCmd = useCallback((cmd: string) => {
    nativeSeqRef.current += 1;
    setPlayerCmd(`${nativeSeqRef.current}:${cmd}`);
  }, []);

  const sendSmartCmd = useCallback((action: string, val?: unknown) => {
    cmdSeqRef.current += 1;
    const arg = val === undefined ? "null" : JSON.stringify(val);
    setJsCmd(
      `${cmdSeqRef.current}:window.__bhavinSmartCmd && window.__bhavinSmartCmd(${JSON.stringify(action)}, ${arg});`,
    );
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  // Resolve videoId or highlightQuery on open
  useEffect(() => {
    if (!visible) {
      setImmersiveFullscreen(false);
      void ScreenOrientation.unlockAsync().catch(() => {});
      return;
    }
    try {
      pauseMusicPlayer();
    } catch {
      // ignore
    }
    setErrorText(null);
    setStInfo(null);
    setCandidates([]);
    setEngine("direct");
    setDirectStream(null);
    setNativeBuffering(true);
    setSpeed(1.0);
    setLoopA(null);
    setLoopB(null);
    setCurSec(0);
    setDurSec(0);
    setShowHud(true);
    setAspect(defaultStretch ? "stretch" : "fit");
    lastSkippedEndRef.current = -1;

    let cancelled = false;
    if (videoId) {
      setActiveVideoId(videoId);
      setActiveTitle(title || "Official Video");
      setResolving(false);
    } else if (highlightQuery) {
      setResolving(true);
      setActiveVideoId("");
      setActiveTitle(title || highlightQuery);
      void fetchBhavinSportsHighlight(highlightQuery)
        .then((list) => {
          if (cancelled) return;
          setCandidates(list);
          if (list[0]?.ytId) {
            setActiveVideoId(list[0].ytId);
            setActiveTitle(list[0].title || title || highlightQuery);
          } else {
            setErrorText("No official highlights found for this match yet.");
          }
        })
        .catch(() => {
          if (!cancelled) setErrorText("Could not load highlights right now.");
        })
        .finally(() => {
          if (!cancelled) setResolving(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [visible, videoId, highlightQuery, title, defaultStretch]);

  // Tier 1: Ultra-fast ~210ms direct InnerTube resolver (from user's residential IP, zero bot-block!)
  useEffect(() => {
    if (!visible || !activeVideoId) return;
    let cancelled = false;
    const maxH = QUALITY_OPTIONS.find((q) => q.id === quality)?.maxH ?? 2160;
    setResolvingDirect(true);
    setDirectStream(null);
    setEngine("direct");
    setNativeBuffering(true);

    resolveDirectYouTubeStream(activeVideoId, maxH)
      .then((stream) => {
        if (cancelled) return;
        if (stream?.videoUrl) {
          setDirectStream(stream);
          setEngine("direct");
        } else {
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
  }, [visible, activeVideoId, quality]);

  // Fetch SmartTube SponsorBlock + Return YouTube Dislike + DeArrow for active video
  useEffect(() => {
    if (!visible || !activeVideoId) return;
    let cancelled = false;
    lastSkippedEndRef.current = -1;
    void fetchBhavinSmartTubeInfo(activeVideoId).then((info) => {
      if (cancelled || !info) return;
      setStInfo(info);
      if (engineRef.current === "webview") {
        sendSmartCmd("sbSegments", info.segments);
        sendSmartCmd("sbEnabled", sbEnabled);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visible, activeVideoId, sbEnabled, sendSmartCmd]);

  useEffect(() => {
    if (!visible) return;
    setImmersiveFullscreen(isLandscape || aspect !== "fit");
    return () => setImmersiveFullscreen(false);
  }, [visible, isLandscape, aspect]);

  // Fast engine failover: a stalled player moves on instead of buffering forever.
  useEffect(() => {
    if (!visible || !isNativeEngine(engine) || !nativeBuffering) return;
    if (resolvingDirect || resolving) return;
    const delay = engine === "direct" ? 8000 : 10000;
    const timer = setTimeout(() => {
      if (engineRef.current === "direct") setEngine("vps_hls");
      else if (engineRef.current === "vps_hls") setEngine("webview");
    }, delay);
    return () => clearTimeout(timer);
  }, [
    visible,
    engine,
    nativeBuffering,
    resolvingDirect,
    resolving,
    activeVideoId,
  ]);

  const vpsHlsUrl = useMemo(() => {
    if (!activeVideoId) return "";
    const safeId = activeVideoId.replace(/[^A-Za-z0-9_-]/g, "");
    return `${BHAVIN_MA_SUBSONIC_URL}/bhavin/yt-hls/master.m3u8?v=${encodeURIComponent(safeId)}&q=${encodeURIComponent(quality)}&max=1`;
  }, [activeVideoId, quality]);

  const webPlayerUrl = useMemo(() => {
    if (!activeVideoId) return "";
    const safeId = activeVideoId.replace(/[^A-Za-z0-9_-]/g, "");
    return `${BHAVIN_MA_SUBSONIC_URL}/bhavin/smarttube/player?v=${encodeURIComponent(safeId)}&q=${encodeURIComponent(quality)}`;
  }, [activeVideoId, quality]);

  const handleNativeEvent = useCallback(
    (ev: BhavinPlayerEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          positionMs?: number;
          durationMs?: number;
          isPlaying?: boolean;
          isBuffering?: boolean;
          state?: string;
        };
        if (msg.type === "progress") {
          const cur = (msg.positionMs ?? 0) / 1000;
          const dur = (msg.durationMs ?? 0) / 1000;
          setCurSec(cur);
          if (dur > 0) setDurSec(dur);
          if (typeof msg.isPlaying === "boolean") setIsPlaying(msg.isPlaying);
          if (typeof msg.isBuffering === "boolean")
            setNativeBuffering(msg.isBuffering);

          // Native SponsorBlock Auto-Skip!
          const segs = stInfoRef.current?.segments ?? [];
          if (sbEnabledRef.current && segs.length > 0 && msg.isPlaying) {
            for (const s of segs) {
              if (
                cur >= s.start &&
                cur < s.end - 0.5 &&
                Math.abs(lastSkippedEndRef.current - s.end) > 0.4
              ) {
                lastSkippedEndRef.current = s.end;
                sendNativeCmd(`seek:${Math.round(s.end * 1000)}`);
                flashToast(
                  `⏭ SponsorBlock skipped ${(s.category || "segment").toUpperCase()}`,
                );
                break;
              }
            }
          }
          // Native A-B Loop!
          const la = loopARef.current;
          const lb = loopBRef.current;
          if (
            la !== null &&
            lb !== null &&
            lb > la &&
            cur >= lb &&
            msg.isPlaying
          ) {
            sendNativeCmd(`seek:${Math.round(la * 1000)}`);
          }
        } else if (msg.type === "state") {
          if (msg.state === "ready") setNativeBuffering(false);
          else if (msg.state === "buffering") setNativeBuffering(true);
        } else if (msg.type === "error") {
          setNativeBuffering(false);
          if (engineRef.current === "direct") setEngine("vps_hls");
          else if (engineRef.current === "vps_hls") setEngine("webview");
        }
      } catch {
        // ignore
      }
    },
    [sendNativeCmd, flashToast],
  );

  const handleMessage = useCallback(
    (ev: BhavinWebViewMessageEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          cur?: number;
          dur?: number;
          state?: number;
          category?: string;
        };
        if (msg.type === "ready") {
          sendSmartCmd("aspect", aspect);
          if (stInfo?.segments?.length) {
            sendSmartCmd("sbSegments", stInfo.segments);
          }
          sendSmartCmd("sbEnabled", sbEnabled);
        } else if (msg.type === "tick") {
          setCurSec(msg.cur ?? 0);
          if ((msg.dur ?? 0) > 0) setDurSec(msg.dur ?? 0);
          setIsPlaying(msg.state === 1 || msg.state === 3);
        } else if (msg.type === "sbSkipped") {
          flashToast(
            `⏭ SponsorBlock skipped ${(msg.category || "segment").toUpperCase()}`,
          );
        }
      } catch {
        // ignore
      }
    },
    [aspect, stInfo, sbEnabled, sendSmartCmd, flashToast],
  );

  const cycleAspect = () => {
    const next =
      aspect === "stretch" ? "zoom" : aspect === "zoom" ? "fit" : "stretch";
    setAspect(next);
    if (engineRef.current === "webview") {
      sendSmartCmd("aspect", next);
    }
    flashToast(`Aspect: ${next.toUpperCase()}`);
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(speed);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length] ?? 1;
    setSpeed(next);
    if (isNativeEngine(engineRef.current)) {
      sendNativeCmd(`speed:${next}`);
    } else {
      sendSmartCmd("speed", next);
    }
    flashToast(`Speed: ${next}×`);
  };

  const toggleAbLoop = () => {
    if (loopA === null) {
      setLoopA(curSec);
      setLoopB(null);
      flashToast(`A-B Loop Start set at ${fmtSec(curSec)}`);
    } else if (loopB === null) {
      const b = Math.max(loopA + 2, curSec);
      setLoopB(b);
      if (engineRef.current === "webview") {
        sendSmartCmd("setLoop", { a: loopA, b });
      }
      flashToast(`Looping ${fmtSec(loopA)} → ${fmtSec(b)}`);
    } else {
      setLoopA(null);
      setLoopB(null);
      if (engineRef.current === "webview") {
        sendSmartCmd("setLoop", { a: null, b: null });
      }
      flashToast("A-B Loop Cleared");
    }
  };

  const handleTogglePlay = () => {
    if (isNativeEngine(engineRef.current)) {
      const next = !isPlaying;
      setIsPlaying(next);
      sendNativeCmd(next ? "play" : "pause");
    } else {
      sendSmartCmd("toggle");
    }
  };

  const handleSeekBy = (deltaSec: number) => {
    if (isNativeEngine(engineRef.current)) {
      sendNativeCmd(`seekBy:${Math.round(deltaSec * 1000)}`);
    } else {
      sendSmartCmd("seekBy", deltaSec);
    }
  };

  const handleClose = () => {
    sendNativeCmd("pause");
    sendSmartCmd("pause");
    setImmersiveFullscreen(false);
    void ScreenOrientation.unlockAsync().catch(() => {});
    onClose();
  };

  const displayTitle =
    stInfo?.dearrowTitle || activeTitle || title || "SmartTube";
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
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      supportedOrientations={["portrait", "landscape"]}
      onRequestClose={handleClose}
    >
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        {/* Video Viewport */}
        <View
          style={{
            flex: isLandscape ? 1 : 0,
            height: isLandscape ? undefined : Math.round(width * 0.62),
            marginTop: isLandscape ? 0 : insets.top,
            backgroundColor: "#000",
            position: "relative",
          }}
        >
          {resolving || resolvingDirect ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <ActivityIndicator size="large" color="#10b981" />
              <Text
                style={{ color: "#e5e7eb", fontSize: 13, fontWeight: "700" }}
              >
                {resolving
                  ? "Finding Official Highlights (SmartTube)..."
                  : "Connecting Direct 4K/HD Stream..."}
              </Text>
            </View>
          ) : errorText ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                padding: 24,
                gap: 12,
              }}
            >
              <Text
                style={{
                  color: "#f87171",
                  fontSize: 14,
                  fontWeight: "700",
                  textAlign: "center",
                }}
              >
                {errorText}
              </Text>
              <Pressable
                onPress={handleClose}
                style={{
                  paddingHorizontal: 18,
                  paddingVertical: 9,
                  borderRadius: 999,
                  backgroundColor: "#1f2937",
                }}
              >
                <Text style={{ color: "#fff", fontWeight: "800" }}>Close</Text>
              </Pressable>
            </View>
          ) : isNativeEngine(engine) && nativeUrl ? (
            <>
              <BhavinPlayerView
                style={{ flex: 1, width: "100%", height: "100%" }}
                url={nativeUrl}
                audioTrackUrl={nativeAudioUrl || undefined}
                headersJson={nativeHeadersJson}
                muted={false}
                aspectMode={aspect}
                pinchZoomEnabled
                cutoutFullscreen={isLandscape || aspect !== "fit"}
                command={playerCmd}
                onPlayerEvent={handleNativeEvent}
              />
              {nativeBuffering && (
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
                </View>
              )}
            </>
          ) : webPlayerUrl ? (
            <BhavinWebView
              style={{ flex: 1, width: "100%", height: "100%" }}
              url={webPlayerUrl}
              jsCommand={jsCmd}
              pinchZoomEnabled
              defaultStretch={aspect !== "fit"}
              onMessage={handleMessage}
            />
          ) : null}

          {/* Tap-to-toggle HUD layer */}
          <Pressable
            onPress={() => setShowHud((v) => !v)}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              justifyContent: "space-between",
              padding: 12,
              backgroundColor: showHud ? "rgba(0,0,0,0.34)" : "transparent",
            }}
          >
            {showHud && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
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
                        paddingHorizontal: 6,
                        paddingVertical: 2,
                        borderRadius: 5,
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 9.5,
                          fontWeight: "900",
                        }}
                      >
                        SMARTTUBE · {directStream?.qualityLabel || "NO ADS"}
                      </Text>
                    </View>
                    {stInfo?.ryd?.likes ? (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 4,
                          backgroundColor: "rgba(0,0,0,0.7)",
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 5,
                        }}
                      >
                        <ThumbsUp size={10} color="#10b981" />
                        <Text
                          style={{
                            color: "#fff",
                            fontSize: 9.5,
                            fontWeight: "800",
                          }}
                        >
                          {fmtCompact(stInfo.ryd.likes)}
                        </Text>
                        <ThumbsDown size={10} color="#f87171" />
                        <Text
                          style={{
                            color: "#fca5a5",
                            fontSize: 9.5,
                            fontWeight: "800",
                          }}
                        >
                          {fmtCompact(stInfo.ryd.dislikes)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#fff",
                      fontSize: 13.5,
                      fontWeight: "800",
                      marginTop: 3,
                    }}
                  >
                    {displayTitle}
                  </Text>
                </View>

                <Pressable
                  onPress={handleClose}
                  style={{
                    padding: 8,
                    borderRadius: 999,
                    backgroundColor: "rgba(0,0,0,0.72)",
                  }}
                >
                  <X size={18} color="#fff" />
                </Pressable>
              </View>
            )}

            {toast && (
              <View
                style={{
                  alignSelf: "center",
                  backgroundColor: "rgba(16,185,129,0.92)",
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 999,
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 11.5, fontWeight: "900" }}
                >
                  {toast}
                </Text>
              </View>
            )}

            {showHud && (
              <View style={{ gap: 8 }}>
                {/* Transport Row */}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 18,
                  }}
                >
                  <Pressable
                    onPress={() => handleSeekBy(-10)}
                    style={{
                      padding: 9,
                      borderRadius: 999,
                      backgroundColor: "rgba(0,0,0,0.65)",
                    }}
                  >
                    <RotateCcw size={18} color="#fff" />
                  </Pressable>
                  <Pressable
                    onPress={handleTogglePlay}
                    style={{
                      padding: 13,
                      borderRadius: 999,
                      backgroundColor: "#10b981",
                    }}
                  >
                    {isPlaying ? (
                      <Pause size={22} color="#000" fill="#000" />
                    ) : (
                      <Play size={22} color="#000" fill="#000" />
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => handleSeekBy(10)}
                    style={{
                      padding: 9,
                      borderRadius: 999,
                      backgroundColor: "rgba(0,0,0,0.65)",
                    }}
                  >
                    <RotateCw size={18} color="#fff" />
                  </Pressable>
                </View>

                {/* Progress + SmartTube Toolbar */}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 6,
                    backgroundColor: "rgba(0,0,0,0.72)",
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Text
                    style={{
                      color: "#e5e7eb",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    {fmtSec(curSec)} / {fmtSec(durSec)}
                  </Text>

                  <View
                    style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}
                  >
                    <Pressable
                      onPress={() => {
                        const next = !sbEnabled;
                        setSbEnabled(next);
                        if (engineRef.current === "webview") {
                          sendSmartCmd("sbEnabled", next);
                        }
                        flashToast(
                          next
                            ? `SponsorBlock ON (${stInfo?.segments?.length ?? 0} skips)`
                            : "SponsorBlock OFF",
                        );
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: sbEnabled ? "#12352c" : "#1f2937",
                      }}
                    >
                      <ShieldCheck
                        size={11}
                        color={sbEnabled ? "#10b981" : "#9ca3af"}
                      />
                      <Text
                        style={{
                          color: sbEnabled ? "#6ee7b7" : "#9ca3af",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        SB {sbEnabled ? "ON" : "OFF"}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={cycleSpeed}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 3,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: "#1f2937",
                      }}
                    >
                      <Gauge size={11} color="#fff" />
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        {speed}×
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={toggleAbLoop}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 3,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: loopA !== null ? "#7c3aed" : "#1f2937",
                      }}
                    >
                      <Repeat size={11} color="#fff" />
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        {loopB !== null
                          ? "A↔B"
                          : loopA !== null
                            ? "Set B"
                            : "A-B"}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={cycleAspect}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 3,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: "#1f2937",
                      }}
                    >
                      <Maximize2 size={11} color="#10b981" />
                      <Text
                        style={{
                          color: "#10b981",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        {aspect.toUpperCase()}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        void ScreenOrientation.lockAsync(
                          isLandscape
                            ? ScreenOrientation.OrientationLock.PORTRAIT_UP
                            : ScreenOrientation.OrientationLock.LANDSCAPE,
                        ).catch(() => {});
                      }}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: "#10b981",
                      }}
                    >
                      <Text
                        style={{
                          color: "#000",
                          fontSize: 10,
                          fontWeight: "900",
                        }}
                      >
                        {isLandscape ? "Portrait" : "Full ↻"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )}
          </Pressable>
        </View>

        {/* Portrait Details: Quality Picker + Official Highlights Switcher */}
        {!isLandscape && (
          <ScrollView
            style={{ flex: 1, backgroundColor: "#0e1015" }}
            contentContainerStyle={{
              padding: 16,
              paddingBottom: insets.bottom + 24,
              gap: 14,
            }}
          >
            <View style={{ gap: 4 }}>
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
                {displayTitle}
              </Text>
              {subtitle ? (
                <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                  {subtitle}
                </Text>
              ) : null}
              <Text
                style={{ color: "#10b981", fontSize: 11, fontWeight: "700" }}
              >
                SmartTube Direct Engine · SponsorBlock (
                {stInfo?.segments?.length ?? 0} segments) · DeArrow ·
                Pinch-to-Zoom
              </Text>
            </View>

            {/* Quality Selector Chips */}
            <View style={{ gap: 6 }}>
              <Text
                style={{
                  color: "#9ca3af",
                  fontSize: 11,
                  fontWeight: "800",
                  textTransform: "uppercase",
                }}
              >
                Video Quality (SmartTube)
              </Text>
              <View style={{ flexDirection: "row", gap: 7, flexWrap: "wrap" }}>
                {QUALITY_OPTIONS.map((q) => {
                  const act = quality === q.id;
                  return (
                    <Pressable
                      key={q.id}
                      onPress={() => {
                        setQuality(q.id);
                        if (engineRef.current === "webview") {
                          sendSmartCmd("quality", q.id);
                        }
                        flashToast(`Quality: ${q.label}`);
                      }}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 999,
                        backgroundColor: act ? "#10b981" : "#181d28",
                      }}
                    >
                      <Text
                        style={{
                          color: act ? "#000" : "#e5e7eb",
                          fontSize: 11.5,
                          fontWeight: "800",
                        }}
                      >
                        {q.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Alternative Official Highlights / Clips */}
            {candidates.length > 1 && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 11,
                    fontWeight: "800",
                    textTransform: "uppercase",
                  }}
                >
                  More Official Highlights ({candidates.length})
                </Text>
                {candidates.map((vid) => {
                  const act = vid.ytId === activeVideoId;
                  return (
                    <Pressable
                      key={vid.ytId}
                      onPress={() => {
                        setActiveVideoId(vid.ytId);
                        setActiveTitle(vid.title);
                      }}
                      style={{
                        padding: 11,
                        borderRadius: 12,
                        backgroundColor: act ? "#12352c" : "#161922",
                        borderWidth: 1,
                        borderColor: act ? "#10b981" : "#242938",
                        gap: 3,
                      }}
                    >
                      <Text
                        numberOfLines={2}
                        style={{
                          color: "#fff",
                          fontSize: 12.5,
                          fontWeight: "800",
                        }}
                      >
                        {vid.title}
                      </Text>
                      <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                        {[vid.channel, vid.duration]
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
