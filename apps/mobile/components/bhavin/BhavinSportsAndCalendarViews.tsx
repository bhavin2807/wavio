import CalendarDays from "lucide-react-native/icons/calendar-days";
import Clock from "lucide-react-native/icons/clock";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import LayoutGrid from "lucide-react-native/icons/layout-grid";
import Play from "lucide-react-native/icons/play";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Star from "lucide-react-native/icons/star";
import Tv from "lucide-react-native/icons/tv";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import type {
  BhavinCinemaCard,
  BhavinIptvChannel,
} from "@/services/bhavinMediaHub";
import { matchChannelsByNameTokens } from "@/services/bhavinTonight";
import {
  BHAVIN_SPORTS_LEAGUES,
  type BhavinSportsEvent,
  type BhavinSportsTableRow,
  fetchBhavinSportsHub,
  fetchBhavinSportsTable,
} from "@/services/bhavinV5Hub";
import useBhavinSettings from "@/stores/bhavinSettings";

export interface BhavinLiveMatchOverlay {
  league: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: string;
  awayScore: string;
  statusText: string;
}

interface BhavinSportsHubViewProps {
  visibleChannels: BhavinIptvChannel[];
  sportsChannels: BhavinIptvChannel[];
  bottomPad: number;
  onPlayChannel: (
    ch: BhavinIptvChannel,
    matchOverlay?: BhavinLiveMatchOverlay,
  ) => void;
  onAddToMultiview: (ch: BhavinIptvChannel) => void;
  onRecordChannel?: (
    ch: BhavinIptvChannel,
    title: string,
    startSec: number,
    stopSec: number,
  ) => void;
  onLaunchSixSports: () => void;
  onPlayHighlight: (query: string, title: string) => void;
}

