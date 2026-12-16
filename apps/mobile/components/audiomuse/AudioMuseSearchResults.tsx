import Play from "lucide-react-native/icons/play";
import Sparkles from "lucide-react-native/icons/sparkles";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import AudioMuseResults from "@/components/audiomuse/AudioMuseResults";
import TrackListItemSkeleton from "@/components/tracks/TrackListItemSkeleton";
import { VStack } from "@/components/ui/vstack";
import {
  useLyricsSearch,
  useSoundSearch,
} from "@/hooks/audioMuse/useAudioMuseTextSearch";
import {
  type BhavinAiMix,
  generateBhavinAiPromptMix,
} from "@/services/bhavinAi";
import type { Child } from "@/services/openSubsonic/types";
import { playTracks } from "@/services/player";
import useBhavinSettings from "@/stores/bhavinSettings";
import type { QueueSource } from "@/stores/queue";
import { childToTrack } from "@/utils/childToTrack";
import { loadingData } from "@/utils/loadingData";

// The Sound and Lyrics tabs of the search screen. Both run against AudioMuse's
// semantic indexes when analyzed, and seamlessly fall back to Bhavin AI LLM
// (Mistral-14B + Qobuz/Tidal/Navidrome Hi-Res resolution) if AudioMuse is still
// building its CLAP/Lyrics embeddings — so Sound & Lyrics ALWAYS work!
export default function AudioMuseSearchResults({
  query,
  mode,
}: {
  query: string;
  mode: "sound" | "lyrics";
}) {
  const { t } = useTranslation();
  const preferredLanguages = useBhavinSettings((s) => s.preferredLanguages);

  const sound = useSoundSearch(query, { enabled: mode === "sound" });
  const lyrics = useLyricsSearch(query, { enabled: mode === "lyrics" });
  const { data, isLoading, error } = mode === "sound" ? sound : lyrics;

  const itemIds = useMemo(
    () => (data ?? []).map((track) => track.item_id).filter(Boolean),
    [data],
  );

  const needsAiFallback =
    Boolean(query.trim().length >= 2) &&
    !isLoading &&
    (Boolean(error) || itemIds.length === 0);

  const [aiMix, setAiMix] = useState<BhavinAiMix | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (!needsAiFallback) {
      setAiMix(null);
      return;
    }
    let cancelled = false;
    setAiLoading(true);
    void generateBhavinAiPromptMix(query.trim(), {
      langs: preferredLanguages,
      mode,
    })
      .then((mix) => {
        if (!cancelled) setAiMix(mix);
      })
      .catch(() => {
        if (!cancelled) setAiMix(null);
      })
      .finally(() => {
        if (!cancelled) setAiLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [needsAiFallback, query, mode, preferredLanguages]);

  const source = useMemo<QueueSource>(
    () => ({ type: "audiomuse", name: query }),
    [query],
  );

  const handlePlayFallbackTrack = (startIdx: number, allSongs: Child[]) => {
    if (!allSongs.length) return;
    const queueTracks = allSongs.map(childToTrack);
    playTracks(queueTracks, startIdx, {
      source: { type: "mix", name: aiMix?.title || query },
    });
  };

  if (isLoading) {
    return (
      <VStack>
        {loadingData(8).map((item, index) => (
          <TrackListItemSkeleton key={item.id} index={index} className="px-6" />
        ))}
      </VStack>
    );
  }

  // Native AudioMuse results available!
  if (!error && itemIds.length > 0) {
    return (
      <AudioMuseResults
        itemIds={itemIds}
        source={source}
        emptyMessage={t(`app.audiomuse.search.${mode}Empty`)}
        indexScope={mode === "sound" ? "clap" : "lyrics"}
        isSearch
      />
    );
  }

  // Seamless Bhavin AI LLM Sound / Lyrics Search while AudioMuse analyzes Navidrome in background!
  if (aiLoading) {
    return (
      <View
        style={{
          paddingVertical: 36,
          paddingHorizontal: 24,
          alignItems: "center",
          gap: 10,
        }}
      >
        <ActivityIndicator size="large" color="#10b981" />
        <Text style={{ color: "#fff", fontSize: 13.5, fontWeight: "800" }}>
          Bhavin AI {mode === "sound" ? "Sonic" : "Lyrics"} Search...
        </Text>
        <Text
          style={{
            color: "#9ca3af",
            fontSize: 11.5,
            textAlign: "center",
          }}
        >
          Matching "{query}" across Qobuz, Tidal & Navidrome Hi-Res FLAC
        </Text>
      </View>
    );
  }

  const aiTracks = aiMix?.tracks ?? [];
  if (aiTracks.length > 0) {
    return (
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 10,
          paddingBottom: 120,
          gap: 9,
        }}
      >
        <View
          style={{
            backgroundColor: "#122420",
            borderRadius: 12,
            padding: 11,
            borderWidth: 1,
            borderColor: "#10b981",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Sparkles size={13} color="#10b981" />
              <Text style={{ color: "#10b981", fontSize: 11.5, fontWeight: "900" }}>
                {aiMix?.title || `AI ${mode === "sound" ? "Sound" : "Lyrics"} Match`}
              </Text>
            </View>
            <Text style={{ color: "#d1d5db", fontSize: 10.5 }}>
              {aiTracks.length} Hi-Res FLAC matches · AudioMuse-AI indexing library in background
            </Text>
          </View>
          <Pressable
            onPress={() => handlePlayFallbackTrack(0, aiTracks)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: "#10b981",
            }}
          >
            <Play size={12} color="#000" fill="#000" />
            <Text style={{ color: "#000", fontSize: 11, fontWeight: "900" }}>
              Play All
            </Text>
          </Pressable>
        </View>

        {aiTracks.map((song, idx) => (
          <Pressable
            key={`${song.id}-${idx}`}
            onPress={() => handlePlayFallbackTrack(idx, aiTracks)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 11,
              padding: 10,
              borderRadius: 12,
              backgroundColor: "#161922",
              borderWidth: 1,
              borderColor: "#232836",
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 8,
                backgroundColor: "#122420",
                borderWidth: 1,
                borderColor: "#10b981",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Play size={16} color="#10b981" fill="#10b981" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                numberOfLines={1}
                style={{ color: "#fff", fontSize: 13.5, fontWeight: "800" }}
              >
                {song.title}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: "#9ca3af", fontSize: 11.5 }}
              >
                {[song.artist, song.album].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Play size={16} color="#10b981" />
          </Pressable>
        ))}
      </ScrollView>
    );
  }

  return (
    <AudioMuseResults
      itemIds={itemIds}
      source={source}
      emptyMessage={t(`app.audiomuse.search.${mode}Empty`)}
      indexScope={mode === "sound" ? "clap" : "lyrics"}
      isSearch
    />
  );
}
