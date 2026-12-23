import * as Clipboard from "expo-clipboard";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import type {
  BhavinChannelOverride,
  BhavinChannelOverrideMap,
} from "@/services/bhavinChannelTools";
import type { BhavinIptvChannel } from "@/services/bhavinMediaHub";

interface BhavinChannelEditorModalProps {
  visible: boolean;
  channels: BhavinIptvChannel[];
  overrides: BhavinChannelOverrideMap;
  onSave: (id: string, patch: BhavinChannelOverride) => void;
  onClear: (id: string) => void;
  onClose: () => void;
}

export default function BhavinChannelEditorModal({
  visible,
  channels,
  overrides,
  onSave,
  onClear,
  onClose,
}: BhavinChannelEditorModalProps) {
  const [query, setQuery] = useState("");
  const [copiedList, setCopiedList] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [num, setNum] = useState("");
  const [logo, setLogo] = useState("");

  const selected = useMemo(
    () => channels.find((c) => c.id === selectedId) ?? null,
    [channels, selectedId],
  );

  useEffect(() => {
    if (!visible) return;
    setQuery("");
    setSelectedId(null);
  }, [visible]);

  useEffect(() => {
    const o = selected ? overrides[selected.id] : undefined;
    setName(o?.name ?? "");
    setNum(o?.num ? String(o.num) : "");
    setLogo(o?.logo ?? "");
  }, [selected, overrides]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? channels.filter((c) =>
          `${c.name} ${c.group} ${c.num}`.toLowerCase().includes(q),
        )
      : channels;
    return list.slice(0, 80);
  }, [channels, query]);

  const inputStyle = {
    backgroundColor: "#0e121a",
    color: "#fff",
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 12.5,
    borderWidth: 1,
    borderColor: "#263147",
  } as const;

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
            maxHeight: "86%",
            backgroundColor: "#11151e",
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
            padding: 16,
            borderTopWidth: 1.5,
            borderColor: "#a78bfa",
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
              Edit Channels · Rename · Renumber · Logo
            </Text>
            <Pressable onPress={onClose} style={{ padding: 6 }}>
              <X size={20} color="#fff" />
            </Pressable>
          </View>

          {Object.keys(overrides).length > 0 ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor: "#161d2b",
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderWidth: 1,
                borderColor: "#263147",
              }}
            >
              <Text
                style={{ color: "#cbd5e1", fontSize: 11, fontWeight: "700" }}
              >
                {Object.keys(overrides).length} channel edit(s) saved
              </Text>
              <Pressable
                onPress={() => {
                  for (const id of Object.keys(overrides)) onClear(id);
                  setSelectedId(null);
                  setName("");
                  setNum("");
                  setLogo("");
                }}
                hitSlop={6}
              >
                <Text
                  style={{
                    color: "#f87171",
                    fontSize: 11.5,
                    fontWeight: "900",
                  }}
                >
                  Reset All Edits
                </Text>
              </Pressable>
            </View>
          ) : null}

          {selected ? (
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
              <Text
                style={{ color: "#ddd6fe", fontSize: 11.5, fontWeight: "800" }}
              >
                {selected.name} · #{selected.num}
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="New name (empty = keep current)"
                placeholderTextColor="#6b7280"
                style={inputStyle}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={num}
                  onChangeText={setNum}
                  placeholder="New number"
                  placeholderTextColor="#6b7280"
                  keyboardType="number-pad"
                  style={{ ...inputStyle, flex: 1 }}
                />
                <TextInput
                  value={logo}
                  onChangeText={setLogo}
                  placeholder="Logo URL (https://...)"
                  placeholderTextColor="#6b7280"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{ ...inputStyle, flex: 2 }}
                />
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => {
                    if (!selected) return;
                    onSave(selected.id, { name, num: Number(num), logo });
                    setSelectedId(null);
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: "#a78bfa",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{ color: "#000", fontSize: 12, fontWeight: "900" }}
                  >
                    Save
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    if (!selected) return;
                    onClear(selected.id);
                    setSelectedId(null);
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#f87171",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Reset
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSelectedId(null)}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: "#1f2937",
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#cbd5e1",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Back
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#0e121a",
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  borderWidth: 1,
                  borderColor: "#263147",
                }}
              >
                <Search size={14} color="#9ca3af" />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search channels to edit..."
                  placeholderTextColor="#6b7280"
                  style={{
                    flex: 1,
                    color: "#fff",
                    fontSize: 13,
                    paddingVertical: 8,
                    paddingHorizontal: 8,
                  }}
                />
                {query ? (
                  <Pressable
                    onPress={() => setQuery("")}
                    hitSlop={8}
                    style={{ padding: 4 }}
                  >
                    <X size={14} color="#9ca3af" />
                  </Pressable>
                ) : null}
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <Text
                  style={{ color: "#9ca3af", fontSize: 11, fontWeight: "700" }}
                >
                  {filtered.length} channel(s) shown
                </Text>
                <Pressable
                  onPress={async () => {
                    const lines = filtered.map((ch) => `${ch.num}. ${ch.name}`);
                    if (lines.length === 0) return;
                    await Clipboard.setStringAsync(lines.join("\n"));
                    setCopiedList(true);
                    setTimeout(() => setCopiedList(false), 1500);
                  }}
                  hitSlop={6}
                >
                  <Text
                    style={{
                      color: "#a78bfa",
                      fontSize: 11.5,
                      fontWeight: "900",
                    }}
                  >
                    {copiedList ? "Copied!" : "Copy list"}
                  </Text>
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={{ gap: 6, paddingBottom: 18 }}>
                {filtered.map((ch) => {
                  const edited = !!overrides[ch.id];
                  return (
                    <Pressable
                      key={ch.id}
                      onPress={() => setSelectedId(ch.id)}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                        backgroundColor: "#161922",
                        borderRadius: 10,
                        padding: 10,
                        borderWidth: 1,
                        borderColor: edited ? "#a78bfa" : "#232836",
                      }}
                    >
                      <Text
                        style={{
                          color: "#6b7280",
                          width: 34,
                          fontWeight: "900",
                          fontSize: 11,
                        }}
                      >
                        {ch.num}
                      </Text>
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fff",
                            fontSize: 12.5,
                            fontWeight: "800",
                          }}
                        >
                          {ch.name}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={{ color: "#9ca3af", fontSize: 10.5 }}
                        >
                          {ch.group}
                          {edited ? " · edited" : ""}
                        </Text>
                      </View>
                      <Text
                        style={{
                          color: "#a78bfa",
                          fontSize: 11,
                          fontWeight: "800",
                        }}
                      >
                        Edit
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
