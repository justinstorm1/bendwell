import { confetti } from "@/components/confetti";
import { Donut } from "@/components/donut";
import { useColors } from "@/hooks/use-colors";
import { APP_NAME } from "@/lib/brand";
import { HabitIcon } from "@/components/habit-icon";
import { playSuccess } from "@/lib/sounds";
import * as Haptics from "expo-haptics";
import { SymbolView } from "expo-symbols";
import { type ComponentProps, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { useCSSVariable } from "uniwind";

// Entrances ease out and stop: no overshoot.
const EASE_OUT = Easing.out(Easing.cubic);
const BREATHE = { duration: 900, easing: Easing.inOut(Easing.sin) };

// Every demo is laid out on the phone's 242 × 522 screen. They loop only while
// their page is showing (`active`), and restart each time it comes back.

type DemoProps = { active: boolean };

/** Ticks a counter on an interval while active, and resets it when not. */
function useTicker(active: boolean, interval: number) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setTick((value) => value + 1), interval);
    return () => {
      clearInterval(timer);
      setTick(0);
    };
  }, [active, interval]);
  return tick;
}

function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ paddingTop: 42, paddingHorizontal: 14, gap: 1 }}>
      <Text className="font-bold text-foreground" style={{ fontSize: 24 }}>
        {title}
      </Text>
      {subtitle ? (
        <Text className="text-muted" style={{ fontSize: 11 }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

// 1. Welcome: a lock screen with the app's kind nudges sliding in.

function Notification({ title, body }: { title: string; body: string }) {
  const colors = useColors();
  return (
    <View style={styles.notification}>
      <View style={[styles.appIcon, { backgroundColor: colors.primary }]}>
        <SymbolView name={{ ios: "checkmark", android: "check" }} size={14} weight="bold" tintColor="#fff" />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={styles.notificationApp}>{APP_NAME.toUpperCase()}</Text>
          <Text style={styles.notificationTime}>now</Text>
        </View>
        <Text style={styles.notificationTitle}>{title}</Text>
        <Text style={styles.notificationBody}>{body}</Text>
      </View>
    </View>
  );
}

export function DemoLock({ active }: DemoProps) {
  const colors = useColors();
  const cycle = useTicker(active, 5600);
  const date = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  return (
    <View style={{ flex: 1, backgroundColor: colors.primary }}>
      <View style={[styles.wallpaperRing, { width: 340, height: 340, top: 250, left: -110, borderWidth: 30 }]} />
      <View style={[styles.wallpaperRing, { width: 210, height: 210, top: 360, left: 110, borderWidth: 20 }]} />
      <View style={[styles.wallpaperRing, { width: 120, height: 120, top: 200, left: 160, borderWidth: 12 }]} />
      <View style={{ alignItems: "center", marginTop: 52 }}>
        <Text style={{ color: "#fff", fontSize: 13, fontWeight: "600", opacity: 0.9 }}>{date}</Text>
        <Text style={{ color: "#fff", fontSize: 68, fontWeight: "700", letterSpacing: -1.5 }}>9:41</Text>
      </View>
      {active ? (
        <View key={cycle} style={{ paddingHorizontal: 9, gap: 7, marginTop: 14 }}>
          <Animated.View entering={FadeInUp.delay(350).duration(450).easing(EASE_OUT)}>
            <Notification title="Drink water" body="3 of 8 glasses. Nice and steady." />
          </Animated.View>
          <Animated.View entering={FadeInUp.delay(1500).duration(450).easing(EASE_OUT)}>
            <Notification title="Smoking" body="12 days clean. That’s worth celebrating." />
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

// 2. Log in one tap: a real, tappable Today with musical progress.

const TODAY = [
  { id: "water", name: "Drink water", icon: "water", target: 8, unit: "glasses" },
  { id: "read", name: "Read", icon: "read", target: 1, unit: "" },
  { id: "walk", name: "Walk", icon: "walk", target: 1, unit: "" },
] as const;

const START = { water: 2, read: 0, walk: 0 };

export function DemoToday({ active }: DemoProps) {
  const colors = useColors();
  const [counts, setCounts] = useState<Record<string, number>>(START);
  const [tapped, setTapped] = useState(false);
  const done = TODAY.filter((habit) => counts[habit.id] >= habit.target).length;

  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!active || tapped) {
      cancelAnimation(pulse);
      pulse.set(1);
      return;
    }
    pulse.set(withRepeat(withSequence(withTiming(1.04, BREATHE), withTiming(1, BREATHE)), -1));
  }, [active, tapped, pulse]);
  const hintStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));

  const tap = (habit: (typeof TODAY)[number]) => {
    setTapped(true);
    const count = counts[habit.id];
    const next = count < habit.target ? count + 1 : 0;
    const nextCounts = { ...counts, [habit.id]: next };
    setCounts(nextCounts);
    if (next === habit.target) {
      // The demo plays even with sounds off: it's showing what they do.
      playSuccess({ force: true });
      const allDone = TODAY.every((item) => nextCounts[item.id] >= item.target);
      if (allDone) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        confetti({ count: 50, power: 0.8 });
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const week = ["S", "M", "T", "W", "T", "F", "S"];

  return (
    <View style={{ flex: 1 }}>
      <Header title="Today" subtitle={`${done}/${TODAY.length} done`} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 12, marginTop: 10 }}>
        {week.map((letter, index) => (
          <View key={index} style={{ alignItems: "center", gap: 3 }}>
            <Text className="text-muted" style={{ fontSize: 9, fontWeight: "600" }}>
              {letter}
            </Text>
            <View
              style={[
                styles.dayDot,
                index < 4 ? { backgroundColor: colors.primary } : { borderWidth: 2, borderColor: colors.border },
                index === 4 ? { borderColor: colors.primary } : null,
              ]}
            />
          </View>
        ))}
      </View>
      <View style={{ paddingHorizontal: 10, marginTop: 16, gap: 7 }}>
        {TODAY.map((habit) => {
          const count = counts[habit.id];
          const complete = count >= habit.target;
          return (
            <Pressable
              key={habit.id}
              onPress={() => tap(habit)}
              accessibilityRole="button"
              accessibilityLabel={`${habit.name}, ${complete ? "done" : habit.target > 1 ? `${count} of ${habit.target}` : "not done"}. Tap to log.`}
              className="flex-row items-center rounded-2xl border border-border bg-surface active:opacity-70"
              style={{ gap: 9, paddingHorizontal: 9, paddingVertical: 8 }}
            >
              <Donut segments={[{ value: count, color: colors.primary }]} total={habit.target} size={34} thickness={3.5} gap={0}>
                <HabitIcon icon={habit.icon} size={14} color={complete ? colors.primary : colors.muted} />
              </Donut>
              <View style={{ flex: 1 }}>
                <Text className="font-semibold text-foreground" style={{ fontSize: 12.5 }}>
                  {habit.name}
                </Text>
                <Text className="text-muted" style={{ fontSize: 10 }}>
                  {habit.target > 1 ? `${count}/${habit.target} ${habit.unit}` : complete ? "Done" : "Every day"}
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                <SymbolView name={{ ios: "flame.fill", android: "local_fire_department" }} size={10} tintColor={colors.warning} />
                <Text className="font-semibold text-foreground" style={{ fontSize: 10 }}>
                  {habit.id === "water" ? "9d" : habit.id === "read" ? "4d" : "21d"}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {!tapped ? (
        <Animated.View style={[styles.hint, { backgroundColor: colors.foreground }, hintStyle]} pointerEvents="none">
          <SymbolView name={{ ios: "hand.tap.fill", android: "touch_app" }} size={13} tintColor={colors.background} />
          <Text style={{ color: colors.background, fontSize: 11, fontWeight: "600" }}>Tap a habit to log it</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

// 3. Quit gently: a craving rides out with the breathing circle.

export function DemoUrge({ active }: DemoProps) {
  const colors = useColors();
  const success = useCSSVariable("--color-success") as string;
  const seconds = useTicker(active, 1000);
  const remaining = Math.max(0, 90 - seconds);
  const inhaling = seconds % 10 < 4;

  const breath = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(breath);
      breath.set(0);
      return;
    }
    const ease = Easing.inOut(Easing.sin);
    breath.set(
      withRepeat(
        withSequence(withTiming(1, { duration: 4000, easing: ease }), withTiming(0, { duration: 6000, easing: ease })),
        -1,
      ),
    );
  }, [active, breath]);
  const outer = useAnimatedStyle(() => ({
    transform: [{ scale: 0.55 + breath.get() * 0.45 }],
    opacity: 0.3 + breath.get() * 0.4,
  }));

  return (
    <View style={{ flex: 1 }}>
      <Header title="Smoking" subtitle="Quit completely" />
      <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 14, marginTop: 10 }}>
        <View className="flex-row items-center rounded-full bg-surface" style={{ gap: 4, paddingHorizontal: 9, paddingVertical: 4 }}>
          <SymbolView name={{ ios: "shield.fill", android: "shield" }} size={10} tintColor={success} />
          <Text className="font-semibold text-foreground" style={{ fontSize: 10 }}>
            12 days clean
          </Text>
        </View>
        <View className="flex-row items-center rounded-full bg-surface" style={{ gap: 4, paddingHorizontal: 9, paddingVertical: 4 }}>
          <SymbolView name={{ ios: "wind", android: "air" }} size={10} tintColor={colors.primary} />
          <Text className="font-semibold text-foreground" style={{ fontSize: 10 }}>
            23 urges beaten
          </Text>
        </View>
      </View>

      <View style={{ alignItems: "center", justifyContent: "center", height: 230, marginTop: 14 }}>
        <Animated.View style={[styles.breath, { width: 190, height: 190, backgroundColor: colors.primary }, outer]} />
        <View style={[styles.breath, { width: 108, height: 108, backgroundColor: colors.primary }]} />
        <View style={{ position: "absolute" }}>
          <Donut segments={[{ value: remaining, color: colors.foreground }]} total={90} size={214} thickness={3} gap={0} />
        </View>
        <Text style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>{inhaling ? "Breathe in" : "Breathe out"}</Text>
      </View>
      <Text className="text-center font-bold text-foreground" style={{ fontSize: 20, fontVariant: ["tabular-nums"] }}>
        {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
      </Text>
      <View style={{ paddingHorizontal: 18, marginTop: 14, gap: 4 }}>
        <View className="items-center rounded-full bg-primary" style={{ paddingVertical: 9 }}>
          <Text style={{ color: "#fff", fontSize: 12.5, fontWeight: "600" }}>I made it</Text>
        </View>
        <Text className="text-center font-semibold text-muted" style={{ fontSize: 11, paddingVertical: 4 }}>
          I slipped
        </Text>
      </View>
    </View>
  );
}

// 4. Streaks that forgive: the same week, scored two ways.

const PATTERN = [true, true, true, false, true, true, true];
const STEPS = PATTERN.length + 5; // a pause on the full week before it starts over

function StreakRow({ count, forgiving }: { count: number; forgiving: boolean }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: "row", gap: 5 }}>
      {PATTERN.map((kept, index) => {
        const missStyle = forgiving ? { borderWidth: 2, borderColor: colors.warning } : { backgroundColor: colors.destructive };
        return (
          <View key={index} style={[styles.cell, { borderWidth: 1.5, borderColor: colors.border }]}>
            {index < count ? (
              <Animated.View
                entering={ZoomIn.duration(200).easing(EASE_OUT)}
                style={[styles.cellFill, kept ? { backgroundColor: colors.primary } : missStyle]}
              >
                <SymbolView
                  name={kept ? { ios: "checkmark", android: "check" } : { ios: "xmark", android: "close" }}
                  size={10}
                  weight="bold"
                  tintColor={kept || !forgiving ? "#fff" : colors.warning}
                />
              </Animated.View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

export function DemoStreak({ active }: DemoProps) {
  const colors = useColors();
  const step = useTicker(active, 700) % STEPS;
  const shown = PATTERN.slice(0, Math.min(step, PATTERN.length));
  const last = shown[shown.length - 1];
  const afterMiss = shown.length >= 2 && shown[shown.length - 2] === false && last === true;

  // Most apps: any miss resets to zero. Here: one miss bends, two would break.
  let strict = 0;
  for (const kept of shown) strict = kept ? strict + 1 : 0;
  const kind = shown.filter(Boolean).length;

  const caption =
    last === false ? "Missed one. Streak kept." : afterMiss ? "Comeback! Streak saved." : "Never miss twice.";

  return (
    <View style={{ flex: 1 }}>
      <Header title="Work out" subtitle="Every day" />
      <View style={{ paddingHorizontal: 10, marginTop: 18, gap: 10 }}>
        <View className="rounded-2xl border border-border bg-surface" style={{ padding: 12, gap: 10, opacity: 0.75 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text className="font-semibold text-muted" style={{ fontSize: 11 }}>
              Most apps
            </Text>
            <Text className="font-bold text-foreground" style={{ fontSize: 15, fontVariant: ["tabular-nums"] }}>
              {strict} days
            </Text>
          </View>
          <StreakRow count={shown.length} forgiving={false} />
          <Text style={{ fontSize: 10, color: colors.destructive, fontWeight: "600", height: 13 }}>
            {shown.includes(false) ? "Streak lost. Start over." : ""}
          </Text>
        </View>

        <View className="rounded-2xl border border-border bg-surface" style={{ padding: 12, gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text className="font-semibold text-foreground" style={{ fontSize: 11 }}>
              {APP_NAME}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <SymbolView
                name={{ ios: last === false ? "flame" : "flame.fill", android: "local_fire_department" }}
                size={14}
                tintColor={colors.warning}
              />
              <Text className="font-bold text-foreground" style={{ fontSize: 15, fontVariant: ["tabular-nums"] }}>
                {kind} days
              </Text>
            </View>
          </View>
          <StreakRow count={shown.length} forgiving />
          <Text
            style={{
              fontSize: 10,
              fontWeight: "600",
              height: 13,
              color: last === false ? colors.warning : afterMiss ? colors.primary : colors.muted,
            }}
          >
            {shown.length ? caption : ""}
          </Text>
        </View>
      </View>
    </View>
  );
}

// 5. Patterns: insights from the log, and the year as rings.

function MiniInsight({ icon, title, body }: { icon: ComponentProps<typeof SymbolView>["name"]; title: string; body: string }) {
  const colors = useColors();
  return (
    <View className="flex-row items-start rounded-2xl border border-border bg-surface" style={{ gap: 8, padding: 10 }}>
      <SymbolView name={icon} size={17} tintColor={colors.primary} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text className="font-semibold text-foreground" style={{ fontSize: 12 }}>
          {title}
        </Text>
        <Text className="text-muted" style={{ fontSize: 10 }}>
          {body}
        </Text>
      </View>
    </View>
  );
}

// A made-up but believable year: mostly strong weeks, a dip, then a comeback.
const YEAR = Array.from({ length: 52 }, (_, i) => 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + Math.cos(i * 0.6))));

export function DemoInsights({ active }: DemoProps) {
  const colors = useColors();

  return (
    <View style={{ flex: 1 }}>
      <Header title="Patterns" subtitle="From the last 8 weeks" />
      {active ? (
        // Mounted only while showing, so the cards slide in again on each visit.
        <View style={{ paddingHorizontal: 10, marginTop: 14, gap: 7 }}>
          <Animated.View entering={FadeInDown.delay(200).duration(450).easing(EASE_OUT)}>
            <MiniInsight
              icon={{ ios: "arrow.down.right.circle.fill", android: "trending_down" }}
              title="60% fewer cigarettes"
              body="Smoking, on days you log Walk"
            />
          </Animated.View>
          <Animated.View entering={FadeInDown.delay(550).duration(450).easing(EASE_OUT)}>
            <MiniInsight
              icon={{ ios: "calendar.badge.exclamationmark", android: "event_busy" }}
              title="Fridays are hardest"
              body="Work out is on track 40% of Fridays"
            />
          </Animated.View>
          <Animated.View entering={FadeIn.delay(900).duration(600)} className="rounded-2xl border border-border bg-surface" style={{ padding: 10, gap: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text className="font-bold text-foreground" style={{ fontSize: 16 }}>
                {new Date().getFullYear()}
              </Text>
              <Text className="text-muted" style={{ fontSize: 10, alignSelf: "flex-end" }}>
                a ring per week
              </Text>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3 }}>
              {YEAR.map((strength, index) => (
                <View
                  key={index}
                  style={{ width: 13, height: 13, borderRadius: 6.5, borderWidth: 2.5, borderColor: colors.primary, opacity: strength }}
                />
              ))}
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notification: {
    flexDirection: "row",
    gap: 8,
    padding: 9,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  appIcon: { width: 28, height: 28, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  notificationApp: { fontSize: 9, fontWeight: "600", color: "#6b6b70", letterSpacing: 0.3 },
  notificationTime: { fontSize: 9, color: "#6b6b70" },
  notificationTitle: { fontSize: 11.5, fontWeight: "600", color: "#111" },
  notificationBody: { fontSize: 11, color: "#222" },
  wallpaperRing: { position: "absolute", borderRadius: 999, borderColor: "rgba(255,255,255,0.13)" },
  dayDot: { width: 20, height: 20, borderRadius: 10 },
  hint: {
    position: "absolute",
    bottom: 28,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  breath: { position: "absolute", borderRadius: 999 },
  cell: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  cellFill: { position: "absolute", width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
});
