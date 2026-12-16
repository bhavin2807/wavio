import { LegendList } from "@legendapp/list/react-native";
import { useForm } from "@tanstack/react-form";
import { useLocalSearchParams, useRouter } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import Mic from "lucide-react-native/icons/mic";
import Play from "lucide-react-native/icons/play";
import Tv from "lucide-react-native/icons/tv";
import X from "lucide-react-native/icons/x";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text as RNText,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Uniwind } from "uniwind";
import AudioMuseSearchResults from "@/components/audiomuse/AudioMuseSearchResults";
import BhavinNativePlayerModal, {
  type BhavinPlayableSource,
} from "@/components/bhavin/BhavinNativePlayerModal";
import EmptyDisplay from "@/components/EmptyDisplay";
import ErrorDisplay from "@/components/ErrorDisplay";
import FadeOutScaleDown from "@/components/FadeOutScaleDown";
import SearchResultListItem from "@/components/search/SearchResultListItem";
import TabBar, { type TabBarItem } from "@/components/TabBar";
import TrackListItemSkeleton from "@/components/tracks/TrackListItemSkeleton";
import { Badge, BadgeText } from "@/components/ui/badge";
import { Box } from "@/components/ui/box";
import { HStack } from "@/components/ui/hstack";
import { Input, InputField, InputIcon, InputSlot } from "@/components/ui/input";
import { ScrollView } from "@/components/ui/scroll-view";
import { useCanSearchByRecording } from "@/hooks/audioMuse/useCanSearchByRecording";
import { useSearch3 } from "@/hooks/backend/useSearching";
import { useScreenBottomPadding } from "@/hooks/useScreenBottomPadding";
import useSearchMusicFolderIds from "@/hooks/useSearchMusicFolderIds";
import { startBhavinVoiceSearch } from "@/modules/bhavin-player";
import { bhavinAudiobookSearch } from "@/services/audiobooks/bhavinStream";
import type { BookSummary } from "@/services/audiobooks/types";
import {
  type BhavinCinemaCard,
  type BhavinIptvChannel,
  fetchCinemaStreams,
  fetchIptvChannels,
  searchCinema,
} from "@/services/bhavinMediaHub";
import { search as searchPodcastsApi } from "@/services/taddyPodcasts/podcasts";
import type { PodcastSeries } from "@/services/taddyPodcasts/types";
import type { AlbumID3, ArtistID3, Child } from "@/services/openSubsonic/types";
import useAudioMuse from "@/stores/audioMuse";
import useRecentSearches from "@/stores/recentSearches";
import { loadingData } from "@/utils/loadingData";
import { goBackOrHome } from "@/utils/navigation";
import { cn } from "@/utils/tailwind";

