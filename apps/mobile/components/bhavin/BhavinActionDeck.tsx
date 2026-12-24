import { Pressable, Text, View } from "react-native";

export interface BhavinDeckAction {
  id: string;
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}

export default function BhavinActionDeck({
  title,
  actions,
}: {
  title?: string;
  actions: BhavinDeckAction[];
}) {
  return (
    <View style={{ gap: 6 }}>
      {title ? (
        <Text
          style={{
            color: "#9ca3af",
            fontSize: 10,
            fontWeight: "900",
            letterSpacing: 0.6,
            textTransform: "uppercase",
          }}
        >
          {title}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {actions.map((action) => (
          <Pressable
            key={action.id}
            disabled={action.disabled}
            onPress={action.onPress}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: action.active ? "#12352c" : "#1b1f2e",
              borderWidth: 1,
              borderColor: action.active ? "#10b981" : "#2a3145",
              opacity: action.disabled ? 0.4 : 1,
            }}
          >
            <Text
              style={{
                color: action.active ? "#6ee7b7" : "#d1d5db",
                fontSize: 10.5,
                fontWeight: "800",
              }}
            >
              {action.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
