import { habitIcon, isEmojiIcon } from "@/lib/habit-icons";
import { SymbolView } from "expo-symbols";
import type { ColorValue, StyleProp, ViewStyle } from "react-native";
import { Platform, Text, View } from "react-native";

type HabitIconProps = {
  icon: string;
  size: number;
  /** Tints symbols. Emoji keep their own colors. */
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
};

/** A habit's icon: its symbol in the tint color, or its emoji at the same size. */
export function HabitIcon({ icon, size, color, style }: HabitIconProps) {
  if (!isEmojiIcon(icon)) return <SymbolView name={habitIcon(icon)} size={size} tintColor={color} style={style} />;
  return (
    <View style={[{ width: size * 1.25, height: size * 1.25, alignItems: "center", justifyContent: "center" }, style]}>
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no"
        allowFontScaling={false}
        numberOfLines={1}
        // On Android this shrinks an emoji to a dot, however much room it has.
        adjustsFontSizeToFit={Platform.OS === "ios"}
        style={{ fontSize: size, lineHeight: size * 1.25, textAlign: "center", includeFontPadding: false }}
      >
        {icon}
      </Text>
    </View>
  );
}
