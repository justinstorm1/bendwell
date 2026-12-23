import { WatchLink, type WatchLog } from "../../modules/watch-link";
import { sharedHabits } from "./controls";
import type { DateKey } from "./dates";
import { countOn, type Habit } from "./habits";
import { batch, getHabits, getSettings, setCount } from "./store";

// The Apple Watch app, in targets/watch/. The phone sends it today's build
// habits whenever they change; logs made on the watch come back through
// modules/watch-link, which keeps them until they're applied here. The watch
// reads the same habit list as the Control Center controls (see controls.ts).

/** A log from the watch adds its amount, like the + on the habit's screen. */
function applyWatchLog(log: WatchLog) {
  const habit = getHabits().find((item) => item.id === log.habit);
  if (!habit || habit.kind !== "build" || !(log.amount > 0)) return;
  const count = countOn(habit, log.day);
  setCount(habit.id, log.day, Math.round((count + log.amount) * 100) / 100);
}

/** Applies logs made on the watch since the app last looked. */
export function applyWatchLogs() {
  const logs = WatchLink?.takePending() ?? [];
  if (logs.length === 0) return;
  batch(() => {
    for (const log of logs) applyWatchLog(log);
  });
}

/** Sends today's habits to the watch. Without a paired watch running the app, nothing happens. */
export function publishWatch(habits: Habit[], day: DateKey) {
  // The tint follows the color picked in Settings.
  WatchLink?.updateContext(JSON.stringify({ day, tint: getSettings().primaryColor, habits: sharedHabits(habits, day) }));
}

/** Calls back when the watch logs something while the app is running. */
export function listenForWatchLogs(onLog: () => void) {
  const subscription = WatchLink?.addListener("onLog", onLog);
  return () => subscription?.remove();
}
