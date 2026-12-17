import * as Clipboard from "expo-clipboard";
import AudioLines from "lucide-react-native/icons/audio-lines";
import Ban from "lucide-react-native/icons/ban";
import Check from "lucide-react-native/icons/check";
import ClipboardIcon from "lucide-react-native/icons/clipboard";
import Info from "lucide-react-native/icons/info";
import RadioIcon from "lucide-react-native/icons/radio";
import RefreshCw from "lucide-react-native/icons/refresh-cw";
import Sparkles from "lucide-react-native/icons/sparkles";
import X from "lucide-react-native/icons/x";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { generateBhavinAiPromptMix } from "@/services/bhavinAi";
import {
  addTrackToBhavinJam,
  type BhavinJamRoomState,
  type BhavinSongDnaData,
  createBhavinJam,
  fetchBhavinJam,
  fetchBhavinSongDna,
} from "@/services/bhavinV5Hub";
import { playTracks } from "@/services/player";
import useBhavinSettings from "@/stores/bhavinSettings";
import type { QueueTrack } from "@/stores/queue";
import { childToTrack } from "@/utils/childToTrack";

interface BhavinSongDnaModalProps {
  visible: boolean;
  track: QueueTrack | null;
  isPlaying: boolean;
  onClose: () => void;
}

type DnaTab = "dna" | "liner" | "jam";

