import type { LandscapeWidgetProps, TodayActivityProps, TodayWidgetProps, WidgetHabit } from "@/widgets/types";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import { applyControlTaps, applyTap, publishControls } from "./controls";
import { applyWatchLogs, listenForWatchLogs, publishWatch } from "./watch";
import { addDays, type DateKey, fromKey, todayKey, toKey, type WeekStart } from "./dates";
import {
  activeOn,
  countOn,
  dueOn,
  type Habit,
  inProgress,
  isDaily,
  isDoneOn,
  isSkipped,
  periodToDate,
  smallReached,
  streakInfo,
} from "./habits";
import { getHabits, getSettings, setWidgetSeq } from "./store";

// The widget modules call into expo-widgets as they load. A build made before
// expo-widgets was added has no native side for them, so they load lazily and
// everything here does nothing until the app is rebuilt.
type WidgetModules = {
  TodayWidget: typeof import("@/widgets/today").TodayWidget;
  LandscapeWidget: typeof import("@/widgets/landscape").LandscapeWidget;
  TodayActivity: typeof import("@/widgets/activities").TodayActivity;
  UrgeActivity: typeof import("@/widgets/activities").UrgeActivity;
  addUserInteractionListener: typeof import("expo-widgets").addUserInteractionListener;
  areActivitiesEnabled: typeof import("expo-widgets").areActivitiesEnabled;
};

let modules: WidgetModules | null | undefined;

function load(): WidgetModules | null {
  if (modules !== undefined) return modules;
  if (Platform.OS === "web" || !requireOptionalNativeModule("ExpoWidgets")) return (modules = null);
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const widgets = require("expo-widgets") as typeof import("expo-widgets");
    const today = require("@/widgets/today") as typeof import("@/widgets/today");
    const landscape = require("@/widgets/landscape") as typeof import("@/widgets/landscape");
    const activities = require("@/widgets/activities") as typeof import("@/widgets/activities");
    /* eslint-enable @typescript-eslint/no-require-imports */
    modules = {
      TodayWidget: today.TodayWidget,
      LandscapeWidget: landscape.LandscapeWidget,
      TodayActivity: activities.TodayActivity,
      UrgeActivity: activities.UrgeActivity,
      addUserInteractionListener: widgets.addUserInteractionListener,
      areActivitiesEnabled: widgets.areActivitiesEnabled,
    };
  } catch {
    modules = null;
  }
  return modules;
}

/** Build habits not yet done come first, then done ones, then quit habits, then skipped. */
function rank(habit: WidgetHabit) {
  if (habit.skipped) return 3;
  if (habit.quit) return 2;
  return habit.done ? 1 : 0;
}

function widgetHabit(habit: Habit, day: DateKey, weekStartsOn: WeekStart): WidgetHabit {
  const done = isDoneOn(habit, day, weekStartsOn);
  const skipped = isSkipped(habit, day);
  const daily = isDaily(habit);
  const quit = habit.kind === "quit";
  const value = quit
    ? habit.target === 0
      ? countOn(habit, day)
      : periodToDate(habit, day, weekStartsOn)
    : daily
      ? countOn(habit, day)
      : periodToDate(habit, day, weekStartsOn);

  // Daily goals count up; longer goals (3 times a week) mark the day done.
  const mode: WidgetHabit["mode"] = quit || skipped || done ? "none" : daily ? "count" : "mark";

  return {
    id: habit.id,
    name: habit.name,
    quit,
    value,
    target: habit.target,
    done,
    skipped,
    mode,
    url: `bendwell://habit/${habit.id}`,
  };
}

export function todayWidgetProps(habits: Habit[], day: DateKey): TodayWidgetProps {
  const { weekStartsOn, primaryColor, widgetSeq } = getSettings();
  const list = habits
    .filter((habit) => activeOn(habit, day) && !habit.graduatedAt)
    .map((habit) => widgetHabit(habit, day, weekStartsOn))
    .sort((a, b) => rank(a) - rank(b));
  return { day, habits: list, tint: primaryColor, seq: widgetSeq, taps: [] };
}