export default function SearchResultsScreen() {
  const [primary50] = Uniwind.getCSSVariable([
    "--color-primary-50",
  ]) as string[];
  const { t } = useTranslation();
  const { query } = useLocalSearchParams<{ query: string }>();
  const [filter, setFilter] = useState<
    Array<"artists" | "albums" | "playlists" | "songs">
  >([]);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const screenBottomPadding = useScreenBottomPadding();
  const insets = useSafeAreaInsets();
  const musicFolderIds = useSearchMusicFolderIds();
  const addRecentSearch = useRecentSearches((store) => store.addRecentSearch);
  const audioMuseConnected = useAudioMuse((store) => store.isConnected);
  const clapEnabled = useAudioMuse((store) => store.clapEnabled);
  const lyricsEnabled = useAudioMuse((store) => store.lyricsEnabled);
  const canSearchByRecording = useCanSearchByRecording();

  // MyTVOnline+ Universal Global Search across Music + Live TV/EPG + 4K Cinema + Podcasts + Audiobooks
  const [tvResults, setTvResults] = useState<BhavinIptvChannel[]>([]);
  const [cinemaResults, setCinemaResults] = useState<BhavinCinemaCard[]>([]);
  const [podcastResults, setPodcastResults] = useState<PodcastSeries[]>([]);
  const [audiobookResults, setAudiobookResults] = useState<BookSummary[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [globalPlayer, setGlobalPlayer] = useState<{
    visible: boolean;
    title: string;
    subtitle?: string;
    isLive: boolean;
    imdbId?: string;
    sources: BhavinPlayableSource[];
  }>({ visible: false, title: "", isLive: true, sources: [] });

  const tabs = useMemo<TabBarItem[]>(() => {
    const items: TabBarItem[] = [
      { key: "library", title: "Music" },
      { key: "podcasts", title: "Podcasts" },
      { key: "audiobooks", title: "Audiobooks" },
      { key: "livetv", title: "Live TV" },
      { key: "cinema", title: "4K Cinema" },
    ];
    if (audioMuseConnected && clapEnabled) {
      items.push({ key: "sound", title: t("app.search.tabs.sound") });
    }
    if (audioMuseConnected && lyricsEnabled) {
      items.push({ key: "lyrics", title: t("app.search.tabs.lyrics") });
    }
    return items;
  }, [audioMuseConnected, clapEnabled, lyricsEnabled, t]);
  // A tab can disappear under the user (the token is removed, or a refresh turns
  // a feature off), so never leave the index pointing past the end.
  const safeTabIndex = Math.min(activeTabIndex, tabs.length - 1);
  const activeTab = tabs[safeTabIndex]?.key ?? "library";

  useEffect(() => {
    const q = (query ?? "").trim();
    if (
      !q ||
      (activeTab !== "livetv" &&
        activeTab !== "cinema" &&
        activeTab !== "podcasts" &&
        activeTab !== "audiobooks")
    ) {
      return;
    }
    let cancelled = false;
    setGlobalLoading(true);
    if (activeTab === "livetv") {
      void fetchIptvChannels({ q })
        .then((res) => {
          if (!cancelled) setTvResults(res?.channels ?? []);
        })
        .finally(() => {
          if (!cancelled) setGlobalLoading(false);
        });
    } else if (activeTab === "cinema") {
      void searchCinema(q)
        .then((res) => {
          if (!cancelled) {
            setCinemaResults([
              ...(res?.movies ?? []),
              ...(res?.series ?? []),
            ]);
          }
        })
        .finally(() => {
          if (!cancelled) setGlobalLoading(false);
        });
    } else if (activeTab === "podcasts") {
      void searchPodcastsApi({ searchTerm: q, limitPerPage: 20 })
        .then((res) => {
          if (!cancelled) {
            setPodcastResults(res?.data?.search?.podcastSeries ?? []);
          }
        })
        .catch(() => {
          if (!cancelled) setPodcastResults([]);
        })
        .finally(() => {
          if (!cancelled) setGlobalLoading(false);
        });
    } else {
      void bhavinAudiobookSearch(q)
        .then((res) => {
          if (!cancelled) setAudiobookResults(res?.books ?? []);
        })
        .catch(() => {
          if (!cancelled) setAudiobookResults([]);
        })
        .finally(() => {
          if (!cancelled) setGlobalLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [query, activeTab]);

  const { data, isLoading, error } = useSearch3(
    query,
    {
      albumCount: 12,
      albumOffset: 0,
      songCount: 12,
      songOffset: 0,
      artistCount: 12,
      artistOffset: 0,
      musicFolderIds,
    },
    // Held back while an AudioMuse tab is showing, so opening the screen fires
    // one search instead of every tab's at once.
    { enabled: activeTab === "library" },
  );
  const router = useRouter();
  const form = useForm({
    defaultValues: {
      query,
    },
  });

  // `defaultValues` only seeds the field on mount, but the router reuses this
  // screen when navigating in with a different query — so track the param and
  // push it into the field when it actually changes. Keyed off the param, never
  // the field, so it can't fight the user mid-typing.
  const lastSyncedQuery = useRef(query);
  useEffect(() => {
    if (query !== lastSyncedQuery.current) {
      lastSyncedQuery.current = query;
      form.setFieldValue("query", query);
    }
  }, [query, form]);

  const searchData = useMemo(() => {
    if (!data?.searchResult3) {
      return [];
    }

    const noFilter = filter.length === 0;
    const searchData = [];
    if ((noFilter || filter.includes("albums")) && data?.searchResult3?.album) {
      searchData.push(...data.searchResult3.album);
    }
    if (
      (noFilter || filter.includes("artists")) &&
      data?.searchResult3?.artist
    ) {
      searchData.push(...data.searchResult3.artist);
    }
    if ((noFilter || filter.includes("songs")) && data?.searchResult3?.song) {
      searchData.push(...data.searchResult3.song);
    }
    return searchData;
  }, [data, filter]);

  const handleSearchClearPress = () => {
    router.navigate("/recent-searches");
  };

  // The search bar on this screen was editable but inert: every result set —
  // library and AudioMuse alike — reads the `query` route param, which only the
  // recent-searches screen ever set. Submitting here rewrites that param, so a
  // new search re-runs in place instead of silently showing the old one.
  const handleSubmitQuery = () => {
    const trimmed = form.getFieldValue("query").trim();
    if (!trimmed || trimmed === query) return;
    addRecentSearch({
      id: `query:${trimmed}`,
      title: trimmed,
      type: "query",
    });
    router.setParams({ query: trimmed });
  };

  const handleVoiceSearch = async () => {
    const spoken = await startBhavinVoiceSearch(
      "Speak song, artist, podcast, audiobook, TV or movie...",
    );
    if (!spoken) return;
    form.setFieldValue("query", spoken);
    addRecentSearch({
      id: `query:${spoken}`,
      title: spoken,
      type: "query",
    });
    router.setParams({ query: spoken });
  };

  const handleFilterPress = (
    type: "artists" | "albums" | "playlists" | "songs",
  ) => {
    setFilter(
      filter.includes(type)
        ? filter.filter((f) => f !== type)
        : [...filter, type],
    );
  };

  return (
    <Box className="h-full flex-1">
      <Box
        className="bg-primary-600 px-6 py-6 mb-6"
        style={{ paddingTop: insets.top + 24 }}
      >
        <HStack className="items-center">
          <FadeOutScaleDown
            className="mr-4"
            onPress={() => goBackOrHome(router)}
          >
            <ArrowLeft size={24} color="white" />
          </FadeOutScaleDown>
          <form.Field name="query">
            {(field) => (
              <Input className="flex-1 border-0">
                <InputField
                  disableFullscreenUI
                  className="text-white text-xl"
                  placeholder={t("app.search.inputPlaceholder")}
                  placeholderTextColor={primary50}
                  type="text"
                  value={field.state.value}
                  onChangeText={field.handleChange}
                  onBlur={field.handleBlur}
                  onSubmitEditing={handleSubmitQuery}
                  enterKeyHint="search"
                />
                <InputSlot
                  testID="voice-search-button"
                  className="pr-3"
                  onPress={() => void handleVoiceSearch()}
                >
                  <Mic size={22} color="#10b981" />
                </InputSlot>
                {canSearchByRecording && (
                  <InputSlot
                    testID="recording-search-button"
                    className="pr-4"
                    onPress={() => router.navigate("/recording-search")}
                  >
                    <InputIcon as={Mic} size="xl" />
                  </InputSlot>
                )}
                <InputSlot className="pr-3" onPress={handleSearchClearPress}>
                  <InputIcon as={X} size="xl" />
                </InputSlot>
              </Input>
            )}
          </form.Field>
        </HStack>
      </Box>
      {tabs.length > 1 && (
        <TabBar
          tabs={tabs}
          activeIndex={safeTabIndex}
          onTabPress={setActiveTabIndex}
          className="mb-4 bg-transparent"
        />
      )}
      {activeTab === "sound" || activeTab === "lyrics" ? (
        <AudioMuseSearchResults
          query={query}
          mode={activeTab as "sound" | "lyrics"}
        />
      ) : activeTab === "podcasts" ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: screenBottomPadding,
            gap: 10,
          }}
        >
          {globalLoading ? (
            <View style={{ paddingVertical: 40, alignItems: "center" }}>
              <ActivityIndicator size="large" color="#10b981" />
            </View>
          ) : podcastResults.length === 0 ? (
            <EmptyDisplay />
          ) : (
            podcastResults.slice(0, 30).map((pod) => (
              <Pressable
                key={pod.uuid}
                onPress={() =>
                  router.navigate(
                    `/(app)/(tabs)/(home)/podcasts/${encodeURIComponent(pod.uuid)}`,
                  )
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 10,
                  borderWidth: 1,
                  borderColor: "#232836",
                }}
              >
                {pod.imageUrl ? (
                  <Image
                    source={{ uri: pod.imageUrl }}
                    style={{ width: 52, height: 52, borderRadius: 10 }}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={{ flex: 1, gap: 3 }}>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}
                  >
                    {pod.name}
                  </RNText>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#10b981", fontSize: 11.5 }}
                  >
                    {pod.authorName || "Podcast · Live Stream"}
                  </RNText>
                </View>
                <Play size={16} color="#10b981" fill="#10b981" />
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : activeTab === "audiobooks" ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: screenBottomPadding,
            gap: 10,
          }}
        >
          {globalLoading ? (
            <View style={{ paddingVertical: 40, alignItems: "center" }}>
              <ActivityIndicator size="large" color="#10b981" />
            </View>
          ) : audiobookResults.length === 0 ? (
            <EmptyDisplay />
          ) : (
            audiobookResults.slice(0, 30).map((bk) => (
              <Pressable
                key={bk.id}
                onPress={() =>
                  router.navigate(
                    `/(app)/(tabs)/(home)/audiobooks/${encodeURIComponent(bk.id)}`,
                  )
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 10,
                  borderWidth: 1,
                  borderColor: "#232836",
                }}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}
                  >
                    {bk.title}
                  </RNText>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#10b981", fontSize: 11.5 }}
                  >
                    {bk.author} · Zero-Disk Cloud Stream
                  </RNText>
                </View>
                <Play size={16} color="#10b981" fill="#10b981" />
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : activeTab === "livetv" ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: screenBottomPadding,
            gap: 10,
          }}
        >
          {globalLoading ? (
            <View style={{ paddingVertical: 40, alignItems: "center" }}>
              <ActivityIndicator size="large" color="#10b981" />
            </View>
          ) : tvResults.length === 0 ? (
            <EmptyDisplay />
          ) : (
            tvResults.slice(0, 60).map((ch) => (
              <Pressable
                key={ch.id}
                onPress={() =>
                  setGlobalPlayer({
                    visible: true,
                    title: ch.name,
                    subtitle: ch.now?.title ? `Now: ${ch.now.title}` : ch.group,
                    isLive: true,
                    sources: ch.streams.map((s) => ({
                      url: s.url,
                      label: s.label,
                      subtitle: ch.group,
                      quality: s.quality,
                    })),
                  })
                }
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: "#232836",
                }}
              >
                {ch.logo ? (
                  <Image
                    source={{ uri: ch.logo }}
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 8,
                      backgroundColor: "#0e1015",
                    }}
                    resizeMode="contain"
                  />
                ) : (
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 8,
                      backgroundColor: "#1f2534",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Tv size={18} color="#10b981" />
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}
                  >
                    {ch.name}
                  </RNText>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#10b981", fontSize: 11.5 }}
                  >
                    {ch.now?.title ? `Live: ${ch.now.title}` : ch.group}
                  </RNText>
                </View>
                <Play size={16} color="#10b981" fill="#10b981" />
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : activeTab === "cinema" ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: screenBottomPadding,
            gap: 10,
          }}
        >
          {globalLoading ? (
            <View style={{ paddingVertical: 40, alignItems: "center" }}>
              <ActivityIndicator size="large" color="#10b981" />
            </View>
          ) : cinemaResults.length === 0 ? (
            <EmptyDisplay />
          ) : (
            cinemaResults.slice(0, 40).map((card) => (
              <Pressable
                key={`${card.type}-${card.id}`}
                onPress={async () => {
                  const targetId =
                    card.type === "series"
                      ? `${card.imdbId || card.id}:1:1`
                      : card.imdbId || card.id;
                  const streams = await fetchCinemaStreams(card.type, targetId);
                  if (streams.length > 0) {
                    setGlobalPlayer({
                      visible: true,
                      title: card.name,
                      subtitle: card.year,
                      isLive: false,
                      imdbId: card.imdbId || card.id,
                      sources: streams.map((s) => ({
                        url: s.url,
                        label: [s.resolution, ...s.hdr, ...s.audio, s.size]
                          .filter(Boolean)
                          .join(" · "),
                        subtitle: s.description || s.name,
                        quality: s.resolution,
                        headers: s.headers,
                      })),
                    });
                  } else {
                    router.navigate("/(app)/(tabs)/watch");
                  }
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 10,
                  borderWidth: 1,
                  borderColor: "#232836",
                }}
              >
                {card.poster ? (
                  <Image
                    source={{ uri: card.poster }}
                    style={{ width: 46, height: 68, borderRadius: 8 }}
                    resizeMode="cover"
                  />
                ) : null}
                <View style={{ flex: 1, gap: 3 }}>
                  <RNText
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}
                  >
                    {card.name}
                  </RNText>
                  <RNText style={{ color: "#9ca3af", fontSize: 11 }}>
                    {card.type.toUpperCase()}
                    {card.year ? ` · ${card.year}` : ""}
                    {card.imdbRating ? ` · ★ ${card.imdbRating}` : ""}
                  </RNText>
                </View>
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: "#10b981",
                  }}
                >
                  <RNText
                    style={{ color: "#000", fontSize: 11, fontWeight: "900" }}
                  >
                    4K Play
                  </RNText>
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="grow-0 shrink-0 px-6 mb-6"
          >
            <FadeOutScaleDown onPress={() => handleFilterPress("albums")}>
              <Badge
                className={cn("rounded-full bg-primary-500 px-4 py-1 mr-2", {
                  "bg-emerald-500 text-primary-800": filter.includes("albums"),
                })}
              >
                <BadgeText className="normal-case text-md text-white">
                  {t("app.shared.filters.albums")}
                </BadgeText>
              </Badge>
            </FadeOutScaleDown>
            <FadeOutScaleDown onPress={() => handleFilterPress("artists")}>
              <Badge
                className={cn("rounded-full bg-primary-500 px-4 py-1 mr-2", {
                  "bg-emerald-500 text-primary-800": filter.includes("artists"),
                })}
              >
                <BadgeText className="normal-case text-md text-white">
                  {t("app.shared.filters.artists")}
                </BadgeText>
              </Badge>
            </FadeOutScaleDown>
            <FadeOutScaleDown onPress={() => handleFilterPress("songs")}>
              <Badge
                className={cn("rounded-full bg-primary-500 px-4 py-1 mr-2", {
                  "bg-emerald-500 text-primary-800": filter.includes("songs"),
                })}
              >
                <BadgeText className="normal-case text-md text-white">
                  {t("app.shared.filters.songs")}
                </BadgeText>
              </Badge>
            </FadeOutScaleDown>
          </ScrollView>
          {error && <ErrorDisplay error={error} />}
          {!error && (
            <LegendList
              recycleItems
              data={
                (isLoading ? loadingData(12) : searchData) as Array<
                  AlbumID3 | Child | ArtistID3
                >
              }
              keyExtractor={(item, index) =>
                isLoading ? `skeleton-${index}` : item.id
              }
              renderItem={({
                item,
                index,
              }: {
                item: AlbumID3 | Child | ArtistID3;
                index: number;
              }) =>
                isLoading ? (
                  <TrackListItemSkeleton index={index} className="px-6" />
                ) : (
                  <Box className="px-6">
                    <SearchResultListItem
                      searchResult={item as AlbumID3 & Child & ArtistID3}
                    />
                  </Box>
                )
              }
              ListEmptyComponent={isLoading ? null : <EmptyDisplay />}
              contentContainerStyle={{
                paddingBottom: screenBottomPadding,
              }}
              showsVerticalScrollIndicator={false}
            />
          )}
        </>
      )}
      <BhavinNativePlayerModal
        visible={globalPlayer.visible}
        title={globalPlayer.title}
        subtitle={globalPlayer.subtitle}
        isLive={globalPlayer.isLive}
        imdbId={globalPlayer.imdbId}
        sources={globalPlayer.sources}
        onClose={() => setGlobalPlayer((p) => ({ ...p, visible: false }))}
      />
    </Box>
  );
}
