import * as ScreenOrientation from "expo-screen-orientation";
import AudioLines from "lucide-react-native/icons/audio-lines";
import Captions from "lucide-react-native/icons/captions";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Download from "lucide-react-native/icons/download";
import Layers from "lucide-react-native/icons/layers";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import RotateCcw from "lucide-react-native/icons/rotate-ccw";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Timer from "lucide-react-native/icons/timer";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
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
} from "@/modules/bhavin-player";
import { setImmersiveFullscreen } from "@/modules/bhavin-webview";
import type { BhavinCinemaSubtitle } from "@/services/bhavinMediaHub";
import { pause as pauseMusicPlayer } from "@/services/player";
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
  recentChannels?: { id: string; name: string }[];
  onSelectRecentChannel?: (channelId: string) => void;
  onChannelStep?: (delta: -1 | 1) => void;
  onProgressSave?: (positionMs: number, durationMs: number) => void;
  onClose: () => void;
}

type DrawerMode = "none" | "sources" | "audio" | "subtitles" | "speed" | "sleep";

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function BhavinNativePlayerModal({
  visible,
  title,
  subtitle,
  isLive,
  sources,
  initialSourceIdx = 0,
  startPositionMs = 0,
  externalSubtitles = [],
  recentChannels = [],
  onSelectRecentChannel,
  onChannelStep,
  onProgressSave,
  onClose,
}: BhavinNativePlayerModalProps) {
  const defaultAspect = useBhavinSettings((s) => s.videoAspectMode);
  const autoBackup = useBhavinSettings((s) => s.iptvAutoBackup);
  const showFrameRate = useBhavinSettings((s) => s.iptvShowFrameRate);
  const timeshiftEnabled = useBhavinSettings((s) => s.iptvTimeshiftEnabled);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinLeft, setSleepMinLeft] = useState<number>(0);

  const [sourceIdx, setSourceIdx] = useState(initialSourceIdx);
  const [aspectMode, setAspectMode] =
    useState<BhavinPlayerAspectMode>(defaultAspect);
  const [showHud, setShowHud] = useState(true);
  const [drawer, setDrawer] = useState<DrawerMode>("none");
  const [command, setCommand] = useState("");
  const [isPlaying, setIsPlaying] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [positionMs, setPositionMs] = useState(startPositionMs);
  const [durationMs, setDurationMs] = useState(0);
  const [videoInfo, setVideoInfo] = useState("");
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1.0);
  const [activeExtSubUrl, setActiveExtSubUrl] = useState<string | undefined>(
    undefined,
  );
  const [resumeOffsetMs, setResumeOffsetMs] = useState(startPositionMs);

  const [audioTracks, setAudioTracks] = useState<BhavinPlayerTrackItem[]>([]);
  const [videoTracks, setVideoTracks] = useState<BhavinPlayerTrackItem[]>([]);
  const [subTracks, setSubTracks] = useState<BhavinPlayerTrackItem[]>([]);

  const cmdSeqRef = useRef(0);
  const failCountRef = useRef(0);
  const consecutiveChannelFailsRef = useRef(0);
  const keepBannerOnNextResetRef = useRef(false);
  const posRef = useRef(startPositionMs);
  const durRef = useRef(0);

  const sendCmd = useCallback((body: string) => {
    cmdSeqRef.current += 1;
    setCommand(`${cmdSeqRef.current}:${body}`);
  }, []);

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
    setAspectMode(defaultAspect);
    setDrawer("none");
    setShowHud(true);
    setIsBuffering(true);
    if (keepBannerOnNextResetRef.current) {
      keepBannerOnNextResetRef.current = false;
    } else {
      setStatusBanner(null);
      consecutiveChannelFailsRef.current = 0;
    }
    setSpeed(1.0);
    setActiveExtSubUrl(undefined);
    setResumeOffsetMs(startPositionMs);
    setPositionMs(startPositionMs);
    posRef.current = startPositionMs;
    failCountRef.current = 0;
  }, [visible, title, initialSourceIdx, defaultAspect, startPositionMs]);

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
  const headersJson = useMemo(
    () => JSON.stringify(activeSource?.headers ?? {}),
    [activeSource?.headers],
  );

  const handleClose = useCallback(() => {
    if (!isLive && onProgressSave && posRef.current > 5000) {
      onProgressSave(posRef.current, durRef.current);
    }
    setImmersiveFullscreen(false);
    void ScreenOrientation.unlockAsync().catch(() => {});
    setSleepEndAt(null);
    onClose();
  }, [isLive, onProgressSave, onClose]);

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
      setSourceIdx(nextIdx);
      setIsBuffering(true);
      setDrawer("none");
      setStatusBanner(
        reason ?? `Switched to ${sources[nextIdx]?.label ?? "source"}`,
      );
      setTimeout(() => setStatusBanner(null), 3000);
    },
    [sources, isLive],
  );

  const triggerAutoFailover = useCallback(
    (errLabel: string) => {
      // Layer 1: Try all remaining verified backups of the current channel/movie first
      if (
        autoBackup &&
        sources.length > 1 &&
        failCountRef.current < sources.length - 1
      ) {
        failCountRef.current += 1;
        const nextIdx = (sourceIdx + 1) % sources.length;
        switchSource(
          nextIdx,
          `${errLabel} — switching to ${sources[nextIdx]?.label ?? `Backup #${nextIdx}`}...`,
        );
        return;
      }

      // Layer 2: For Live TV, if every backup of this channel failed (401 or other error),
      // automatically switch to the next live channel (capped at 10 consecutive skips).
      if (isLive && onChannelStep && consecutiveChannelFailsRef.current < 10) {
        consecutiveChannelFailsRef.current += 1;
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
    [autoBackup, sources, sourceIdx, switchSource, isLive, onChannelStep, title],
  );

  // Live buffering stall watchdog (9s): auto-switches backup/channel if a portal hangs silently
  useEffect(() => {
    if (!visible || !isLive || !isBuffering || !activeSource?.url) return;
    const timer = setTimeout(() => {
      triggerAutoFailover("Stream timeout");
    }, 9000);
    return () => clearTimeout(timer);
  }, [visible, isLive, isBuffering, activeSource?.url, sourceIdx, triggerAutoFailover]);

  const handlePlayerEvent = useCallback(
    (ev: BhavinPlayerEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          positionMs?: number;
          durationMs?: number;
          isPlaying?: boolean;
          isBuffering?: boolean;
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
        };
        if (msg.type === "progress") {
          const p = msg.positionMs ?? 0;
          const d = msg.durationMs ?? 0;
          posRef.current = p;
          durRef.current = d;
          setPositionMs(p);
          setDurationMs(d);
          setIsPlaying(Boolean(msg.isPlaying));
          setIsBuffering(Boolean(msg.isBuffering));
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
          }
        } else if (msg.type === "tracks") {
          setAudioTracks(msg.audio ?? []);
          setVideoTracks(msg.video ?? []);
          setSubTracks(msg.subtitles ?? []);
        } else if (msg.type === "aspectChanged" && msg.mode) {
          setAspectMode(msg.mode);
        } else if (msg.type === "error") {
          const errLabel =
            msg.httpStatus && msg.httpStatus > 0
              ? `Error ${msg.httpStatus}`
              : msg.code || msg.message || "Stream error";
          triggerAutoFailover(errLabel);
        }
      } catch {
        // ignore
      }
    },
    [showFrameRate, triggerAutoFailover],
  );

  const cycleAspect = useCallback(() => {
    setAspectMode((prev) =>
      prev === "stretch" ? "zoom" : prev === "zoom" ? "fit" : "stretch",
    );
  }, []);

  const progressRatio =
    !isLive && durationMs > 0
      ? Math.max(0, Math.min(1, positionMs / durationMs))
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
        {activeSource?.url ? (
          <BhavinPlayerView
            style={{ flex: 1, width: "100%", height: "100%" }}
            url={activeSource.url}
            headersJson={headersJson}
            isLive={isLive}
            startPositionMs={isLive ? 0 : resumeOffsetMs}
            subtitleUrl={activeExtSubUrl}
            aspectMode={aspectMode}
            pinchZoomEnabled
            cutoutFullscreen
            command={command}
            onPlayerEvent={handlePlayerEvent}
          />
        ) : null}

        {/* Tap overlay to toggle HUD */}
        <Pressable
          onPress={() => {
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
              }}
            >
              <ActivityIndicator size="large" color="#10b981" />
            </View>
          )}

          {/* Status Toast */}
          {statusBanner && (
            <View
              style={{
                position: "absolute",
                top: 66,
                alignSelf: "center",
                backgroundColor: "rgba(16, 185, 129, 0.92)",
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
                  {videoInfo ? (
                    <View
                      style={{
                        backgroundColor: "#12352c",
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 5,
                      }}
                    >
                      <Text
                        style={{
                          color: "#10b981",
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
              </View>

              <View style={{ flexDirection: "row", gap: 8 }}>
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
                      aspectMode !== "fit" ? "#10b981" : "#374151",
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
                      drawer === "sources" ? "#10b981" : "rgba(255,255,255,0.18)",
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
                      drawer === "audio" ? "#10b981" : "rgba(255,255,255,0.18)",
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
                        ? "#10b981"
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
                      sleepMinLeft > 0 ? "#10b981" : "rgba(255,255,255,0.18)",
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
                  onPress={() => sendCmd("reload")}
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
              </View>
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
              {/* Seek Bar for Cinema VOD */}
              {!isLive && durationMs > 0 && (
                <View style={{ gap: 4 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      {formatMs(positionMs)}
                    </Text>
                    <Text
                      style={{
                        color: "#9ca3af",
                        fontSize: 11,
                        fontWeight: "700",
                      }}
                    >
                      {formatMs(durationMs)}
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: "rgba(255,255,255,0.22)",
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.round(progressRatio * 100)}%`,
                        height: "100%",
                        backgroundColor: "#10b981",
                      }}
                    />
                  </View>
                </View>
              )}

              {/* TiviMate Quick History Strip for instant last-watched zapping */}
              {isLive && recentChannels.length > 1 && onSelectRecentChannel && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 6 }}
                >
                  {recentChannels.slice(0, 8).map((rc) => (
                    <Pressable
                      key={rc.id}
                      onPress={() => onSelectRecentChannel(rc.id)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor:
                          rc.name === title
                            ? "#10b981"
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
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  {(!isLive || timeshiftEnabled) && (
                    <Pressable
                      onPress={() =>
                        isLive
                          ? sendCmd("seekBy:-10000")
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
                    onPress={() => sendCmd(isPlaying ? "pause" : "play")}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 16,
                      paddingVertical: 9,
                      borderRadius: 999,
                      backgroundColor: "#10b981",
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
                          ? sendCmd("seekBy:10000")
                          : sendCmd(`seek:${Math.min(durationMs, positionMs + 15000)}`)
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
                      onPress={() => sendCmd("liveEdge")}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: "rgba(239,68,68,0.85)",
                      }}
                    >
                      <Text
                        style={{ color: "#fff", fontSize: 10, fontWeight: "900" }}
                      >
                        ● LIVE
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

                {/* Live TV Channel Up / Down Zapping */}
                {isLive && onChannelStep && (
                  <View style={{ flexDirection: "row", gap: 8 }}>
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
                          color: "#10b981",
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
                              ? "#12352c"
                              : "#1b2130",
                            borderWidth: 1,
                            borderColor: vt.selected ? "#10b981" : "#262d3d",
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
                          backgroundColor: active ? "#12352c" : "#1b2130",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#262d3d",
                          gap: 2,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: active ? "#10b981" : "#fff",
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
                          setDrawer("none");
                        }}
                        style={{
                          padding: 11,
                          borderRadius: 10,
                          backgroundColor: at.selected ? "#12352c" : "#1b2130",
                          borderWidth: 1,
                          borderColor: at.selected ? "#10b981" : "#262d3d",
                        }}
                      >
                        <Text
                          style={{
                            color: at.selected ? "#10b981" : "#fff",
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
                  <Pressable
                    onPress={() => {
                      setActiveExtSubUrl(undefined);
                      sendCmd("selectSubtitle:off");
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
                        setDrawer("none");
                      }}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: st.selected ? "#12352c" : "#1b2130",
                        borderWidth: 1,
                        borderColor: st.selected ? "#10b981" : "#262d3d",
                      }}
                    >
                      <Text
                        style={{
                          color: st.selected ? "#10b981" : "#fff",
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
                        setDrawer("none");
                      }}
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor:
                          activeExtSubUrl === es.url ? "#12352c" : "#1b2130",
                        borderWidth: 1,
                        borderColor:
                          activeExtSubUrl === es.url ? "#10b981" : "#262d3d",
                      }}
                    >
                      <Text
                        style={{
                          color: activeExtSubUrl === es.url ? "#10b981" : "#fff",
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
                      sendCmd(`speed:${sp}`);
                      setDrawer("none");
                    }}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: speed === sp ? "#12352c" : "#1b2130",
                      borderWidth: 1,
                      borderColor: speed === sp ? "#10b981" : "#262d3d",
                    }}
                  >
                    <Text
                      style={{
                        color: speed === sp ? "#10b981" : "#fff",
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
                      setDrawer("none");
                    }}
                    style={{
                      padding: 11,
                      borderRadius: 10,
                      backgroundColor:
                        (mins === 0 && !sleepEndAt) ||
                        (mins > 0 && sleepMinLeft === mins)
                          ? "#12352c"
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
      </View>
    </Modal>
  );
}
