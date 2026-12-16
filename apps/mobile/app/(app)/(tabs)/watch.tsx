import Bookmark from "lucide-react-native/icons/bookmark";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import Maximize2 from "lucide-react-native/icons/maximize-2";
import Play from "lucide-react-native/icons/play";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Search from "lucide-react-native/icons/search";
import Sparkles from "lucide-react-native/icons/sparkles";
import Star from "lucide-react-native/icons/star";
import Tv from "lucide-react-native/icons/tv";
import Volume2 from "lucide-react-native/icons/volume-2";
import VolumeX from "lucide-react-native/icons/volume-x";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BhavinNativePlayerModal, {
  type BhavinPlayableSource,
} from "@/components/bhavin/BhavinNativePlayerModal";
import { TAB_BAR_CONTENT_HEIGHT } from "@/components/FloatingPlayer";
import { BhavinPlayerView } from "@/modules/bhavin-player";
import {
  type BhavinCinemaCard,
  type BhavinCinemaEpisode,
  type BhavinCinemaMeta,
  type BhavinCinemaRow,
  type BhavinCinemaStream,
  type BhavinCinemaSubtitle,
  type BhavinEpgProgramme,
  type BhavinIptvChannel,
  type BhavinIptvGroup,
  fetchCinemaHome,
  fetchCinemaMeta,
  fetchCinemaStreams,
  fetchCinemaSubtitles,
  fetchIptvChannels,
  fetchIptvEpg,
  parseCustomIptvM3u,
  searchCinema,
} from "@/services/bhavinMediaHub";
import useBhavinSettings from "@/stores/bhavinSettings";

type WatchMode = "livetv" | "cinema" | "sports" | "multiview";

