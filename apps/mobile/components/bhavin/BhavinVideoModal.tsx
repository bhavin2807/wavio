import * as ScreenOrientation from "expo-screen-orientation";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Minimize2 from "lucide-react-native/icons/minimize-2";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import Volume2 from "lucide-react-native/icons/volume-2";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BhavinWebView,
  type BhavinWebViewMessageEvent,
  setImmersiveFullscreen,
} from "@/modules/bhavin-webview";
import {
  type BhavinYouTubeVideo,
  fetchBhavinEnrichment,
} from "@/services/bhavinMa";
import {
  getActivePlayer,
  getStreamStartOffset,
  togglePlayPause,
} from "@/services/player";
import type { QueueTrack } from "@/stores/queue";

interface BhavinVideoModalProps {
  visible: boolean;
  track: QueueTrack | null;
  isPlaying: boolean;
  onClose: () => void;
}

const DEFAULT_BT_LEAD_SEC = 0.18;

function buildYouTubePlayerHtml(videoId: string): string {
  const safeId = videoId.replace(/[^A-Za-z0-9_-]/g, "");
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;}
  #player{position:fixed;inset:0;width:100%;height:100%;}
</style>
</head>
<body>
<div id="player"></div>
<script>
  var ytPlayer = null;
  var ytReady = false;
  var lastKickAt = 0;
  var desiredPlaying = false;
  var desiredMuted = true;
  var lastRate = 1;

  function send(obj){
    try { if (window.BhavinBridge) window.BhavinBridge.postMessage(JSON.stringify(obj)); } catch(e){}
  }

  function kickPlayIfNeeded(){
    if (!ytReady || !ytPlayer || !desiredPlaying) return;
    var now = Date.now();
    if (now - lastKickAt < 900) return;
    try {
      var st = ytPlayer.getPlayerState();
      if (st !== 1 && st !== 3) {
        lastKickAt = now;
        ytPlayer.playVideo();
      }
    } catch(e){}
  }

  window.__bhavinSync = function(targetSec, playing, ytAudio){
    desiredPlaying = !!playing;
    desiredMuted = !ytAudio;
    if (!ytReady || !ytPlayer) return;
    try {
      if (desiredMuted) {
        if (!ytPlayer.isMuted()) ytPlayer.mute();
      } else {
        if (ytPlayer.isMuted()) ytPlayer.unMute();
        ytPlayer.setVolume(100);
      }
      var st = ytPlayer.getPlayerState();
      if (!desiredPlaying) {
        if (st === 1 || st === 3) ytPlayer.pauseVideo();
        return;
      }
      var cur = ytPlayer.getCurrentTime() || 0;
      var dur = ytPlayer.getDuration() || 0;
      var clamped = dur > 1 ? Math.min(Math.max(0, targetSec), dur - 0.5) : Math.max(0, targetSec);
      var diff = clamped - cur;
      var absDiff = Math.abs(diff);

      if (absDiff > 0.75) {
        if (lastRate !== 1) { ytPlayer.setPlaybackRate(1); lastRate = 1; }
        ytPlayer.seekTo(clamped, true);
        kickPlayIfNeeded();
      } else if (absDiff > 0.16 && !ytAudio) {
        // Gentle PLL rate nudge keeps audio/video locked < 0.2s without micro-stutters
        var rate = diff > 0 ? 1.06 : 0.94;
        if (lastRate !== rate) { ytPlayer.setPlaybackRate(rate); lastRate = rate; }
      } else if (lastRate !== 1) {
        ytPlayer.setPlaybackRate(1);
        lastRate = 1;
      }
      kickPlayIfNeeded();
      send({ type: "tick", cur: cur, state: st, drift: Math.round(diff * 1000) });
    } catch(e){}
  };

  window.__bhavinStop = function(){
    desiredPlaying = false;
    try { if (ytPlayer) { ytPlayer.mute(); ytPlayer.pauseVideo(); } } catch(e){}
  };

  window.onYouTubeIframeAPIReady = function(){
    ytPlayer = new YT.Player("player", {
      videoId: "${safeId}",
      width: "100%",
      height: "100%",
      playerVars: {
        autoplay: 1,
        mute: 1,
        controls: 0,
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
        fs: 0,
        iv_load_policy: 3,
        disablekb: 1,
        origin: "https://ma.bhavin.lat"
      },
      events: {
        onReady: function(){
          ytReady = true;
          send({ type: "ready" });
          kickPlayIfNeeded();
        },
        onStateChange: function(ev){
          send({ type: "state", state: ev.data });
        },
        onError: function(ev){
          send({ type: "error", code: ev.data });
        }
      }
    });
  };

  var tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(tag);
