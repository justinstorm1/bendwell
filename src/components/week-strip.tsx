import { Donut } from "@/components/donut";
import { addDays, type DateKey, fromKey, startOfWeek, toKey, todayKey, type WeekStart, weekDays } from "@/lib/dates";
import { dueOn, type Habit, isDoneOn, progressOn } from "@/lib/habits";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { FlatList, type NativeScrollEvent, type NativeSyntheticEvent, Pressable, Text, View } from "react-native";

/** How far back the strip scrolls. The current week is the last page. */
const PAST_WEEKS = 520;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PAGES = Array.from({ length: PAST_WEEKS + 1 }, (_, i) => i);

type WeekStripProps = {
  habits: Habit[];
  selected: DateKey;
  onSelect: (day: DateKey) => void;
  weekStartsOn: WeekStart;
  /**
   * The side padding of the screen around the strip. The strip reaches past it
   * to the screen edges, so pages slide in from the edge, and pads each page by
   * the same amount so the days stay lined up with the content above. Default: 16.
   */
  inset?: number;
};

/** Pages of seven days that snap to whole weeks, starting Sunday or Monday. */
export function WeekStrip({ habits, selected, onSelect, weekStartsOn, inset = 16 }: WeekStripProps) {
  const [width, setWidth] = useState(0);
  const today = todayKey();
  const thisWeek = startOfWeek(fromKey(today), weekStartsOn);

  const weekStartFor = (page: number) => addDays(thisWeek, (page - PAST_WEEKS) * 7);
  const pageFor = (day: DateKey) =>
    PAST_WEEKS + Math.round((startOfWeek(fromKey(day), weekStartsOn).getTime() - thisWeek.getTime()) / WEEK_MS);

  const selectedPage = pageFor(selected);
  const listRef = useRef<FlatList<number>>(null);
  const visiblePage = useRef(selectedPage);

  // Follow the selection when it moves to another week, such as "jump to today".
  useEffect(() => {
    if (width === 0 || selectedPage === visiblePage.current) return;
    visiblePage.current = selectedPage;
    listRef.current?.scrollToIndex({ index: selectedPage, animated: true });
  }, [selectedPage, width]);

  // After a swipe, select the same weekday in the new week, but never a future day.
  const onMomentumScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(event.nativeEvent.contentOffset.x / width);
    if (page === visiblePage.current) return;
    visiblePage.current = page;
    const weekday = Math.round((fromKey(selected).getTime() - startOfWeek(fromKey(selected), weekStartsOn).getTime()) / (24 * 60 * 60 * 1000));
    const next = toKey(addDays(weekStartFor(page), weekday));
    onSelect(next > today ? today : next);
  };

  return (
    <View
      onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}
      style={{ marginHorizontal: -inset }}
      className="min-h-[76px]"
    >
      {width > 0 ? (
        <FlatList
          // Starting the week on another day rebuilds the pages.
          key={`${weekStartsOn}-${width}`}
          ref={listRef}
          data={PAGES}
          extraData={[habits, selected, today]}
          keyExtractor={String}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={selectedPage}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
          onMomentumScrollEnd={onMomentumScrollEnd}
          renderItem={({ item: page }) => (
            <View style={{ width, paddingHorizontal: inset }} className="flex-row justify-between">
              {weekDays(weekStartFor(page)).map((date) => {
                const key = toKey(date);
                return (
                  <DayCell
                    key={key}
                    date={date}
                    habits={habits}
                    weekStartsOn={weekStartsOn}
                    isToday={key === today}
                    isSelected={key === selected}
                    isFuture={key > today}
                    onPress={() => {
                      if (key !== selected) Haptics.selectionAsync();
                      onSelect(key);
                    }}
                  />
                );
              })}
            </View>
          )}
        />
      ) : null}
    </View>
  );
}

type DayCellProps = {
  date: Date;
  habits: Habit[];
  weekStartsOn: WeekStart;
  isToday: boolean;
  isSelected: boolean;
  isFuture: boolean;
  onPress: () => void;
};

function DayCell({ date, habits, weekStartsOn, isToday, isSelected, isFuture, onPress }: DayCellProps) {
  const key = toKey(date);
  const dayHabits = isFuture ? [] : habits.filter((habit) => dueOn(habit, key));
  const done = dayHabits.filter((habit) => isDoneOn(habit, key, weekStartsOn)).length;
  // The ring fills with partial progress too: 50 of 100 push-ups is half a habit.
  const progress = dayHabits.reduce((sum, habit) => sum + progressOn(habit, key, weekStartsOn), 0);
  const percent = dayHabits.length > 0 ? Math.round((progress / dayHabits.length) * 100) : 0;

  return (
    <Pressable
      onPress={onPress}
      disabled={isFuture}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected, disabled: isFuture }}
      accessibilityLabel={`${date.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${done} of ${dayHabits.length} done${done < dayHabits.length && percent > 0 ? `, ${percent}% of the way` : ""}`}
      className={`w-11 items-center gap-1.5 rounded-2xl py-1.5 active:opacity-70 ${isSelected ? "bg-surface" : ""} ${isFuture ? "opacity-40" : ""}`}
    >
      <Text className={`text-sm ${isToday || isSelected ? "font-bold text-foreground" : "font-medium text-muted"}`}>
        {date.toLocaleDateString(undefined, { weekday: "narrow" })}
      </Text>
      <Donut segments={[{ value: progress }]} total={dayHabits.length} size={40} thickness={3} gap={0}>
        <Text className={`text-sm font-semibold ${isToday ? "text-primary" : "text-foreground"}`}>{date.getDate()}</Text>
      </Donut>
    </Pressable>
  );
}
