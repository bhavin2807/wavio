import { LinearGradient } from "expo-linear-gradient";
import Search from "lucide-react-native/icons/search";
import Sparkles from "lucide-react-native/icons/sparkles";
import X from "lucide-react-native/icons/x";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BhavinHubAction, HubCategory } from "@/services/bhavinHub";

interface BhavinFeatureHubProps {
  visible: boolean;
  onClose: () => void;
  buildActions: () => BhavinHubAction[];
}

const CATEGORY_COLORS: Record<HubCategory, string> = {
  Cinema: "#f472b6",
  "Live TV": "#34d399",
  EPG: "#60a5fa",
  DVR: "#f59e0b",
  Music: "#a78bfa",
  Settings: "#22d3ee",
  Data: "#fb7185",
};

const CATEGORY_ORDER: HubCategory[] = [
  "Cinema",
  "Live TV",
  "EPG",
  "DVR",
  "Music",
  "Settings",
  "Data",
];

export default function BhavinFeatureHub({
  visible,
  onClose,
  buildActions,
}: BhavinFeatureHubProps) {
  const insets = useSafeAreaInsets();
  const [, setTick] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"All" | HubCategory>("All");
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const actions = visible ? buildActions() : [];

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };

  const runAction = async (action: BhavinHubAction) => {
    try {
      const message = await action.run();
      setTick((value) => value + 1);
      if (typeof message === "string" && message.length > 0) {
        showToast(message);
      }
    } catch {
      showToast("Action failed. Try again.");
    }
  };

  const counts = new Map<HubCategory, number>();
  for (const action of actions) {
    counts.set(action.category, (counts.get(action.category) ?? 0) + 1);
  }
  const categoryChips: {
    id: "All" | HubCategory;
    label: string;
    count: number;
  }[] = [
    { id: "All", label: "All", count: actions.length },
    ...CATEGORY_ORDER.filter((cat) => (counts.get(cat) ?? 0) > 0).map(
      (cat) => ({
        id: cat,
        label: cat,
        count: counts.get(cat) ?? 0,
      }),
    ),
  ];

  const q = query.trim().toLowerCase();
  const filtered = actions.filter((action) => {
    if (category !== "All" && action.category !== category) return false;
    if (!q) return true;
    return `${action.title} ${action.subtitle} ${action.category} ${action.badge ?? ""}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <LinearGradient
        colors={["#080d18", "#0f1727", "#0a1020"]}
        style={{ flex: 1 }}
      >
        <View style={{ flex: 1, paddingTop: insets.top + 6 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 16,
              paddingTop: 6,
            }}
          >
            <LinearGradient
              colors={["#fde68a", "#f59e0b", "#ea580c"]}
              style={{
                width: 46,
                height: 46,
                borderRadius: 15,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Sparkles size={23} color="#1c1204" />
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: "#f8fafc",
                  fontSize: 21,
                  fontWeight: "900",
                  letterSpacing: 0.2,
                }}
              >
                Power Hub
              </Text>
              <Text
                style={{
                  color: "#8fa0b8",
                  fontSize: 11.5,
                  fontWeight: "700",
                  marginTop: 1,
                }}
              >
                {actions.length} tools ready · one tap each
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: "rgba(255,255,255,0.08)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.08)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={19} color="#e2e8f0" />
            </Pressable>
          </View>

          <View
            style={{
              marginHorizontal: 16,
              marginTop: 14,
              flexDirection: "row",
              alignItems: "center",
              gap: 9,
              backgroundColor: "rgba(255,255,255,0.06)",
              borderRadius: 14,
              borderWidth: 1,
              borderColor: "rgba(255,255,255,0.08)",
              paddingHorizontal: 12,
            }}
          >
            <Search size={16} color="#7f8ea6" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search copy, share, toggles, presets..."
              placeholderTextColor="#64748b"
              autoCorrect={false}
              autoCapitalize="none"
              style={{
                flex: 1,
                color: "#fff",
                fontSize: 13.5,
                fontWeight: "600",
                paddingVertical: 11,
              }}
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <X size={15} color="#94a3b8" />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: 4,
              gap: 8,
            }}
          >
            {categoryChips.map((chip) => {
              const active = category === chip.id;
              const accent =
                chip.id === "All"
                  ? "#fbbf24"
                  : (CATEGORY_COLORS[chip.id] ?? "#fbbf24");
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => setCategory(chip.id)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: active ? accent : "rgba(255,255,255,0.06)",
                    borderWidth: 1,
                    borderColor: active ? accent : "rgba(255,255,255,0.08)",
                  }}
                >
                  <Text
                    style={{
                      color: active ? "#0a0f1c" : "#dbe3ee",
                      fontSize: 11.5,
                      fontWeight: "800",
                    }}
                  >
                    {chip.label}
                  </Text>
                  <View
                    style={{
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                      borderRadius: 999,
                      backgroundColor: active
                        ? "rgba(10,15,28,0.18)"
                        : "rgba(255,255,255,0.10)",
                    }}
                  >
                    <Text
                      style={{
                        color: active ? "#0a0f1c" : "#9fb0c7",
                        fontSize: 9.5,
                        fontWeight: "900",
                      }}
                    >
                      {chip.count}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            numColumns={2}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            columnWrapperStyle={{ gap: 10, paddingHorizontal: 16 }}
            contentContainerStyle={{
              paddingTop: 10,
              paddingBottom: insets.bottom + 90,
              gap: 10,
            }}
            initialNumToRender={16}
            maxToRenderPerBatch={24}
            windowSize={9}
            ListEmptyComponent={
              <View
                style={{
                  alignItems: "center",
                  paddingHorizontal: 30,
                  paddingVertical: 46,
                  gap: 10,
                }}
              >
                <View
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 18,
                    backgroundColor: "rgba(255,255,255,0.06)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Search size={24} color="#64748b" />
                </View>
                <Text
                  style={{
                    color: "#e2e8f0",
                    fontSize: 14,
                    fontWeight: "800",
                  }}
                >
                  No tools match this search
                </Text>
                <Text
                  style={{
                    color: "#7f8ea6",
                    fontSize: 11.5,
                    textAlign: "center",
                  }}
                >
                  Try a short word like "copy", "share", "sort" or "speed".
                </Text>
                <Pressable
                  onPress={() => {
                    setQuery("");
                    setCategory("All");
                  }}
                  style={{
                    marginTop: 4,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: "#fbbf24",
                  }}
                >
                  <Text
                    style={{
                      color: "#1a1200",
                      fontSize: 11.5,
                      fontWeight: "900",
                    }}
                  >
                    Show all tools
                  </Text>
                </Pressable>
              </View>
            }
            renderItem={({ item, index }) => {
              const accent = CATEGORY_COLORS[item.category] ?? "#fbbf24";
              const lastOdd =
                index === filtered.length - 1 && filtered.length % 2 === 1;
              return (
                <Pressable
                  onPress={() => void runAction(item)}
                  style={({ pressed }) => ({
                    flex: 1,
                    marginRight: lastOdd ? "50%" : 0,
                    minHeight: 98,
                    borderRadius: 16,
                    padding: 12,
                    backgroundColor: pressed ? "#1c2940" : "#121b2c",
                    borderWidth: 1,
                    borderColor: pressed
                      ? `${accent}88`
                      : "rgba(255,255,255,0.07)",
                    justifyContent: "space-between",
                  })}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 7,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        backgroundColor: `${accent}1c`,
                        borderRadius: 999,
                        paddingHorizontal: 7,
                        paddingVertical: 3,
                      }}
                    >
                      <View
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: 999,
                          backgroundColor: accent,
                        }}
                      />
                      <Text
                        style={{
                          color: accent,
                          fontSize: 8.5,
                          fontWeight: "900",
                          letterSpacing: 0.3,
                        }}
                      >
                        {item.category.toUpperCase()}
                      </Text>
                    </View>
                    {item.badge ? (
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: `${accent}26`,
                        }}
                      >
                        <Text
                          style={{
                            color: accent,
                            fontSize: 8.5,
                            fontWeight: "900",
                            letterSpacing: 0.4,
                          }}
                        >
                          {item.badge}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={2}
                    style={{
                      color: "#f8fafc",
                      fontSize: 12.5,
                      fontWeight: "800",
                      lineHeight: 16,
                    }}
                  >
                    {item.title}
                  </Text>
                  <Text
                    numberOfLines={2}
                    style={{
                      color: "#7f8ea6",
                      fontSize: 10,
                      fontWeight: "600",
                      marginTop: 4,
                      lineHeight: 13,
                    }}
                  >
                    {item.subtitle}
                  </Text>
                </Pressable>
              );
            }}
          />

          {toast ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                left: 16,
                right: 16,
                bottom: insets.bottom + 18,
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                backgroundColor: "#101a2c",
                borderRadius: 14,
                borderWidth: 1,
                borderColor: "#fbbf2477",
                paddingHorizontal: 14,
                paddingVertical: 11,
              }}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 999,
                  backgroundColor: "#fbbf24",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{ color: "#1a1200", fontSize: 11, fontWeight: "900" }}
                >
                  ✓
                </Text>
              </View>
              <Text
                numberOfLines={2}
                style={{
                  color: "#f1f5f9",
                  fontSize: 12,
                  fontWeight: "700",
                  flex: 1,
                }}
              >
                {toast}
              </Text>
            </View>
          ) : null}
        </View>
      </LinearGradient>
    </Modal>
  );
}
