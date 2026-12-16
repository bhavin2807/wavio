import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Text, View } from "react-native";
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
import useBhavinSettings from "@/stores/bhavinSettings";
import type { QueueSource } from "@/stores/queue";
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
      <AudioMuseResults
        itemIds={[]}
        directTracks={aiTracks}
        aiNote={
          aiMix?.subtitle ||
          `DeepSeek-V3.2 ${mode === "sound" ? "Sonic" : "Lyrics"} Match`
        }
        source={{ type: "mix", name: aiMix?.title || query }}
        emptyMessage={t(`app.audiomuse.search.${mode}Empty`)}
        defaultPlaylistName={aiMix?.title || query}
        indexScope={mode === "sound" ? "clap" : "lyrics"}
        isSearch
      />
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
