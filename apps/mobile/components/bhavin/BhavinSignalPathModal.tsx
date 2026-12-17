import AudioLines from "lucide-react-native/icons/audio-lines";
import Check from "lucide-react-native/icons/check";
import Sparkles from "lucide-react-native/icons/sparkles";
import X from "lucide-react-native/icons/x";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import {
  BHAVIN_DSP_PRESETS,
  getActiveBhavinAudioOutput,
} from "@/modules/bhavin-dsp";
import useBhavinSettings from "@/stores/bhavinSettings";
import type { QueueTrack } from "@/stores/queue";

interface BhavinSignalPathModalProps {
  visible: boolean;
  track: QueueTrack | null;
  isPlaying: boolean;
  onClose: () => void;
}

const BAR_COUNT = 18;

export default function BhavinSignalPathModal({
  visible,
  track,
  isPlaying,
  onClose,
}: BhavinSignalPathModalProps) {
  const audioOutputMode = useBhavinSettings((s) => s.audioOutputMode);
  const dspEnabled = useBhavinSettings((s) => s.dspEnabled);
  const dspPresetId = useBhavinSettings((s) => s.dspPresetId);
  const dspBassBoost = useBhavinSettings((s) => s.dspBassBoost);
  const dspVirtualizer = useBhavinSettings((s) => s.dspVirtualizer);
  const dspPreampDb = useBhavinSettings((s) => s.dspPreampDb);
  const sweetFadeSec = useBhavinSettings((s) => s.sweetFadeSec);

  const [audioOut, setAudioOut] = useState(() => getActiveBhavinAudioOutput());
  const barsRef = useRef(
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.25)),
  );

  useEffect(() => {
    if (visible) {
      setAudioOut(getActiveBhavinAudioOutput());
    }
  }, [visible]);

  // Plexamp-inspired live multi-bar spectrum animation while audio plays
  useEffect(() => {
    if (!visible || !isPlaying) return;
    const id = setInterval(() => {
      barsRef.current.forEach((anim, idx) => {
        const wave = 0.2 + Math.random() * (idx > 3 && idx < 14 ? 0.8 : 0.55);
        Animated.timing(anim, {
          toValue: wave,
          duration: 180,
          useNativeDriver: false,
        }).start();
      });
    }, 190);
    return () => clearInterval(id);
  }, [visible, isPlaying]);

  const isBitPerfect = !dspEnabled || dspPresetId === "flat";
  const pathColor = isBitPerfect ? "#a855f7" : "#10b981";
  const pathBadge = isBitPerfect
    ? "★ BIT-PERFECT LOSSLESS"
    : "◆ ENHANCED AUDIOPHILE DSP";
  const presetName =
    BHAVIN_DSP_PRESETS.find((p) => p.id === dspPresetId)?.name ??
    (dspPresetId === "custom" ? "Custom 10-Band EQ" : "Bit-Perfect Flat");

  const stages = [
    {
      title: "1. Source Stream",
      detail: track
        ? `${track.title} · ${(track.suffix ?? "FLAC").toUpperCase()}${track.bitRate ? ` · ${track.bitRate} kbps` : ""}`
        : "No track loaded",
      sub: track?.artist || "Music Assistant Hi-Res Bridge",
      dot: "#38bdf8",
    },
    {
      title: "2. Hi-Res Decode Engine",
      detail:
        audioOutputMode === "pcm_32_192"
          ? "32-bit / 192 kHz Float PCM (AlacRenderersFactory)"
          : "24-bit / 192 kHz Native Lossless FLAC",
      sub:
        sweetFadeSec > 0
          ? `Gapless + Sweet Fade (${sweetFadeSec}s)`
          : "True Gapless Bit-Exact Decode",
      dot: pathColor,
    },
    {
      title: "3. Symfonium Hardware DSP Stage",
      detail: isBitPerfect
        ? "Bit-Perfect Bypass (0 dB Flat · Zero Resampling)"
        : `${presetName} · Bass ${dspBassBoost}% · 3D ${dspVirtualizer}%`,
      sub:
        !isBitPerfect && dspPreampDb > 0
          ? `Preamp +${dspPreampDb} dB + Android 9+ Dynamics Limiter`
          : "Pure Transparent Signal Path",
      dot: pathColor,
    },
    {
      title: "4. Hardware Audio Output",
      detail: audioOut.name,
      sub:
        audioOut.type === "usb_dac"
          ? "Direct USB-C DAC Path (Auto-Detected)"
          : audioOut.type === "bluetooth"
            ? "Bluetooth A2DP / LDAC AutoEQ Active"
            : audioOut.type === "wired"
              ? "3.5mm Wired Output"
              : "Device Speaker Output",
      dot: "#22c55e",
    },
  ];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.78)",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            backgroundColor: "#11151e",
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 18,
            maxHeight: "86%",
            borderTopWidth: 1.5,
            borderColor: pathColor,
            gap: 14,
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <AudioLines size={20} color={pathColor} />
              <View>
                <Text
                  style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}
                >
                  Roon Signal Path
                </Text>
                <Text
                  style={{
                    color: pathColor,
                    fontSize: 10.5,
                    fontWeight: "900",
                  }}
                >
                  {pathBadge}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={{
                padding: 8,
                borderRadius: 999,
                backgroundColor: "#1f2636",
              }}
            >
              <X size={17} color="#fff" />
            </Pressable>
          </View>

          {/* Plexamp Live Spectrum Visualizer */}
          <View
            style={{
              height: 54,
              backgroundColor: "#0a0d13",
              borderRadius: 12,
              paddingHorizontal: 10,
              paddingVertical: 8,
              flexDirection: "row",
              alignItems: "flex-end",
              justifyContent: "space-between",
              gap: 4,
              borderWidth: 1,
              borderColor: "#1e2535",
            }}
          >
            {barsRef.current.map((anim, i) => (
              <Animated.View
                key={`bar-${i}`}
                style={{
                  flex: 1,
                  borderRadius: 3,
                  backgroundColor: pathColor,
                  height: anim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [5, 36],
                  }),
                }}
              />
            ))}
          </View>

          {/* Vertical End-to-End Signal Chain */}
          <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 12 }}>
            {stages.map((st, idx) => (
              <View
                key={st.title}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  alignItems: "flex-start",
                  backgroundColor: "#161b26",
                  borderRadius: 12,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: "#232a3b",
                }}
              >
                <View style={{ alignItems: "center", paddingTop: 3 }}>
                  <View
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 6,
                      backgroundColor: st.dot,
                    }}
                  />
                  {idx < stages.length - 1 && (
                    <View
                      style={{
                        width: 2,
                        height: 24,
                        backgroundColor: "#2c3549",
                        marginTop: 4,
                      }}
                    />
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text
                    style={{
                      color: "#9ca3af",
                      fontSize: 10.5,
                      fontWeight: "800",
                      textTransform: "uppercase",
                    }}
                  >
                    {st.title}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={{ color: "#fff", fontSize: 13.5, fontWeight: "800" }}
                  >
                    {st.detail}
                  </Text>
                  <Text
                    style={{ color: st.dot, fontSize: 11, fontWeight: "600" }}
                  >
                    {st.sub}
                  </Text>
                </View>
                {idx === stages.length - 1 ? (
                  <Check size={15} color="#22c55e" />
                ) : (
                  <Sparkles size={13} color="#4b5563" />
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