/** White laid over a hex color, as a hex color: `amount` 0 keeps the color, 1 is white. */
function lighten(hex: string, amount: number) {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  const channel = (shift: number) => {
    const c = (value >> shift) & 255;
    return Math.round(c + (255 - c) * amount)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

/**
 * The landscape: how steady the last two weeks were grows the reeds, and
 * yesterday's misses bend them. Daily habits count day by day; a small
 * version counts half. Longer goals count by the state of their streak.
 */
export function landscapeProps(habits: Habit[], today: DateKey): LandscapeWidgetProps {
  const { weekStartsOn, primaryColor } = getSettings();
  const active = inProgress(habits).filter((habit) => activeOn(habit, today));
  const yesterday = toKey(addDays(fromKey(today), -1));
  const dayScore = (habit: Habit, day: DateKey) =>
    isDoneOn(habit, day, weekStartsOn) ? 1 : smallReached(habit, day) ? 0.5 : 0;

  let score = 0;
  let total = 0;
  for (const habit of active) {
    if (isDaily(habit)) {
      for (let back = 1; back <= 14; back++) {
        const day = toKey(addDays(fromKey(today), -back));
        if (!dueOn(habit, day)) continue;
        total += 1;
        score += dayScore(habit, day);
      }
    } else {
      const { state } = streakInfo(habit, today, weekStartsOn);
      total += 1;
      score += state === "active" ? 1 : state === "bent" ? 0.5 : 0;
    }
  }
  const growth = total === 0 ? 0 : score / total;
  const dueYesterday = active.filter((habit) => isDaily(habit) && dueOn(habit, yesterday));
  const missed = dueYesterday.filter((habit) => dayScore(habit, yesterday) < 1).length;
  const bend = dueYesterday.length === 0 ? 0 : missed / dueYesterday.length;

  const steady = `${Math.round(growth * 100)}% steady over two weeks.`;
  const [headline, detail] =
    active.length === 0
      ? ["Plant a habit", "Add a habit in Bendwell to start growing."]
      : bend > 0
        ? ["Bent, not broken", "Yesterday slipped. Today straightens things up."]
        : growth >= 0.85
          ? ["Growing steady", steady]
          : growth >= 0.5
            ? ["Taking root", steady]
            : ["Finding the light", "Every day you show up, it grows."];

  return {
    growth,
    bend,
    reeds: active.length,
    headline,
    detail,
    tint: primaryColor,
    sun: lighten(primaryColor, 0.45),
    ground: lighten(primaryColor, 0.3),
  };
}

function todayActivityProps(habits: Habit[], day: DateKey): TodayActivityProps {
  const { habits: list, tint } = todayWidgetProps(habits, day);
  const due = list.filter((habit) => !habit.skipped);
  const next = list.find((habit) => !habit.quit && !habit.skipped && !habit.done);
  return { done: due.filter((habit) => habit.done).length, total: due.length, next: next?.name ?? "", tint };
}

/** Logs one tap made in the widget: one more toward the goal, or the day marked. */
/**
 * Applies taps made in the iOS widget since the app last looked. Each tap is
 * numbered, and only numbers past the last one applied count, so none is
 * applied twice. Android widgets open the app instead, so there's nothing to read.
 */
async function applyWidgetTaps(widgets: WidgetModules) {
  if (Platform.OS !== "ios") return;
  const entries = await widgets.TodayWidget.getTimeline();
  const applied = getSettings().widgetSeq;
  let latest = applied;
  const taps = entries
    .flatMap((entry) => entry.props?.taps ?? [])
    .map((tap) => {
      const [seq, id, day] = tap.split("|");
      return { seq: Number(seq), id, day };
    })
    .filter((tap) => tap.seq > applied)
    .sort((a, b) => a.seq - b.seq);
  const seen = new Set<number>();
  for (const tap of taps) {
    if (seen.has(tap.seq)) continue;
    seen.add(tap.seq);
    applyTap(tap.id, tap.day);
    latest = Math.max(latest, tap.seq);
  }
  if (latest !== applied) setWidgetSeq(latest);
}

async function updateTodayActivity(widgets: WidgetModules, habits: Habit[], day: DateKey) {
  const factory = widgets.TodayActivity;
  if (!factory) return;
  const running = factory.getInstances().filter((activity) => {
    const state = activity.getState();
    return state === "active" || state === "stale" || state === "pending";
  });
  if (!getSettings().liveActivity) {
    await Promise.all(running.map((activity) => activity.end("immediate")));
    return;
  }
  const props = todayActivityProps(habits, day);
  // Past midnight the numbers belong to yesterday, and the layout says so.
  const staleDate = addDays(fromKey(day), 1);
  if (running.length > 0) {
    await Promise.all(running.map((activity) => activity.update(props, { staleDate })));
  } else if (widgets.areActivitiesEnabled()) {
    factory.start(props, { url: "bendwell://", staleDate });
  }
}

async function refresh() {
  // Taps from Control Center and logs from the watch first, so everything below shows them.
  applyControlTaps();
  applyWatchLogs();
  const widgets = load();
  if (widgets) await refreshWidgetKit(widgets);
  const habits = getHabits();
  const day = todayKey();
  publishControls(habits, day);
  publishWatch(habits, day);
}

async function refreshWidgetKit(widgets: WidgetModules) {
  await applyWidgetTaps(widgets);
  const habits = getHabits();
  const day = todayKey();
  const now = todayWidgetProps(habits, day);
  if (Platform.OS === "ios") {
    // A second entry starts tomorrow fresh at midnight, even if the app isn't opened.
    const tomorrow = toKey(addDays(fromKey(day), 1));
    widgets.TodayWidget.updateTimeline([
      { date: new Date(), props: now },
      { date: fromKey(tomorrow), props: todayWidgetProps(habits, tomorrow) },
    ]);
    // At midnight today becomes yesterday: the reeds bend for whatever was missed.
    widgets.LandscapeWidget.updateTimeline([
      { date: new Date(), props: landscapeProps(habits, day) },
      { date: fromKey(tomorrow), props: landscapeProps(habits, tomorrow) },
    ]);
  } else {
    widgets.TodayWidget.updateSnapshot(now);
    widgets.LandscapeWidget.updateSnapshot(landscapeProps(habits, day));
  }
  await endLeftoverUrges(widgets);
  await updateTodayActivity(widgets, getHabits(), day);
}

let queue: Promise<void> = Promise.resolve();

/** Brings the widgets, Live Activity, Control Center controls and watch up to date. Calls run one at a time. */
export function refreshWidgets() {
  queue = queue.then(refresh).catch(() => undefined);
  return queue;
}

/** Refreshes whenever the widget is tapped, or the watch logs something, while the app is running. */
export function listenForWidgetTaps() {
  const stopWatch = listenForWatchLogs(() => {
    refreshWidgets();
  });
  const widgets = load();
  if (!widgets) return stopWatch;
  const subscription = widgets.addUserInteractionListener(() => {
    refreshWidgets();
  });
  return () => {
    subscription.remove();
    stopWatch();
  };
}

/** Whether this device and build can show Live Activities. */
export function liveActivitiesAvailable() {
  const widgets = load();
  return Platform.OS === "ios" && !!widgets?.TodayActivity;
}

/** The craving timer on screen now, if any. */
let currentUrge: string | null = null;

/** Ends craving timers left behind when the app was closed during one. */
async function endLeftoverUrges(widgets: WidgetModules) {
  const left = widgets.UrgeActivity?.getInstances().filter((activity) => activity.getId() !== currentUrge) ?? [];
  await Promise.all(left.map((activity) => activity.end("immediate")));
}

/**
 * Shows the craving timer on the Lock Screen and in the Dynamic Island.
 * Returns a function that ends it.
 */
export function startUrgeActivity(habit: string, seconds: number) {
  const widgets = load();
  const startedAt = Date.now();
  const endsAt = startedAt + seconds * 1000;
  if (!widgets?.UrgeActivity || !widgets.areActivitiesEnabled()) return () => {};
  try {
    const activity = widgets.UrgeActivity.start(
      { habit, startedAt, endsAt, tint: getSettings().primaryColor },
      // The island shows one activity per app: this one, over today's progress.
      { url: "bendwell://", staleDate: new Date(endsAt), relevanceScore: 100 },
    );
    const id = activity.getId();
    currentUrge = id;
    endLeftoverUrges(widgets).catch(() => undefined);
    return () => {
      if (currentUrge === id) currentUrge = null;
      activity.end("immediate").catch(() => undefined);
    };
  } catch {
    return () => {};
  }
}
