import { useColors } from "@/hooks/use-colors";
import type { Insight } from "@/lib/insights";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

type InsightCardProps = Pick<Insight, "headline" | "detail" | "icon">;

/** One pattern found in the log, such as "60% fewer cigarettes on days you walk". */
export function InsightCard({ headline, detail, icon }: InsightCardProps) {
  const colors = useColors();
  return (
    <View
      className="flex-row items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3"
      accessible
      accessibilityLabel={`${headline}. ${detail}`}
    >
      <SymbolView
        // Icons come from a fixed list in insights.ts.
        name={{ ios: icon.ios as SFSymbol, android: icon.android as never }}
        size={24}
        tintColor={colors.primary}
      />
      <View className="flex-1 gap-0.5">
        <Text className="text-[15px] font-semibold text-foreground">{headline}</Text>
        <Text className="text-sm text-muted">{detail}</Text>
      </View>
    </View>
  );
}