function formatClockTime(unixSec: number): string {
  try {
    const d = new Date(unixSec * 1000);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export default function BhavinWatchTabScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isWide = width > height;

  const [mode, setMode] = useState<WatchMode>("livetv");

  // Settings & persisted watch data
  const iptvFavoriteIds = useBhavinSettings((s) => s.iptvFavoriteIds);
  const iptvRecentIds = useBhavinSettings((s) => s.iptvRecentIds);
  const toggleIptvFavorite = useBhavinSettings((s) => s.toggleIptvFavorite);
  const recordIptvRecent = useBhavinSettings((s) => s.recordIptvRecent);
  const iptvShowEpg = useBhavinSettings((s) => s.iptvShowEpg);
  const iptvCustomM3uUrl = useBhavinSettings((s) => s.iptvCustomM3uUrl);
  const cinemaExtraAddons = useBhavinSettings((s) => s.cinemaExtraAddons);
  const continueWatching = useBhavinSettings((s) => s.continueWatching);
  const saveContinueWatching = useBhavinSettings((s) => s.saveContinueWatching);
  const watchlist = useBhavinSettings((s) => s.watchlist);
  const toggleWatchlist = useBhavinSettings((s) => s.toggleWatchlist);

  // IPTV State
  const [iptvLoading, setIptvLoading] = useState(false);
  const [channels, setChannels] = useState<BhavinIptvChannel[]>([]);
  const [groups, setGroups] = useState<BhavinIptvGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<string>("ALL");
  const [iptvQuery, setIptvQuery] = useState("");
  const [epgModalChannel, setEpgModalChannel] =
    useState<BhavinIptvChannel | null>(null);
  const [epgTimeline, setEpgTimeline] = useState<BhavinEpgProgramme[]>([]);
  const [epgLoading, setEpgLoading] = useState(false);

  // Sports State
  const [sportsChannels, setSportsChannels] = useState<BhavinIptvChannel[]>([]);

  // Multiview State (2 live screens simultaneously + per-slot auto-backup failover!)
  const [multiSlot1, setMultiSlot1] = useState<BhavinIptvChannel | null>(null);
  const [multiSlot2, setMultiSlot2] = useState<BhavinIptvChannel | null>(null);
  const [multiStreamIdx1, setMultiStreamIdx1] = useState(0);
  const [multiStreamIdx2, setMultiStreamIdx2] = useState(0);
  const [multiAudioSlot, setMultiAudioSlot] = useState<1 | 2>(1);
  const [multiPickerSlot, setMultiPickerSlot] = useState<1 | 2 | null>(null);
  const [multiPickerQuery, setMultiPickerQuery] = useState("");

  // Cinema State
  const [cinemaLoading, setCinemaLoading] = useState(false);
  const [cinemaRows, setCinemaRows] = useState<BhavinCinemaRow[]>([]);
  const [cinemaQuery, setCinemaQuery] = useState("");
  const [cinemaSearching, setCinemaSearching] = useState(false);
  const [cinemaSearchResults, setCinemaSearchResults] = useState<{
    movies: BhavinCinemaCard[];
    series: BhavinCinemaCard[];
  } | null>(null);

  // Cinema Detail Modal State
  const [detailCard, setDetailCard] = useState<BhavinCinemaCard | null>(null);
  const [detailMeta, setDetailMeta] = useState<BhavinCinemaMeta | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [selectedEpisode, setSelectedEpisode] =
    useState<BhavinCinemaEpisode | null>(null);
  const [streamsLoading, setStreamsLoading] = useState(false);
  const [resolvedStreams, setResolvedStreams] = useState<BhavinCinemaStream[]>(
    [],
  );
  const [resolvedSubtitles, setResolvedSubtitles] = useState<
    BhavinCinemaSubtitle[]
  >([]);

  // Unified Native Player Modal State
  const [playerState, setPlayerState] = useState<{
    visible: boolean;
    title: string;
    subtitle?: string;
    isLive: boolean;
    sources: BhavinPlayableSource[];
    initialSourceIdx: number;
    startPositionMs: number;
    externalSubtitles: BhavinCinemaSubtitle[];
    activeChannelId?: string;
    cinemaResumeKey?: {
      id: string;
      type: "movie" | "series";
      name: string;
      poster: string;
      streamId: string;
      season?: number;
      episode?: number;
      episodeTitle?: string;
    };
  }>({
    visible: false,
    title: "",
    isLive: true,
    sources: [],
    initialSourceIdx: 0,
    startPositionMs: 0,
    externalSubtitles: [],
  });

  // Load IPTV channels & Sports
  const loadIptv = useCallback(async () => {
    setIptvLoading(true);
    try {
      const [allRsp, sportsRsp] = await Promise.all([
        fetchIptvChannels(),
        fetchIptvChannels({ sports: true }),
      ]);
      let merged = allRsp?.channels ?? [];
      if (iptvCustomM3uUrl.trim()) {
        try {
          const custom = await parseCustomIptvM3u(iptvCustomM3uUrl.trim());
          merged = [...custom, ...merged];
        } catch {
          // ignore custom M3U error
        }
      }
      setChannels(merged);
      setGroups(allRsp?.groups ?? []);
      const sp = sportsRsp?.channels ?? [];
      setSportsChannels(sp);
      if (!multiSlot1 && sp[0]) setMultiSlot1(sp[0]);
      if (!multiSlot2 && sp[1]) setMultiSlot2(sp[1]);
    } finally {
      setIptvLoading(false);
    }
  }, [iptvCustomM3uUrl, multiSlot1, multiSlot2]);

  // Load Cinema Home Catalogs
  const loadCinema = useCallback(async () => {
    setCinemaLoading(true);
    try {
      const rows = await fetchCinemaHome();
      setCinemaRows(rows);
    } finally {
      setCinemaLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIptv();
    void loadCinema();
  }, [loadIptv, loadCinema]);

  // Filtered IPTV list
  const filteredChannels = useMemo(() => {
    const q = iptvQuery.trim().toLowerCase();
    let list = channels;
    if (selectedGroup === "FAVORITES") {
      list = channels.filter((c) => iptvFavoriteIds.includes(c.id));
    } else if (selectedGroup === "RECENT") {
      const byId = new Map(channels.map((c) => [c.id, c]));
      list = iptvRecentIds
        .map((id) => byId.get(id))
        .filter((c): c is BhavinIptvChannel => Boolean(c));
    } else if (selectedGroup !== "ALL") {
      list = channels.filter((c) => c.group === selectedGroup);
    }
    if (!q) return list.slice(0, 150);
    return list
      .filter((c) => {
        const hay =
          `${c.name} ${c.group} ${c.now?.title ?? ""} ${c.next?.title ?? ""}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 150);
  }, [channels, selectedGroup, iptvQuery, iptvFavoriteIds, iptvRecentIds]);

  const openChannelPlayer = useCallback(
    (ch: BhavinIptvChannel) => {
      recordIptvRecent(ch.id);
      const sources: BhavinPlayableSource[] = ch.streams.map((s) => ({
        url: s.url,
        label: s.label,
        subtitle: ch.group,
        quality: s.quality,
      }));
      setPlayerState({
        visible: true,
        title: ch.name,
        subtitle: ch.now?.title ? `Now: ${ch.now.title}` : ch.group,
        isLive: true,
        sources,
        initialSourceIdx: 0,
        startPositionMs: 0,
        externalSubtitles: [],
        activeChannelId: ch.id,
      });
    },
    [recordIptvRecent],
  );

  const handleChannelStep = useCallback(
    (delta: -1 | 1) => {
      const activeList =
        mode === "sports"
          ? sportsChannels
          : filteredChannels.length > 0
            ? filteredChannels
            : channels;
      if (!activeList.length) return;
      const curIdx = activeList.findIndex(
        (c) => c.id === playerState.activeChannelId,
      );
      const nextIdx =
        curIdx < 0
          ? 0
          : (curIdx + delta + activeList.length) % activeList.length;
      const nextCh = activeList[nextIdx];
      if (nextCh) openChannelPlayer(nextCh);
    },
    [
      mode,
      sportsChannels,
      filteredChannels,
      channels,
      playerState.activeChannelId,
      openChannelPlayer,
    ],
  );

  // Multiview auto-failover: tries next backup stream first, then switches to next channel on 401/error!
  const handleMultiviewError = useCallback(
    (slot: 1 | 2) => {
      const ch = slot === 1 ? multiSlot1 : multiSlot2;
      const curStreamIdx = slot === 1 ? multiStreamIdx1 : multiStreamIdx2;
      if (ch && curStreamIdx + 1 < ch.streams.length) {
        if (slot === 1) setMultiStreamIdx1(curStreamIdx + 1);
        else setMultiStreamIdx2(curStreamIdx + 1);
        return;
      }
      const pool = sportsChannels.length > 1 ? sportsChannels : channels;
      if (!pool.length) return;
      const idx = ch ? pool.findIndex((c) => c.id === ch.id) : -1;
      const nextCh = pool[(idx + 1 + pool.length) % pool.length];
      if (!nextCh) return;
      if (slot === 1) {
        setMultiSlot1(nextCh);
        setMultiStreamIdx1(0);
      } else {
        setMultiSlot2(nextCh);
        setMultiStreamIdx2(0);
      }
    },
    [multiSlot1, multiSlot2, multiStreamIdx1, multiStreamIdx2, sportsChannels, channels],
  );

  const openEpgGuide = useCallback(async (ch: BhavinIptvChannel) => {
    setEpgModalChannel(ch);
    setEpgLoading(true);
    setEpgTimeline([]);
    try {
      const items = await fetchIptvEpg(ch.tvgId, ch.name);
      setEpgTimeline(items);
    } finally {
      setEpgLoading(false);
    }
  }, []);

  // Cinema Search
  const runCinemaSearch = useCallback(async () => {
    const q = cinemaQuery.trim();
    if (!q) {
      setCinemaSearchResults(null);
      return;
    }
    setCinemaSearching(true);
    try {
      const res = await searchCinema(q);
      setCinemaSearchResults(res);
    } finally {
      setCinemaSearching(false);
    }
  }, [cinemaQuery]);

  // Cinema Detail + Stream Loader
  const loadStreamsForTarget = useCallback(
    async (mtype: "movie" | "series", targetId: string) => {
      setStreamsLoading(true);
      setResolvedStreams([]);
      setResolvedSubtitles([]);
      try {
        const [streams, subs] = await Promise.all([
          fetchCinemaStreams(mtype, targetId, cinemaExtraAddons),
          fetchCinemaSubtitles(mtype, targetId),
        ]);
        setResolvedStreams(streams);
        setResolvedSubtitles(subs);
      } finally {
        setStreamsLoading(false);
      }
    },
    [cinemaExtraAddons],
  );

  const openCinemaDetail = useCallback(
    async (card: BhavinCinemaCard) => {
      setDetailCard(card);
      setDetailMeta(null);
      setSelectedEpisode(null);
      setResolvedStreams([]);
      setResolvedSubtitles([]);
      setDetailLoading(true);
      try {
        const meta = await fetchCinemaMeta(card.type, card.id);
        setDetailMeta(meta);
        if (card.type === "movie") {
          const streamId = meta?.imdbId || card.imdbId || card.id;
          void loadStreamsForTarget("movie", streamId);
        } else if (meta?.videos?.length) {
          const seasons = Array.from(
            new Set(meta.videos.map((v) => v.season).filter((s) => s > 0)),
          );
          const firstSeason = seasons[0] ?? 1;
          setSelectedSeason(firstSeason);
          const firstEp =
            meta.videos.find((v) => v.season === firstSeason) ?? meta.videos[0];
          if (firstEp) {
            setSelectedEpisode(firstEp);
            void loadStreamsForTarget("series", firstEp.id);
          }
        }
      } finally {
        setDetailLoading(false);
      }
    },
    [loadStreamsForTarget],
  );

  const launchCinemaStream = useCallback(
    (streams: BhavinCinemaStream[], idx: number) => {
      if (!detailCard || !streams[idx]) return;
      const playable: BhavinPlayableSource[] = streams.map((s) => ({
        url: s.url,
        label: [
          s.resolution,
          ...s.hdr,
          ...s.audio,
          s.size,
          s.cached ? "RD⚡" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        subtitle: s.description || s.name,
        quality: s.resolution,
        headers: s.headers,
      }));
      const cw = continueWatching[detailCard.id];
      const targetStreamId =
        detailCard.type === "series" && selectedEpisode
          ? selectedEpisode.id
          : detailMeta?.imdbId || detailCard.id;
      const resumeMs =
        cw && cw.streamId === targetStreamId ? cw.positionMs : 0;

      setPlayerState({
        visible: true,
        title: detailMeta?.name || detailCard.name,
        subtitle: selectedEpisode
          ? `S${selectedEpisode.season}E${selectedEpisode.episode} · ${selectedEpisode.title}`
          : detailCard.year,
        isLive: false,
        sources: playable,
        initialSourceIdx: idx,
        startPositionMs: resumeMs,
        externalSubtitles: resolvedSubtitles,
        cinemaResumeKey: {
          id: detailCard.id,
          type: detailCard.type,
          name: detailMeta?.name || detailCard.name,
          poster: detailMeta?.poster || detailCard.poster,
          streamId: targetStreamId,
          season: selectedEpisode?.season,
          episode: selectedEpisode?.episode,
          episodeTitle: selectedEpisode?.title,
        },
      });
    },
    [
      detailCard,
      detailMeta,
      selectedEpisode,
      continueWatching,
      resolvedSubtitles,
    ],
  );

  const seasonsList = useMemo(() => {
    if (!detailMeta?.videos?.length) return [];
    return Array.from(
      new Set(detailMeta.videos.map((v) => v.season).filter((s) => s > 0)),
    ).sort((a, b) => a - b);
  }, [detailMeta]);

  const seasonEpisodes = useMemo(() => {
    if (!detailMeta?.videos?.length) return [];
    return detailMeta.videos.filter((v) => v.season === selectedSeason);
  }, [detailMeta, selectedSeason]);

  const continueWatchingList = useMemo(
    () =>
      Object.values(continueWatching)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 12),
    [continueWatching],
  );

  const bottomPad = insets.bottom + TAB_BAR_CONTENT_HEIGHT + 96;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#0e1015",
        paddingTop: insets.top,
      }}
    >
      {/* Header + 4-Mode Super Switcher */}
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 10,
          gap: 10,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Tv size={22} color="#10b981" />
            <View>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>
                Nuvio + IPTV
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                {channels.length} Live Channels · 4K RD Cinema · Live EPG &
                Auto-Backup
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => {
              void loadIptv();
              void loadCinema();
            }}
            style={{
              padding: 8,
              borderRadius: 999,
              backgroundColor: "#1a1f2b",
            }}
          >
            {iptvLoading || cinemaLoading ? (
              <ActivityIndicator size="small" color="#10b981" />
            ) : (
              <RefreshCw size={15} color="#e5e7eb" />
            )}
          </Pressable>
        </View>

        <View
          style={{
            flexDirection: "row",
            backgroundColor: "#161922",
            borderRadius: 12,
            padding: 4,
            gap: 4,
            borderWidth: 1,
            borderColor: "#232836",
          }}
        >
          {(
            [
              { id: "livetv", label: "Live TV", Icon: Tv },
              { id: "cinema", label: "Cinema", Icon: Sparkles },
              { id: "sports", label: "Sports", Icon: RadioIcon },
              { id: "multiview", label: "Multiview", Icon: LayoutGrid },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <Pressable
                key={id}
                onPress={() => setMode(id)}
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  paddingVertical: 8,
                  borderRadius: 9,
                  backgroundColor: active ? "#10b981" : "transparent",
                }}
              >
                <Icon size={13} color={active ? "#000" : "#9ca3af"} />
                <Text
                  numberOfLines={1}
                  style={{
                    color: active ? "#000" : "#e5e7eb",
                    fontSize: 11.5,
                    fontWeight: "800",
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* ==================== MODE 1: LIVE TV (478 CHANNELS + EPG + 2,289 BACKUPS) ==================== */}
      {mode === "livetv" && (
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 8 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#161922",
                borderRadius: 12,
                paddingHorizontal: 12,
                borderWidth: 1,
                borderColor: "#242938",
              }}
            >
              <Search size={15} color="#9ca3af" />
              <TextInput
                value={iptvQuery}
                onChangeText={setIptvQuery}
                placeholder="Search channels, Hindi, Gujarati, Sky Sports, shows..."
                placeholderTextColor="#6b7280"
                style={{
                  flex: 1,
                  color: "#fff",
                  fontSize: 13.5,
                  paddingVertical: 9,
                  paddingHorizontal: 8,
                }}
              />
              {iptvQuery ? (
                <Pressable onPress={() => setIptvQuery("")}>
                  <X size={15} color="#9ca3af" />
                </Pressable>
              ) : null}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 7 }}
            >
              {[
                { id: "ALL", label: `All (${channels.length})` },
                { id: "FAVORITES", label: `★ Favs (${iptvFavoriteIds.length})` },
                { id: "RECENT", label: `Recent (${iptvRecentIds.length})` },
                ...groups.map((g) => ({
                  id: g.name,
                  label: `${g.name} (${g.count})`,
                })),
              ].map((chip) => {
                const active = selectedGroup === chip.id;
                return (
                  <Pressable
                    key={chip.id}
                    onPress={() => setSelectedGroup(chip.id)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? "#10b981" : "#181c26",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#000" : "#d1d5db",
                        fontSize: 11.5,
                        fontWeight: "700",
                      }}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: bottomPad,
              gap: 9,
            }}
          >
            {iptvLoading && channels.length === 0 ? (
              <View style={{ paddingVertical: 40, alignItems: "center" }}>
                <ActivityIndicator size="large" color="#10b981" />
                <Text style={{ color: "#9ca3af", marginTop: 10, fontSize: 13 }}>
                  Loading 478 Live Channels + EPG + Auto-Backups...
                </Text>
              </View>
            ) : (
              filteredChannels.map((ch) => {
                const isFav = iptvFavoriteIds.includes(ch.id);
                return (
                  <Pressable
                    key={ch.id}
                    onPress={() => openChannelPlayer(ch)}
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 14,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: "#232836",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 11,
                    }}
                  >
                    {ch.logo ? (
                      <Image
                        source={{ uri: ch.logo }}
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 10,
                          backgroundColor: "#0e1015",
                        }}
                        resizeMode="contain"
                      />
                    ) : (
                      <View
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 10,
                          backgroundColor: "#1f2534",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Tv size={20} color="#10b981" />
                      </View>
                    )}

                    <View style={{ flex: 1, gap: 3 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 14,
                            fontWeight: "800",
                            flexShrink: 1,
                          }}
                        >
                          {ch.name}
                        </Text>
                        <View
                          style={{
                            backgroundColor: "#12352c",
                            paddingHorizontal: 5,
                            paddingVertical: 1.5,
                            borderRadius: 4,
                          }}
                        >
                          <Text
                            style={{
                              color: "#10b981",
                              fontSize: 9,
                              fontWeight: "800",
                            }}
                          >
                            {ch.quality}
                          </Text>
                        </View>
                        {ch.backupCount > 0 && (
                          <View
                            style={{
                              backgroundColor: "#1e293b",
                              paddingHorizontal: 5,
                              paddingVertical: 1.5,
                              borderRadius: 4,
                            }}
                          >
                            <Text
                              style={{
                                color: "#38bdf8",
                                fontSize: 9,
                                fontWeight: "800",
                              }}
                            >
                              +{ch.backupCount} BK
                            </Text>
                          </View>
                        )}
                      </View>

                      {iptvShowEpg && ch.now ? (
                        <View style={{ gap: 3 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: "#e5e7eb",
                              fontSize: 11.5,
                              fontWeight: "600",
                            }}
                          >
                            {ch.now.title}
                          </Text>
                          <View
                            style={{
                              height: 3.5,
                              borderRadius: 2,
                              backgroundColor: "#262d3d",
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                width: `${Math.round((ch.now.progress ?? 0) * 100)}%`,
                                height: "100%",
                                backgroundColor: "#10b981",
                              }}
                            />
                          </View>
                          {ch.next ? (
                            <Text
                              numberOfLines={1}
                              style={{ color: "#6b7280", fontSize: 10 }}
                            >
                              Next: {ch.next.title} (
                              {formatClockTime(ch.next.start)})
                            </Text>
                          ) : null}
                        </View>
                      ) : (
                        <Text
                          numberOfLines={1}
                          style={{ color: "#9ca3af", fontSize: 11 }}
                        >
                          {ch.group}
                        </Text>
                      )}
                    </View>

                    <View style={{ alignItems: "center", gap: 8 }}>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          toggleIptvFavorite(ch.id);
                        }}
                        hitSlop={8}
                      >
                        <Star
                          size={18}
                          color={isFav ? "#f59e0b" : "#6b7280"}
                          fill={isFav ? "#f59e0b" : "none"}
                        />
                      </Pressable>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void openEpgGuide(ch);
                        }}
                        hitSlop={8}
                      >
                        <CalendarDays size={16} color="#9ca3af" />
                      </Pressable>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {/* ==================== MODE 2: CINEMA (NUVIO / STREMIO MOVIES & SERIES) ==================== */}
      {mode === "cinema" && (
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  borderWidth: 1,
                  borderColor: "#242938",
                }}
              >
                <Search size={15} color="#9ca3af" />
                <TextInput
                  value={cinemaQuery}
                  onChangeText={setCinemaQuery}
                  onSubmitEditing={() => void runCinemaSearch()}
                  placeholder="Search Bollywood, Gujarati, Hollywood movies & series..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    color: "#fff",
                    fontSize: 13.5,
                    paddingVertical: 9,
                    paddingHorizontal: 8,
                  }}
                />
                {cinemaQuery ? (
                  <Pressable
                    onPress={() => {
                      setCinemaQuery("");
                      setCinemaSearchResults(null);
                    }}
                  >
                    <X size={15} color="#9ca3af" />
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                onPress={() => void runCinemaSearch()}
                disabled={cinemaSearching}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: "#10b981",
                }}
              >
                {cinemaSearching ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "800" }}
                  >
                    Go
                  </Text>
                )}
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingBottom: bottomPad,
              gap: 18,
            }}
          >
            {/* Search Results */}
            {cinemaSearchResults && (
              <View style={{ gap: 14 }}>
                {[
                  { title: "Movies Found", items: cinemaSearchResults.movies },
                  { title: "Series Found", items: cinemaSearchResults.series },
                ].map((grp) =>
                  grp.items.length > 0 ? (
                    <View key={grp.title} style={{ gap: 8 }}>
                      <Text
                        style={{
                          color: "#10b981",
                          fontSize: 14,
                          fontWeight: "800",
                          paddingHorizontal: 16,
                        }}
                      >
                        {grp.title} ({grp.items.length})
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{
                          paddingHorizontal: 16,
                          gap: 10,
                        }}
                      >
                        {grp.items.map((item) => (
                          <Pressable
                            key={`${item.type}-${item.id}`}
                            onPress={() => void openCinemaDetail(item)}
                            style={{ width: 118, gap: 5 }}
                          >
                            <Image
                              source={
                                item.poster ? { uri: item.poster } : undefined
                              }
                              style={{
                                width: 118,
                                height: 174,
                                borderRadius: 10,
                                backgroundColor: "#1b2130",
                              }}
                            />
                            <Text
                              numberOfLines={1}
                              style={{
                                color: "#fff",
                                fontSize: 12,
                                fontWeight: "700",
                              }}
                            >
                              {item.name}
                            </Text>
                            <Text style={{ color: "#9ca3af", fontSize: 10 }}>
                              {[
                                item.year,
                                item.imdbRating ? `★ ${item.imdbRating}` : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null,
                )}
              </View>
            )}

            {/* Continue Watching */}
            {continueWatchingList.length > 0 && !cinemaSearchResults && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: "#fff",
                    fontSize: 15,
                    fontWeight: "800",
                    paddingHorizontal: 16,
                  }}
                >
                  Continue Watching
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                >
                  {continueWatchingList.map((cw) => {
                    const pct =
                      cw.durationMs > 0
                        ? Math.min(
                            100,
                            Math.round((cw.positionMs / cw.durationMs) * 100),
                          )
                        : 10;
                    return (
                      <Pressable
                        key={cw.id}
                        onPress={() =>
                          void openCinemaDetail({
                            id: cw.id,
                            imdbId: cw.id,
                            type: cw.type,
                            name: cw.name,
                            poster: cw.poster,
                            background: cw.poster,
                            year: "",
                            imdbRating: "",
                            genres: [],
                            description: "",
                          })
                        }
                        style={{ width: 126, gap: 4 }}
                      >
                        <View style={{ position: "relative" }}>
                          <Image
                            source={cw.poster ? { uri: cw.poster } : undefined}
                            style={{
                              width: 126,
                              height: 180,
                              borderRadius: 10,
                              backgroundColor: "#1b2130",
                            }}
                          />
                          <View
                            style={{
                              position: "absolute",
                              left: 6,
                              right: 6,
                              bottom: 6,
                              height: 4,
                              borderRadius: 2,
                              backgroundColor: "rgba(0,0,0,0.65)",
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                width: `${pct}%`,
                                height: "100%",
                                backgroundColor: "#10b981",
                              }}
                            />
                          </View>
                        </View>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {cw.name}
                        </Text>
                        <Text style={{ color: "#10b981", fontSize: 10 }}>
                          {cw.season && cw.episode
                            ? `S${cw.season}E${cw.episode} · ${pct}%`
                            : `Resume ${pct}%`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Watchlist */}
            {watchlist.length > 0 && !cinemaSearchResults && (
              <View style={{ gap: 8 }}>
                <Text
                  style={{
                    color: "#fff",
                    fontSize: 15,
                    fontWeight: "800",
                    paddingHorizontal: 16,
                  }}
                >
                  My Watchlist ({watchlist.length})
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                >
                  {watchlist.map((wl) => (
                    <Pressable
                      key={wl.id}
                      onPress={() =>
                        void openCinemaDetail({
                          id: wl.id,
                          imdbId: wl.id,
                          type: wl.type,
                          name: wl.name,
                          poster: wl.poster,
                          background: wl.poster,
                          year: wl.year || "",
                          imdbRating: wl.imdbRating || "",
                          genres: [],
                          description: "",
                        })
                      }
                      style={{ width: 112, gap: 4 }}
                    >
                      <Image
                        source={wl.poster ? { uri: wl.poster } : undefined}
                        style={{
                          width: 112,
                          height: 164,
                          borderRadius: 10,
                          backgroundColor: "#1b2130",
                        }}
                      />
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 11.5,
                          fontWeight: "700",
                        }}
                      >
                        {wl.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Curated Indian & Global Catalog Carousels */}
            {cinemaLoading && cinemaRows.length === 0 ? (
              <View style={{ paddingVertical: 40, alignItems: "center" }}>
                <ActivityIndicator size="large" color="#10b981" />
                <Text style={{ color: "#9ca3af", marginTop: 10, fontSize: 13 }}>
                  Loading Bollywood, Gujarati & 4K Global Cinema...
                </Text>
              </View>
            ) : (
              cinemaRows.map((row) => (
                <View key={row.id} style={{ gap: 8 }}>
                  <Text
                    style={{
                      color: "#fff",
                      fontSize: 15,
                      fontWeight: "800",
                      paddingHorizontal: 16,
                    }}
                  >
                    {row.title}
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
                  >
                    {row.items.map((item) => (
                      <Pressable
                        key={`${row.id}-${item.id}`}
                        onPress={() => void openCinemaDetail(item)}
                        style={{ width: 118, gap: 4 }}
                      >
                        <Image
                          source={
                            item.poster ? { uri: item.poster } : undefined
                          }
                          style={{
                            width: 118,
                            height: 174,
                            borderRadius: 10,
                            backgroundColor: "#1b2130",
                          }}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {item.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{ color: "#9ca3af", fontSize: 10 }}
                        >
                          {[
                            item.year,
                            item.imdbRating ? `★ ${item.imdbRating}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      )}

      {/* ==================== MODE 3: LIVE SPORTS HUB ==================== */}
      {mode === "sports" && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: bottomPad,
            gap: 10,
          }}
        >
          <View
            style={{
              backgroundColor: "#142220",
              borderRadius: 14,
              padding: 14,
              borderWidth: 1,
              borderColor: "#10b981",
            }}
          >
            <Text style={{ color: "#10b981", fontSize: 13, fontWeight: "800" }}>
              LIVE SPORTS HUB ({sportsChannels.length} Channels)
            </Text>
            <Text style={{ color: "#d1d5db", fontSize: 11.5, marginTop: 2 }}>
              Sky Sports · TNT · Cricket · Willow · Star Sports · Sony Ten ·
              AceStream HD with instant failover backups
            </Text>
          </View>

          {sportsChannels.map((ch) => (
            <Pressable
              key={ch.id}
              onPress={() => openChannelPlayer(ch)}
              style={{
                backgroundColor: "#161922",
                borderRadius: 14,
                padding: 13,
                borderWidth: 1,
                borderColor: "#232836",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              {ch.logo ? (
                <Image
                  source={{ uri: ch.logo }}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 8,
                    backgroundColor: "#0e1015",
                  }}
                  resizeMode="contain"
                />
              ) : (
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 8,
                    backgroundColor: "#1f2534",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <RadioIcon size={20} color="#10b981" />
                </View>
              )}
              <View style={{ flex: 1, gap: 3 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 14, fontWeight: "800" }}
                >
                  {ch.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: ch.now ? "#10b981" : "#9ca3af",
                    fontSize: 12,
                    fontWeight: "600",
                  }}
                >
                  {ch.now?.title ?? ch.group}
                </Text>
                {ch.backupCount > 0 && (
                  <Text style={{ color: "#38bdf8", fontSize: 10.5 }}>
                    {ch.backupCount} verified auto-backups ready
                  </Text>
                )}
              </View>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  setMultiSlot2(ch);
                  setMode("multiview");
                }}
                style={{
                  paddingHorizontal: 9,
                  paddingVertical: 6,
                  borderRadius: 8,
                  backgroundColor: "#1f2534",
                }}
              >
                <Text
                  style={{ color: "#e5e7eb", fontSize: 10, fontWeight: "700" }}
                >
                  +Multi
                </Text>
              </Pressable>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {/* ==================== MODE 4: NUVIO DUAL-SCREEN MULTIVIEW ==================== */}
      {mode === "multiview" && (
        <View
          style={{
            flex: 1,
            paddingHorizontal: 12,
            paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 72,
            flexDirection: isWide ? "row" : "column",
            gap: 10,
          }}
        >
          {(
            [
              { slot: 1 as const, ch: multiSlot1, sIdx: multiStreamIdx1 },
              { slot: 2 as const, ch: multiSlot2, sIdx: multiStreamIdx2 },
            ] as const
          ).map(({ slot, ch, sIdx }) => {
            const audioOn = multiAudioSlot === slot;
            const streamUrl = ch?.streams[sIdx]?.url ?? ch?.streams[0]?.url;
            return (
              <View
                key={slot}
                style={{
                  flex: 1,
                  backgroundColor: "#000",
                  borderRadius: 14,
                  overflow: "hidden",
                  borderWidth: 2,
                  borderColor: audioOn ? "#10b981" : "#262d3d",
                }}
              >
                {streamUrl ? (
                  <BhavinPlayerView
                    style={{ flex: 1, width: "100%", height: "100%" }}
                    url={streamUrl}
                    isLive
                    muted={!audioOn}
                    aspectMode="stretch"
                    pinchZoomEnabled={false}
                    cutoutFullscreen={false}
                    onPlayerEvent={(ev) => {
                      try {
                        const m = JSON.parse(ev.nativeEvent.data) as {
                          type?: string;
                        };
                        if (m.type === "error") handleMultiviewError(slot);
                      } catch {
                        // ignore
                      }
                    }}
                  />
                ) : (
                  <View
                    style={{
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ color: "#9ca3af", fontSize: 13 }}>
                      Tap Pick Channel for Screen {slot}
                    </Text>
                  </View>
                )}

                {/* Multiview Pane Controls */}
                <View
                  style={{
                    position: "absolute",
                    left: 8,
                    right: 8,
                    bottom: 8,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "rgba(0,0,0,0.72)",
                    borderRadius: 10,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    gap: 8,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#fff",
                      fontSize: 12,
                      fontWeight: "800",
                      flex: 1,
                    }}
                  >
                    {slot}. {ch?.name ?? "Empty"}
                  </Text>
                  <Pressable
                    onPress={() => setMultiAudioSlot(slot)}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: audioOn ? "#10b981" : "#374151",
                    }}
                  >
                    {audioOn ? (
                      <Volume2 size={12} color="#000" />
                    ) : (
                      <VolumeX size={12} color="#fff" />
                    )}
                    <Text
                      style={{
                        color: audioOn ? "#000" : "#fff",
                        fontSize: 10,
                        fontWeight: "800",
                      }}
                    >
                      {audioOn ? "Audio" : "Muted"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setMultiPickerQuery("");
                      setMultiPickerSlot(slot);
                    }}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: "#1f2937",
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 10,
                        fontWeight: "700",
                      }}
                    >
                      Pick
                    </Text>
                  </Pressable>
                  {ch && (
                    <Pressable
                      onPress={() => openChannelPlayer(ch)}
                      style={{
                        padding: 5,
                        borderRadius: 999,
                        backgroundColor: "#1f2937",
                      }}
                    >
                      <Maximize2 size={12} color="#fff" />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* ==================== EPG TIMELINE MODAL ==================== */}
      <Modal
        visible={epgModalChannel != null}
        animationType="slide"
        transparent
        onRequestClose={() => setEpgModalChannel(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.75)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              maxHeight: "78%",
              backgroundColor: "#12151d",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}
                >
                  {epgModalChannel?.name} · TV Guide
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                  {epgModalChannel?.group} ·{" "}
                  {(epgModalChannel?.backupCount ?? 0) + 1} verified streams
                </Text>
              </View>
              <Pressable onPress={() => setEpgModalChannel(null)}>
                <X size={20} color="#fff" />
              </Pressable>
            </View>
            {epgLoading ? (
              <ActivityIndicator size="large" color="#10b981" />
            ) : epgTimeline.length === 0 ? (
              <Text style={{ color: "#9ca3af", paddingVertical: 20 }}>
                No EPG guide entries available for this channel right now.
              </Text>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 24 }}>
                {epgTimeline.map((p, idx) => (
                  <View
                    key={`${p.start}-${idx}`}
                    style={{
                      padding: 12,
                      borderRadius: 12,
                      backgroundColor: p.isLive ? "#12352c" : "#181d28",
                      borderWidth: 1,
                      borderColor: p.isLive ? "#10b981" : "#242a3a",
                      gap: 3,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                      }}
                    >
                      <Text
                        style={{
                          color: p.isLive ? "#10b981" : "#9ca3af",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        {p.isLive ? "● ON NOW · " : ""}
                        {formatClockTime(p.start)} – {formatClockTime(p.stop)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 14,
                        fontWeight: "700",
                      }}
                    >
                      {p.title}
                    </Text>
                    {p.desc ? (
                      <Text
                        numberOfLines={2}
                        style={{ color: "#9ca3af", fontSize: 11.5 }}
                      >
                        {p.desc}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* ==================== MULTIVIEW CHANNEL PICKER MODAL ==================== */}
      <Modal
        visible={multiPickerSlot != null}
        animationType="slide"
        transparent
        onRequestClose={() => setMultiPickerSlot(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.8)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              height: "75%",
              backgroundColor: "#12151d",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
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
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}>
                Pick Channel for Screen {multiPickerSlot}
              </Text>
              <Pressable onPress={() => setMultiPickerSlot(null)}>
                <X size={20} color="#fff" />
              </Pressable>
            </View>
            <TextInput
              value={multiPickerQuery}
              onChangeText={setMultiPickerQuery}
              placeholder="Filter channels..."
              placeholderTextColor="#6b7280"
              style={{
                backgroundColor: "#181d28",
                color: "#fff",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 9,
                fontSize: 13,
              }}
            />
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {channels
                .filter((c) =>
                  `${c.name} ${c.group}`
                    .toLowerCase()
                    .includes(multiPickerQuery.trim().toLowerCase()),
                )
                .slice(0, 80)
                .map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      if (multiPickerSlot === 1) {
                        setMultiSlot1(c);
                        setMultiStreamIdx1(0);
                      }
                      if (multiPickerSlot === 2) {
                        setMultiSlot2(c);
                        setMultiStreamIdx2(0);
                      }
                      setMultiPickerSlot(null);
                    }}
                    style={{
                      padding: 11,
                      borderRadius: 10,
                      backgroundColor: "#181d28",
                      flexDirection: "row",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text
                      style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                    >
                      {c.name}
                    </Text>
                    <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                      {c.group}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ==================== CINEMA DETAIL & 4K STREAM PICKER MODAL ==================== */}
      <Modal
        visible={detailCard != null}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setDetailCard(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0e1015",
            paddingTop: insets.top,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 16,
              paddingVertical: 10,
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                color: "#fff",
                fontSize: 17,
                fontWeight: "800",
                flex: 1,
              }}
            >
              {detailMeta?.name || detailCard?.name}
            </Text>
            <Pressable
              onPress={() => setDetailCard(null)}
              style={{
                padding: 8,
                borderRadius: 999,
                backgroundColor: "#1e2433",
              }}
            >
              <X size={18} color="#fff" />
            </Pressable>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              padding: 16,
              paddingBottom: insets.bottom + 40,
              gap: 16,
            }}
          >
            {/* Hero Poster + Meta */}
            <View style={{ flexDirection: "row", gap: 14 }}>
              <Image
                source={
                  detailMeta?.poster || detailCard?.poster
                    ? { uri: detailMeta?.poster || detailCard?.poster }
                    : undefined
                }
                style={{
                  width: 116,
                  height: 172,
                  borderRadius: 12,
                  backgroundColor: "#1b2130",
                }}
              />
              <View style={{ flex: 1, gap: 6 }}>
                <Text
                  style={{ color: "#fff", fontSize: 18, fontWeight: "800" }}
                >
                  {detailMeta?.name || detailCard?.name}
                </Text>
                <Text style={{ color: "#10b981", fontSize: 12, fontWeight: "700" }}>
                  {[
                    detailMeta?.year || detailCard?.year,
                    detailMeta?.imdbRating || detailCard?.imdbRating
                      ? `★ ${detailMeta?.imdbRating || detailCard?.imdbRating}`
                      : null,
                    detailMeta?.runtime,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {(detailMeta?.genres?.length || 0) > 0 && (
                  <Text style={{ color: "#9ca3af", fontSize: 11.5 }}>
                    {detailMeta?.genres.slice(0, 4).join(" · ")}
                  </Text>
                )}

                <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                  <Pressable
                    onPress={() => launchCinemaStream(resolvedStreams, 0)}
                    disabled={streamsLoading || resolvedStreams.length === 0}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 9,
                      borderRadius: 999,
                      backgroundColor: "#10b981",
                      opacity:
                        streamsLoading || resolvedStreams.length === 0
                          ? 0.5
                          : 1,
                    }}
                  >
                    <Play size={14} color="#000" fill="#000" />
                    <Text
                      style={{
                        color: "#000",
                        fontSize: 12.5,
                        fontWeight: "800",
                      }}
                    >
                      Play Max Quality
                    </Text>
                  </Pressable>
                  {detailCard && (
                    <Pressable
                      onPress={() =>
                        toggleWatchlist({
                          id: detailCard.id,
                          type: detailCard.type,
                          name: detailMeta?.name || detailCard.name,
                          poster: detailMeta?.poster || detailCard.poster,
                          year: detailMeta?.year || detailCard.year,
                          imdbRating:
                            detailMeta?.imdbRating || detailCard.imdbRating,
                        })
                      }
                      style={{
                        padding: 9,
                        borderRadius: 999,
                        backgroundColor: watchlist.some(
                          (w) => w.id === detailCard.id,
                        )
                          ? "#12352c"
                          : "#1e2433",
                        borderWidth: 1,
                        borderColor: watchlist.some(
                          (w) => w.id === detailCard.id,
                        )
                          ? "#10b981"
                          : "#2d3548",
                      }}
                    >
                      <Bookmark
                        size={16}
                        color={
                          watchlist.some((w) => w.id === detailCard.id)
                            ? "#10b981"
                            : "#fff"
                        }
                      />
                    </Pressable>
                  )}
                </View>
              </View>
            </View>

            {detailLoading && <ActivityIndicator size="small" color="#10b981" />}

            {(detailMeta?.description || detailCard?.description) ? (
              <Text style={{ color: "#d1d5db", fontSize: 13, lineHeight: 19 }}>
                {detailMeta?.description || detailCard?.description}
              </Text>
            ) : null}

            {/* Series Seasons & Episodes */}
            {detailCard?.type === "series" && seasonsList.length > 0 && (
              <View style={{ gap: 10 }}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {seasonsList.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => setSelectedSeason(s)}
                      style={{
                        paddingHorizontal: 13,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor:
                          selectedSeason === s ? "#10b981" : "#181d28",
                      }}
                    >
                      <Text
                        style={{
                          color: selectedSeason === s ? "#000" : "#e5e7eb",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        Season {s}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {seasonEpisodes.map((ep) => {
                    const active = selectedEpisode?.id === ep.id;
                    return (
                      <Pressable
                        key={ep.id}
                        onPress={() => {
                          setSelectedEpisode(ep);
                          void loadStreamsForTarget("series", ep.id);
                        }}
                        style={{
                          width: 170,
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: active ? "#12352c" : "#161922",
                          borderWidth: 1,
                          borderColor: active ? "#10b981" : "#242938",
                          gap: 4,
                        }}
                      >
                        <Text
                          style={{
                            color: "#10b981",
                            fontSize: 11,
                            fontWeight: "800",
                          }}
                        >
                          E{ep.episode} · {ep.released}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={{
                            color: "#fff",
                            fontSize: 12.5,
                            fontWeight: "700",
                          }}
                        >
                          {ep.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Resolved Real-Debrid / AIOStreams Stream Cards */}
            <View style={{ gap: 8 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text
                  style={{
                    color: "#9ca3af",
                    fontSize: 12,
                    fontWeight: "800",
                    textTransform: "uppercase",
                  }}
                >
                  Available Streams ({resolvedStreams.length})
                </Text>
                {streamsLoading && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <ActivityIndicator size="small" color="#10b981" />
                    <Text style={{ color: "#10b981", fontSize: 11 }}>
                      Resolving RD / 4K / Hindi...
                    </Text>
                  </View>
                )}
              </View>

              {!streamsLoading && resolvedStreams.length === 0 ? (
                <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
                  No direct HTTP streams returned for this title yet.
                </Text>
              ) : (
                resolvedStreams.map((st, idx) => (
                  <Pressable
                    key={`${st.url}-${idx}`}
                    onPress={() => launchCinemaStream(resolvedStreams, idx)}
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 12,
                      borderWidth: 1,
                      borderColor: idx === 0 ? "#10b981" : "#242938",
                      gap: 6,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 5,
                      }}
                    >
                      <View
                        style={{
                          backgroundColor:
                            st.resolution === "4K" ? "#7c3aed" : "#1d4ed8",
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 5,
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            fontSize: 10,
                            fontWeight: "900",
                          }}
                        >
                          {st.resolution}
                        </Text>
                      </View>
                      {st.cached && (
                        <View
                          style={{
                            backgroundColor: "#12352c",
                            paddingHorizontal: 6,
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
                            ⚡ INSTANT RD
                          </Text>
                        </View>
                      )}
                      {st.hdr.map((h) => (
                        <View
                          key={h}
                          style={{
                            backgroundColor: "#422006",
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              color: "#fbbf24",
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            {h}
                          </Text>
                        </View>
                      ))}
                      {st.audio.map((a) => (
                        <View
                          key={a}
                          style={{
                            backgroundColor: "#1e293b",
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              color: "#38bdf8",
                              fontSize: 10,
                              fontWeight: "800",
                            }}
                          >
                            {a}
                          </Text>
                        </View>
                      ))}
                      {st.size ? (
                        <Text
                          style={{
                            color: "#9ca3af",
                            fontSize: 10.5,
                            fontWeight: "700",
                          }}
                        >
                          {st.size}
                        </Text>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={2}
                      style={{ color: "#e5e7eb", fontSize: 11.5 }}
                    >
                      {st.description || st.name}
                    </Text>
                  </Pressable>
                ))
              )}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ==================== UNIFIED NATIVE MEDIA3 PLAYER MODAL ==================== */}
      <BhavinNativePlayerModal
        visible={playerState.visible}
        title={playerState.title}
        subtitle={playerState.subtitle}
        isLive={playerState.isLive}
        sources={playerState.sources}
        initialSourceIdx={playerState.initialSourceIdx}
        startPositionMs={playerState.startPositionMs}
        externalSubtitles={playerState.externalSubtitles}
        onChannelStep={playerState.isLive ? handleChannelStep : undefined}
        onProgressSave={
          playerState.cinemaResumeKey
            ? (posMs, durMs) => {
                const key = playerState.cinemaResumeKey;
                if (!key) return;
                saveContinueWatching({
                  ...key,
                  positionMs: posMs,
                  durationMs: durMs,
                  updatedAt: Date.now(),
                });
              }
            : undefined
        }
        onClose={() => setPlayerState((p) => ({ ...p, visible: false }))}
      />
    </View>
  );
}
