import { HabitIcon } from "@/components/habit-icon";
import { SheetScreen, useSheetRoute } from "@/components/sheet-screen";
import { SortableList } from "@/components/sortable-stack";
import { useColors } from "@/hooks/use-colors";
import { describeGoal, type Habit, inProgress } from "@/lib/habits";
import { reorderHabits, useHabits } from "@/lib/store";
import * as Haptics from "expo-haptics";
import { Text, View } from "react-native";

function HabitRow({ habit }: { habit: Habit }) {
  const colors = useColors();
  return (
    <View className="min-h-12 flex-row items-center gap-3">
      <View className="size-10 items-center justify-center rounded-full bg-surface">
        <HabitIcon icon={habit.icon} size={18} color={colors.foreground} />
      </View>
      <View className="flex-1">
        <Text className="text-[16px] font-medium text-foreground" numberOfLines={1}>
          {habit.name}
        </Text>
        <Text className="text-xs text-muted" numberOfLines={1}>
          {describeGoal(habit)}
        </Text>
      </View>
    </View>
  );
}

type GroupProps = { title: string; habits: Habit[]; onReorder: (habits: Habit[]) => void };

/** One kind of habit. Today shows building habits above quitting ones, so each kind sorts on its own. */
function Group({ title, habits, onReorder }: GroupProps) {
  if (habits.length === 0) return null;
  return (
    <View className="gap-2">
      <Text className="ms-1 font-semibold text-muted">{title}</Text>
      <SortableList
        items={habits}
        onItemsChange={onReorder}
        getItemLabel={(habit) => habit.name}
        renderItem={(habit) => <HabitRow habit={habit} />}
        onDragStart={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
        onPositionChange={() => Haptics.selectionAsync()}
        labels={{ list: `${title} habits`, undo: "Undo" }}
      />
    </View>
  );
}

/** Drag habits into the order they show in Today, the week and the widget. */
export default function ReorderScreen() {
  // Graduated habits aren't on Today, so there's nothing to order; they keep their place at the end.
  const habits = inProgress(useHabits());
  const sheet = useSheetRoute();
  const building = habits.filter((habit) => habit.kind === "build");
  const quitting = habits.filter((habit) => habit.kind === "quit");
  const save = (build: Habit[], quit: Habit[]) => reorderHabits([...build, ...quit].map((habit) => habit.id));

  return (
    <SheetScreen title="Reorder Habits" sheet={sheet} action="done" contentClassName="gap-6 p-4 pb-10">
        <Text className="px-1 text-sm text-muted">Drag the handle, or press and hold a habit, to move it.</Text>
        <Group title="Building" habits={building} onReorder={(items) => save(items, quitting)} />
        <Group title="Quitting" habits={quitting} onReorder={(items) => save(building, items)} />
    </SheetScreen>
  );
}
