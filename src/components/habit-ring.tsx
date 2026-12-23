import { Donut } from "@/components/donut";
import { useColors } from "@/hooks/use-colors";
import type { DateKey, WeekStart } from "@/lib/dates";
import { HabitIcon } from "@/components/habit-icon";
import { countOn, goalOn, type Habit, isDaily, isDoneOn, isSkipped, onlySmallOn, periodToDate } from "@/lib/habits";
import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { useCSSVariable } from "uniwind";

type HabitRingProps = {
  habit: Habit;
  day: DateKey;
  weekStartsOn: WeekStart;
  size?: number;
  thickness?: number;
  /** Shown inside the ring instead of the habit's icon. */
  children?: ReactNode;
};

/**
 * The habit's icon inside a ring of its progress. Build habits fill toward the
 * goal. Quit habits stay full while clean, turn red after a slip, and with a
 * limit fill toward it. A skipped day shows a grey ring and a skip mark.
 */
export function HabitRing({ habit, day, weekStartsOn, size = 44, thickness = 4, children }: HabitRingProps) {
  const colors = useColors();
  const success = useCSSVariable("--color-success") as string;
  const done = isDoneOn(habit, day, weekStartsOn);

  if (isSkipped(habit, day)) {
    return (
      <Donut segments={[{ value: 1, color: colors.border }]} total={1} size={size} thickness={thickness} gap={0}>
        {children ?? (
          <SymbolView name={{ ios: "forward.end.fill", android: "skip_next" }} tintColor={colors.muted} size={size * 0.38} />
        )}
      </Donut>
    );
  }

  let value: number;
  let total: number;
  let color: string;
  if (habit.kind === "quit") {
    const used = habit.target === 0 ? countOn(habit, day) : periodToDate(habit, day, weekStartsOn);
    if (habit.target === 0) {
      value = 1;
      total = 1;
    } else {
      value = Math.min(used, habit.target);
      total = habit.target;
    }
    color = !done ? colors.destructive : habit.target === 0 ? success : colors.warning;
  } else {
    const daily = isDaily(habit);
    const progress = daily ? countOn(habit, day) : periodToDate(habit, day, weekStartsOn);
    // A low-energy day fills toward the small version.
    total = daily ? goalOn(habit, day) : habit.target;
    value = Math.min(progress, total);
    // A yes/no habit's small version fills the ring when it counts in full, and half of it otherwise.
    if (habit.target === 1 && onlySmallOn(habit, day)) value = done ? total : total / 2;
    color = colors.primary;
  }

  const iconColor = habit.kind === "quit" ? color : done ? colors.primary : colors.muted;

  return (
    <Donut segments={[{ value, color }]} total={total} size={size} thickness={thickness} gap={0}>
      {children ?? <HabitIcon icon={habit.icon} color={iconColor} size={size * 0.42} />}
    </Donut>
  );
}
