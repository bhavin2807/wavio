import Check from "lucide-react-native/icons/check";
import EyeOff from "lucide-react-native/icons/eye-off";
import FolderPlus from "lucide-react-native/icons/folder-plus";
import Play from "lucide-react-native/icons/play";
import Save from "lucide-react-native/icons/save";
import Search from "lucide-react-native/icons/search";
import Trash2 from "lucide-react-native/icons/trash-2";
import User from "lucide-react-native/icons/user";
import X from "lucide-react-native/icons/x";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type {
  BhavinCinemaCard,
  BhavinCinemaPerson,
  BhavinIptvChannel,
  BhavinIptvGroup,
} from "@/services/bhavinMediaHub";
import type {
  BhavinMultiviewLayout,
  BhavinMultiviewPreset,
} from "@/stores/bhavinSettings";

// ============================================================================
// 1. CREATE NEW CATEGORY & MULTI-ADD CHANNELS MODAL (TiviMate / iMPlayer)
// ============================================================================
export function BhavinCategoryBuilderModal({
  visible,
  channels,
  existingFolders,
  onSaveFolder,
  onDeleteFolder,
  onClose,
}: {
  visible: boolean;
  channels: BhavinIptvChannel[];
  existingFolders: Record<string, string[]>;
  onSaveFolder: (name: string, channelIds: string[]) => void;
  onDeleteFolder: (name: string) => void;
  onClose: () => void;
}) {
  const [folderName, setFolderName] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQ, setSearchQ] = useState("");

  useEffect(() => {
    if (visible) {
      setSearchQ("");
    }
  }, [visible]);

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    if (!q) return channels.slice(0, 120);
    return channels
      .filter((c) => `${c.name} ${c.group}`.toLowerCase().includes(q))
      .slice(0, 120);
  }, [channels, searchQ]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSave = () => {
    const clean = folderName.trim();
    if (!clean) return;
    onSaveFolder(clean, selectedIds);
    setFolderName("");
    setSelectedIds([]);
    onClose();
  };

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
          backgroundColor: "rgba(0,0,0,0.82)",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            height: "86%",
            backgroundColor: "#11151e",
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 16,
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
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 7 }}
            >
              <FolderPlus size={18} color="#10b981" />
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
                Create Category & Add Channels
              </Text>
            </View>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={20} color="#fff" />
            </Pressable>
          </View>

          {/* Existing custom categories quick edit/delete */}
          {Object.keys(existingFolders).length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 6 }}
            >
              {Object.entries(existingFolders).map(([fname, fids]) => (
                <View
                  key={fname}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: "#1a2232",
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: "#2e3950",
                  }}
                >
                  <Pressable
                    onPress={() => {
                      setFolderName(fname);
                      setSelectedIds(fids);
                    }}
                  >
                    <Text
                      style={{
                        color: "#e5e7eb",
                        fontSize: 11,
                        fontWeight: "800",
                      }}
                    >
                      📁 {fname} ({fids.length})
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => onDeleteFolder(fname)} hitSlop={6}>
                    <Trash2 size={12} color="#f87171" />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}

          <TextInput
            value={folderName}
            onChangeText={setFolderName}
            placeholder="Category name (e.g. My Cricket, Family Gujarati, Top News)..."
            placeholderTextColor="#6b7280"
            style={{
              backgroundColor: "#181d28",
              color: "#fff",
              borderRadius: 11,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 13.5,
              borderWidth: 1,
              borderColor: "#2a3347",
            }}
          />

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#181d28",
              borderRadius: 11,
              paddingHorizontal: 10,
              borderWidth: 1,
              borderColor: "#242c3e",
            }}
          >
            <Search size={14} color="#9ca3af" />
            <TextInput
              value={searchQ}
              onChangeText={setSearchQ}
              placeholder="Search channels to add..."
              placeholderTextColor="#6b7280"
              style={{
                flex: 1,
                color: "#fff",
                fontSize: 13,
                paddingVertical: 8,
                paddingHorizontal: 8,
              }}
            />
            {searchQ ? (
              <Pressable onPress={() => setSearchQ("")}>
                <X size={14} color="#9ca3af" />
              </Pressable>
            ) : null}
          </View>

          <Text style={{ color: "#10b981", fontSize: 11.5, fontWeight: "800" }}>
            {selectedIds.length} channel{selectedIds.length === 1 ? "" : "s"}{" "}
            selected · Tap channels below to add/remove
          </Text>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 6 }}>
            {filtered.map((ch) => {
              const picked = selectedIds.includes(ch.id);
              return (
                <Pressable
                  key={ch.id}
                  onPress={() => toggleId(ch.id)}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    borderRadius: 10,
                    backgroundColor: picked ? "#12352c" : "#161b26",
                    borderWidth: 1,
                    borderColor: picked ? "#10b981" : "#242c3e",
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text
                      numberOfLines={1}
                      style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}
                    >
                      {ch.name}
                    </Text>
                    <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                      {ch.group}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      backgroundColor: picked ? "#10b981" : "#242c3e",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {picked && <Check size={14} color="#000" />}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={handleSave}
            disabled={!folderName.trim()}
            style={{
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: folderName.trim() ? "#10b981" : "#1f2937",
              alignItems: "center",
            }}
          >
            <Text
              style={{
                color: folderName.trim() ? "#000" : "#6b7280",
                fontSize: 13.5,
                fontWeight: "900",
              }}
            >
              Save Category "{folderName.trim() || "..."}" ({selectedIds.length}
              )
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// ============================================================================
// 2. MULTI-HIDE CATEGORIES & MULTI-HIDE CHANNELS MANAGER (TiviMate / MyTVOnline+)
// ============================================================================
export function BhavinMultiHideModal({
  visible,
  groups,
  allChannels,
  hiddenGroups,
  hiddenChannelNames,
  onToggleHideGroup,
  onToggleHideChannel,
  onResetAll,
  onClose,
}: {
  visible: boolean;
  groups: BhavinIptvGroup[];
  allChannels: BhavinIptvChannel[];
  hiddenGroups: string[];
  hiddenChannelNames: string[];
  onToggleHideGroup: (group: string) => void;
  onToggleHideChannel: (name: string) => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"groups" | "channels">("groups");
  const [q, setQ] = useState("");

  const filteredChannels = useMemo(() => {
    const query = q.trim().toLowerCase();
    const isHidden = (c: BhavinIptvChannel) =>
      hiddenChannelNames.some((n) => n.toLowerCase() === c.name.toLowerCase());
    const list = query
      ? allChannels.filter((c) =>
          `${c.name} ${c.group}`.toLowerCase().includes(query),
        )
      : allChannels;
    return [...list]
      .sort((a, b) => Number(isHidden(b)) - Number(isHidden(a)))
      .slice(0, 150);
  }, [allChannels, q, hiddenChannelNames]);

  const filteredGroups = useMemo(() => {
    const query = q.trim().toLowerCase();
    const list = query
      ? groups.filter((g) => g.name.toLowerCase().includes(query))
      : groups;
    return [...list].sort(
      (a, b) =>
        Number(hiddenGroups.includes(b.name)) -
        Number(hiddenGroups.includes(a.name)),
    );
  }, [groups, q, hiddenGroups]);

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
          backgroundColor: "rgba(0,0,0,0.82)",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            height: "84%",
            backgroundColor: "#11151e",
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 16,
            paddingBottom: 16 + insets.bottom,
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
            borderTopWidth: 1.5,
            borderColor: "#f59e0b",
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
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 7 }}
            >
              <EyeOff size={18} color="#f59e0b" />
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
                Multi-Hide Categories & Channels
              </Text>
            </View>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={20} color="#fff" />
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => setTab("groups")}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: tab === "groups" ? "#f59e0b" : "#1a202e",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  color: tab === "groups" ? "#000" : "#e5e7eb",
                  fontSize: 12,
                  fontWeight: "900",
                }}
              >
                Categories ({hiddenGroups.length} hidden)
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab("channels")}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                backgroundColor: tab === "channels" ? "#f59e0b" : "#1a202e",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  color: tab === "channels" ? "#000" : "#e5e7eb",
                  fontSize: 12,
                  fontWeight: "900",
                }}
              >
                Channels ({hiddenChannelNames.length} hidden)
              </Text>
            </Pressable>
          </View>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#181d28",
              borderRadius: 11,
              paddingHorizontal: 10,
              borderWidth: 1,
              borderColor: "#242c3e",
            }}
          >
            <Search size={14} color="#9ca3af" />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder={
                tab === "groups"
                  ? "Search categories to hide/unhide..."
                  : "Search channels to hide/unhide..."
              }
              placeholderTextColor="#6b7280"
              style={{
                flex: 1,
                color: "#fff",
                fontSize: 13,
                paddingVertical: 8,
                paddingHorizontal: 8,
              }}
            />
            {q ? (
              <Pressable onPress={() => setQ("")}>
                <X size={14} color="#9ca3af" />
              </Pressable>
            ) : null}
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 6 }}>
            {tab === "groups"
              ? filteredGroups.map((g) => {
                  const isHidden = hiddenGroups.includes(g.name);
                  return (
                    <Pressable
                      key={g.name}
                      onPress={() => onToggleHideGroup(g.name)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        borderRadius: 10,
                        backgroundColor: isHidden ? "#2b1619" : "#161b26",
                        borderWidth: 1,
                        borderColor: isHidden ? "#ef4444" : "#242c3e",
                      }}
                    >
                      <Text
                        style={{
                          color: isHidden ? "#fca5a5" : "#fff",
                          fontSize: 13,
                          fontWeight: "800",
                        }}
                      >
                        {g.name} ({g.count})
                      </Text>
                      <Text
                        style={{
                          color: isHidden ? "#f87171" : "#10b981",
                          fontSize: 11,
                          fontWeight: "900",
                        }}
                      >
                        {isHidden ? "HIDDEN" : "VISIBLE"}
                      </Text>
                    </Pressable>
                  );
                })
              : filteredChannels.map((c) => {
                  const isHidden = hiddenChannelNames.some(
                    (n) => n.toLowerCase() === c.name.toLowerCase(),
                  );
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => onToggleHideChannel(c.name)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: isHidden ? "#2b1619" : "#161b26",
                        borderWidth: 1,
                        borderColor: isHidden ? "#ef4444" : "#242c3e",
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: isHidden ? "#fca5a5" : "#fff",
                            fontSize: 13,
                            fontWeight: "700",
                          }}
                        >
                          {c.name}
                        </Text>
                        <Text style={{ color: "#9ca3af", fontSize: 10.5 }}>
                          {c.group}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: isHidden ? "#f87171" : "#10b981",
                          fontSize: 10.5,
                          fontWeight: "900",
                        }}
                      >
                        {isHidden ? "HIDDEN" : "VISIBLE"}
                      </Text>
                    </Pressable>
                  );
                })}
          </ScrollView>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={onResetAll}
              style={{
                flex: 1,
                paddingVertical: 11,
                borderRadius: 12,
                backgroundColor: "#1f2937",
                alignItems: "center",
              }}
            >
              <Text
                style={{ color: "#f87171", fontSize: 12.5, fontWeight: "800" }}
              >
                Unhide All
              </Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              style={{
                flex: 1.5,
                paddingVertical: 11,
                borderRadius: 12,
                backgroundColor: "#10b981",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#000", fontSize: 13, fontWeight: "900" }}>
                Done
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ============================================================================
// 3. SAVE & MANAGE UP TO 20 MULTIVIEW CHANNEL SETUPS MODAL
// ============================================================================
export function BhavinSaveMultiviewModal({
  visible,
  currentLayout,
  currentSlots,
  presets,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  onClose,
}: {
  visible: boolean;
  currentLayout: BhavinMultiviewLayout;
  currentSlots: (BhavinIptvChannel | null)[];
  presets: BhavinMultiviewPreset[];
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: BhavinMultiviewPreset) => void;
  onDeletePreset: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const activeNames = currentSlots
    .slice(0, currentLayout === "9" ? 9 : 6)
    .filter((c): c is BhavinIptvChannel => Boolean(c))
    .map((c) => c.name);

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
          backgroundColor: "rgba(0,0,0,0.82)",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            maxHeight: "84%",
            backgroundColor: "#11151e",
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 16,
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
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 7 }}
            >
              <Save size={18} color="#10b981" />
              <Text style={{ color: "#fff", fontSize: 16, fontWeight: "900" }}>
                Saved Multiview Setups ({presets.length}/20)
              </Text>
            </View>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={20} color="#fff" />
            </Pressable>
          </View>

          <View
            style={{
              backgroundColor: "#161d2b",
              borderRadius: 12,
              padding: 11,
              borderWidth: 1,
              borderColor: "#263147",
              gap: 8,
            }}
          >
            <Text style={{ color: "#6ee7b7", fontSize: 11, fontWeight: "800" }}>
              CURRENT ({currentLayout} LAYOUT):{" "}
              {activeNames.slice(0, 4).join(" · ")}
              {activeNames.length > 4 ? ` +${activeNames.length - 4}` : ""}
            </Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Name this lineup (e.g. IPL + News 1+5)..."
                placeholderTextColor="#6b7280"
                style={{
                  flex: 1,
                  backgroundColor: "#0e121a",
                  color: "#fff",
                  borderRadius: 10,
                  paddingHorizontal: 11,
                  paddingVertical: 9,
                  fontSize: 13,
                }}
              />
              <Pressable
                onPress={() => {
                  const label =
                    name.trim() ||
                    `${currentLayout} Setup #${presets.length + 1}`;
                  onSavePreset(label);
                  setName("");
                }}
                style={{
                  paddingHorizontal: 14,
                  justifyContent: "center",
                  borderRadius: 10,
                  backgroundColor: "#10b981",
                }}
              >
                <Text
                  style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                >
                  Save
                </Text>
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={{ gap: 7, paddingBottom: 18 }}>
            {presets.length === 0 ? (
              <Text
                style={{
                  color: "#9ca3af",
                  fontSize: 12,
                  textAlign: "center",
                  paddingVertical: 18,
                }}
              >
                Save up to 20 custom Multiview channel lineups here! They sync
                automatically with your Nuvio Cloud account.
              </Text>
            ) : (
              presets.map((p) => (
                <View
                  key={p.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "#161b26",
                    borderRadius: 12,
                    padding: 12,
                    borderWidth: 1,
                    borderColor: "#242c3e",
                    gap: 8,
                  }}
                >
                  <Pressable
                    onPress={() => {
                      onLoadPreset(p);
                      onClose();
                    }}
                    style={{ flex: 1, gap: 2 }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontSize: 13.5,
                        fontWeight: "800",
                      }}
                    >
                      {p.name}
                    </Text>
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 10.5,
                        fontWeight: "700",
                      }}
                    >
                      {p.layout} Layout · {p.channelIds.filter(Boolean).length}{" "}
                      channels · Tap to Load
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      onLoadPreset(p);
                      onClose();
                    }}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: "#12352c",
                    }}
                  >
                    <Text
                      style={{
                        color: "#10b981",
                        fontSize: 11,
                        fontWeight: "900",
                      }}
                    >
                      Load
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onDeletePreset(p.id)}
                    hitSlop={8}
                    style={{ padding: 5 }}
                  >
                    <Trash2 size={15} color="#f87171" />
                  </Pressable>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ============================================================================
