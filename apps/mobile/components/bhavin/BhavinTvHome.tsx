import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import Download from "lucide-react-native/icons/download";
import Globe from "lucide-react-native/icons/globe";
import ListVideo from "lucide-react-native/icons/list-video";
import Music from "lucide-react-native/icons/music";
import Radio from "lucide-react-native/icons/radio";
import Search from "lucide-react-native/icons/search";
import Settings from "lucide-react-native/icons/settings";
import Trophy from "lucide-react-native/icons/trophy";
import Tv from "lucide-react-native/icons/tv";
import { type ReactNode, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type TvTile = {
  id: string;
  title: string;
  subtitle: string;
  icon: (props: { color: string; size: number }) => ReactNode;
  href: Href;
  accent: string;
};

const TILES: TvTile[] = [
  {
    id: "live",
    title: "Live TV",
    subtitle: "All channels · categories · EPG",
    icon: (p) => <Tv {...p} />,
    href: "/(app)/(tabs)/watch?mode=livetv" as Href,
    accent: "#10b981",
  },
  {
    id: "cinema",
    title: "Cinema",
    subtitle: "4K movies · auto-switcher · subtitles",
    icon: (p) => <Clapperboard {...p} />,
    href: "/(app)/(tabs)/watch?mode=cinema" as Href,
    accent: "#8b5cf6",
  },
  {
    id: "sports",
    title: "Sports Hub",
    subtitle: "Live scores · highlights · reminders",
    icon: (p) => <Trophy {...p} />,
    href: "/(app)/(tabs)/watch?mode=sports" as Href,
    accent: "#f59e0b",
  },
  {
    id: "multiview",
    title: "Multiview",
    subtitle: "2× · 4× · 6× · 9× · 1+5 studio",
    icon: (p) => <ListVideo {...p} />,
    href: "/(app)/(tabs)/watch?mode=multiview" as Href,
    accent: "#06b6d4",
  },
  {
    id: "epg",
    title: "TV Guide",
    subtitle: "24-hour EPG grid",
    icon: (p) => <Radio {...p} />,
    href: "/(app)/(tabs)/watch?mode=epg" as Href,
    accent: "#ec4899",
  },
  {
    id: "dvr",
    title: "DVR & Recordings",
    subtitle: "Cloud DVR · schedule · records",
    icon: (p) => <Download {...p} />,
    href: "/(app)/(tabs)/watch?mode=dvr" as Href,
    accent: "#ef4444",
  },
  {
    id: "dashboard",
    title: "Dashboard",
    subtitle: "Trakt stats · history · watchlist",
    icon: (p) => <ChartColumn {...p} />,
    href: "/(app)/(tabs)/watch?mode=dashboard" as Href,
    accent: "#38bdf8",
  },
  {
    id: "music",
    title: "Music & Bollywood 50",
    subtitle: "Playlists on top · Hi-Res · AI DJ",
    icon: (p) => <Music {...p} />,
    href: "/(app)/(tabs)/(home)" as Href,
    accent: "#22c55e",
  },
  {
    id: "search",
    title: "Search",
    subtitle: "Voice search · songs · movies · TV",
    icon: (p) => <Search {...p} />,
    href: "/(app)/(tabs)/(search)" as Href,
    accent: "#3b82f6",
  },
  {
    id: "servers",
    title: "Servers & Settings",
    subtitle: "Playlists · VPN · devices · sync",
    icon: (p) => <Settings {...p} />,
    href: "/(app)/(tabs)/servers" as Href,
    accent: "#94a3b8",
  },
];

export default function BhavinTvHome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState<string>("live");

  return (
    <View style={[styles.root, { paddingTop: insets.top + 18 }]}>
      <View style={styles.header}>
        <Image
          source={require("../../assets/images/icon.png")}
          style={styles.logo}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>BHAVIN</Text>
          <Text style={styles.tagline}>
            Live TV · Cinema · Music · DVR · VPN — one premium TV app
          </Text>
        </View>
        <Pressable
          focusable
          onFocus={() => setFocused("globe")}
          onPress={() => router.push("/(app)/(tabs)/(library)" as Href)}
          style={[
            styles.miniPill,
            focused === "globe" && styles.miniPillFocused,
          ]}
        >
          <Globe color="#cbd5e1" size={16} />
          <Text style={styles.miniPillText}>Library</Text>
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1, marginTop: 18 }}
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
      >
        {TILES.map((tile, index) => {
          const isFocused = focused === tile.id;
          return (
            <Pressable
              key={tile.id}
              focusable
              hasTVPreferredFocus={index === 0}
              onFocus={() => setFocused(tile.id)}
              onPress={() => router.push(tile.href)}
              style={[
                styles.tile,
                isFocused && {
                  borderColor: tile.accent,
                  backgroundColor: "rgba(16, 185, 129, 0.12)",
                  transform: [{ scale: 1.03 }],
                },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: `${tile.accent}22` },
                ]}
              >
                {tile.icon({ color: tile.accent, size: 34 })}
              </View>
              <Text style={styles.tileTitle}>{tile.title}</Text>
              <Text style={styles.tileSub}>{tile.subtitle}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.footer}>
        D-Pad: move · OK: open · CH+/CH-: change channel in player · Menu:
        channel list / cursor
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#050b12",
    paddingHorizontal: 34,
    paddingBottom: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  logo: {
    width: 58,
    height: 58,
    borderRadius: 14,
  },
  brand: {
    color: "#ffffff",
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: 2,
  },
  tagline: {
    color: "#94a3b8",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  miniPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "#1e293b",
    backgroundColor: "#0b1420",
  },
  miniPillFocused: {
    borderColor: "#10b981",
    backgroundColor: "#12352c",
  },
  miniPillText: {
    color: "#e2e8f0",
    fontSize: 13,
    fontWeight: "800",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    paddingBottom: 22,
  },
  tile: {
    width: "31.7%",
    minHeight: 150,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#1e293b",
    backgroundColor: "#0b1420",
    padding: 18,
    justifyContent: "center",
    gap: 8,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  tileTitle: {
    color: "#ffffff",
    fontSize: 19,
    fontWeight: "900",
  },
  tileSub: {
    color: "#94a3b8",
    fontSize: 12,
    fontWeight: "600",
  },
  footer: {
    color: "#64748b",
    fontSize: 11.5,
    fontWeight: "700",
    textAlign: "center",
  },
});