export function BhavinSportsHubView({
  visibleChannels,
  sportsChannels,
  bottomPad,
  onPlayChannel,
  onAddToMultiview,
  onRecordChannel,
  onLaunchSixSports,
  onPlayHighlight,
}: BhavinSportsHubViewProps) {
  const [leagueId, setLeagueId] = useState("all");
  const [dayOffset, setDayOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [events, setEvents] = useState<BhavinSportsEvent[]>([]);
  const [myTeamsOnly, setMyTeamsOnly] = useState(false);
  const [selectedFixture, setSelectedFixture] = useState<string | null>(null);

  // League Table / Standings Modal
  const [tableModalOpen, setTableModalOpen] = useState(false);
  const [tableLeague, setTableLeague] = useState("soccer/eng.1");
  const [tableLoading, setTableLoading] = useState(false);
  const [tableData, setTableData] = useState<{
    title: string;
    rows: BhavinSportsTableRow[];
  }>({ title: "", rows: [] });

  const followedTeams = useBhavinSettings((s) => s.followedSportsTeams);
  const toggleFollowedTeam = useBhavinSettings(
    (s) => s.toggleFollowedSportsTeam,
  );
  const hideScores = useBhavinSettings((s) => s.sportsHideScores);
  const setHideScores = useBhavinSettings((s) => s.setSportsHideScores);
  const setCalendarHideSpoilers = useBhavinSettings(
    (s) => s.setCalendarHideSpoilers,
  );
  const iptvReminders = useBhavinSettings((s) => s.iptvReminders);
  const toggleIptvReminder = useBhavinSettings((s) => s.toggleIptvReminder);

  const loadSports = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchBhavinSportsHub(
        leagueId,
        dayOffset,
        visibleChannels,
      );
      setEvents(list);
    } finally {
      setLoading(false);
    }
  }, [leagueId, dayOffset, visibleChannels]);

  useEffect(() => {
    void loadSports();
  }, [loadSports]);

  const loadTable = useCallback(async (lg: string) => {
    setTableLeague(lg);
    setTableLoading(true);
    try {
      const res = await fetchBhavinSportsTable(lg);
      setTableData(res);
    } finally {
      setTableLoading(false);
    }
  }, []);

  const isFollowedEvent = useCallback(
    (ev: BhavinSportsEvent) => {
      const hay = `${ev.homeTeam} ${ev.awayTeam} ${ev.name}`.toLowerCase();
      return followedTeams.some((t) => hay.includes(t.toLowerCase()));
    },
    [followedTeams],
  );

  const displayEvents = useMemo(() => {
    const filtered = myTeamsOnly ? events.filter(isFollowedEvent) : events;
    return [...filtered].sort((a, b) => {
      const af = isFollowedEvent(a) ? 0 : 1;
      const bf = isFollowedEvent(b) ? 0 : 1;
      if (af !== bf) return af - bf;
      return 0;
    });
  }, [events, myTeamsOnly, isFollowedEvent]);

  const liveCount = useMemo(
    () => events.filter((e) => e.status === "in").length,
    [events],
  );

  const channelById = useMemo(
    () => new Map(visibleChannels.map((c) => [c.id, c])),
    [visibleChannels],
  );

  const spoilerSafeStatus = (ev: BhavinSportsEvent) =>
    hideScores
      ? ev.status === "in"
        ? "LIVE"
        : ev.status === "post"
          ? "FINISHED"
          : "UPCOMING"
      : ev.statusText;

  // Pre-matched channel from the feed, else fall back to matching the
  // fixture's team/broadcast/league name tokens against loaded channels.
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

  const launchGameChannel = (ev: BhavinSportsEvent, matchedId?: string) => {
    const ch = matchedId
      ? channelById.get(matchedId)
      : (matchForFixture(ev) ?? sportsChannels[0]);
    if (!ch) return;
    onPlayChannel(ch, {
      league: ev.leagueName,
      homeTeam: ev.homeTeam,
      awayTeam: ev.awayTeam,
      homeScore: hideScores ? "—" : ev.homeScore,
      awayScore: hideScores ? "—" : ev.awayScore,
      statusText: spoilerSafeStatus(ev),
    });
  };

  return (
    <View style={{ flex: 1 }}>
      {/* Top Game Day Header Bar */}
      <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
        <View
          style={{
            backgroundColor: "#122420",
            borderRadius: 14,
            padding: 12,
            borderWidth: 1,
            borderColor: "#10b981",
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
            <View style={{ flex: 1 }}>
              <Text
                style={{ color: "#10b981", fontSize: 12, fontWeight: "900" }}
              >
                GAME DAY SPORTS HUB · {liveCount} LIVE NOW
              </Text>
              <Text style={{ color: "#d1d5db", fontSize: 10.5 }}>
                Auto-matched to your {sportsChannels.length} sports IPTV
                channels
              </Text>
            </View>
            <Pressable
              onPress={() => void loadSports()}
              style={{
                padding: 7,
                borderRadius: 999,
                backgroundColor: "#1a2e28",
              }}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#10b981" />
              ) : (
                <RefreshCw size={14} color="#10b981" />
              )}
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[
              { off: -1, label: "Yesterday" },
              { off: 0, label: "Today" },
              { off: 1, label: "Tomorrow" },
            ].map((d) => {
              const act = dayOffset === d.off;
              return (
                <Pressable
                  key={d.off}
                  onPress={() => setDayOffset(d.off)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: act ? "#10b981" : "#18222a",
                  }}
                >
                  <Text
                    style={{
                      color: act ? "#000" : "#e5e7eb",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    {d.label}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => setMyTeamsOnly((v) => !v)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: myTeamsOnly ? "#f59e0b" : "#18222a",
              }}
            >
              <Star
                size={11}
                color={myTeamsOnly ? "#000" : "#f59e0b"}
                fill={myTeamsOnly ? "#000" : "none"}
              />
              <Text
                style={{
                  color: myTeamsOnly ? "#000" : "#fde68a",
                  fontSize: 10.5,
                  fontWeight: "800",
                }}
              >
                My Sports
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setHideScores(!hideScores);
                setCalendarHideSpoilers(!hideScores);
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: hideScores ? "#7c3aed" : "#18222a",
              }}
            >
              {hideScores ? (
                <EyeOff size={11} color="#fff" />
              ) : (
                <Eye size={11} color="#d1d5db" />
              )}
              <Text
                style={{ color: "#fff", fontSize: 10.5, fontWeight: "800" }}
              >
                {hideScores ? "Scores Hidden" : "Hide Scores"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setTableModalOpen(true);
                void loadTable(
                  BHAVIN_SPORTS_LEAGUES.find(
                    (l) => l.id === leagueId && l.hasTable,
                  )?.id ?? "soccer/eng.1",
                );
              }}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: "#1d4ed8",
              }}
            >
              <Text
                style={{ color: "#fff", fontSize: 10.5, fontWeight: "900" }}
              >
                🏆 Tables
              </Text>
            </Pressable>

            <Pressable
              onPress={onLaunchSixSports}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: "#10b981",
              }}
            >
              <LayoutGrid size={11} color="#000" />
              <Text
                style={{ color: "#000", fontSize: 10.5, fontWeight: "900" }}
              >
                6× Live
              </Text>
            </Pressable>
          </View>
        </View>

        {/* League Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {BHAVIN_SPORTS_LEAGUES.map((lg) => {
            const act = leagueId === lg.id;
            return (
              <Pressable
                key={lg.id}
                onPress={() => setLeagueId(lg.id)}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: act ? "#10b981" : "#181c26",
                }}
              >
                <Text
                  style={{
                    color: act ? "#000" : "#e5e7eb",
                    fontSize: 11,
                    fontWeight: "800",
                  }}
                >
                  {lg.label}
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
          gap: 10,
        }}
      >
        {loading && displayEvents.length === 0 ? (
          <View style={{ paddingVertical: 32, alignItems: "center", gap: 8 }}>
            <ActivityIndicator size="large" color="#10b981" />
            <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
              Fetching live scores & matching your IPTV channels...
            </Text>
          </View>
        ) : displayEvents.length === 0 ? (
          <View
            style={{
              backgroundColor: "#161922",
              borderRadius: 14,
              padding: 16,
              borderWidth: 1,
              borderColor: "#232836",
            }}
          >
            <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
              No games scheduled for this filter today. Try another league or
              zap any live Sports Network below.
            </Text>
          </View>
        ) : (
          displayEvents.slice(0, 40).map((ev) => {
            const isLive = ev.status === "in";
            const isFinal = ev.status === "post";
            const followed = isFollowedEvent(ev);
            const startUnix = ev.startTime
              ? Math.floor(new Date(ev.startTime).getTime() / 1000)
              : Math.floor(Date.now() / 1000);
            const remId = `sport:${ev.id}`;
            const reminded = iptvReminders.some((r) => r.id === remId);

            return (
              <View
                key={`${ev.leagueId}-${ev.id}`}
                style={{
                  backgroundColor: followed ? "#151f24" : "#161922",
                  borderRadius: 14,
                  padding: 13,
                  borderWidth: 1,
                  borderColor: isLive
                    ? "#ef4444"
                    : followed
                      ? "#f59e0b"
                      : "#232836",
                  gap: 9,
                }}
              >
                {/* Top Status Row */}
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
                      gap: 6,
                      flex: 1,
                    }}
                  >
                    <View
                      style={{
                        backgroundColor: isLive
                          ? "#dc2626"
                          : isFinal
                            ? "#374151"
                            : "#12352c",
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 5,
                      }}
                    >
                      <Text
                        style={{
                          color: isLive || isFinal ? "#fff" : "#10b981",
                          fontSize: 9.5,
                          fontWeight: "900",
                        }}
                      >
                        {isLive
                          ? `● ${spoilerSafeStatus(ev) || "LIVE"}`
                          : spoilerSafeStatus(ev) || "UPCOMING"}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#9ca3af",
                        fontSize: 10.5,
                        fontWeight: "700",
                      }}
                    >
                      {ev.leagueName}
                      {followed ? " · ★ MY TEAM" : ""}
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <Pressable
                      onPress={() => toggleFollowedTeam(ev.homeTeam)}
                      hitSlop={6}
                    >
                      <Star
                        size={15}
                        color={followed ? "#f59e0b" : "#6b7280"}
                        fill={followed ? "#f59e0b" : "none"}
                      />
                    </Pressable>
                    {ev.channels[0] && (
                      <Pressable
                        onPress={() =>
                          toggleIptvReminder({
                            id: remId,
                            channelId: ev.channels[0]?.id ?? "",
                            channelName: ev.channels[0]?.name ?? "",
                            title: ev.name,
                            startSec: startUnix,
                          })
                        }
                        hitSlop={6}
                      >
                        <Clock
                          size={15}
                          color={reminded ? "#f59e0b" : "#6b7280"}
                        />
                      </Pressable>
                    )}
                  </View>
                </View>

                {/* Scoreboard Row: tap a fixture to choose Watch / Multiview / Record */}
                <Pressable
                  onPress={() =>
                    setSelectedFixture((cur) =>
                      cur === `${ev.leagueId}-${ev.id}`
                        ? null
                        : `${ev.leagueId}-${ev.id}`,
                    )
                  }
                  style={{ gap: 6 }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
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
                      {ev.homeLogo ? (
                        <Image
                          source={{ uri: ev.homeLogo }}
                          style={{ width: 22, height: 22 }}
                          resizeMode="contain"
                        />
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={{
                          color: "#fff",
                          fontSize: 14,
                          fontWeight: "800",
                          flex: 1,
                        }}
                      >
                        {ev.homeTeam}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: isLive ? "#10b981" : "#fff",
                        fontSize: 15,
                        fontWeight: "900",
                      }}
                    >
                      {hideScores ? "••" : ev.homeScore || "—"}
                    </Text>
                  </View>

                  {ev.awayTeam ? (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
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
                        {ev.awayLogo ? (
                          <Image
                            source={{ uri: ev.awayLogo }}
                            style={{ width: 22, height: 22 }}
                            resizeMode="contain"
                          />
                        ) : null}
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#e5e7eb",
                            fontSize: 14,
                            fontWeight: "700",
                            flex: 1,
                          }}
                        >
                          {ev.awayTeam}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: isLive ? "#10b981" : "#d1d5db",
                          fontSize: 15,
                          fontWeight: "900",
                        }}
                      >
                        {hideScores ? "••" : ev.awayScore || "—"}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>

                {selectedFixture === `${ev.leagueId}-${ev.id}` &&
                  (() => {
                    const matched = matchForFixture(ev);
                    const recStart = Math.max(
                      Math.floor(Date.now() / 1000),
                      startUnix,
                    );
                    return (
                      <View style={{ gap: 6 }}>
                        <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                          {matched
                            ? `Matched channel: ${matched.name}`
                            : "No matching channel found in your list yet"}
                        </Text>
                        <View style={{ flexDirection: "row", gap: 6 }}>
                          {(
                            [
                              {
                                label: "▶ Watch",
                                disabled: !matched,
                                onPress: () => launchGameChannel(ev),
                              },
                              {
                                label: "▦ Multiview",
                                disabled: !matched,
                                onPress: () =>
                                  matched && onAddToMultiview(matched),
                              },
                              {
                                label: "⏺ Record",
                                disabled: !matched || !onRecordChannel,
                                onPress: () =>
                                  matched &&
                                  onRecordChannel?.(
                                    matched,
                                    ev.name,
                                    recStart,
                                    recStart + 3 * 3600,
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
                                backgroundColor: btn.disabled
                                  ? "#1f2636"
                                  : "#10b981",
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
                      </View>
                    );
                  })()}

                {/* Auto-Matched IPTV Channels & Official Highlights */}
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {ev.channels.slice(0, 3).map((mch) => {
                    const isExact =
                      mch.matchTag === "LIVE EPG MATCH" ||
                      mch.matchTag === "TEAM CHANNEL" ||
                      mch.matchTag === "SHOWING IT" ||
                      mch.matchTag === "OFFICIAL CHANNEL";
                    return (
                      <Pressable
                        key={`${ev.id}-${mch.id}`}
                        onPress={() => launchGameChannel(ev, mch.id)}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 5,
                          paddingHorizontal: 9,
                          paddingVertical: 6,
                          borderRadius: 9,
                          backgroundColor: isExact ? "#12352c" : "#1b2231",
                          borderWidth: 1,
                          borderColor: isExact ? "#10b981" : "#2e3950",
                        }}
                      >
                        <Play
                          size={10}
                          color={isExact ? "#10b981" : "#38bdf8"}
                          fill={isExact ? "#10b981" : "#38bdf8"}
                        />
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 10.5,
                            fontWeight: "800",
                            maxWidth: 155,
                          }}
                        >
                          {mch.name}
                        </Text>
                        <Text
                          style={{
                            color: isExact ? "#6ee7b7" : "#7dd3fc",
                            fontSize: 8.5,
                            fontWeight: "900",
                          }}
                        >
                          {mch.matchTag === "LIVE EPG MATCH"
                            ? "EPG LIVE"
                            : isExact
                              ? "LIVE"
                              : "FEED"}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {ev.channels[0] && (
                    <Pressable
                      onPress={() => {
                        const target = channelById.get(
                          ev.channels[0]?.id ?? "",
                        );
                        if (target) onAddToMultiview(target);
                      }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 6,
                        borderRadius: 9,
                        backgroundColor: "#1f2636",
                      }}
                    >
                      <Text
                        style={{
                          color: "#d1d5db",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        + Multi
                      </Text>
                    </Pressable>
                  )}

                  {(isFinal || isLive) && (
                    <Pressable
                      onPress={() =>
                        onPlayHighlight(
                          ev.highlightQuery || `${ev.name} highlights`,
                          `${ev.name} · Official Highlights`,
                        )
                      }
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 9,
                        backgroundColor: "#3b171b",
                        borderWidth: 1,
                        borderColor: "#ef4444",
                      }}
                    >
                      <Text
                        style={{
                          color: "#fca5a5",
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        ▶ Official Highlights
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}

        {/* League Networks Quick Zap Section */}
        <Text
          style={{
            color: "#9ca3af",
            fontSize: 11.5,
            fontWeight: "800",
            marginTop: 8,
            textTransform: "uppercase",
          }}
        >
          League Networks & Live Sports Channels ({sportsChannels.length})
        </Text>
        {sportsChannels.slice(0, 30).map((ch) => (
          <Pressable
            key={`net-${ch.id}`}
            onPress={() => onPlayChannel(ch)}
            style={{
              backgroundColor: "#161922",
              borderRadius: 12,
              padding: 11,
              borderWidth: 1,
              borderColor: "#232836",
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
            }}
          >
            <RadioIcon size={17} color="#10b981" />
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{ color: "#fff", fontSize: 13.5, fontWeight: "800" }}
              >
                {ch.name}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: ch.now ? "#10b981" : "#9ca3af", fontSize: 11 }}
              >
                {ch.now?.title ?? ch.group}
                {ch.backupCount > 0
                  ? ` · +${ch.backupCount} backups${(ch.providerCount ?? 0) > 1 ? ` · ${ch.providerCount} providers` : ""}`
                  : ""}
              </Text>
            </View>
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onAddToMultiview(ch);
              }}
              style={{
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: 7,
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

      {/* 🏆 Live League Standings / Tables Modal */}
      <Modal
        visible={tableModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setTableModalOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.82)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: "#11151e",
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              padding: 16,
              maxHeight: "88%",
              borderTopWidth: 1.5,
              borderColor: "#10b981",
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
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
                🏆 {tableData.title || "League Standings"}
              </Text>
              <Pressable
                onPress={() => setTableModalOpen(false)}
                style={{
                  padding: 7,
                  borderRadius: 999,
                  backgroundColor: "#1f2636",
                }}
              >
                <X size={16} color="#fff" />
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 6 }}
            >
              {BHAVIN_SPORTS_LEAGUES.filter((l) => l.hasTable).map((lg) => {
                const act = tableLeague === lg.id;
                return (
                  <Pressable
                    key={lg.id}
                    onPress={() => void loadTable(lg.id)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: act ? "#10b981" : "#1a202e",
                    }}
                  >
                    <Text
                      style={{
                        color: act ? "#000" : "#e5e7eb",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {lg.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {tableLoading ? (
              <View style={{ paddingVertical: 30, alignItems: "center" }}>
                <ActivityIndicator size="large" color="#10b981" />
              </View>
            ) : (
              <ScrollView contentContainerStyle={{ gap: 5, paddingBottom: 16 }}>
                <View
                  style={{
                    flexDirection: "row",
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                  }}
                >
                  <Text
                    style={{
                      width: 26,
                      color: "#9ca3af",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    #
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      color: "#9ca3af",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    TEAM
                  </Text>
                  <Text
                    style={{
                      width: 28,
                      color: "#9ca3af",
                      fontSize: 10,
                      fontWeight: "800",
                      textAlign: "right",
                    }}
                  >
                    W
                  </Text>
                  <Text
                    style={{
                      width: 28,
                      color: "#9ca3af",
                      fontSize: 10,
                      fontWeight: "800",
                      textAlign: "right",
                    }}
                  >
                    L
                  </Text>
                  <Text
                    style={{
                      width: 36,
                      color: "#9ca3af",
                      fontSize: 10,
                      fontWeight: "800",
                      textAlign: "right",
                    }}
                  >
                    GD
                  </Text>
                  <Text
                    style={{
                      width: 40,
                      color: "#10b981",
                      fontSize: 10,
                      fontWeight: "900",
                      textAlign: "right",
                    }}
                  >
                    PTS
                  </Text>
                </View>

                {tableData.rows.map((row, idx) => {
                  const isMine = followedTeams.some((t) =>
                    row.team.toLowerCase().includes(t.toLowerCase()),
                  );
                  return (
                    <Pressable
                      key={`${row.group}-${row.team}-${idx}`}
                      onPress={() => toggleFollowedTeam(row.team)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        borderRadius: 9,
                        backgroundColor: isMine ? "#261e0c" : "#161b26",
                        borderWidth: 1,
                        borderColor: isMine ? "#f59e0b" : "#22293a",
                      }}
                    >
                      <Text
                        style={{
                          width: 26,
                          color: isMine ? "#f59e0b" : "#9ca3af",
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        {row.rank}
                      </Text>
                      <View
                        style={{
                          flex: 1,
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        {row.logo ? (
                          <Image
                            source={{ uri: row.logo }}
                            style={{ width: 18, height: 18 }}
                            resizeMode="contain"
                          />
                        ) : null}
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 12.5,
                            fontWeight: isMine ? "900" : "700",
                            flex: 1,
                          }}
                        >
                          {row.team}
                        </Text>
                      </View>
                      <Text
                        style={{
                          width: 28,
                          color: "#d1d5db",
                          fontSize: 11.5,
                          textAlign: "right",
                        }}
                      >
                        {row.wins}
                      </Text>
                      <Text
                        style={{
                          width: 28,
                          color: "#d1d5db",
                          fontSize: 11.5,
                          textAlign: "right",
                        }}
                      >
                        {row.losses}
                      </Text>
                      <Text
                        style={{
                          width: 36,
                          color: "#9ca3af",
                          fontSize: 11,
                          textAlign: "right",
                        }}
                      >
                        {row.gd}
                      </Text>
                      <Text
                        style={{
                          width: 40,
                          color: "#10b981",
                          fontSize: 12.5,
                          fontWeight: "900",
                          textAlign: "right",
                        }}
                      >
                        {row.points}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

interface BhavinOneCalendarViewProps {
  visibleChannels: BhavinIptvChannel[];
  bottomPad: number;
  onPlayChannel: (ch: BhavinIptvChannel) => void;
  onOpenCinema: (card: BhavinCinemaCard) => void;
}

export function BhavinOneCalendarView({
  visibleChannels,
  bottomPad,
  onPlayChannel,
  onOpenCinema,
}: BhavinOneCalendarViewProps) {
  const [filter, setFilter] = useState<
    "all" | "sports" | "media" | "reminders"
  >("all");
  const [sportsEvents, setSportsEvents] = useState<BhavinSportsEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const iptvReminders = useBhavinSettings((s) => s.iptvReminders);
  const dismissIptvReminder = useBhavinSettings((s) => s.dismissIptvReminder);
  const watchlist = useBhavinSettings((s) => s.watchlist);
  const continueWatching = useBhavinSettings((s) => s.continueWatching);
  const hideSpoilers = useBhavinSettings((s) => s.calendarHideSpoilers);
  const setHideSpoilers = useBhavinSettings((s) => s.setCalendarHideSpoilers);
  const setSportsHideScores = useBhavinSettings((s) => s.setSportsHideScores);
  const followedTeams = useBhavinSettings((s) => s.followedSportsTeams);

  useEffect(() => {
    setLoading(true);
    void fetchBhavinSportsHub("all", 0, visibleChannels)
      .then((list) => setSportsEvents(list.slice(0, 20)))
      .finally(() => setLoading(false));
  }, [visibleChannels]);

  const cwItems = useMemo(
    () =>
      Object.values(continueWatching)
        .filter(
          (item) =>
            item.id &&
            !item.id.startsWith("pp-live:") &&
            !item.id.includes("tvlist~"),
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [continueWatching],
  );

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingBottom: bottomPad,
        gap: 11,
      }}
    >
      <View
        style={{
          backgroundColor: "#141a24",
          borderRadius: 14,
          padding: 13,
          borderWidth: 1,
          borderColor: "#233046",
          gap: 9,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <CalendarDays size={16} color="#10b981" />
            <Text style={{ color: "#fff", fontSize: 14, fontWeight: "900" }}>
              One Calendar · Agenda
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setHideSpoilers(!hideSpoilers);
              setSportsHideScores(!hideSpoilers);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: hideSpoilers ? "#7c3aed" : "#1f2636",
            }}
          >
            {hideSpoilers ? (
              <EyeOff size={11} color="#fff" />
            ) : (
              <Eye size={11} color="#9ca3af" />
            )}
            <Text style={{ color: "#fff", fontSize: 10.5, fontWeight: "800" }}>
              {hideSpoilers ? "Spoilers Hidden" : "Hide Spoilers"}
            </Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: "row", gap: 6 }}>
          {(
            [
              { id: "all", label: "All" },
              { id: "reminders", label: `Reminders (${iptvReminders.length})` },
              { id: "sports", label: "Sports" },
              { id: "media", label: "Shows & Movies" },
            ] as const
          ).map((f) => {
            const act = filter === f.id;
            return (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: act ? "#10b981" : "#1a202e",
                }}
              >
                <Text
                  style={{
                    color: act ? "#000" : "#d1d5db",
                    fontSize: 10.5,
                    fontWeight: "800",
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Reminders Section */}
      {(filter === "all" || filter === "reminders") && (
        <View style={{ gap: 7 }}>
          <Text
            style={{
              color: "#f59e0b",
              fontSize: 11,
              fontWeight: "900",
              textTransform: "uppercase",
            }}
          >
            TV & Match Reminders ({iptvReminders.length})
          </Text>
          {iptvReminders.length === 0 ? (
            <Text style={{ color: "#6b7280", fontSize: 12 }}>
              Tap "Remind" on any show in the EPG Grid or any game in Sports Hub
              to add it here.
            </Text>
          ) : (
            iptvReminders.map((r) => (
              <View
                key={r.id}
                style={{
                  backgroundColor: "#1d1a10",
                  borderRadius: 12,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: "#f59e0b",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: "#fde68a",
                      fontSize: 10,
                      fontWeight: "800",
                    }}
                  >
                    {new Date(r.startSec * 1000).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    · {r.channelName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                  >
                    {r.title}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    const ch = visibleChannels.find(
                      (c) => c.id === r.channelId,
                    );
                    if (ch) onPlayChannel(ch);
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: "#10b981",
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 10.5, fontWeight: "900" }}
                  >
                    Zap
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => dismissIptvReminder(r.id)}
                  hitSlop={8}
                >
                  <X size={15} color="#9ca3af" />
                </Pressable>
              </View>
            ))
          )}
        </View>
      )}

      {/* Shows & Movies Section */}
      {(filter === "all" || filter === "media") &&
        (cwItems.length > 0 || watchlist.length > 0) && (
          <View style={{ gap: 7 }}>
            <Text
              style={{
                color: "#38bdf8",
                fontSize: 11,
                fontWeight: "900",
                textTransform: "uppercase",
              }}
            >
              Up Next Shows & Watchlist ({cwItems.length + watchlist.length})
            </Text>
            {cwItems.slice(0, 6).map((cw) => (
              <Pressable
                key={`cal-cw-${cw.id}`}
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
                style={{
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 11,
                  borderWidth: 1,
                  borderColor: "#232836",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                {cw.poster ? (
                  <Image
                    source={{ uri: cw.poster }}
                    style={{ width: 38, height: 54, borderRadius: 6 }}
                  />
                ) : null}
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                  >
                    {cw.name}
                  </Text>
                  <Text style={{ color: "#38bdf8", fontSize: 11 }}>
                    {cw.season && cw.episode
                      ? `S${cw.season}E${cw.episode}${hideSpoilers ? " · Spoiler Hidden" : cw.episodeTitle ? ` · ${cw.episodeTitle}` : ""}`
                      : "Continue Watching"}
                  </Text>
                </View>
                <Play size={15} color="#10b981" />
              </Pressable>
            ))}
            {watchlist.slice(0, 6).map((wl) => (
              <Pressable
                key={`cal-wl-${wl.id}`}
                onPress={() =>
                  onOpenCinema({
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
                style={{
                  backgroundColor: "#161922",
                  borderRadius: 12,
                  padding: 11,
                  borderWidth: 1,
                  borderColor: "#232836",
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                  >
                    {wl.name}
                  </Text>
                  <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                    Watchlist · {wl.type.toUpperCase()} {wl.year || ""}
                  </Text>
                </View>
                <Tv size={14} color="#10b981" />
              </Pressable>
            ))}
          </View>
        )}

      {/* Sports Agenda Section */}
      {(filter === "all" || filter === "sports") && (
        <View style={{ gap: 7 }}>
          <Text
            style={{
              color: "#10b981",
              fontSize: 11,
              fontWeight: "900",
              textTransform: "uppercase",
            }}
          >
            Today's Sports Schedule ({sportsEvents.length})
          </Text>
          {loading && sportsEvents.length === 0 ? (
            <ActivityIndicator size="small" color="#10b981" />
          ) : (
            sportsEvents.slice(0, 12).map((ev) => {
              const isMine = followedTeams.some((t) =>
                `${ev.homeTeam} ${ev.awayTeam}`
                  .toLowerCase()
                  .includes(t.toLowerCase()),
              );
              return (
                <Pressable
                  key={`cal-sp-${ev.leagueId}-${ev.id}`}
                  onPress={() => {
                    const ch = ev.channels[0]
                      ? visibleChannels.find((c) => c.id === ev.channels[0]?.id)
                      : undefined;
                    if (ch) onPlayChannel(ch);
                  }}
                  style={{
                    backgroundColor: isMine ? "#151f24" : "#161922",
                    borderRadius: 12,
                    padding: 11,
                    borderWidth: 1,
                    borderColor: isMine ? "#f59e0b" : "#232836",
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: ev.status === "in" ? "#ef4444" : "#10b981",
                        fontSize: 10,
                        fontWeight: "900",
                      }}
                    >
                      {ev.leagueName} ·{" "}
                      {hideSpoilers
                        ? ev.status === "in"
                          ? "LIVE"
                          : ev.status === "post"
                            ? "FINISHED"
                            : "UPCOMING"
                        : ev.statusText || "TODAY"}
                      {isMine ? " · ★ MY TEAM" : ""}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}
                    >
                      {ev.name}
                    </Text>
                    {ev.channels[0] ? (
                      <Text
                        numberOfLines={1}
                        style={{ color: "#9ca3af", fontSize: 10.5 }}
                      >
                        On: {ev.channels[0].name}
                      </Text>
                    ) : null}
                  </View>
                  <Play size={15} color="#10b981" />
                </Pressable>
              );
            })
          )}
        </View>
      )}
    </ScrollView>
  );
}
