import * as AppIntents from "expo-app-intents";
import { type Href, router } from "expo-router";
import { type DateKey, todayKey, type WeekStart } from "./dates";
import { setAmount } from "./check-off";
import {
  countOn,
  describeGoal,
  type Habit,
  inProgress,
  isDaily,
  isDoneOn,
  periodBounds,
  periodIndex,
  periodToDate,
} from "./habits";
import { batch, getHabits, getSettings, markIntentHandled } from "./store";

// Siri and Shortcuts (iOS). The intents themselves are Swift, in app-intents/.
// Siri finds habits in catalogs the app publishes here, and what it asks the
// app to do arrives as invocations handled below. Elsewhere this does nothing.

/**
 * The last day the habit's current goal counts as met, or "" if it isn't met
 * today. Siri reads it to say what's left without opening the app, and it
 * stays true across days: a weekly goal met on Tuesday is met through Saturday.
 */
function doneThrough(habit: Habit, today: DateKey, weekStartsOn: WeekStart) {
  if (habit.kind !== "build" || !isDoneOn(habit, today, weekStartsOn)) return "";
  if (isDaily(habit)) return today;
  if (periodToDate(habit, today, weekStartsOn) >= habit.target) {
    return periodBounds(habit, periodIndex(habit, today, weekStartsOn), weekStartsOn).end;
  }
  return today;
}

function catalog(habits: Habit[], today: DateKey) {
  const { weekStartsOn } = getSettings();
  // Graduated habits are off Today, so Siri leaves them out too.
  const all = inProgress(habits).map((habit) => ({
    id: habit.id,
    title: habit.name.trim() || "Untitled habit",
    subtitle: describeGoal(habit),
    metadata: {
      kind: habit.kind,
      since: habit.since,
      doneThrough: doneThrough(habit, today, weekStartsOn),
      // Cue reminders lead with it, such as "After coffee".
      anchor: habit.anchor ?? "",
      // Only days off from today on matter to Siri.
      skipped: Object.keys(habit.skips)
        .filter((day) => day >= today)
        .join(","),
    },
  }));
  const quit = all
    .filter((habit) => habit.metadata.kind === "quit")
    .map(({ id, title }) => ({ id, title }));
  return { all, quit };
}

/** What gets published, as text, so unchanged habits publish nothing. */
export function intentCatalogSignature(habits: Habit[], today: DateKey) {
  if (!AppIntents.isAvailable()) return "";
  return JSON.stringify(catalog(habits, today));
}

let publishing = Promise.resolve();

/** Publishes the habits to Siri. Calls run one after another, so the newest wins. */
export function publishIntentCatalog() {
  if (!AppIntents.isAvailable()) return;
  publishing = publishing
    .then(async () => {
      const { all, quit } = catalog(getHabits(), todayKey());
      await AppIntents.setEntityCatalogAsync("habit", all);
      await AppIntents.setEntityCatalogAsync("quitHabit", quit);
    })
    .catch((error) => console.warn("Couldn't publish habits to Siri", error));
}

/** One more toward the goal, or the amount Siri was told; for a quit habit, a slip. */
function logFromSiri(habit: Habit, day: DateKey, amount: number | undefined) {
  const count = countOn(habit, day);
  if (habit.kind === "build" && !isDaily(habit) && amount === undefined) {
    // A goal like 3 times a week marks the day done; saying it twice changes nothing.
    if (count === 0) setAmount(habit, day, 1);
    return;
  }
  setAmount(habit, day, count + (amount ?? 1));
}

/**
 * Carries out what Siri asked. Each request is applied once: its ID is saved
 * in the same write as the change, so a request delivered again after the app
 * was closed mid-way is only removed from the queue. Requests for habits that
 * no longer exist are dropped. Only the last request's screen is opened.
 */
const handleIntents: AppIntents.AppIntentsHandler = async (pending) => {
  let destination: Href | null = null;
  for (const invocation of pending) {
    if (invocation.name !== "logHabit" && invocation.name !== "resistUrge") continue;
    try {
      const habit = getHabits().find((item) => item.id === invocation.params.habitId);
      const { amount } = invocation.params;
      const handled = getSettings().handledIntents.includes(invocation.id);
      if (!handled && habit) {
        if (invocation.name === "logHabit") {
          batch(() => {
            logFromSiri(habit, todayKey(), typeof amount === "number" && amount > 0 ? amount : undefined);
            markIntentHandled(invocation.id);
          });
          destination = { pathname: "/habit/[id]", params: { id: habit.id } };
        } else {
          markIntentHandled(invocation.id);
          destination = habit.kind === "quit" ? { pathname: "/urge/[id]", params: { id: habit.id } } : null;
        }
      } else if (!habit) {
        console.warn("Dropping a Siri request for a habit that no longer exists", invocation.id);
      }
      await AppIntents.removePendingInvocationAsync(invocation.id);
    } catch (error) {
      console.warn("Siri request stays queued", invocation.id, error);
    }
  }
  if (destination) router.push(destination);
};

/** Handles Siri requests while mounted, including ones made while the app was closed. */
export function useSiriRequests() {
  AppIntents.useAppIntents(handleIntents);
}