export default function BhavinSongDnaModal({
  visible,
  track,
  isPlaying,
  onClose,
}: BhavinSongDnaModalProps) {
  const [tab, setTab] = useState<DnaTab>("dna");
  const [loading, setLoading] = useState(false);
  const [dna, setDna] = useState<BhavinSongDnaData | null>(null);
  const [radioBusy, setRadioBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const tasteExcludedArtists = useBhavinSettings((s) => s.tasteExcludedArtists);
  const tasteExcludedTrackIds = useBhavinSettings(
    (s) => s.tasteExcludedTrackIds,
  );
  const toggleExcludeTasteArtist = useBhavinSettings(
    (s) => s.toggleExcludeTasteArtist,
  );
  const toggleExcludeTasteTrack = useBhavinSettings(
    (s) => s.toggleExcludeTasteTrack,
  );

  // Spotify Host a Jam / Tidal Live state
  const activeJamCode = useBhavinSettings((s) => s.activeJamCode);
  const activeJamIsHost = useBhavinSettings((s) => s.activeJamIsHost);
  const setActiveJam = useBhavinSettings((s) => s.setActiveJam);
  const clearActiveJam = useBhavinSettings((s) => s.clearActiveJam);
  const [jamInput, setJamInput] = useState("");
  const [jamRoom, setJamRoom] = useState<BhavinJamRoomState | null>(null);
  const [jamBusy, setJamBusy] = useState(false);

  const loadDna = useCallback(async () => {
    if (!track?.title) return;
    setLoading(true);
    try {
      const res = await fetchBhavinSongDna({
        title: track.title,
        artist: track.artist,
        album: track.album,
      });
      setDna(res);
    } finally {
      setLoading(false);
    }
  }, [track?.title, track?.artist, track?.album]);

  const refreshJam = useCallback(async () => {
    if (!activeJamCode) return;
    const state = await fetchBhavinJam(activeJamCode);
    if (state) setJamRoom(state);
  }, [activeJamCode]);

  useEffect(() => {
    if (visible) {
      setStatusMsg(null);
      void loadDna();
      if (activeJamCode) void refreshJam();
    }
  }, [visible, loadDna, activeJamCode, refreshJam]);

  const handleStartTrackRadio = async () => {
    if (!track || radioBusy) return;
    setRadioBusy(true);
    setStatusMsg("Starting Tidal-style Track Radio...");
    try {
      const prompt = `${track.title ?? ""} ${track.artist ?? ""}`.trim();
      const mix = await generateBhavinAiPromptMix(prompt);
      if (mix?.tracks?.length) {
        playTracks(mix.tracks.map(childToTrack), 0, {
          source: { type: "mix", name: `Radio · ${track.title ?? "Mix"}` },
        });
        setStatusMsg(`Playing ${mix.tracks.length} Track Radio Hi-Res songs!`);
        onClose();
      } else {
        setStatusMsg("No radio tracks found for this song.");
      }
    } finally {
      setRadioBusy(false);
    }
  };

  const handleHostJam = async () => {
    setJamBusy(true);
    try {
      const created = await createBhavinJam(
        track
          ? {
              id: track.id,
              title: track.title ?? "Track",
              artist: track.artist ?? "",
              album: track.album,
              artwork: track.artwork,
              url: track.url,
            }
          : null,
        0,
        isPlaying,
      );
      if (created?.code) {
        setActiveJam(created.code, true);
        const room = await fetchBhavinJam(created.code);
        setJamRoom(room);
        await Clipboard.setStringAsync(created.code);
        setStatusMsg(`Jam Room ${created.code} created & copied!`);
      } else {
        setStatusMsg("Could not create Jam room — check ma.bhavin.lat login.");
      }
    } finally {
      setJamBusy(false);
    }
  };

  const handleJoinJam = async () => {
    const code = jamInput.trim().toUpperCase();
    if (!code) return;
    setJamBusy(true);
    try {
      const room = await fetchBhavinJam(code);
      if (room?.ok) {
        setActiveJam(code, false);
        setJamRoom(room);
        setJamInput("");
        setStatusMsg(`Joined ${room.host}'s Jam (${code})!`);
      } else {
        setStatusMsg(`Jam room "${code}" not found.`);
      }
    } finally {
      setJamBusy(false);
    }
  };

  const handleAddToJamQueue = async () => {
    if (!activeJamCode || !track) return;
    const q = await addTrackToBhavinJam(activeJamCode, {
      id: track.id,
      title: track.title ?? "Track",
      artist: track.artist ?? "",
      album: track.album,
      artwork: track.artwork,
      url: track.url,
    });
    if (q && jamRoom) {
      setJamRoom({ ...jamRoom, queue: q });
      setStatusMsg(`Added "${track.title}" to Jam queue!`);
    }
  };

  const isTrackExcluded = track
    ? tasteExcludedTrackIds.includes(track.id)
    : false;
  const isArtistExcluded = track?.artist
    ? tasteExcludedArtists.some(
        (a) => a.toLowerCase() === (track.artist ?? "").toLowerCase(),
      )
    : false;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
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
            backgroundColor: "#11151e",
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 18,
            maxHeight: "88%",
            borderTopWidth: 1.5,
            borderColor: "#10b981",
            gap: 12,
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: "#10b981",
                  fontSize: 10,
                  fontWeight: "900",
                  letterSpacing: 0.7,
                }}
              >
                SPOTIFY SONGDNA · QOBUZ LINER NOTES · X-RAY · JAM
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}
              >
                {track?.title || "Now Playing"}
              </Text>
              <Text
                numberOfLines={1}
                style={{ color: "#9ca3af", fontSize: 12 }}
              >
                {track?.artist || "Select a track to explore SongDNA"}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={{
                padding: 8,
                borderRadius: 999,
                backgroundColor: "#1f2636",
              }}
            >
              <X size={17} color="#fff" />
            </Pressable>
          </View>

          {/* 3-Tab Bar */}
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "#0c0f16",
              borderRadius: 12,
              padding: 4,
              gap: 4,
              borderWidth: 1,
              borderColor: "#232a3b",
            }}
          >
            {(
              [
                { id: "dna", label: "SongDNA & Credits", Icon: Sparkles },
                { id: "liner", label: "Liner Notes & X-Ray", Icon: Info },
                {
                  id: "jam",
                  label: activeJamCode
                    ? `Jam (${activeJamCode})`
                    : "Host a Jam",
                  Icon: RadioIcon,
                },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setTab(id)}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 4,
                    paddingVertical: 8,
                    borderRadius: 9,
                    backgroundColor: active ? "#10b981" : "transparent",
                  }}
                >
                  <Icon size={12} color={active ? "#000" : "#9ca3af"} />
                  <Text
                    numberOfLines={1}
                    style={{
                      color: active ? "#000" : "#e5e7eb",
                      fontSize: 10.5,
                      fontWeight: "800",
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {statusMsg && (
            <View
              style={{
                backgroundColor: "#12352c",
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderWidth: 1,
                borderColor: "#10b981",
              }}
            >
              <Text
                style={{ color: "#6ee7b7", fontSize: 11.5, fontWeight: "700" }}
              >
                {statusMsg}
              </Text>
            </View>
          )}

          <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 16 }}>
            {/* TAB 1: SPOTIFY SONGDNA + TIDAL CREDITS + TRACK RADIO + TASTE EXCLUSION */}
            {tab === "dna" && (
              <>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Pressable
                    onPress={() => void handleStartTrackRadio()}
                    disabled={radioBusy || !track}
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 6,
                      paddingVertical: 11,
                      borderRadius: 12,
                      backgroundColor: "#10b981",
                    }}
                  >
                    {radioBusy ? (
                      <ActivityIndicator size="small" color="#000" />
                    ) : (
                      <AudioLines size={15} color="#000" />
                    )}
                    <Text
                      style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                    >
                      Tidal Track Radio
                    </Text>
                  </Pressable>
                  {track && (
                    <Pressable
                      onPress={() => {
                        toggleExcludeTasteTrack(track.id);
                        setStatusMsg(
                          isTrackExcluded
                            ? "Track included in AI Taste Profile again."
                            : "Excluded track from AI Taste Profile (Spotify control).",
                        );
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        borderRadius: 12,
                        backgroundColor: isTrackExcluded
                          ? "#3b171b"
                          : "#1a202e",
                        borderWidth: 1,
                        borderColor: isTrackExcluded ? "#ef4444" : "#2b3347",
                      }}
                    >
                      <Ban
                        size={14}
                        color={isTrackExcluded ? "#f87171" : "#9ca3af"}
                      />
                      <Text
                        style={{
                          color: isTrackExcluded ? "#f87171" : "#e5e7eb",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        {isTrackExcluded ? "Excluded" : "Exclude Taste"}
                      </Text>
                    </Pressable>
                  )}
                </View>

                {track?.artist && (
                  <Pressable
                    onPress={() => {
                      toggleExcludeTasteArtist(track.artist ?? "");
                      setStatusMsg(
                        isArtistExcluded
                          ? `Restored ${track.artist} in AI Taste Profile.`
                          : `Excluded artist "${track.artist}" from AI DJ & Taste Profile.`,
                      );
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      borderRadius: 10,
                      backgroundColor: "#161b26",
                      borderWidth: 1,
                      borderColor: "#232a3b",
                    }}
                  >
                    <Text
                      style={{
                        color: "#d1d5db",
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      Spotify Taste Profile · {track.artist}
                    </Text>
                    <Text
                      style={{
                        color: isArtistExcluded ? "#f87171" : "#10b981",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      {isArtistExcluded
                        ? "Excluded (Tap to undo)"
                        : "Included ✓"}
                    </Text>
                  </Pressable>
                )}

                {loading ? (
                  <View
                    style={{
                      paddingVertical: 24,
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <ActivityIndicator size="large" color="#10b981" />
                    <Text style={{ color: "#9ca3af", fontSize: 12 }}>
                      Loading SongDNA credits & studio metadata...
                    </Text>
                  </View>
                ) : dna ? (
                  <View style={{ gap: 10 }}>
                    {[
                      { label: "Performers", list: dna.performers },
                      {
                        label: "Songwriters & Composers",
                        list: dna.songwriters,
                      },
                      { label: "Producers & Studio", list: dna.producers },
                    ].map((sec) =>
                      sec.list.length > 0 ? (
                        <View
                          key={sec.label}
                          style={{
                            backgroundColor: "#161b26",
                            borderRadius: 12,
                            padding: 12,
                            borderWidth: 1,
                            borderColor: "#232a3b",
                            gap: 6,
                          }}
                        >
                          <Text
                            style={{
                              color: "#10b981",
                              fontSize: 10.5,
                              fontWeight: "800",
                              textTransform: "uppercase",
                            }}
                          >
                            {sec.label}
                          </Text>
                          <View
                            style={{
                              flexDirection: "row",
                              flexWrap: "wrap",
                              gap: 6,
                            }}
                          >
                            {sec.list.map((name) => (
                              <View
                                key={name}
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 5,
                                  borderRadius: 999,
                                  backgroundColor: "#0e121a",
                                  borderWidth: 1,
                                  borderColor: "#273045",
                                }}
                              >
                                <Text
                                  style={{
                                    color: "#fff",
                                    fontSize: 12,
                                    fontWeight: "700",
                                  }}
                                >
                                  {name}
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ) : null,
                    )}

                    <View
                      style={{
                        backgroundColor: "#161b26",
                        borderRadius: 12,
                        padding: 12,
                        borderWidth: 1,
                        borderColor: "#232a3b",
                        gap: 5,
                      }}
                    >
                      <Text
                        style={{
                          color: "#9ca3af",
                          fontSize: 10.5,
                          fontWeight: "800",
                          textTransform: "uppercase",
                        }}
                      >
                        Master Metadata
                      </Text>
                      <Text style={{ color: "#e5e7eb", fontSize: 12.5 }}>
                        Album: {dna.album || track?.album || "Single"}
                      </Text>
                      {dna.releaseDate ? (
                        <Text style={{ color: "#e5e7eb", fontSize: 12.5 }}>
                          Release Date: {dna.releaseDate}
                        </Text>
                      ) : null}
                      {dna.isrc ? (
                        <Text style={{ color: "#6ee7b7", fontSize: 12 }}>
                          ISRC: {dna.isrc}
                        </Text>
                      ) : null}
                      {dna.genres.length > 0 && (
                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 5,
                            marginTop: 4,
                          }}
                        >
                          {dna.genres.map((g) => (
                            <View
                              key={g}
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 999,
                                backgroundColor: "#12352c",
                              }}
                            >
                              <Text
                                style={{
                                  color: "#6ee7b7",
                                  fontSize: 10.5,
                                  fontWeight: "700",
                                }}
                              >
                                #{g}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  </View>
                ) : null}
              </>
            )}

            {/* TAB 2: QOBUZ DIGITAL LINER NOTES + AMAZON MUSIC X-RAY */}
            {tab === "liner" && (
              <View style={{ gap: 11 }}>
                <View
                  style={{
                    backgroundColor: "#161b26",
                    borderRadius: 14,
                    padding: 14,
                    borderWidth: 1,
                    borderColor: "#232a3b",
                    gap: 6,
                  }}
                >
                  <Text
                    style={{
                      color: "#c084fc",
                      fontSize: 10.5,
                      fontWeight: "900",
                      letterSpacing: 0.6,
                    }}
                  >
                    QOBUZ DIGITAL LINER NOTES & STORY
                  </Text>
                  <Text
                    style={{ color: "#f3f4f6", fontSize: 13, lineHeight: 20 }}
                  >
                    {dna?.linerNotes ||
                      "Loading editorial liner notes and soundtrack story..."}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor: "#161b26",
                    borderRadius: 14,
                    padding: 14,
                    borderWidth: 1,
                    borderColor: "#232a3b",
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      color: "#38bdf8",
                      fontSize: 10.5,
                      fontWeight: "900",
                      letterSpacing: 0.6,
                    }}
                  >
                    AMAZON MUSIC X-RAY INSIGHTS
                  </Text>
                  {(dna?.xrayFacts ?? []).map((fact) => (
                    <View
                      key={fact}
                      style={{
                        flexDirection: "row",
                        gap: 8,
                        alignItems: "flex-start",
                      }}
                    >
                      <Check
                        size={13}
                        color="#38bdf8"
                        style={{ marginTop: 2 }}
                      />
                      <Text
                        style={{
                          color: "#e5e7eb",
                          fontSize: 12.5,
                          flex: 1,
                          lineHeight: 18,
                        }}
                      >
                        {fact}
                      </Text>
                    </View>
                  ))}
                </View>

                {dna?.artistBio && (
                  <View
                    style={{
                      backgroundColor: "#161b26",
                      borderRadius: 14,
                      padding: 14,
                      borderWidth: 1,
                      borderColor: "#232a3b",
                      gap: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 10.5,
                        fontWeight: "900",
                      }}
                    >
                      ABOUT {String(track?.artist || "ARTIST").toUpperCase()}
                    </Text>
                    <Text
                      style={{
                        color: "#d1d5db",
                        fontSize: 12.5,
                        lineHeight: 19,
                      }}
                    >
                      {dna.artistBio}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* TAB 3: SPOTIFY HOST A JAM / TIDAL LIVE SESSION */}
            {tab === "jam" && (
              <View style={{ gap: 12 }}>
                {activeJamCode ? (
                  <View
                    style={{
                      backgroundColor: "#11241e",
                      borderRadius: 14,
                      padding: 14,
                      borderWidth: 1.5,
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
                      <View>
                        <Text
                          style={{
                            color: "#6ee7b7",
                            fontSize: 10.5,
                            fontWeight: "900",
                          }}
                        >
                          LIVE JAM ACTIVE ·{" "}
                          {activeJamIsHost ? "HOSTING" : "LISTENING"}
                        </Text>
                        <Text
                          style={{
                            color: "#fff",
                            fontSize: 22,
                            fontWeight: "900",
                            letterSpacing: 2,
                          }}
                        >
                          {activeJamCode}
                        </Text>
                      </View>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        <Pressable
                          onPress={async () => {
                            await Clipboard.setStringAsync(activeJamCode);
                            setStatusMsg(`Copied Jam Code ${activeJamCode}!`);
                          }}
                          style={{
                            padding: 9,
                            borderRadius: 10,
                            backgroundColor: "#10b981",
                          }}
                        >
                          <ClipboardIcon size={15} color="#000" />
                        </Pressable>
                        <Pressable
                          onPress={() => void refreshJam()}
                          style={{
                            padding: 9,
                            borderRadius: 10,
                            backgroundColor: "#1e293b",
                          }}
                        >
                          <RefreshCw size={15} color="#fff" />
                        </Pressable>
                      </View>
                    </View>

                    <Text style={{ color: "#d1d5db", fontSize: 12 }}>
                      Share code {activeJamCode} with friends using
                      Bhavin-Friends, Desktop, or iPhone/iPad — playback syncs
                      live!
                    </Text>

                    {jamRoom?.listeners?.length ? (
                      <Text
                        style={{
                          color: "#6ee7b7",
                          fontSize: 11.5,
                          fontWeight: "700",
                        }}
                      >
                        Listeners ({jamRoom.listeners.length}):{" "}
                        {jamRoom.listeners.join(", ")}
                      </Text>
                    ) : null}

                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {track && (
                        <Pressable
                          onPress={() => void handleAddToJamQueue()}
                          style={{
                            flex: 1,
                            paddingVertical: 10,
                            borderRadius: 10,
                            backgroundColor: "#10b981",
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: "#000",
                              fontSize: 12,
                              fontWeight: "900",
                            }}
                          >
                            + Add Current Song to Jam Queue
                          </Text>
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => {
                          clearActiveJam();
                          setJamRoom(null);
                          setStatusMsg("Left Jam session.");
                        }}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                          borderRadius: 10,
                          backgroundColor: "#3b171b",
                        }}
                      >
                        <Text
                          style={{
                            color: "#f87171",
                            fontSize: 12,
                            fontWeight: "800",
                          }}
                        >
                          Leave
                        </Text>
                      </Pressable>
                    </View>

                    {jamRoom?.queue?.length ? (
                      <View style={{ gap: 5, marginTop: 4 }}>
                        <Text
                          style={{
                            color: "#9ca3af",
                            fontSize: 10.5,
                            fontWeight: "800",
                          }}
                        >
                          SHARED JAM QUEUE ({jamRoom.queue.length})
                        </Text>
                        {jamRoom.queue.slice(-6).map((q, i) => (
                          <Text
                            key={`${q.id}-${i}`}
                            numberOfLines={1}
                            style={{ color: "#fff", fontSize: 12 }}
                          >
                            {i + 1}. {q.title} — {q.artist}{" "}
                            {q.addedBy ? `(${q.addedBy})` : ""}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ gap: 12 }}>
                    <Pressable
                      onPress={() => void handleHostJam()}
                      disabled={jamBusy}
                      style={{
                        paddingVertical: 14,
                        borderRadius: 14,
                        backgroundColor: "#10b981",
                        alignItems: "center",
                      }}
                    >
                      {jamBusy ? (
                        <ActivityIndicator size="small" color="#000" />
                      ) : (
                        <Text
                          style={{
                            color: "#000",
                            fontSize: 14,
                            fontWeight: "900",
                          }}
                        >
                          Start a Live Jam Session (Host)
                        </Text>
                      )}
                    </Pressable>

                    <View
                      style={{
                        backgroundColor: "#161b26",
                        borderRadius: 14,
                        padding: 14,
                        borderWidth: 1,
                        borderColor: "#232a3b",
                        gap: 8,
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 13,
                          fontWeight: "800",
                        }}
                      >
                        Join a Friend's Jam
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <TextInput
                          value={jamInput}
                          onChangeText={setJamInput}
                          placeholder="Enter 6-char code (e.g. BHV7K2)"
                          placeholderTextColor="#6b7280"
                          autoCapitalize="characters"
                          style={{
                            flex: 1,
                            backgroundColor: "#0e1015",
                            color: "#fff",
                            borderRadius: 10,
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            fontSize: 13,
                            borderWidth: 1,
                            borderColor: "#252b3b",
                          }}
                        />
                        <Pressable
                          onPress={() => void handleJoinJam()}
                          disabled={jamBusy || !jamInput.trim()}
                          style={{
                            paddingHorizontal: 16,
                            borderRadius: 10,
                            backgroundColor: "#10b981",
                            justifyContent: "center",
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{
                              color: "#000",
                              fontSize: 12.5,
                              fontWeight: "900",
                            }}
                          >
                            Join
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
