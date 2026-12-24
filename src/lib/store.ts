import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { addDays, type DateKey, toKey, todayKey, type WeekStart } from "./dates";
import { type Habit, type MissReason, setLowEnergyDays } from "./habits";

export type { Habit } from "./habits";

/** What the habit form edits. History, dates and the id stay as they are. */
export type HabitInput = Pick<
  Habit,
  "kind" | "name" | "icon" | "target" | "unit" | "frequency" | "note" | "reminders" | "health" | "small" | "anchor" | "quickAdds"
>;

/** A weekly letter, and the facts it was written from: new facts mean a new letter. */
export type Letter = { facts: string; text: string; onDevice: boolean };

/** How the morning energy check was answered. */
export type Energy = "low" | "okay" | "good";

export type Settings = {
  weekStartsOn: WeekStart;
  primaryColor: string;
  /** Plays a sound when a habit's goal is met for its current period. */
  sounds: boolean;
  /** Whether the first-launch walkthrough was finished or skipped. */
  onboarded: boolean;
  /** Shows today's progress as a Live Activity on the Lock Screen (iOS). */
  liveActivity: boolean;
  /** The last widget tap applied, so each one counts once. */
  widgetSeq: number;
  /** The latest Siri and Shortcuts requests carried out, so a replay does nothing. */
  handledIntents: string[];
  /** Asks each morning how much energy there is. A low day counts small versions in full. */
  energyCheck: boolean;
  /** Suggests a low day after a short night, from Apple Health or Health Connect. */
  sleepHint: boolean;
  /** Each day's answer to the energy check. */
  energy: Record<DateKey, Energy>;
  /** Weekly letters already written, by the week's first day, so each is written once. */
  letters: Record<DateKey, Letter>;
};

type AppState = {
  version: 3;
  habits: Habit[];
  settings: Settings;
  /** Whether habits say which days came from Health. Data saved before that is marked on load. */
  healthMarked: true;
};

export const DEFAULT_PRIMARY_COLOR = "#ee6045";
const OLD_DEFAULT_PRIMARY_COLOR = "#0285f7";

const STORAGE_KEY = "habit-tracker/state";
const DEFAULT_STATE: AppState = {
  version: 3,
  healthMarked: true,
  habits: [],
  settings: {
    weekStartsOn: 0,
    primaryColor: DEFAULT_PRIMARY_COLOR,
    sounds: true,
    onboarded: false,
    liveActivity: false,
    widgetSeq: 0,
    handledIntents: [],
    energyCheck: true,
    sleepHint: false,
    energy: {},
    letters: {},
  },
};

export const DEFAULT_SETTINGS = DEFAULT_STATE.settings;

/** Habits saved before kinds and periods existed: yes/no, once a day. */
type HabitV1 = {
  id: string;
  name: string;
  goal: number | null;
  unit: string;
  createdAt: DateKey;
  completions: DateKey[];
};

function migrateV1(habit: HabitV1): Habit {
  return {
    id: habit.id,
    kind: "build",
    name: habit.name,
    icon: "check",
    target: 1,
    unit: "times",
    frequency: { every: 1, unit: "day" },
    note: habit.goal !== null ? `${habit.goal} ${habit.unit}`.trim() : habit.unit,
    createdAt: habit.createdAt,
    since: habit.createdAt,
    log: Object.fromEntries(habit.completions.map((day) => [day, 1])),
    reminders: [],
    urges: {},
    skips: {},
  };
}

/** Nothing says which of a linked habit's earlier days came from Health, so all of them count as if they did. */
function markHealthDays(habit: Habit): Pick<Habit, "healthDays"> | null {
  if (!habit.health) return null;
  return { healthDays: Object.fromEntries(Object.keys(habit.log).map((day) => [day, true as const])) };
}

