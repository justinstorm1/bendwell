import { Button } from "@/components/button";
import { HabitIcon } from "@/components/habit-icon";
import { useColors } from "@/hooks/use-colors";
import { addDays, type DateKey, fromKey, toKey } from "@/lib/dates";
import { readSleepHours } from "@/lib/health";
import { type Habit, hasSmall, MISS_REASONS, type MissReason } from "@/lib/habits";
import { type Energy, setEnergy, setMissReason, snoozeGraduation, useSettings } from "@/lib/store";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { type SFSymbol, SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";

const EASE_OUT = Easing.out(Easing.cubic);
const ENTER = FadeIn.duration(260).easing(EASE_OUT);
const EXIT = FadeOut.duration(180);
const LAYOUT = LinearTransition.duration(240).easing(EASE_OUT);

/** A night shorter than this suggests a low day. */
const SHORT_NIGHT = 6;

const ENERGY: { id: Energy; label: string; icon: { ios: string; android: string } }[] = [
  { id: "low", label: "Low", icon: { ios: "battery.25percent", android: "battery_2_bar" } },
  { id: "okay", label: "Okay", icon: { ios: "battery.50percent", android: "battery_4_bar" } },
  { id: "good", label: "Good", icon: { ios: "battery.100percent", android: "battery_full" } },
];

function formatHours(hours: number) {
  const whole = Math.floor(hours);
  const minutes = Math.round((hours - whole) * 60);
  return minutes > 0 ? `${whole}h ${minutes}m` : `${whole}h`;
}

function Choice({
  label,
  icon,
  selected,
  suggested,
  onPress,
}: {
  label: string;
  icon: { ios: string; android: string };
  selected: boolean;
  suggested?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      className={`flex-1 items-center gap-1 rounded-xl py-2.5 active:opacity-70 ${
        selected ? "bg-primary" : suggested ? "border border-primary bg-primary/10" : "border border-border bg-background"
      }`}
    >
      <SymbolView
        name={{ ios: icon.ios as SFSymbol, android: icon.android as never }}
        size={18}
        tintColor={selected ? "#ffffff" : suggested ? colors.primary : colors.muted}
      />
      <Text className={`text-sm font-medium ${selected ? "text-on-primary" : "text-foreground"}`}>{label}</Text>
    </Pressable>
  );
}

/**
 * The morning check: how much energy is there today? A low day turns habits
 * with a small version down to it, and the small version counts in full.
 * After a short night (from Health, when turned on) it suggests Low.
 */
export function EnergyCheck({ day, habits }: { day: DateKey; habits: Habit[] }) {
  const { energy, sleepHint } = useSettings();
  const answer = energy[day];
  const [sleep, setSleep] = useState<number | null>(null);
  const [changing, setChanging] = useState(false);
  const withSmall = habits.filter(hasSmall);

  useEffect(() => {
    if (!sleepHint || answer) return;
    let cancelled = false;
    readSleepHours([day]).then((hours) => {
      if (!cancelled) setSleep(hours?.[day] ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [day, sleepHint, answer]);

  const pick = (value: Energy) => {
    Haptics.selectionAsync();
    setEnergy(day, value);
    setChanging(false);
  };

  if (answer && !changing) {
    const low = answer === "low";
    return (
      <Animated.View entering={ENTER} exiting={EXIT} layout={LAYOUT} className="flex-row items-center gap-3 rounded-2xl bg-surface px-4 py-3">
        <Text className="flex-1 text-sm text-foreground">
          {low
            ? withSmall.length > 0
              ? `Low-energy day. ${withSmall.length === 1 ? "Its small version counts" : "Small versions count"} in full today.`
              : "Low-energy day. Add a small version to a habit to make days like this lighter."
            : answer === "good"
              ? "Good energy today."
              : "Okay energy today."}
        </Text>
        <Pressable onPress={() => setChanging(true)} accessibilityRole="button" hitSlop={8} className="active:opacity-60">
          <Text className="text-sm font-semibold text-primary">Change</Text>
        </Pressable>
      </Animated.View>
    );
  }

  const short = sleep !== null && sleep < SHORT_NIGHT;
  return (
    <Animated.View entering={ENTER} exiting={EXIT} layout={LAYOUT} className="gap-3 rounded-2xl border border-border bg-surface p-4">
      <View className="gap-0.5">
        <Text className="text-[15px] font-semibold text-foreground">How’s your energy today?</Text>
        <Text className="text-sm text-muted">
          {short
            ? `You slept ${formatHours(sleep)}. A low day might be kinder.`
            : "On a low day, small versions count in full."}
        </Text>
      </View>
      <View className="flex-row gap-2">
        {ENERGY.map((item) => (
          <Choice
            key={item.id}
            label={item.label}
            icon={item.icon}
            selected={answer === item.id}
            suggested={short && item.id === "low"}
            onPress={() => pick(item.id)}
          />
        ))}
      </View>
    </Animated.View>
  );
}

/**
 * Asks what got in the way of yesterday's misses, one habit at a time. The
 * answers feed the weekly letter. "Not now" hides the question for that habit.
 */
export function MissPrompt({ habits, today }: { habits: Habit[]; today: DateKey }) {
  const colors = useColors();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const yesterday = toKey(addDays(fromKey(today), -1));
  const habit = habits.find((item) => !dismissed.includes(item.id));
  if (!habit) return null;

  const answer = (reason: MissReason) => {
    Haptics.selectionAsync();
    setMissReason(habit.id, yesterday, reason);
  };

  return (
    <Animated.View key={habit.id} entering={ENTER} exiting={EXIT} layout={LAYOUT} className="gap-3 rounded-2xl border border-border bg-surface p-4">
      <View className="flex-row items-center gap-3">
        <HabitIcon icon={habit.icon} size={20} color={colors.muted} />
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] font-semibold text-foreground">{habit.name} didn’t happen yesterday</Text>
          <Text className="text-sm text-muted">That’s okay. What got in the way?</Text>
        </View>
      </View>
      <View className="flex-row flex-wrap gap-2">
        {MISS_REASONS.map((reason) => (
          <Pressable
            key={reason.id}
            onPress={() => answer(reason.id)}
            accessibilityRole="button"
            className="flex-row items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 active:opacity-70"
          >
            <SymbolView
              name={{ ios: reason.icon.ios as SFSymbol, android: reason.icon.android as never }}
              size={13}
              tintColor={colors.muted}
            />
            <Text className="text-sm font-medium text-foreground">{reason.label}</Text>
          </Pressable>
        ))}
        <Pressable
          onPress={() => setDismissed((value) => [...value, habit.id])}
          accessibilityRole="button"
          className="justify-center px-2 py-1.5 active:opacity-60"
        >
          <Text className="text-sm font-medium text-muted">Not now</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

/** A habit that has been steady long enough to call automatic. */
export function GraduationOffer({ habit, today }: { habit: Habit; today: DateKey }) {
  const colors = useColors();
  return (
    <Animated.View entering={ENTER} exiting={EXIT} layout={LAYOUT} className="gap-3 rounded-2xl bg-primary/10 p-4">
      <View className="flex-row items-center gap-3">
        <SymbolView name={{ ios: "graduationcap.fill", android: "school" }} size={24} tintColor={colors.primary} />
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] font-semibold text-foreground">{habit.name} looks automatic</Text>
          <Text className="text-sm text-muted">
            You’ve kept it steady for over two months. Graduate it to clear space for something new.
          </Text>
        </View>
      </View>
      <View className="flex-row gap-3">
        <Button
          className="flex-1"
          variant="outline"
          size="sm"
          onPress={() => snoozeGraduation(habit.id, toKey(addDays(fromKey(today), 30)))}
        >
          Not yet
        </Button>
        <Button
          className="flex-1"
          size="sm"
          onPress={() => router.push({ pathname: "/graduate/[id]", params: { id: habit.id } })}
        >
          Graduate
        </Button>
      </View>
    </Animated.View>
  );
}
