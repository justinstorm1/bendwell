import { useColors } from "@/hooks/use-colors";
import type { ProFeature } from "@/lib/pro";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

type ProCardProps = { feature: ProFeature; headline: string; detail: string };

/** Stands where a Pro feature would be, and opens the paywall. */
export function ProCard({ feature, headline, detail }: ProCardProps) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/pro", params: { feature } })}
      accessibilityRole="button"
      accessibilityLabel={`${headline}. ${detail}`}
      className="flex-row items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 active:opacity-70"
    >
      <SymbolView name={{ ios: "lock.fill", android: "lock" }} size={20} tintColor={colors.muted} />
      <View className="flex-1 gap-0.5">
        <Text className="text-[15px] font-semibold text-foreground">{headline}</Text>
        <Text className="text-sm text-muted">{detail}</Text>
      </View>
      <SymbolView name={{ ios: "chevron.right", android: "chevron_right" }} size={13} tintColor={colors.muted} />
    </Pressable>
  );
}
