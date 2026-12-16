import Car from "lucide-react-native/icons/car";
import Pause from "lucide-react-native/icons/pause";
import Play from "lucide-react-native/icons/play";
import SkipBack from "lucide-react-native/icons/skip-back";
import SkipForward from "lucide-react-native/icons/skip-forward";
import Sparkles from "lucide-react-native/icons/sparkles";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text,
  View,
} from "react-native";
import { fetchBhavinAiDj } from "@/services/bhavinV5Hub";
import { childToTrack } from "@/utils/childToTrack";
import {
  playTracks,
  skipNext,
  skipPrevious,
  togglePlayPause,
} from "@/services/player";
import useBhavinSettings from "@/stores/bhavinSettings";
import type { QueueTrack } from "@/stores/queue";

interface BhavinCarModeModalProps {
  visible: boolean;
  track: QueueTrack | null;
  isPlaying: boolean;
  onClose: () => void;
}

export default function BhavinCarModeModal({
  visible,
  track,
  isPlaying,
  onClose,
}: BhavinCarModeModalProps) {
  const [djBusy, setDjBusy] = useState(false);
  const [djBanner, setDjBanner] = useState<string | null>(null);
  const excludeIds = useBhavinSettings((s) => s.tasteExcludedTrackIds);
  const excludeArtists = useBhavinSettings((s) => s.tasteExcludedArtists);

  const launchDriveVibe = async (vibe: string, label: string) => {
    if (djBusy) return;
    setDjBusy(true);
    setDjBanner(`DJ Bhavin spinning ${label}...`);
    try {
      const res = await fetchBhavinAiDj({ vibe, excludeIds, excludeArtists });
      if (res?.mix?.tracks?.length) {
        playTracks(res.mix.tracks.map(childToTrack), 0, {
          source: { type: "mix", name: res.mix.title },
        });
        setDjBanner(res.djIntro);
      } else {
        setDjBanner("Could not reach DJ Bhavin right now.");
      }
    } finally {
      setDjBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#06080d",
          paddingHorizontal: 22,
          paddingTop: 52,
          paddingBottom: 34,
          justifyContent: "space-between",
        }}
      >
        {/* Top Bar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Car size={24} color="#10b981" />
            <Text style={{ color: "#10b981", fontSize: 18, fontWeight: "900" }}>
              CAR MODE · HI-RES
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 999,
              backgroundColor: "#1f2636",
            }}
          >
            <X size={18} color="#fff" />
            <Text style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}>
              Exit
            </Text>
          </Pressable>
        </View>

        {/* Giant Track Info */}
        <View style={{ alignItems: "center", gap: 10, paddingHorizontal: 8 }}>
          <Text
            numberOfLines={2}
            style={{
              color: "#fff",
              fontSize: 30,
              fontWeight: "900",
              textAlign: "center",
            }}
          >
            {track?.title || "Ready to Drive"}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              color: "#9ca3af",
              fontSize: 20,
              fontWeight: "700",
              textAlign: "center",
            }}
          >
            {track?.artist || "Tap a DJ Bhavin preset below"}
          </Text>
          {djBanner && (
            <Text
              numberOfLines={2}
              style={{
                color: "#6ee7b7",
                fontSize: 13.5,
                fontWeight: "700",
                textAlign: "center",
                marginTop: 4,
              }}
            >
              {djBanner}
            </Text>
          )}
        </View>

        {/* Giant Safe Driving Transport Controls */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-around",
          }}
        >
          <Pressable
            onPress={() => void skipPrevious()}
            style={{
              width: 82,
              height: 82,
              borderRadius: 41,
              backgroundColor: "#161b26",
              borderWidth: 1.5,
              borderColor: "#2a3348",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <SkipBack size={34} color="#fff" />
          </Pressable>

          <Pressable
            onPress={() => void togglePlayPause()}
            style={{
              width: 112,
              height: 112,
              borderRadius: 56,
              backgroundColor: "#10b981",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {isPlaying ? (
              <Pause size={46} color="#000" fill="#000" />
            ) : (
              <Play size={46} color="#000" fill="#000" />
            )}
          </Pressable>

          <Pressable
            onPress={() => void skipNext()}
            style={{
              width: 82,
              height: 82,
              borderRadius: 41,
              backgroundColor: "#161b26",
              borderWidth: 1.5,
              borderColor: "#2a3348",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <SkipForward size={34} color="#fff" />
          </Pressable>
        </View>

        {/* 1-Tap Driving DJ Presets */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[
              { vibe: "auto", label: "AI DJ Bhavin" },
              { vibe: "upbeat", label: "Bollywood Drive" },
            ].map((p) => (
              <Pressable
                key={p.vibe}
                onPress={() => void launchDriveVibe(p.vibe, p.label)}
                disabled={djBusy}
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  paddingVertical: 18,
                  borderRadius: 16,
                  backgroundColor: "#12352c",
                  borderWidth: 1.5,
                  borderColor: "#10b981",
                }}
              >
                {djBusy ? (
                  <ActivityIndicator size="small" color="#10b981" />
                ) : (
                  <Sparkles size={18} color="#10b981" />
                )}
                <Text
                  style={{ color: "#fff", fontSize: 15, fontWeight: "900" }}
                >
                  {p.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[
              { vibe: "bollywood90s", label: "90s Gold" },
              { vibe: "gujarati", label: "Gujarati Mix" },
              { vibe: "sufi", label: "Sufi Chill" },
            ].map((p) => (
              <Pressable
                key={p.vibe}
                onPress={() => void launchDriveVibe(p.vibe, p.label)}
                disabled={djBusy}
                style={{
                  flex: 1,
                  paddingVertical: 16,
                  borderRadius: 14,
                  backgroundColor: "#161b26",
                  borderWidth: 1,
                  borderColor: "#2a3348",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 14, fontWeight: "800" }}
                >
                  {p.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}
