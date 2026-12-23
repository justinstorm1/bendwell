import * as Haptics from "expo-haptics";
import { type DateKey, todayKey } from "./dates";
import { confetti } from "@/components/confetti";
import {
  countOn,
  dueOn,
  goalOn,
  type Habit,
  hasSmall,
  isDaily,
  isDoneOn,
  isLowDay,
  isSkipped,
  periodIndex,
  periodTotal,
  smallReached,
  streakInfo,
} from "./habits";
import { playSuccess } from "./sounds";
import { getHabits, getSettings, setCount, setSkipped, setSmallDone } from "./store";

/**
 * What a tap on a habit does for a day:
 * - Build, once a day: checks it off, or undoes it.
 * - Build, several a day (8 glasses): adds one, and starts over once the goal is reached.
 * - Build, longer periods (3 times a week): marks the day done, or undoes it.
 * - Quit: logs one slip. Undo removes one.
 */
export function nextCount(habit: Habit, day: DateKey) {
  const count = countOn(habit, day);
  if (habit.kind === "quit") return count + 1;
  if (isDaily(habit)) return count < habit.target ? count + 1 : 0;
  return count > 0 ? 0 : 1;
}

export function logHabit(habit: Habit, day: DateKey) {
  applyCount(habit, day, nextCount(habit, day));
}

/** Sets a day's amount, never below zero, with feedback for the change. */
export function setAmount(habit: Habit, day: DateKey, amount: number) {
  // Amounts can be fractional, such as 2.5 km.
  const next = Math.max(0, Math.round(amount * 100) / 100);
  applyCount(habit, day, next);
}

export function undoOne(habit: Habit, day: DateKey) {
  applyCount(habit, day, Math.max(0, countOn(habit, day) - 1));
}

export function clearDay(habit: Habit, day: DateKey) {
  applyCount(habit, day, 0);
}

/**
 * Did the small version. Habits counted in amounts are raised to the small
 * amount; yes/no habits mark it, and a second tap undoes the mark. On a low-energy day that finishes
 * the habit, with the success sound.
 */
export function toggleSmall(habit: Habit, day: DateKey) {
  if (!hasSmall(habit)) return;
  const { weekStartsOn } = getSettings();
  const wasDone = isDoneOn(habit, day, weekStartsOn);
  if (smallReached(habit, day)) {
    // Amounts come back down with the minus button, which keeps whatever was logged on top.
    if (habit.target > 1) return;
    setSmallDone(habit.id, day, false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    return;
  }
  const comeback = isLowDay(day) && day === todayKey() && streakInfo(habit, todayKey(), weekStartsOn).state === "bent";
  if (habit.target > 1) setCount(habit.id, day, Math.max(countOn(habit, day), habit.small.target));
  else setSmallDone(habit.id, day, true);
  const updated = getHabits().find((item) => item.id === habit.id);
  if (updated && !wasDone && isDoneOn(updated, day, weekStartsOn) && day === todayKey()) playSuccess();
  if (comeback) confetti({ count: 60, power: 0.9 });
  giveFeedback(habit.id, day, true, comeback);
}

/** Takes the day off, or puts it back. */
export function toggleSkip(habit: Habit, day: DateKey) {
  setSkipped(habit.id, day, !isSkipped(habit, day));
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/**
 * Saves a day's new amount, then answers with a haptic. Steps toward a goal
 * are silent; reaching the goal in a build habit's current period plays
 * beUI's success sound, with confetti when it
 * saves a bent streak. Backfilling an earlier period stays quiet.
 */
function applyCount(habit: Habit, day: DateKey, next: number) {
  const current = countOn(habit, day);
  if (next === current) return;
  const { weekStartsOn } = getSettings();
  const before = periodTotal(habit, day, weekStartsOn);
  const after = before - current + next;
  const thisPeriod = periodIndex(habit, day, weekStartsOn) === periodIndex(habit, todayKey(), weekStartsOn);
  const building = habit.kind === "build" && thisPeriod;
  // A low-energy day finishes a daily habit at its small version.
  const goal = isDaily(habit) ? goalOn(habit, day) : habit.target;
  const completed = building && before < goal && after >= goal;
  const comeback = completed && streakInfo(habit, todayKey(), weekStartsOn).state === "bent";

  setCount(habit.id, day, next);
  if (completed) playSuccess();
  if (comeback) confetti({ count: 60, power: 0.9 });
  giveFeedback(habit.id, day, next > current, comeback);
}

function giveFeedback(id: string, day: DateKey, added: boolean, comeback = false) {
  const { weekStartsOn } = getSettings();
  const habits = getHabits();
  const habit = habits.find((item) => item.id === id);
  if (!habit) return;

  if (!added) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } else if (habit.kind === "quit") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } else if (!isDoneOn(habit, day, weekStartsOn)) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } else {
    // The stronger buzz is for finishing every build habit of the day.
    const allDone = habits
      .filter((item) => item.kind === "build" && dueOn(item, day))
      .every((item) => isDoneOn(item, day, weekStartsOn));
    if (allDone || comeback) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }
}