function load(): AppState {
  try {
    const saved = Storage.getItemSync(STORAGE_KEY);
    if (!saved) return DEFAULT_STATE;
    const parsed = JSON.parse(saved) as { version?: number; habits?: unknown[]; settings?: Partial<Settings>; healthMarked?: boolean };
    const habits = (parsed.habits ?? []) as (Habit | HabitV1)[];
    const settings = { ...DEFAULT_STATE.settings, ...parsed.settings };
    const healthMarked = parsed.healthMarked === true;
    // Version 3 made coral the default; anyone still on the old default blue moves with it.
    if ((parsed.version ?? 1) < 3 && settings.primaryColor === OLD_DEFAULT_PRIMARY_COLOR) settings.primaryColor = DEFAULT_PRIMARY_COLOR;
    return {
      version: 3,
      healthMarked: true,
      habits:
        (parsed.version ?? 1) >= 2
          ? // Habits saved before reminders and urges existed have none.
            (habits as Habit[]).map((habit) => ({
              ...habit,
              reminders: habit.reminders ?? [],
              urges: habit.urges ?? {},
              skips: habit.skips ?? {},
              ...(healthMarked ? null : markHealthDays(habit)),
            }))
          : (habits as HabitV1[]).map(migrateV1),
      settings,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

let state = load();
setLowEnergyDays(lowDaysOf(state.settings.energy));

function lowDaysOf(energy: Record<DateKey, Energy>) {
  return Object.keys(energy).filter((day) => energy[day] === "low");
}
const listeners = new Set<() => void>();

let batching = false;

function update(next: AppState) {
  state = next;
  if (batching) return;
  Storage.setItemSync(STORAGE_KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

/** Runs several changes and saves them in one write, so they land together or not at all. */
export function batch(changes: () => void) {
  const before = state;
  batching = true;
  try {
    changes();
  } catch (error) {
    state = before;
    throw error;
  } finally {
    batching = false;
  }
  if (state !== before) update(state);
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useHabits(): Habit[] {
  return useSyncExternalStore(subscribe, () => state.habits);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => state.settings);
}

export function getSettings(): Settings {
  return state.settings;
}

export function getHabits(): Habit[] {
  return state.habits;
}

// Habits

export function newId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function createHabit(input: HabitInput): Habit {
  const today = todayKey();
  const healthDays = input.health ? { healthDays: {} } : null;
  return { ...input, id: newId(), createdAt: today, since: today, log: {}, urges: {}, skips: {}, ...healthDays };
}

export function addHabit(input: HabitInput) {
  update({ ...state, habits: [...state.habits, createHabit(input)] });
}

export function addHabits(inputs: HabitInput[]) {
  update({ ...state, habits: [...state.habits, ...inputs.map(createHabit)] });
}

export function updateHabit(id: string, input: HabitInput) {
  update({
    ...state,
    habits: state.habits.map((habit) => {
      if (habit.id !== id) return habit;
      // Linked here just now: Health fills in from this week, not the habit's whole past.
      const linked = input.health && input.health !== habit.health;
      return { ...habit, ...input, ...(linked ? { healthDays: habit.healthDays ?? {} } : null) };
    }),
  });
}

/** Puts habits in the given order. Habits missing from the list keep their place at the end. */
export function reorderHabits(ids: string[]) {
  const byId = new Map(state.habits.map((habit) => [habit.id, habit]));
  const ordered = ids.flatMap((id) => byId.get(id) ?? []);
  const rest = state.habits.filter((habit) => !ids.includes(habit.id));
  update({ ...state, habits: [...ordered, ...rest] });
}

export function deleteHabit(id: string) {
  update({ ...state, habits: state.habits.filter((habit) => habit.id !== id) });
}

export function deleteAllHabits() {
  update({ ...state, habits: [] });
}

function updateOne(id: string, change: (habit: Habit) => Habit) {
  update({ ...state, habits: state.habits.map((habit) => (habit.id === id ? change(habit) : habit)) });
}

/** Marks a yes/no habit's small version done on a day, or not. */
export function setSmallDone(id: string, day: DateKey, done: boolean) {
  updateOne(id, (habit) => {
    const smallDone = { ...habit.smallDone };
    if (done) smallDone[day] = true;
    else delete smallDone[day];
    // Doing the small version on a day before the habit existed starts it there, as logging does.
    return { ...habit, smallDone, since: done && day < habit.since ? day : habit.since };
  });
}

/** Saves why a day was missed, or clears it. */
export function setMissReason(id: string, day: DateKey, reason: MissReason | undefined) {
  updateOne(id, (habit) => {
    const missReasons = { ...habit.missReasons };
    if (reason) missReasons[day] = reason;
    else delete missReasons[day];
    return { ...habit, missReasons };
  });
}

/** Moves a habit to the Mastered shelf. Its history stays. */
export function graduateHabit(id: string, day: DateKey) {
  updateOne(id, (habit) => ({ ...habit, graduatedAt: day }));
}

/** Brings a graduated habit back to Today. */
export function bringBackHabit(id: string) {
  updateOne(id, (habit) => {
    const { graduatedAt: _, ...rest } = habit;
    return rest;
  });
}

/** "Not yet": no graduation offer for this habit before the given day. */
export function snoozeGraduation(id: string, until: DateKey) {
  updateOne(id, (habit) => ({ ...habit, graduationSnoozedUntil: until }));
}

/** Sets how many times a habit happened on a day. */
export function setCount(id: string, day: DateKey, count: number) {
  update({
    ...state,
    habits: state.habits.map((habit) => {
      if (habit.id !== id) return habit;
      const log = { ...habit.log };
      if (count > 0) log[day] = count;
      else delete log[day];
      // Logging a day before the habit existed moves its start back to that day.
      const since = count > 0 && day < habit.since ? day : habit.since;
      return { ...habit, log, since };
    }),
  });
}

/**
 * Raises days' counts to what Apple Health or Health Connect measured, in one
 * write. A day already at or above the measured amount stays as it is.
 */
export function applyHealthCounts(counts: Record<string, Record<DateKey, number>>) {
  let changed = false;
  const habits = state.habits.map((habit) => {
    const measured = counts[habit.id];
    if (!measured) return habit;
    let log = habit.log;
    let since = habit.since;
    // An empty read may only mean permission is missing, so it doesn't count as read.
    const read = Object.values(measured).some((value) => value > 0);
    let healthDays = habit.healthDays ?? (read ? {} : undefined);
    for (const [day, value] of Object.entries(measured)) {
      if (value <= (log[day] ?? 0)) continue;
      if (log === habit.log) log = { ...habit.log };
      log[day] = value;
      healthDays = { ...healthDays, [day]: true };
      if (day < since) since = day;
    }
    if (log === habit.log && healthDays === habit.healthDays) return habit;
    changed = true;
    return { ...habit, log, since, healthDays };
  });
  if (changed) update({ ...state, habits });
}

/** Takes a day off a habit, or puts it back. */
export function setSkipped(id: string, day: DateKey, skipped: boolean) {
  update({
    ...state,
    habits: state.habits.map((habit) => {
      if (habit.id !== id) return habit;
      const skips = { ...habit.skips };
      if (skipped) skips[day] = true;
      else delete skips[day];
      return { ...habit, skips };
    }),
  });
}

/** Counts a craving ridden out without slipping. */
export function logUrge(id: string, day: DateKey) {
  update({
    ...state,
    habits: state.habits.map((habit) =>
      habit.id === id ? { ...habit, urges: { ...habit.urges, [day]: (habit.urges[day] ?? 0) + 1 } } : habit,
    ),
  });
}

/** Puts in place what sync merged or a file brought in. Settings that belong to the device stay. */
export function applySynced(habits: Habit[], settings: Partial<Settings>) {
  const next = { ...state.settings, ...settings };
  setLowEnergyDays(lowDaysOf(next.energy));
  update({ ...state, habits, settings: next });
}

// Settings

export function setWeekStartsOn(weekStartsOn: WeekStart) {
  update({ ...state, settings: { ...state.settings, weekStartsOn } });
}

export function setPrimaryColor(primaryColor: string) {
  update({ ...state, settings: { ...state.settings, primaryColor } });
}

export function setSounds(sounds: boolean) {
  update({ ...state, settings: { ...state.settings, sounds } });
}

export function setOnboarded(onboarded: boolean) {
  update({ ...state, settings: { ...state.settings, onboarded } });
}

export function setLiveActivity(liveActivity: boolean) {
  update({ ...state, settings: { ...state.settings, liveActivity } });
}

export function setWidgetSeq(widgetSeq: number) {
  update({ ...state, settings: { ...state.settings, widgetSeq } });
}

/** Answers the energy check for a day. Answers older than 60 days are let go. */
export function setEnergy(day: DateKey, value: Energy | undefined) {
  const oldest = toKey(addDays(new Date(), -60));
  const energy: Record<DateKey, Energy> = {};
  for (const [key, answer] of Object.entries(state.settings.energy)) if (key >= oldest) energy[key] = answer;
  if (value) energy[day] = value;
  else delete energy[day];
  setLowEnergyDays(lowDaysOf(energy));
  // A new habits array too: screens that only read habits redraw with the day's new goals.
  update({ ...state, habits: [...state.habits], settings: { ...state.settings, energy } });
}

export function setEnergyCheck(energyCheck: boolean) {
  update({ ...state, settings: { ...state.settings, energyCheck } });
}

export function setSleepHint(sleepHint: boolean) {
  update({ ...state, settings: { ...state.settings, sleepHint } });
}

/** Keeps a week's letter. Only the latest eight are kept. */
export function saveLetter(weekStart: DateKey, letter: Letter) {
  const letters = Object.fromEntries(
    [...Object.entries(state.settings.letters).filter(([key]) => key !== weekStart), [weekStart, letter] as const]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8),
  );
  update({ ...state, settings: { ...state.settings, letters } });
}

/** Remembers a Siri request as carried out. Only the latest 100 are kept. */
export function markIntentHandled(id: string) {
  const handledIntents = [...state.settings.handledIntents.filter((item) => item !== id), id].slice(-100);
  update({ ...state, settings: { ...state.settings, handledIntents } });
}
