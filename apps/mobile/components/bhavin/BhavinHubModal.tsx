import Globe from "lucide-react-native/icons/globe";
import Info from "lucide-react-native/icons/info";
import Power from "lucide-react-native/icons/power";
import RadioIcon from "lucide-react-native/icons/radio";
import Volume1 from "lucide-react-native/icons/volume-1";
import Volume2 from "lucide-react-native/icons/volume-2";
import VolumeX from "lucide-react-native/icons/volume-x";
import X from "lucide-react-native/icons/x";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isBhavinAdminUser } from "@/config/bhavinEdition";
import { BHAVIN_MA_ORIGIN } from "@/config/bhavinServers";
import { BhavinWebView } from "@/modules/bhavin-webview";
import {
  type BhavinEnrichResponse,
  type BhavinIrScript,
  fetchBhavinEnrichment,
  triggerBhavinIr,
} from "@/services/bhavinMa";
import useAuth from "@/stores/auth";
import type { QueueTrack } from "@/stores/queue";

interface BhavinHubModalProps {
  visible: boolean;
  track: QueueTrack | null;
  initialTab?: "info" | "ir" | "web";
  onClose: () => void;
}

export default function BhavinHubModal({
  visible,
  track,
  initialTab = "info",
  onClose,
}: BhavinHubModalProps) {
  const insets = useSafeAreaInsets();
  const authUsername = useAuth((s) => s.username);
  const isAdmin = isBhavinAdminUser(authUsername);
  const [tab, setTab] = useState<"info" | "ir" | "web">(
    initialTab === "ir" && !isAdmin ? "info" : initialTab,
  );
  const [loading, setLoading] = useState(false);
  const [enrich, setEnrich] = useState<BhavinEnrichResponse | null>(null);
  const [irStatus, setIrStatus] = useState<string | null>(null);
  const [irBusy, setIrBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setTab(initialTab === "ir" && !isAdmin ? "info" : initialTab);
      setIrStatus(null);
    }
  }, [visible, initialTab, isAdmin]);

  useEffect(() => {
    if (!visible || tab !== "info" || !track?.title) return;
    let cancelled = false;
    setLoading(true);
    fetchBhavinEnrichment({
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
    })
      .then((res) => {
        if (!cancelled) setEnrich(res);
      })
      .catch(() => {
        if (!cancelled) setEnrich(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    visible,
    tab,
    track?.title,
    track?.artist,
    track?.album,
    track?.duration,
  ]);

  const sendIr = async (script: BhavinIrScript, label: string, repeat = 1) => {
    setIrBusy(true);
    setIrStatus(`Sending ${label}...`);
    const res = await triggerBhavinIr(script, repeat);
    setIrStatus(res.ok ? `Sent: ${label}` : (res.error ?? "IR command failed"));
    setIrBusy(false);
  };

  const tabButton = (
    id: "info" | "ir" | "web",
    label: string,
    icon: React.ReactNode,
  ) => {
    const active = tab === id;
    return (
      <Pressable
        onPress={() => setTab(id)}
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          paddingVertical: 10,
          borderRadius: 10,
          backgroundColor: active ? "#10b981" : "#181c26",
        }}
      >
        {icon}
        <Text
          style={{
            color: active ? "#000" : "#e5e7eb",
            fontWeight: "700",
            fontSize: 13,
          }}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#0e1015",
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        }}
      >
        {/* Top Bar */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderBottomColor: "#1f2430",
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#fff", fontSize: 17, fontWeight: "700" }}>
              Bhavin MA Hub
            </Text>
            <Text numberOfLines={1} style={{ color: "#9ca3af", fontSize: 12 }}>
              {track?.title
                ? `${track.title}${track.artist ? ` · ${track.artist}` : ""}`
                : "ma.bhavin.lat"}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={{
              padding: 8,
              borderRadius: 999,
              backgroundColor: "#1f2430",
            }}
          >
            <X size={20} color="#fff" />
          </Pressable>
        </View>

        {/* Tab Strip */}
        <View
          style={{
            flexDirection: "row",
            gap: 8,
            paddingHorizontal: 16,
            paddingVertical: 10,
          }}
        >
          {tabButton(
            "info",
            "Song Info",
            <Info size={15} color={tab === "info" ? "#000" : "#e5e7eb"} />,
          )}
          {isAdmin &&
            tabButton(
              "ir",
              "Amp IR",
              <RadioIcon size={15} color={tab === "ir" ? "#000" : "#e5e7eb"} />,
            )}
          {tabButton(
            "web",
            "Full MA",
            <Globe size={15} color={tab === "web" ? "#000" : "#e5e7eb"} />,
          )}
        </View>

        {/* Tab 1: Song / Movie / Artist Info & Lyrics */}
        {tab === "info" && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, gap: 14 }}
          >
            {loading ? (
              <View style={{ paddingVertical: 40, alignItems: "center" }}>
                <ActivityIndicator size="large" color="#10b981" />
                <Text style={{ color: "#9ca3af", marginTop: 10 }}>
                  Loading Movie, Song & Artist info...
                </Text>
              </View>
            ) : !track ? (
              <Text style={{ color: "#9ca3af" }}>
                Play any track or radio station to view Song, Movie, Artist info
                and Synced Lyrics.
              </Text>
            ) : (
              <>
                {enrich?.movie_info?.extract && (
                  <View
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 12,
                        fontWeight: "700",
                        textTransform: "uppercase",
                      }}
                    >
                      Movie · {enrich.movie_info.title ?? enrich.movie}
                    </Text>
                    <Text
                      style={{ color: "#e5e7eb", fontSize: 14, lineHeight: 20 }}
                    >
                      {enrich.movie_info.extract}
                    </Text>
                  </View>
                )}

                {enrich?.song_info?.extract && (
                  <View
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 12,
                        fontWeight: "700",
                        textTransform: "uppercase",
                      }}
                    >
                      About Song · {enrich.song_info.title ?? track.title}
                    </Text>
                    <Text
                      style={{ color: "#e5e7eb", fontSize: 14, lineHeight: 20 }}
                    >
                      {enrich.song_info.extract}
                    </Text>
                  </View>
                )}

                {(enrich?.artist_info?.bio || enrich?.artist_info?.extract) && (
                  <View
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 12,
                        fontWeight: "700",
                        textTransform: "uppercase",
                      }}
                    >
                      Artist · {enrich.artist_info.name ?? track.artist}
                    </Text>
                    <Text
                      style={{ color: "#e5e7eb", fontSize: 14, lineHeight: 20 }}
                    >
                      {enrich.artist_info.bio ?? enrich.artist_info.extract}
                    </Text>
                  </View>
                )}

                {(enrich?.lyrics?.plain || enrich?.lyrics?.synced) && (
                  <View
                    style={{
                      backgroundColor: "#161922",
                      borderRadius: 12,
                      padding: 14,
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 12,
                        fontWeight: "700",
                        textTransform: "uppercase",
                      }}
                    >
                      Lyrics
                    </Text>
                    <Text
                      style={{ color: "#e5e7eb", fontSize: 14, lineHeight: 22 }}
                    >
                      {enrich.lyrics.plain ||
                        (enrich.lyrics.synced ?? "").replace(
                          /\[\d+:\d+(?:\.\d+)?\]\s*/g,
                          "",
                        )}
                    </Text>
                  </View>
                )}

                {!enrich?.movie_info?.extract &&
                  !enrich?.song_info?.extract &&
                  !enrich?.artist_info?.bio &&
                  !enrich?.artist_info?.extract &&
                  !enrich?.lyrics?.plain &&
                  !enrich?.lyrics?.synced && (
                    <Text style={{ color: "#9ca3af", fontSize: 14 }}>
                      No Wikipedia summary or lyrics found yet for &ldquo;
                      {track.title}&rdquo;. Try the Full MA tab for live Radio
                      lyrics & multi-room controls.
                    </Text>
                  )}
              </>
            )}
          </ScrollView>
        )}

        {/* Tab 2: Azatom Hi-Fi Amp & ViewSonic Projector IR Remote */}
        {tab === "ir" && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, gap: 16 }}
          >
            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 14,
                padding: 16,
                gap: 12,
              }}
            >
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>
                Azatom Hi-Fi Amplifier
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  disabled={irBusy}
                  onPress={() => void sendIr("azatom_on", "Azatom ON")}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#10b981",
                  }}
                >
                  <Power size={18} color="#000" />
                  <Text style={{ color: "#000", fontWeight: "700" }}>
                    Power ON
                  </Text>
                </Pressable>
                <Pressable
                  disabled={irBusy}
                  onPress={() => void sendIr("azatom_off", "Azatom OFF")}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#ef4444",
                  }}
                >
                  <Power size={18} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700" }}>
                    Power OFF
                  </Text>
                </Pressable>
              </View>

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  disabled={irBusy}
                  onPress={() =>
                    void sendIr("azatom_volume_down", "Volume -", 2)
                  }
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#242938",
                  }}
                >
                  <Volume1 size={18} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700" }}>
                    Vol -
                  </Text>
                </Pressable>
                <Pressable
                  disabled={irBusy}
                  onPress={() => void sendIr("azatom_mute", "Mute")}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#242938",
                  }}
                >
                  <VolumeX size={18} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700" }}>Mute</Text>
                </Pressable>
                <Pressable
                  disabled={irBusy}
                  onPress={() => void sendIr("azatom_volume_up", "Volume +", 2)}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#242938",
                  }}
                >
                  <Volume2 size={18} color="#fff" />
                  <Text style={{ color: "#fff", fontWeight: "700" }}>
                    Vol +
                  </Text>
                </Pressable>
              </View>

              <Pressable
                disabled={irBusy}
                onPress={() => void sendIr("azatom_source", "Switch Source")}
                style={{
                  paddingVertical: 13,
                  borderRadius: 10,
                  backgroundColor: "#1f2430",
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "#fff", fontWeight: "700" }}>
                  Switch Input Source (BT / Optical / AUX)
                </Text>
              </Pressable>
            </View>

            <View
              style={{
                backgroundColor: "#161922",
                borderRadius: 14,
                padding: 16,
                gap: 12,
              }}
            >
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700" }}>
                ViewSonic Projector
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  disabled={irBusy}
                  onPress={() => void sendIr("viewsonic_on", "Projector ON")}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#3b82f6",
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: "#fff", fontWeight: "700" }}>
                    Projector ON
                  </Text>
                </Pressable>
                <Pressable
                  disabled={irBusy}
                  onPress={() => void sendIr("viewsonic_off", "Projector OFF")}
                  style={{
                    flex: 1,
                    paddingVertical: 14,
                    borderRadius: 10,
                    backgroundColor: "#242938",
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: "#fff", fontWeight: "700" }}>
                    Projector OFF
                  </Text>
                </Pressable>
              </View>
            </View>

            {irStatus && (
              <View
                style={{
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: "#181c26",
                }}
              >
                <Text
                  style={{
                    color: "#10b981",
                    textAlign: "center",
                    fontWeight: "600",
                  }}
                >
                  {irStatus}
                </Text>
              </View>
            )}
          </ScrollView>
        )}

        {/* Tab 3: Full ma.bhavin.lat Embedded Web Hub */}
        {tab === "web" && (
          <View style={{ flex: 1, backgroundColor: "#000" }}>
            <BhavinWebView
              style={{ flex: 1, width: "100%", height: "100%" }}
              url={BHAVIN_MA_ORIGIN}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}