// 4. ACTOR PROFILE & COMPLETE FILMOGRAPHY MODAL (OFFICIAL NUVIO STYLE!)
// ============================================================================
export function BhavinActorFilmographyModal({
  visible,
  loading,
  person,
  actorNameFallback,
  onSelectCredit,
  onClose,
}: {
  visible: boolean;
  loading: boolean;
  person: BhavinCinemaPerson | null;
  actorNameFallback: string;
  onSelectCredit: (card: BhavinCinemaCard) => void;
  onClose: () => void;
}) {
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
          backgroundColor: "rgba(0,0,0,0.85)",
          justifyContent: "flex-end",
        }}
      >
        <View
          style={{
            height: "88%",
            backgroundColor: "#0f1219",
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 16,
            borderTopWidth: 1.5,
            borderColor: "#10b981",
            gap: 12,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <User size={18} color="#10b981" />
              <Text style={{ color: "#fff", fontSize: 17, fontWeight: "900" }}>
                {person?.name || actorNameFallback}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={{
                padding: 7,
                borderRadius: 999,
                backgroundColor: "#1e2433",
              }}
            >
              <X size={18} color="#fff" />
            </Pressable>
          </View>

          {loading ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
              }}
            >
              <ActivityIndicator size="large" color="#10b981" />
              <Text style={{ color: "#9ca3af", fontSize: 12.5 }}>
                Loading actor bio & filmography...
              </Text>
            </View>
          ) : !person ? (
            <Text style={{ color: "#9ca3af", paddingVertical: 20 }}>
              Could not load actor profile right now.
            </Text>
          ) : (
            <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 28 }}>
              <View style={{ flexDirection: "row", gap: 12 }}>
                {person.photo ? (
                  <Image
                    source={{ uri: person.photo }}
                    style={{
                      width: 96,
                      height: 128,
                      borderRadius: 12,
                      backgroundColor: "#1c2231",
                    }}
                  />
                ) : (
                  <View
                    style={{
                      width: 96,
                      height: 128,
                      borderRadius: 12,
                      backgroundColor: "#1c2231",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <User size={32} color="#6b7280" />
                  </View>
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={{
                      color: "#10b981",
                      fontSize: 11.5,
                      fontWeight: "800",
                    }}
                  >
                    {person.knownFor}
                    {person.birthday ? ` · Born ${person.birthday}` : ""}
                  </Text>
                  {person.placeOfBirth ? (
                    <Text style={{ color: "#9ca3af", fontSize: 11 }}>
                      {person.placeOfBirth}
                    </Text>
                  ) : null}
                  {person.biography ? (
                    <Text
                      numberOfLines={5}
                      style={{
                        color: "#d1d5db",
                        fontSize: 11.5,
                        lineHeight: 16,
                      }}
                    >
                      {person.biography}
                    </Text>
                  ) : null}
                </View>
              </View>

              <Text
                style={{
                  color: "#fff",
                  fontSize: 14,
                  fontWeight: "900",
                }}
              >
                Movies & Series ({person.credits.length}) · Tap any to Stream 4K
              </Text>

              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                {person.credits.map((c) => (
                  <Pressable
                    key={`${c.type}-${c.id}`}
                    onPress={() => {
                      onClose();
                      onSelectCredit({
                        id: c.id,
                        imdbId: c.imdbId,
                        type: c.type,
                        name: c.name,
                        poster: c.poster,
                        background: c.poster,
                        year: c.year,
                        imdbRating: c.imdbRating,
                        genres: [],
                        description: "",
                      });
                    }}
                    style={{ width: "30.5%", gap: 4 }}
                  >
                    <View style={{ position: "relative" }}>
                      {c.poster ? (
                        <Image
                          source={{ uri: c.poster }}
                          style={{
                            width: "100%",
                            aspectRatio: 2 / 3,
                            borderRadius: 10,
                            backgroundColor: "#1b2130",
                          }}
                        />
                      ) : (
                        <View
                          style={{
                            width: "100%",
                            aspectRatio: 2 / 3,
                            borderRadius: 10,
                            backgroundColor: "#1b2130",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 6,
                          }}
                        >
                          <Play size={18} color="#10b981" />
                        </View>
                      )}
                      {c.imdbRating ? (
                        <View
                          style={{
                            position: "absolute",
                            top: 5,
                            right: 5,
                            backgroundColor: "rgba(0,0,0,0.78)",
                            paddingHorizontal: 5,
                            paddingVertical: 1.5,
                            borderRadius: 5,
                          }}
                        >
                          <Text
                            style={{
                              color: "#fbbf24",
                              fontSize: 9.5,
                              fontWeight: "900",
                            }}
                          >
                            ★ {c.imdbRating}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#fff",
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      {c.name}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{ color: "#9ca3af", fontSize: 9.5 }}
                    >
                      {[c.year, c.character].filter(Boolean).join(" · ")}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}
