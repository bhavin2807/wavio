import Clock from "lucide-react-native/icons/clock";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import Moon from "lucide-react-native/icons/moon";
import Play from "lucide-react-native/icons/play";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Sparkles from "lucide-react-native/icons/sparkles";
import Star from "lucide-react-native/icons/star";
import Tv from "lucide-react-native/icons/tv";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import type { BhavinLiveMatchOverlay } from "@/components/bhavin/BhavinSportsAndCalendarViews";
import type {
  BhavinCinemaCard,
  BhavinCinemaRow,
  BhavinIptvChannel,
} from "@/services/bhavinMediaHub";
import { pickRandomFromRows } from "@/services/bhavinPickRandom";
import {
  favouriteNowNext,
  matchChannelsByNameTokens,
  pickPinnedChannels,
  sortTonightSports,
  upcomingReminders,
} from "@/services/bhavinTonight";
import {
  type BhavinSportsEvent,
  fetchBhavinSportsHub,
} from "@/services/bhavinV5Hub";
import useBhavinSettings, {
  type BhavinContinueWatchItem,
  type BhavinIptvReminder,
} from "@/stores/bhavinSettings";

// Same accent rule as watch.tsx: violet on iOS, emerald on Android.
const ACCENT = Platform.OS === "ios" ? "#8b7bff" : "#10b981";
const ACCENT_SOFT = Platform.OS === "ios" ? "#262052" : "#12352c";
const ACCENT_TEXT = Platform.OS === "ios" ? "#c4b5fd" : "#6ee7b7";

export type BhavinTonightTargetMode =
  | "livetv"
  | "epg"
  | "sports"
  | "cinema"
  | "multiview";

interface BhavinTonightViewProps {
  visibleChannels: BhavinIptvChannel[];
  bottomPad: number;
  favouriteIds: string[];
  recentIds: string[];
  reminders: BhavinIptvReminder[];
  continueWatching: BhavinContinueWatchItem[];
  cinemaRows: BhavinCinemaRow[];
  watchlistCount: number;
  onPlayChannel: (
    ch: BhavinIptvChannel,
    matchOverlay?: BhavinLiveMatchOverlay,
  ) => void;
  onAddToMultiview: (ch: BhavinIptvChannel) => void;
  onRecordChannel: (
    ch: BhavinIptvChannel,
    title: string,
    startSec: number,
    stopSec: number,
  ) => void;
  onOpenCinema: (card: BhavinCinemaCard) => void;
  onOpenMode: (mode: BhavinTonightTargetMode) => void;
  onDismissReminder: (id: string) => void;
}

