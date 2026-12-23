import { ExtensionStorage } from "@bacons/apple-targets";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import type { DateKey } from "./dates";
import { HABIT_ICONS } from "./habit-icons";
import { activeOn, countOn, goalOn, type Habit, inProgress, isDaily, isDoneOn, progressOn } from "./habits";
import { batch, getHabits, getSettings, setCount } from "./store";

// Control Center controls (iOS 18), in targets/controls/. The app shares
// today's build habits in the app group; a control logs a habit there without
// opening the app and queues the tap, which the app applies the next time it's
// open. Keys and shapes must match targets/controls/Controls.swift.
const APP_GROUP = "group.com.stormxr.bendwell";
const HABITS_KEY = "controls.habits";
const TAPS_KEY = "controls.taps";

// A build made before the controls were added has no native side: do nothing.
const storage =
  Platform.OS === "ios" && requireOptionalNativeModule("ExtensionStorage") ? new ExtensionStorage(APP_GROUP) : null;

// Taps queued before amounts existed have none: they add one.
type QueuedTap = { id: string; habit: string; day: DateKey; amount?: number };

/**
 * A tap from outside the app, in a widget or a control. A daily goal takes the
 * amount until it's reached (the last tap may go past it); a longer goal
 * (3 times a week) takes it once a day. Widgets add one; a control adds what
 * it was set up with. Quit habits aren't logged this way. The control applies
 * the same rule to its own count: see SharedStore.log in Controls.swift.
 */
export function applyTap(id: string, day: DateKey, amount = 1) {
  const habit = getHabits().find((item) => item.id === id);
  if (!habit || habit.kind !== "build" || !(amount > 0)) return;
  const count = countOn(habit, day);
  if (isDaily(habit)) {
    if (count < habit.target) setCount(id, day, Math.round((count + amount) * 100) / 100);
  } else if (count === 0) {
    setCount(id, day, amount);
  }
}

function symbolFor(icon: string) {
  return icon in HABIT_ICONS ? HABIT_ICONS[icon as keyof typeof HABIT_ICONS].ios : "checkmark.circle";
}

/**
 * Today's build habits with their progress, as the Control Center controls
 * and the watch app read them. Each side ignores fields it doesn't use. Emoji
 * icons fall back to a checkmark: both can only draw SF Symbols.
 */
export function sharedHabits(habits: Habit[], day: DateKey) {
  const { weekStartsOn } = getSettings();
  return inProgress(habits)
    .filter((habit) => habit.kind === "build" && activeOn(habit, day))
    .map((habit) => ({
      id: habit.id,
      name: habit.name.trim() || "Untitled habit",
      symbol: symbolFor(habit.icon),
      count: countOn(habit, day),
      target: habit.target,
      /** The day's goal: the small version's amount on a low-energy day. */
      goal: goalOn(habit, day),
      unit: habit.unit || "times",
      done: isDoneOn(habit, day, weekStartsOn),
      daily: isDaily(habit),
      progress: progressOn(habit, day, weekStartsOn),
      quickAdds: habit.quickAdds ?? [],
    }));
}

/** Shares the day's habits with the controls and has them redrawn. */
export function publishControls(habits: Habit[], day: DateKey) {
  if (!storage) return;
  storage.set(HABITS_KEY, JSON.stringify({ day, habits: sharedHabits(habits, day) }));
  ExtensionStorage.reloadControls();
}

function readTaps(): QueuedTap[] {
  try {
    const parsed: unknown = JSON.parse(storage?.get(TAPS_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as QueuedTap[]) : [];
  } catch {
    return [];
  }
}

/** Applies taps made in a control since the app last looked. */
export function applyControlTaps() {
  if (!storage) return;
  const taps = readTaps();
  if (taps.length === 0) return;
  batch(() => {
    for (const tap of taps) applyTap(tap.habit, tap.day, tap.amount ?? 1);
  });
  // Only the taps just applied go: one made meanwhile waits for next time.
  const applied = new Set(taps.map((tap) => tap.id));
  const rest = readTaps().filter((tap) => !applied.has(tap.id));
  if (rest.length > 0) storage.set(TAPS_KEY, JSON.stringify(rest));
  else storage.remove(TAPS_KEY);
}
