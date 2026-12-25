import ArrowLeftRight from "lucide-react-native/icons/arrow-left-right";
import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useState } from "react";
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
import ProviderBadge from "@/components/bhavin/ProviderBadge";
import { findOtherTrackSources } from "@/services/bhavinTrackSources";
import type { Child } from "@/services/openSubsonic/types";
import { getActivePlayer, getStreamStartOffset } from "@/services/player";
import { armResumeAt } from "@/services/resumePositions";
import useQueue, { type QueueTrack } from "@/stores/queue";
import { childToTrack } from "@/utils/childToTrack";

interface BhavinSourceSwitchModalProps {
  visible: boolean;
  track: QueueTrack | null;
  onClose: () => void;
}

function formatDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function BhavinSourceSwitchModal({
  visible,
  track,
  onClose,
}: BhavinSourceSwitchModalProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // The sheet only caps its own height, which on Android leaves the ScrollView
  // as tall as its content (no scroll range) and hides the rest of the sources.
  // An explicit cap gives the list a bounded height it can scroll inside.
  const listMaxHeight = Math.max(180, Math.round(windowHeight * 0.5));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sources, setSources] = useState<Child[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!visible || !track) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSources([]);
    findOtherTrackSources(track, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        setSources(list);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError("Could not search other sources.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [visible, track, attempt]);

  const handleSelect = useCallback(
    (child: Child) => {
      if (!track) return;
      let positionSec = 0;
      try {
        positionSec = Math.max(
          0,
          (getActivePlayer().currentTime || 0) + getStreamStartOffset(),
        );
      } catch {
        positionSec = 0;
      }
      const base = childToTrack(child);
      const next: QueueTrack = track.queuedManually
        ? { ...base, queuedManually: true }
        : { ...base };
      if (positionSec > 0) armResumeAt(next, positionSec);
      useQueue.getState().replaceCurrent(next);
      onClose();
    },
    [track, onClose],
  );

  const trackMeta = [track?.artist, formatDuration(track?.duration)]
    .filter(Boolean)
    .join(" · ");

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
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 14 + insets.bottom,
            maxHeight: "92%",
            borderTopWidth: 1.5,
            borderColor: "#38bdf8",
            gap: 12,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              flexShrink: 0,
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <ArrowLeftRight size={20} color="#38bdf8" />
              <View style={{ flex: 1 }}>
                <Text
                  style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}
                >
                  Switch Source
                </Text>
                <Text
                  numberOfLines={2}
                  style={{ color: "#9ca3af", fontSize: 11.5 }}
                >
                  {track?.title ?? ""}
                  {trackMeta ? ` · ${trackMeta}` : ""}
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

          {track && (
            <View
              style={{
                backgroundColor: "#12352c",
                borderRadius: 12,
                borderWidth: 1,
                borderColor: "#10b981",
                padding: 12,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                flexShrink: 0,
              }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <ProviderBadge item={track} />
                <Text
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 14, fontWeight: "700" }}
                >
                  {track.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: "#9ca3af", fontSize: 11.5 }}
                >
                  {trackMeta}
                </Text>
              </View>
              <Text
                style={{ color: "#10b981", fontSize: 11, fontWeight: "800" }}
              >
                PLAYING
              </Text>
              <Check size={16} color="#10b981" />
            </View>
          )}

          {loading ? (
            <View
              style={{
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 26,
                gap: 10,
              }}
            >
              <ActivityIndicator size="small" color="#38bdf8" />
              <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
                Finding this song on Spotify, Tidal, Qobuz, Apple...
              </Text>
            </View>
          ) : error ? (
            <View
              style={{
                alignItems: "center",
                gap: 10,
                paddingVertical: 22,
              }}
            >
              <Text
                style={{ color: "#f87171", fontSize: 13, fontWeight: "600" }}
              >
                {error}
              </Text>
              <Pressable
                onPress={() => setAttempt((n) => n + 1)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 999,
                  backgroundColor: "#1f2636",
                }}
              >
                <Text
                  style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}
                >
                  Retry
                </Text>
              </Pressable>
            </View>
          ) : sources.length === 0 ? (
            <View style={{ paddingVertical: 22 }}>
              <Text
                style={{
                  color: "#9ca3af",
                  fontSize: 13,
                  textAlign: "center",
                }}
              >
                No other sources found for this song.
              </Text>
            </View>
          ) : (
            <ScrollView
              style={{ flexShrink: 1, maxHeight: listMaxHeight }}
              nestedScrollEnabled
              showsVerticalScrollIndicator
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
            >
              {sources.map((child) => (
                <Pressable
                  key={child.id}
                  testID={`source-option-${child.id}`}
                  onPress={() => handleSelect(child)}
                  style={{
                    backgroundColor: "#161b26",
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: "#232a3b",
                    padding: 12,
                    gap: 3,
                  }}
                >
                  <ProviderBadge item={child} />
                  <Text
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 14, fontWeight: "700" }}
                  >
                    {child.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#9ca3af", fontSize: 11.5 }}
                  >
                    {[child.artist, formatDuration(child.duration)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