function formatTime(unixSec: number): string {
  if (!unixSec) return "";
  return new Date(unixSec * 1000).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SectionTitle({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 8,
      }}
    >
      <Text
        style={{
          color: "#fff",
          fontSize: 15,
          fontWeight: "900",
          flex: 1,
        }}
      >
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ color: ACCENT, fontSize: 11, fontWeight: "900" }}>
            {actionLabel} →
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function BhavinTonightView({
  visibleChannels,
  bottomPad,
  favouriteIds,
  recentIds,
  reminders,
  continueWatching,
  cinemaRows,
  watchlistCount,
  onPlayChannel,
  onAddToMultiview,
  onRecordChannel,
  onOpenCinema,
  onOpenMode,
  onDismissReminder,
}: BhavinTonightViewProps) {
  const clearIptvReminders = useBhavinSettings((s) => s.clearIptvReminders);
  const hideScores = useBhavinSettings((s) => s.sportsHideScores);
  const setHideScores = useBhavinSettings((s) => s.setSportsHideScores);
  const setCalendarHideSpoilers = useBhavinSettings(
    (s) => s.setCalendarHideSpoilers,
  );
  const followedTeams = useBhavinSettings((s) => s.followedSportsTeams);

  const [sports, setSports] = useState<BhavinSportsEvent[]>([]);
  const [sportsLoading, setSportsLoading] = useState(false);
  const [sportsLoaded, setSportsLoaded] = useState(false);
  const [selectedFixture, setSelectedFixture] = useState<string | null>(null);
  const channelsRef = useRef(visibleChannels);
  channelsRef.current = visibleChannels;
  const channelsReady = visibleChannels.length > 0;

  const loadSports = useCallback(async () => {
    setSportsLoading(true);
    try {
      const list = await fetchBhavinSportsHub("all", 0, channelsRef.current);
      setSports(list);
      setSportsLoaded(true);
    } finally {
      setSportsLoading(false);
    }
  }, []);

  // Fetch today's fixtures once channels are in (so matches can resolve),
  // not on every channel-list identity change.
  useEffect(() => {
    if (channelsReady && !sportsLoaded) void loadSports();
  }, [channelsReady, sportsLoaded, loadSports]);

  const nowSec = Math.floor(Date.now() / 1000);
  const { pinned, usedRecents } = useMemo(
    () => pickPinnedChannels(visibleChannels, favouriteIds, recentIds),
    [visibleChannels, favouriteIds, recentIds],
  );
  const nowNext = useMemo(
    () => favouriteNowNext(visibleChannels, favouriteIds),
    [visibleChannels, favouriteIds],
  );
  const tonightReminders = useMemo(
    () => upcomingReminders(reminders, nowSec),
    [reminders, nowSec],
  );
  const tonightSports = useMemo(
    () => sortTonightSports(sports, followedTeams),
    [sports, followedTeams],
  );
  const channelById = useMemo(
    () => new Map(visibleChannels.map((c) => [c.id, c])),
    [visibleChannels],
  );
  const newCinema = useMemo(() => {
    const cwIds = new Set(continueWatching.map((c) => c.id));
    const seen = new Set<string>();
    const out: BhavinCinemaCard[] = [];
    for (const row of cinemaRows.slice(0, 2)) {
      for (const item of row.items) {
        if (cwIds.has(item.id) || seen.has(item.id)) continue;
        seen.add(item.id);
        out.push(item);
        if (out.length >= 12) return out;
      }
    }
    return out;
  }, [cinemaRows, continueWatching]);

  const matchForFixture = useCallback(
    (ev: BhavinSportsEvent): BhavinIptvChannel | null => {
      const preMatched = ev.channels[0]
        ? channelById.get(ev.channels[0].id)
        : undefined;
      if (preMatched) return preMatched;
      return (
        matchChannelsByNameTokens(visibleChannels, [
          ev.homeTeam,
          ev.awayTeam,
          ...ev.broadcasts,
          ev.leagueName,
        ])[0] ?? null
      );
    },
    [channelById, visibleChannels],
  );

  const overlayFor = (ev: BhavinSportsEvent): BhavinLiveMatchOverlay => ({
    league: ev.leagueName,
    homeTeam: ev.homeTeam,
    awayTeam: ev.awayTeam,
    homeScore: hideScores ? "—" : ev.homeScore,
    awayScore: hideScores ? "—" : ev.awayScore,
    statusText: hideScores
      ? ev.status === "in"
        ? "LIVE"
        : ev.status === "post"
          ? "FINISHED"
          : "UPCOMING"
      : ev.statusText,
  });

  const stats: { label: string; value: number }[] = [
    { label: "Favourites", value: favouriteIds.length },
    { label: "Recent", value: recentIds.length },
    { label: "Reminders", value: tonightReminders.length },
    { label: "Continue", value: continueWatching.length },
    { label: "Watchlist", value: watchlistCount },
  ];

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingBottom: bottomPad,
        gap: 18,
      }}
    >
      {/* Header + spoiler-safe toggle */}
      <View
        style={{
          backgroundColor: ACCENT_SOFT,
          borderRadius: 14,
          padding: 13,
          borderWidth: 1,
          borderColor: ACCENT,
          gap: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              flex: 1,
            }}
          >
            <Moon size={18} color={ACCENT} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
                Tonight
              </Text>
              <Text style={{ color: ACCENT_TEXT, fontSize: 11 }}>
                {new Date().toLocaleDateString([], {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}{" "}
                · your channels, matches & cinema in one place
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => {
              const next = !hideScores;
              setHideScores(next);
              setCalendarHideSpoilers(next);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: hideScores ? "#7c3aed" : "#1b2130",
            }}
          >
            {hideScores ? (
              <EyeOff size={11} color="#fff" />
            ) : (
              <Eye size={11} color="#d1d5db" />
            )}
            <Text style={{ color: "#fff", fontSize: 10.5, fontWeight: "800" }}>
              {hideScores ? "Scores hidden" : "Hide scores"}
            </Text>
          </Pressable>
        </View>

        {/* Stats-lite */}
        <View style={{ flexDirection: "row", gap: 6 }}>
          {stats.map((stat) => (
            <View
              key={stat.label}
              style={{
                flex: 1,
                backgroundColor: "rgba(0,0,0,0.28)",
                borderRadius: 10,
                paddingVertical: 7,
                alignItems: "center",
                gap: 1,
              }}
            >
              <Text style={{ color: "#fff", fontSize: 15, fontWeight: "900" }}>
                {stat.value}
              </Text>
              <Text
                style={{ color: ACCENT_TEXT, fontSize: 9, fontWeight: "800" }}
              >
                {stat.label.toUpperCase()}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <Pressable
        onPress={() => {
          const card = pickRandomFromRows(cinemaRows);
          if (card) onOpenCinema(card);
        }}
        style={{
          backgroundColor: "#1d1a10",
          borderRadius: 12,
          paddingVertical: 10,
          alignItems: "center",
          borderWidth: 1,
          borderColor: "#f59e0b",
        }}
      >
        <Text style={{ color: "#fde68a", fontSize: 12.5, fontWeight: "800" }}>
          Pick for me · random movie or series
        </Text>
      </Pressable>

      {/* Pinned favourites first (user-owned home) */}
      <View style={{ gap: 8 }}>
        <SectionTitle
          title={usedRecents ? "📌 Recently watched" : "📌 Your favourites"}
          actionLabel="Live TV"
          onAction={() => onOpenMode("livetv")}
        />
        {pinned.length === 0 ? (
          <Pressable
            onPress={() => onOpenMode("livetv")}
            style={{
              backgroundColor: "#161922",
              borderRadius: 12,
              padding: 13,
              borderWidth: 1,
              borderColor: "#232836",
            }}
          >
            <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
              Star channels in Live TV and they will be pinned here, first thing
              every night. Tap to browse channels →
            </Text>
          </Pressable>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {pinned.map((ch) => (
              <Pressable
                key={`pin-${ch.id}`}
                onPress={() => onPlayChannel(ch)}
                style={{
                  width: 138,
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 10,
                  borderWidth: 1,
                  borderColor: ACCENT,
                  gap: 5,
                }}
              >
                {ch.logo ? (
                  <Image
                    source={{ uri: ch.logo }}
                    style={{ width: 42, height: 42, borderRadius: 8 }}
                    resizeMode="contain"
                  />
                ) : (
                  <Tv size={26} color={ACCENT} />
                )}
                <Text
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 12.5, fontWeight: "800" }}
                >
                  {ch.name}
                </Text>
                <Text
                  numberOfLines={2}
                  style={{ color: ACCENT_TEXT, fontSize: 10.5 }}
                >
                  {ch.now?.title ? `Now: ${ch.now.title}` : ch.group}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Reminders */}
      {tonightReminders.length > 0 && (
        <View style={{ gap: 8 }}>
          <SectionTitle
            title="⏰ Your reminders"
            actionLabel="Clear all"
            onAction={clearIptvReminders}
          />
          {tonightReminders.slice(0, 6).map((r) => (
            <Pressable
              key={r.id}
              onPress={() => {
                const ch = channelById.get(r.channelId);
                if (ch) onPlayChannel(ch);
                else onOpenMode("livetv");
              }}
              style={{
                backgroundColor: "#1d1a10",
                borderRadius: 12,
                padding: 12,
                borderWidth: 1,
                borderColor: "#f59e0b",
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}
            >
              <Clock size={16} color="#f59e0b" />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: "#fde68a",
                    fontSize: 10.5,
                    fontWeight: "800",
                  }}
                >
                  {formatTime(r.startSec)} · {r.channelName}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                >
                  {r.title}
                </Text>
              </View>
              <Pressable
                onPress={() => onDismissReminder(r.id)}
                hitSlop={8}
                style={{ padding: 4 }}
              >
                <X size={15} color="#fca5a5" />
              </Pressable>
              <Play size={15} color="#f59e0b" fill="#f59e0b" />
            </Pressable>
          ))}
        </View>
      )}

      {/* Favourite channels now/next */}
      <View style={{ gap: 8 }}>
        <SectionTitle
          title="📺 On your channels"
          actionLabel="TV Guide"
          onAction={() => onOpenMode("epg")}
        />
        {nowNext.length === 0 ? (
          <Text style={{ color: "#6b7280", fontSize: 12.5 }}>
            {channelsReady
              ? "No guide info for your channels yet — open the TV Guide to browse."
              : "Loading channels & guide…"}
          </Text>
        ) : (
          nowNext.map((ch) => (
            <Pressable
              key={`nn-${ch.id}`}
              onPress={() => onPlayChannel(ch)}
              style={{
                backgroundColor: "#161922",
                borderRadius: 12,
                padding: 12,
                borderWidth: 1,
                borderColor: "#232836",
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}
            >
              {ch.logo ? (
                <Image
                  source={{ uri: ch.logo }}
                  style={{ width: 36, height: 36, borderRadius: 7 }}
                  resizeMode="contain"
                />
              ) : (
                <Tv size={20} color={ACCENT} />
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                >
                  {ch.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: ACCENT_TEXT, fontSize: 11 }}
                >
                  {ch.now?.title ? `Now: ${ch.now.title}` : "Tap to watch live"}
                </Text>
                {ch.next?.title ? (
                  <Text
                    numberOfLines={1}
                    style={{ color: "#9ca3af", fontSize: 11 }}
                  >
                    Next {formatTime(ch.next.start)}: {ch.next.title}
                  </Text>
                ) : null}
              </View>
              <Play size={15} color={ACCENT} fill={ACCENT} />
            </Pressable>
          ))
        )}
      </View>

      {/* Sports today */}
      <View style={{ gap: 8 }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
          }}
        >
          <SectionTitle
            title="🏟️ Sports today"
            actionLabel="All sports"
            onAction={() => onOpenMode("sports")}
          />
          <Pressable onPress={() => void loadSports()} hitSlop={8}>
            {sportsLoading ? (
              <ActivityIndicator size="small" color={ACCENT} />
            ) : (
              <RefreshCw size={14} color={ACCENT} />
            )}
          </Pressable>
        </View>
        {sportsLoading && tonightSports.length === 0 ? (
          <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
            Fetching today's fixtures & matching your channels…
          </Text>
        ) : tonightSports.length === 0 ? (
          <Text style={{ color: "#6b7280", fontSize: 12.5 }}>
            No fixtures found for today. Open Sports for other days and leagues.
          </Text>
        ) : (
          tonightSports.map((ev) => {
            const key = `${ev.leagueId}-${ev.id}`;
            const selected = selectedFixture === key;
            const matched = selected ? matchForFixture(ev) : null;
            const isLive = ev.status === "in";
            const startSec = ev.startTime
              ? Math.floor(new Date(ev.startTime).getTime() / 1000)
              : nowSec;
            return (
              <View
                key={key}
                style={{
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: isLive ? "#ef4444" : "#232836",
                  gap: 8,
                }}
              >
                <Pressable
                  onPress={() => setSelectedFixture(selected ? null : key)}
                  style={{ gap: 3 }}
                >
                  <Text
                    style={{
                      color: isLive ? "#fca5a5" : ACCENT_TEXT,
                      fontSize: 10.5,
                      fontWeight: "900",
                    }}
                  >
                    {isLive
                      ? "● LIVE"
                      : ev.status === "post"
                        ? "FINISHED"
                        : formatTime(startSec)}{" "}
                    · {ev.leagueName}
                    {!hideScores && ev.statusText && !isLive
                      ? ` · ${ev.statusText}`
                      : ""}
                  </Text>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#fff",
                        fontSize: 13.5,
                        fontWeight: "800",
                        flex: 1,
                      }}
                    >
                      {ev.awayTeam
                        ? `${ev.homeTeam} vs ${ev.awayTeam}`
                        : ev.homeTeam || ev.name}
                    </Text>
                    {(isLive || ev.status === "post") && (
                      <Text
                        style={{
                          color: ACCENT,
                          fontSize: 13,
                          fontWeight: "900",
                        }}
                      >
                        {hideScores
                          ? "•• – ••"
                          : `${ev.homeScore || "—"} – ${ev.awayScore || "—"}`}
                      </Text>
                    )}
                  </View>
                  <Text style={{ color: "#6b7280", fontSize: 10.5 }}>
                    {selected
                      ? matched
                        ? `Matched channel: ${matched.name}`
                        : "No matching channel found in your list yet"
                      : "Tap for Watch / Multiview / Record"}
                  </Text>
                </Pressable>
                {selected && (
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {(
                      [
                        {
                          label: "▶ Watch",
                          disabled: !matched,
                          onPress: () =>
                            matched && onPlayChannel(matched, overlayFor(ev)),
                        },
                        {
                          label: "▦ Multiview",
                          disabled: !matched,
                          onPress: () => matched && onAddToMultiview(matched),
                        },
                        {
                          label: "⏺ Record",
                          disabled: !matched,
                          onPress: () =>
                            matched &&
                            onRecordChannel(
                              matched,
                              ev.name || `${ev.homeTeam} vs ${ev.awayTeam}`,
                              Math.max(nowSec, startSec),
                              Math.max(nowSec, startSec) + 3 * 3600,
                            ),
                        },
                      ] as const
                    ).map((btn) => (
                      <Pressable
                        key={btn.label}
                        disabled={btn.disabled}
                        onPress={btn.onPress}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 9,
                          alignItems: "center",
                          backgroundColor: btn.disabled ? "#1f2636" : ACCENT,
                          opacity: btn.disabled ? 0.55 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: btn.disabled ? "#9ca3af" : "#000",
                            fontSize: 11.5,
                            fontWeight: "900",
                          }}
                        >
                          {btn.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            );
          })
        )}
      </View>

      {/* Cinema continue + new */}
      {continueWatching.length > 0 && (
        <View style={{ gap: 8 }}>
          <SectionTitle
            title="🎬 Continue watching"
            actionLabel="Cinema"
            onAction={() => onOpenMode("cinema")}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {continueWatching.slice(0, 12).map((cw) => {
              const pct =
                cw.durationMs > 0
                  ? Math.min(
                      100,
                      Math.round((cw.positionMs / cw.durationMs) * 100),
                    )
                  : 10;
              return (
                <Pressable
                  key={`cw-${cw.id}`}
                  onPress={() =>
                    onOpenCinema({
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
                  style={{ width: 118, gap: 4 }}
                >
                  <View>
                    <Image
                      source={cw.poster ? { uri: cw.poster } : undefined}
                      style={{
                        width: 118,
                        height: 168,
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
                          backgroundColor: ACCENT,
                        }}
                      />
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 12, fontWeight: "700" }}
                  >
                    {cw.name}
                  </Text>
                  <Text style={{ color: ACCENT_TEXT, fontSize: 10 }}>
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

      <View style={{ gap: 8 }}>
        <SectionTitle
          title="✨ New in Cinema"
          actionLabel="Cinema"
          onAction={() => onOpenMode("cinema")}
        />
        {newCinema.length === 0 ? (
          <Pressable
            onPress={() => onOpenMode("cinema")}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: "#161922",
              borderRadius: 12,
              padding: 13,
              borderWidth: 1,
              borderColor: "#232836",
            }}
          >
            <Sparkles size={16} color={ACCENT} />
            <Text style={{ color: "#9ca3af", fontSize: 12.5, flex: 1 }}>
              Cinema picks are still loading — tap to open Cinema.
            </Text>
          </Pressable>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
          >
            {newCinema.map((item) => (
              <Pressable
                key={`new-${item.id}`}
                onPress={() => onOpenCinema(item)}
                style={{ width: 104, gap: 4 }}
              >
                <Image
                  source={item.poster ? { uri: item.poster } : undefined}
                  style={{
                    width: 104,
                    height: 150,
                    borderRadius: 10,
                    backgroundColor: "#1b2130",
                  }}
                />
                <Text
                  numberOfLines={2}
                  style={{ color: "#fff", fontSize: 11.5, fontWeight: "700" }}
                >
                  {item.name}
                </Text>
                <Text style={{ color: "#9ca3af", fontSize: 10 }}>
                  {[item.year, item.imdbRating ? `★ ${item.imdbRating}` : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      {/* Quick jumps */}
      <View style={{ flexDirection: "row", gap: 6 }}>
        {(
          [
            { mode: "livetv", label: "Live TV", Icon: Tv },
            { mode: "sports", label: "Sports", Icon: RadioIcon },
            { mode: "multiview", label: "Multiview", Icon: LayoutGrid },
            { mode: "cinema", label: "Cinema", Icon: Sparkles },
          ] as const
        ).map(({ mode, label, Icon }) => (
          <Pressable
            key={mode}
            onPress={() => onOpenMode(mode)}
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
              paddingVertical: 9,
              borderRadius: 10,
              backgroundColor: "#1b2130",
              borderWidth: 1,
              borderColor: "#2a3347",
            }}
          >
            <Icon size={13} color={ACCENT} />
            <Text style={{ color: "#e5e7eb", fontSize: 11, fontWeight: "800" }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          justifyContent: "center",
        }}
      >
        <Star size={11} color="#6b7280" />
        <Text style={{ color: "#6b7280", fontSize: 10.5, textAlign: "center" }}>
          Built from your favourites, reminders and history on this device.
        </Text>
      </View>
    </ScrollView>
  );
}
