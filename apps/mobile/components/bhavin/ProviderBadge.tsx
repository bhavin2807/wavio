import { Text, View } from "react-native";
import { resolveProviderBadge } from "@/utils/bhavinProvider";

export default function ProviderBadge({
  item,
}: {
  item: {
    id?: string;
    comment?: string;
    bitDepth?: number;
    samplingRate?: number;
    bitRate?: number;
    suffix?: string;
  };
}) {
  const badge = resolveProviderBadge(item);
  if (!badge) return null;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: badge.bg,
        borderRadius: 5,
        paddingHorizontal: 6,
        paddingVertical: 2,
        marginRight: 6,
      }}
    >
      <Text
        style={{
          color: badge.fg,
          fontSize: 9.5,
          fontWeight: "800",
          letterSpacing: 0.3,
        }}
      >
        {badge.quality ? `${badge.label} · ${badge.quality}` : badge.label}
      </Text>
    </View>
  );
}
