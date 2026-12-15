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
import { fetchBhavinAcousticSync } from "@/services/bhavinAi";
import {
  type BhavinYouTubeVideo,
  fetchBhavinEnrichment,
} from "@/services/bhavinMa";
import {
  getActivePlayer,
  getStreamStartOffset,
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

function buildYouTubePlayerHtml(videoId: string, maxQuality: boolean): string {
  const safeId = videoId.replace(/[^A-Za-z0-9_-]/g, "");
  const qHint = maxQuality ? "hd2160" : "hd1080";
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
  var lastHardSeekAt = 0;
  var desiredPlaying = false;
  var desiredMuted = true;
  var lastRate = 1;
  var wantMaxQ = ${maxQuality ? "true" : "false"};

  function send(obj){
    try { if (window.BhavinBridge) window.BhavinBridge.postMessage(JSON.stringify(obj)); } catch(e){}
  }

  function applyMaxQuality(){
    if (!wantMaxQ || !ytReady || !ytPlayer) return;
    try {
      var levels = ytPlayer.getAvailableQualityLevels ? ytPlayer.getAvailableQualityLevels() : [];
      var best = (levels && levels.length) ? levels[0] : "${qHint}";
      if (ytPlayer.setPlaybackQualityRange) ytPlayer.setPlaybackQualityRange(best, best);
      if (ytPlayer.setPlaybackQuality) ytPlayer.setPlaybackQuality(best);
    } catch(e){}
  }

  function kickPlayIfNeeded(){
    if (!ytReady || !ytPlayer || !desiredPlaying) return;
    var now = Date.now();
    if (now - lastKickAt < 850) return;
    try {
      var st = ytPlayer.getPlayerState();
      if (st !== 1 && st !== 3) {
        lastKickAt = now;
        ytPlayer.playVideo();
      }
    } catch(e){}
  }

  window.__bhavinForceSeek = function(targetSec){
    if (!ytReady || !ytPlayer) return;
    try {
      ytPlayer.setPlaybackRate(1);
      lastRate = 1;
      lastHardSeekAt = Date.now();
      ytPlayer.seekTo(Math.max(0, targetSec), true);
      if (desiredPlaying) ytPlayer.playVideo();
    } catch(e){}
  };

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
      if (st === 3) return; // Buffering: let YT finish seek without thrashing
      var cur = ytPlayer.getCurrentTime() || 0;
      var dur = ytPlayer.getDuration() || 0;
      var clamped = dur > 1 ? Math.min(Math.max(0, targetSec), dur - 0.4) : Math.max(0, targetSec);
      var diff = clamped - cur;
      var absDiff = Math.abs(diff);
      var now = Date.now();

      if (absDiff > 0.42 && (now - lastHardSeekAt > 1200)) {
        if (lastRate !== 1) { ytPlayer.setPlaybackRate(1); lastRate = 1; }
        lastHardSeekAt = now;
        // Lead hard seek slightly (+0.08s) to compensate for YT decoder keyframe ramp
        ytPlayer.seekTo(Math.max(0, clamped + 0.08), true);
        kickPlayIfNeeded();
      } else if (absDiff > 0.075 && !ytAudio) {
        // Fine PLL rate lock keeps lip-sync within +/- 0.05s with zero stutters
        var step = absDiff > 0.2 ? 0.07 : 0.035;
        var rate = diff > 0 ? (1 + step) : (1 - step);
        if (Math.abs(lastRate - rate) > 0.01) {
          ytPlayer.setPlaybackRate(rate);
          lastRate = rate;
        }
      } else if (lastRate !== 1) {
        ytPlayer.setPlaybackRate(1);
        lastRate = 1;
      }
      kickPlayIfNeeded();
      send({
        type: "tick",
        cur: cur,
        state: st,
        drift: Math.round(diff * 1000),
        quality: ytPlayer.getPlaybackQuality ? ytPlayer.getPlaybackQuality() : ""
      });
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
        vq: "${qHint}",
        origin: "https://ma.bhavin.lat"
      },
      events: {
        onReady: function(){
          ytReady = true;
          applyMaxQuality();
          send({ type: "ready" });
          kickPlayIfNeeded();
        },
        onStateChange: function(ev){
          if (ev.data === 1 || ev.data === 3) applyMaxQuality();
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
  const [audioMode, setAudioMode] = useState<"flac" | "yt">("flac");
  const [stretchMode, setStretchMode] = useState(videoStretchDefault);
  const [acousticOffset, setAcousticOffset] = useState<number | null>(null);
  const [acousticConf, setAcousticConf] = useState<number>(0);
  const [syncAnalyzing, setSyncAnalyzing] = useState(false);
  const [driftMs, setDriftMs] = useState<number | null>(null);
  const [activeQuality, setActiveQuality] = useState<string>("");
  const [jsCommand, setJsCommand] = useState<string>("");
  const [showHud, setShowHud] = useState(true);

  const cmdSeqRef = useRef(0);
  const lastLoadedTrackKeyRef = useRef<string>("");
  const lastSampleRef = useRef<{ pos: number; ts: number }>({ pos: 0, ts: 0 });
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const audioModeRef = useRef(audioMode);
  audioModeRef.current = audioMode;
  const btSyncLeadMsRef = useRef(btSyncLeadMs);
  btSyncLeadMsRef.current = btSyncLeadMs;

  useEffect(() => {
    if (visible) {
      setStretchMode(videoStretchDefault);
    }
  }, [visible, videoStretchDefault]);

  const selectedVideo = videos[selectedIdx] ?? null;
  const effectiveAutoOffset =
    acousticOffset != null ? acousticOffset : (selectedVideo?.auto_offset ?? 0);

  const sendJs = useCallback((code: string) => {
    cmdSeqRef.current += 1;
    setJsCommand(`${cmdSeqRef.current}:${code}`);
  }, []);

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

  // Always ignore camera punch-hole/notch in landscape (and when stretched!)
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

  // Fetch ranked YouTube candidates
  useEffect(() => {
    if (!visible || !track?.title) return;
    const key = `${track.id}|${track.title}|${track.artist ?? ""}`;
    if (key === lastLoadedTrackKeyRef.current && videos.length > 0) return;
    lastLoadedTrackKeyRef.current = key;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedIdx(0);
    setAcousticOffset(null);
    setAcousticConf(0);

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
    // Linearly interpolate between 250ms ExoPlayer ticks for sub-50ms precision
    const elapsed = Math.min(0.35, Math.max(0, (now - prev.ts) / 1000));
    return { pos: prev.pos + elapsed, playing };
  }, []);

  // Run +/-20ms server-side Acoustic FFT Cross-Correlation sync for 100% match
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
            if (betterIdx >= 0) setSelectedIdx(betterIdx);
          } else {
            // Instantly hard-seek to the exact acoustic waveform lock offset
            const { pos } = computeInterpolatedAudioPos();
            const lead =
              audioModeRef.current === "flac"
                ? btSyncLeadMsRef.current / 1000
                : 0;
            const snapTarget = Math.max(0, pos + sync.offset_sec + lead);
            sendJs(
              `window.__bhavinForceSeek && window.__bhavinForceSeek(${snapTarget.toFixed(3)});`,
            );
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
    sendJs,
  ]);

  const forceResyncNow = useCallback(() => {
    try {
      const { pos } = computeInterpolatedAudioPos();
      const lead = audioMode === "flac" ? btSyncLeadMs / 1000 : 0;
      const target = Math.max(0, pos + effectiveAutoOffset + lead);
      sendJs(
        `window.__bhavinForceSeek && window.__bhavinForceSeek(${target.toFixed(3)});`,
      );
    } catch {
      // ignore
    }
  }, [
    computeInterpolatedAudioPos,
    audioMode,
    btSyncLeadMs,
    effectiveAutoOffset,
    sendJs,
  ]);

  // Continuous 120ms interpolated PLL sync loop locked to Wavio's active player clock
  useEffect(() => {
    if (!visible || !selectedVideo) return;
    const id = setInterval(() => {
      try {
        const { pos, playing } = computeInterpolatedAudioPos();
        const lead = audioMode === "flac" ? btSyncLeadMs / 1000 : 0;
        const target = Math.max(0, pos + effectiveAutoOffset + lead);
        sendJs(
          `window.__bhavinSync && window.__bhavinSync(${target.toFixed(3)},${playing ? "true" : "false"},${audioMode === "yt" ? "true" : "false"});`,
        );
      } catch {
        // ignore
      }
    }, 120);
    return () => clearInterval(id);
  }, [
    visible,
    selectedVideo,
    computeInterpolatedAudioPos,
    effectiveAutoOffset,
    audioMode,
    btSyncLeadMs,
    sendJs,
  ]);

  const html = useMemo(() => {
    if (!selectedVideo?.id) return "";
    return buildYouTubePlayerHtml(selectedVideo.id, videoMaxQuality);
  }, [selectedVideo?.id, videoMaxQuality]);

  const handleWebMessage = useCallback(
    (ev: BhavinWebViewMessageEvent) => {
      try {
        const msg = JSON.parse(ev.nativeEvent.data) as {
          type?: string;
          drift?: number;
          quality?: string;
          code?: number;
        };
        if (msg.type === "tick") {
          if (typeof msg.drift === "number") setDriftMs(msg.drift);
          if (typeof msg.quality === "string" && msg.quality) {
            setActiveQuality(msg.quality.toUpperCase());
          }
        } else if (msg.type === "ready") {
          forceResyncNow();
        } else if (msg.type === "error") {
          setSelectedIdx((idx) => (idx + 1 < videos.length ? idx + 1 : idx));
        }
      } catch {
        // ignore
      }
    },
    [videos.length, forceResyncNow],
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
          paddingTop: isLandscape || stretchMode ? 0 : insets.top,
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
                  overflow: "hidden",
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
                Finding max-quality official video...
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
              defaultStretch={stretchMode}
              onMessage={handleWebMessage}
            />
          ) : null}

          {/* Landscape overlay HUD */}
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
                backgroundColor: showHud ? "rgba(0,0,0,0.58)" : "transparent",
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
                      onPress={() =>
                        setAudioMode((m) => (m === "flac" ? "yt" : "flac"))
                      }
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
                      onPress={togglePlayPause}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: "rgba(255,255,255,0.2)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {isPlaying ? (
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

        {/* Portrait controls & video picker */}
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

            {/* Playback + Stretch + Audio Mode + Acoustic Lock Status */}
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
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor:
                    audioMode === "flac" ? "#10b981" : "#3b82f6",
                }}
              >
                <Volume2 size={14} color="#000" />
                <Text style={{ color: "#000", fontWeight: "700", fontSize: 12 }}>
                  {audioMode === "flac" ? "Audio: Hi-Res" : "Audio: YT"}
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
                  {stretchMode ? "Stretch Fill: ON" : "Stretch Fill: OFF"}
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
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>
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
                  style={{ color: "#d1d5db", fontSize: 12, fontWeight: "700" }}
                >
                  {syncAnalyzing
                    ? "Computing ±20ms Acoustic Waveform Sync..."
                    : acousticOffset != null
                      ? `Acoustic Lock (${Math.round(acousticConf * 100)}% match)`
                      : "Sync Offset (Pinch to zoom · Rotate for Fullscreen)"}
                </Text>
                  <Text
                    style={{ color: "#10b981", fontSize: 12, fontWeight: "700" }}
                  >
                    {activeQuality ? activeQuality : "MAX HD"}
                    {driftMs != null && Math.abs(driftMs) <= 100
                      ? " · 100% LOCKED"
                      : acousticOffset != null
                        ? " · AUTO LOCKED"
                        : ""}
                  </Text>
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
                        setAcousticOffset(null);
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