</script>
</body>
</html>`;
}

export default function BhavinVideoModal({
  visible,
  track,
  isPlaying,
  onClose,
}: BhavinVideoModalProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videos, setVideos] = useState<BhavinYouTubeVideo[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [audioMode, setAudioMode] = useState<"flac" | "yt">("flac");
  const [manualOffset, setManualOffset] = useState(0);
  const [driftMs, setDriftMs] = useState<number | null>(null);
  const [jsCommand, setJsCommand] = useState<string>("");
  const [showHud, setShowHud] = useState(true);

  const cmdSeqRef = useRef(0);
  const lastLoadedTrackKeyRef = useRef<string>("");
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const selectedVideo = videos[selectedIdx] ?? null;
  const autoOffset = selectedVideo?.auto_offset ?? 0;

  const sendJs = useCallback((code: string) => {
    cmdSeqRef.current += 1;
    setJsCommand(`${cmdSeqRef.current}:${code}`);
  }, []);

  // Keep player unmuted when modal closes and restore portrait/default orientation
  const cleanupAndClose = useCallback(() => {
    try {
      getActivePlayer().muted = false;
    } catch {
      // ignore
    }
    sendJs("window.__bhavinStop && window.__bhavinStop();");
    setImmersiveFullscreen(false);
    void ScreenOrientation.unlockAsync().catch(() => {});
    setAudioMode("flac");
    onClose();
  }, [onClose, sendJs]);

  // Apply immersive notch-ignoring fullscreen automatically in landscape
  useEffect(() => {
    if (!visible) {
      setImmersiveFullscreen(false);
      return;
    }
    setImmersiveFullscreen(isLandscape);
    return () => {
      setImmersiveFullscreen(false);
    };
  }, [visible, isLandscape]);

  // Mute/unmute Wavio FLAC player cleanly when switching FLAC <-> YT Audio
  useEffect(() => {
    if (!visible) return;
    try {
      getActivePlayer().muted = audioMode === "yt";
    } catch {
      // ignore
    }
    return () => {
      try {
        getActivePlayer().muted = false;
      } catch {
        // ignore
      }
    };
  }, [visible, audioMode]);

  // Fetch ranked YouTube videos + SponsorBlock offset when visible or track changes
  useEffect(() => {
    if (!visible || !track?.title) return;
    const key = `${track.id}|${track.title}|${track.artist ?? ""}`;
    if (key === lastLoadedTrackKeyRef.current && videos.length > 0) return;
    lastLoadedTrackKeyRef.current = key;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedIdx(0);
    setManualOffset(0);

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
        if (list.length === 0) {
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

  // Continuous 250ms PLL sync loop locked to Wavio's active player clock
  useEffect(() => {
    if (!visible || !selectedVideo) return;
    const id = setInterval(() => {
      try {
        const player = getActivePlayer();
        const audioPos = (player.currentTime || 0) + getStreamStartOffset();
        const playing = player.playing || isPlayingRef.current;
        const lead = audioMode === "flac" ? DEFAULT_BT_LEAD_SEC : 0;
        const target = Math.max(0, audioPos + autoOffset + manualOffset + lead);
        sendJs(
          `window.__bhavinSync && window.__bhavinSync(${target.toFixed(3)},${playing ? "true" : "false"},${audioMode === "yt" ? "true" : "false"});`,
        );
      } catch {
        // ignore
      }
    }, 250);
    return () => clearInterval(id);
  }, [visible, selectedVideo, autoOffset, manualOffset, audioMode, sendJs]);

  const html = useMemo(() => {
    if (!selectedVideo?.id) return "";
    return buildYouTubePlayerHtml(selectedVideo.id);
  }, [selectedVideo?.id]);

  const handleWebMessage = useCallback(
    (ev: BhavinWebViewMessageEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          drift?: number;
          code?: number;
        };
        if (msg.type === "tick" && typeof msg.drift === "number") {
          setDriftMs(msg.drift);
        } else if (msg.type === "error") {
          // Auto-advance to next video candidate if YouTube blocks embed
          setSelectedIdx((idx) => (idx + 1 < videos.length ? idx + 1 : idx));
        }
      } catch {
        // ignore
      }
    },
    [videos.length],
  );

  const toggleOrientation = useCallback(() => {
    if (isLandscape) {
      void ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.PORTRAIT_UP,
      ).then(() => ScreenOrientation.unlockAsync());
    } else {
      void ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.LANDSCAPE,
      );
    }
  }, [isLandscape]);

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
          paddingTop: isLandscape ? 0 : insets.top,
          paddingBottom: isLandscape ? 0 : insets.bottom,
        }}
      >
        {/* Video Viewport */}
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
                }
          }
        >
          {loading ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ActivityIndicator size="large" color="#10b981" />
              <Text style={{ color: "#d1d5db", marginTop: 10, fontSize: 13 }}>
                Finding synced official video...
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
          ) : html ? (
            <BhavinWebView
              style={{ flex: 1, width: "100%", height: "100%" }}
              html={html}
              baseUrl="https://ma.bhavin.lat/"
              jsCommand={jsCommand}
              pinchZoomEnabled
              onMessage={handleWebMessage}
            />
          ) : null}

          {/* Landscape overlay controls (tap top bar to toggle) */}
          {isLandscape && (
            <Pressable
              onPress={() => setShowHud((v) => !v)}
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
                backgroundColor: showHud ? "rgba(0,0,0,0.55)" : "transparent",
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
                      marginRight: 12,
                    }}
                  >
                    {track?.title ?? "Music Video"}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <Pressable
                      onPress={() =>
                        setAudioMode((m) => (m === "flac" ? "yt" : "flac"))
                      }
                      style={{
                        paddingHorizontal: 12,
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
                          fontSize: 12,
                        }}
                      >
                        {audioMode === "flac" ? "FLAC Audio" : "YT Audio"}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={togglePlayPause}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {isPlaying ? (
                        <Pause size={16} color="#fff" />
                      ) : (
                        <Play size={16} color="#fff" />
                      )}
                    </Pressable>
                    <Pressable
                      onPress={toggleOrientation}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Minimize2 size={16} color="#fff" />
                    </Pressable>
                    <Pressable
                      onPress={cleanupAndClose}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <X size={18} color="#fff" />
                    </Pressable>
                  </View>
                </>
              ) : (
                <View style={{ height: 28 }} />
              )}
            </Pressable>
          )}
        </View>

        {/* Portrait controls & video picker */}
        {!isLandscape && (
          <ScrollView
            style={{ flex: 1, backgroundColor: "#0e1015" }}
            contentContainerStyle={{ padding: 16, gap: 14 }}
          >
            {/* Header */}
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

            {/* Audio Source & Playback Strip */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <Pressable
                onPress={togglePlayPause}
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
                {isPlaying ? (
                  <Pause size={15} color="#000" />
                ) : (
                  <Play size={15} color="#000" />
                )}
                <Text style={{ color: "#000", fontWeight: "700", fontSize: 13 }}>
                  {isPlaying ? "Pause" : "Play"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setAudioMode((m) => (m === "flac" ? "yt" : "flac"))
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor:
                    audioMode === "flac" ? "#10b981" : "#3b82f6",
                }}
              >
                <Volume2 size={15} color="#000" />
                <Text style={{ color: "#000", fontWeight: "700", fontSize: 13 }}>
                  {audioMode === "flac"
                    ? "Audio: Lossless FLAC"
                    : "Audio: YouTube"}
                </Text>
              </Pressable>

              {driftMs != null && (
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: "#181c26",
                  }}
                >
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    Sync {Math.abs(driftMs) <= 200 ? "LOCKED" : `${driftMs}ms`}
                  </Text>
                </View>
              )}
            </View>

            {/* Fine Sync Adjustment (SponsorBlock auto-offset + manual nudge) */}
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 12,
                padding: 12,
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
                  style={{ color: "#d1d5db", fontSize: 12, fontWeight: "600" }}
                >
                  Video Sync Offset (Pinch video to zoom · Rotate for Fullscreen)
                </Text>
                <Text
                  style={{ color: "#10b981", fontSize: 12, fontWeight: "700" }}
                >
                  {`${autoOffset + manualOffset >= 0 ? "+" : ""}${(autoOffset + manualOffset).toFixed(1)}s`}
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {[
                  { label: "-0.5s", delta: -0.5 },
                  { label: "-0.1s", delta: -0.1 },
                  { label: "Reset", delta: 0 },
                  { label: "+0.1s", delta: 0.1 },
                  { label: "+0.5s", delta: 0.5 },
                ].map((btn) => (
                  <Pressable
                    key={btn.label}
                    onPress={() =>
                      setManualOffset((v) =>
                        btn.delta === 0
                          ? 0
                          : Math.round((v + btn.delta) * 10) / 10,
                      )
                    }
                    style={{
                      flex: 1,
                      paddingVertical: 7,
                      borderRadius: 8,
                      backgroundColor: "#242938",
                      alignItems: "center",
                    }}
                  >
                    <Text
                      style={{ color: "#fff", fontSize: 12, fontWeight: "600" }}
                    >
                      {btn.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Video Switcher */}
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
                  Switch Video Version
                </Text>
                {videos.slice(0, 5).map((v, idx) => {
                  const active = idx === selectedIdx;
                  return (
                    <Pressable
                      key={v.id}
                      onPress={() => {
                        setSelectedIdx(idx);
                        setManualOffset(0);
                      }}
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
                        {[
                          v.channel,
                          v.duration ? String(v.duration) : null,
                          v.auto_offset
                            ? `Intro skip ${v.auto_offset.toFixed(1)}s`
                            : null,
                        ]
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
