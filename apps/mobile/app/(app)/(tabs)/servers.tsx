import { type Href, useRouter } from "expo-router";
import ExternalLink from "lucide-react-native/icons/external-link";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Search from "lucide-react-native/icons/search";
import Server from "lucide-react-native/icons/server";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BhavinBrowserModal from "@/components/bhavin/BhavinBrowserModal";
import BhavinHubModal from "@/components/bhavin/BhavinHubModal";
import { TAB_BAR_CONTENT_HEIGHT } from "@/components/FloatingPlayer";
import {
  BHAVIN_ALL_SERVICES,
  BHAVIN_CATEGORY_LABELS,
  BHAVIN_VPS_INFO,
  type BhavinServiceCategory,
  type BhavinServiceEntry,
  type BhavinVpsId,
} from "@/config/bhavinAllServers";
import { usePlayingTrack } from "@/hooks/player";

type FilterValue = "all" | BhavinServiceCategory | BhavinVpsId;

const FILTER_CHIPS: { id: FilterValue; label: string }[] = [
  { id: "all", label: `All (${BHAVIN_ALL_SERVICES.length})` },
  { id: "music", label: "Music" },
  { id: "movies", label: "Movies & TV" },
  { id: "ai", label: "AI & Home" },
  { id: "cloud", label: "Cloud & Photos" },
  { id: "tools", label: "Finance & Tools" },
  { id: "admin", label: "Admin" },
  { id: "vps1", label: "VPS 1 · Media" },
  { id: "vps2", label: "VPS 2 · bhavin-2" },
  { id: "vps3", label: "VPS 3 · Kalpana" },
];

export default function AllServersTabScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const playingTrack = usePlayingTrack();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterValue>("all");
  const [activeService, setActiveService] = useState<BhavinServiceEntry | null>(
    null,
  );
  const [showIrModal, setShowIrModal] = useState(false);
  const [checking, setChecking] = useState(false);
  const [statusMap, setStatusMap] = useState<Record<string, "up" | "down">>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BHAVIN_ALL_SERVICES.filter((svc) => {
      if (filter !== "all") {
        if (filter === "vps1" || filter === "vps2" || filter === "vps3") {
          if (svc.vps !== filter) return false;
        } else if (svc.category !== filter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        svc.name.toLowerCase().includes(q) ||
        svc.subtitle.toLowerCase().includes(q) ||
        svc.url.toLowerCase().includes(q) ||
        BHAVIN_VPS_INFO[svc.vps].label.toLowerCase().includes(q)
      );
    });
  }, [query, filter]);

  const checkAllStatus = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    const next: Record<string, "up" | "down"> = {};
    const list = filtered.slice(0, 30);
    await Promise.all(
      list.map(async (svc) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4500);
        try {
          const rsp = await fetch(svc.url, {
            method: "HEAD",
            signal: ctrl.signal,
          });
          next[svc.id] = rsp.status < 500 ? "up" : "down";
        } catch {
          next[svc.id] = "down";
        } finally {
          clearTimeout(timer);
        }
      }),
    );
    setStatusMap((prev) => ({ ...prev, ...next }));
    setChecking(false);
  }, [checking, filtered]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#0e1015",
        paddingTop: insets.top,
      }}
    >
      {/* Header */}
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
            <Server size={22} color="#10b981" />
            <View>
              <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>
                All 3 Servers
              </Text>
              <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                Media · bhavin-2 · Kalpana ({BHAVIN_ALL_SERVICES.length} apps)
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => setShowIrModal(true)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: "#12352c",
                borderWidth: 1,
                borderColor: "#10b981",
              }}
            >
              <RadioIcon size={14} color="#10b981" />
              <Text
                style={{ color: "#10b981", fontSize: 12, fontWeight: "700" }}
              >
                Amp IR
              </Text>
            </Pressable>
            <Pressable
              onPress={() => void checkAllStatus()}
              disabled={checking}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
                paddingHorizontal: 11,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: "#1a1f2b",
              }}
            >
              {checking ? (
                <ActivityIndicator size="small" color="#10b981" />
              ) : (
                <RefreshCw size={14} color="#e5e7eb" />
              )}
              <Text
                style={{ color: "#e5e7eb", fontSize: 12, fontWeight: "600" }}
              >
                Ping
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Search Input */}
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
          <Search size={16} color="#9ca3af" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search apps, movies, AI, Immich, Home Assistant..."
            placeholderTextColor="#6b7280"
            style={{
              flex: 1,
              color: "#fff",
              fontSize: 14,
              paddingVertical: 10,
              paddingHorizontal: 8,
            }}
          />
        </View>

        {/* Category / VPS Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
        >
          {FILTER_CHIPS.map((chip) => {
            const active = filter === chip.id;
            return (
              <Pressable
                key={chip.id}
                onPress={() => setFilter(chip.id)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: active ? "#10b981" : "#181c26",
                }}
              >
                <Text
                  style={{
                    color: active ? "#000" : "#d1d5db",
                    fontSize: 12,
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

      {/* Service Cards List */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + TAB_BAR_CONTENT_HEIGHT + 90,
          gap: 10,
        }}
      >
        {filtered.map((svc) => {
          const st = statusMap[svc.id];
          return (
            <Pressable
              key={svc.id}
              onPress={() => setActiveService(svc)}
              style={{
                backgroundColor: "#161922",
                borderRadius: 14,
                padding: 14,
                borderWidth: 1,
                borderColor: "#232836",
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 6,
                  alignSelf: "stretch",
                  borderRadius: 4,
                  backgroundColor: svc.accent,
                }}
              />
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
                      fontSize: 15,
                      fontWeight: "700",
                      flexShrink: 1,
                    }}
                  >
                    {svc.name}
                  </Text>
                  {st && (
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: st === "up" ? "#22c55e" : "#f59e0b",
                      }}
                    />
                  )}
                </View>
                <Text
                  numberOfLines={2}
                  style={{ color: "#9ca3af", fontSize: 12 }}
                >
                  {svc.subtitle}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    marginTop: 2,
                  }}
                >
                  <Text
                    style={{
                      color: "#6b7280",
                      fontSize: 11,
                      fontWeight: "600",
                    }}
                  >
                    {BHAVIN_VPS_INFO[svc.vps].label} ·{" "}
                    {BHAVIN_CATEGORY_LABELS[svc.category]}
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <ExternalLink size={16} color="#9ca3af" />
                {svc.nativeRoute && (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      router.push(svc.nativeRoute as Href);
                    }}
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 6,
                      backgroundColor: "#12352c",
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 10,
                        fontWeight: "700",
                      }}
                    >
                      Native
                    </Text>
                  </Pressable>
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <BhavinBrowserModal
        service={activeService}
        onClose={() => setActiveService(null)}
      />
      <BhavinHubModal
        visible={showIrModal}
        track={playingTrack ?? null}
        initialTab="ir"
        onClose={() => setShowIrModal(false)}
      />
    </View>
  );
}
