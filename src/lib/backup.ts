import type { DateKey } from "./dates";
import type { Frequency, Habit, HealthMetric, MissReason, Reminder } from "./habits";
import type { Energy, Settings } from "./store";

// The file people can export and import. A file can come from anywhere, so
// everything in it is checked and rebuilt field by field. No native code here.

const APP = "bendwell";
const FORMAT = 1;

/** The settings worth carrying. The rest belong to the device they were made on. */
export type BackupSettings = Pick<Settings, "weekStartsOn" | "primaryColor" | "sounds" | "energyCheck" | "energy" | "letters">;

export type Backup = { exportedAt: string; habits: Habit[]; settings: Partial<BackupSettings> };

export class BackupError extends Error {}

export function writeBackup(habits: Habit[], settings: BackupSettings, exportedAt: string) {
  const { weekStartsOn, primaryColor, sounds, energyCheck, energy, letters } = settings;
  const data = { app: APP, format: FORMAT, exportedAt, habits, settings: { weekStartsOn, primaryColor, sounds, energyCheck, energy, letters } };
  return JSON.stringify(data, null, 2);
}

type Fields = Record<string, unknown>;

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ID = /^[\w-]{1,64}$/;
const METRICS: readonly HealthMetric[] = ["steps", "exercise", "workouts", "mindful", "sleep", "water"];
const REASONS: readonly MissReason[] = ["tired", "busy", "away", "sick", "forgot"];
const ENERGY: readonly Energy[] = ["low", "okay", "good"];

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isDay = (value: unknown): value is DateKey => typeof value === "string" && DAY.test(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isAmount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isPositive = (value: unknown): value is number => isAmount(value) && value > 0;
const isTrue = (value: unknown): value is true => value === true;
const isWhole = (value: unknown, from: number, to: number): value is number =>
  Number.isInteger(value) && (value as number) >= from && (value as number) <= to;
const oneOf =
  <T>(options: readonly T[]) =>
  (value: unknown): value is T =>
    options.includes(value as T);

/** Keeps the days whose value checks out. */
function days<T>(value: unknown, check: (item: unknown) => item is T): Record<DateKey, T> {
  if (!isFields(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [DateKey, T] => isDay(entry[0]) && check(entry[1])));
}

function readFrequency(value: unknown): Frequency {
  if (isFields(value) && isWhole(value.every, 1, 366) && (value.unit === "day" || value.unit === "week" || value.unit === "month")) {
    return { every: value.every, unit: value.unit };
  }
  return { every: 1, unit: "day" };
}

function readReminders(value: unknown): Reminder[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (!isFields(item) || !isText(item.id) || !isWhole(item.hour, 0, 23) || !isWhole(item.minute, 0, 59) || !Array.isArray(item.days)) return [];
    return [{ id: item.id, hour: item.hour, minute: item.minute, days: item.days.filter((day) => isWhole(day, 0, 6)) }];
  });
}

/** A habit from a file, or null when it's missing what every habit needs. */
function readHabit(value: unknown): Habit | null {
  if (!isFields(value)) return null;
  const { id, kind, name, createdAt } = value;
  if (!isText(id) || !ID.test(id) || (kind !== "build" && kind !== "quit") || !isText(name) || !name.trim() || !isDay(createdAt)) return null;
  const habit: Habit = {
    id,
    kind,
    name: name.trim(),
    icon: isText(value.icon) && value.icon ? value.icon : "check",
    target: isPositive(value.target) || (kind === "quit" && value.target === 0) ? (value.target as number) : 1,
    unit: isText(value.unit) && value.unit ? value.unit : "times",
    frequency: readFrequency(value.frequency),
    note: isText(value.note) ? value.note : "",
    createdAt,
    since: isDay(value.since) ? value.since : createdAt,
    log: days(value.log, isPositive),
    reminders: readReminders(value.reminders),
    urges: days(value.urges, isPositive),
    skips: days(value.skips, isTrue),
  };
  if (oneOf(METRICS)(value.health)) {
    habit.health = value.health;
    // Without the marks, count every day as Health's, so none of it is synced by mistake.
    habit.healthDays = isFields(value.healthDays)
      ? days(value.healthDays, isTrue)
      : Object.fromEntries(Object.keys(habit.log).map((day) => [day, true as const]));
  } else if (isFields(value.healthDays)) {
    habit.healthDays = days(value.healthDays, isTrue);
  }
  if (isFields(value.small) && isPositive(value.small.target) && isText(value.small.label)) {
    habit.small = { target: value.small.target, label: value.small.label };
  }
  if (isFields(value.smallDone)) habit.smallDone = days(value.smallDone, isTrue);
  if (isText(value.anchor) && value.anchor) habit.anchor = value.anchor;
  if (Array.isArray(value.quickAdds)) {
    const amounts = value.quickAdds.filter(isPositive);
    if (amounts.length > 0) habit.quickAdds = amounts;
  }
  if (isFields(value.missReasons)) habit.missReasons = days(value.missReasons, oneOf(REASONS));
  if (isDay(value.graduatedAt)) habit.graduatedAt = value.graduatedAt;
  if (isDay(value.graduationSnoozedUntil)) habit.graduationSnoozedUntil = value.graduationSnoozedUntil;
  return habit;
}

function readSettings(value: unknown): Partial<BackupSettings> {
  if (!isFields(value)) return {};
  const settings: Partial<BackupSettings> = { energy: days(value.energy, oneOf(ENERGY)) };
  if (value.weekStartsOn === 0 || value.weekStartsOn === 1) settings.weekStartsOn = value.weekStartsOn;
  if (isText(value.primaryColor) && /^#[0-9a-f]{6}$/i.test(value.primaryColor)) settings.primaryColor = value.primaryColor;
  if (typeof value.sounds === "boolean") settings.sounds = value.sounds;
  if (typeof value.energyCheck === "boolean") settings.energyCheck = value.energyCheck;
  settings.letters = days(
    value.letters,
    (item): item is Settings["letters"][string] =>
      isFields(item) && isText(item.facts) && isText(item.text) && typeof item.onDevice === "boolean",
  );
  return settings;
}

/** Reads an exported file. Throws a BackupError that says what's wrong with it. */
export function readBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("This isn’t a Bendwell export.");
  }
  if (!isFields(data) || data.app !== APP || !Array.isArray(data.habits)) throw new BackupError("This isn’t a Bendwell export.");
  if (!isWhole(data.format, 1, FORMAT)) throw new BackupError("This file was made by a newer version of Bendwell. Update the app, then try again.");
  const seen = new Set<string>();
  const habits = data.habits.map(readHabit);
  // Leaving some out quietly would look like lost data.
  if (habits.some((habit) => !habit || seen.has(habit.id) || !seen.add(habit.id))) {
    throw new BackupError("Some habits in this file are damaged, so nothing was imported.");
  }
  return { exportedAt: isText(data.exportedAt) ? data.exportedAt : "", habits: habits as Habit[], settings: readSettings(data.settings) };
}

type Options = {
  /** A habit deleted while syncing can't come back under its old id: every device would delete it again. */
  wasDeleted: (id: string) => boolean;
  newId: () => string;
};

/** The file's habits, with new ids where the old ones can't be used. */
function usable(habits: Habit[], { wasDeleted, newId }: Options) {
  return habits.map((habit) => (wasDeleted(habit.id) ? { ...habit, id: newId() } : habit));
}

/** Adds what's missing. Where both have something, what's in the app stays. */
export function addBackup(habits: Habit[], settings: BackupSettings, backup: Backup, options: Options) {
  const incoming = new Map(backup.habits.map((habit) => [habit.id, habit]));
  const merged = habits.map((habit) => {
    const old = incoming.get(habit.id);
    if (!old) return habit;
    incoming.delete(habit.id);
    const next: Habit = {
      ...habit,
      since: old.since < habit.since ? old.since : habit.since,
      log: { ...old.log, ...habit.log },
      urges: { ...old.urges, ...habit.urges },
      skips: { ...old.skips, ...habit.skips },
    };
    if (old.smallDone || habit.smallDone) next.smallDone = { ...old.smallDone, ...habit.smallDone };
    if (old.missReasons || habit.missReasons) next.missReasons = { ...old.missReasons, ...habit.missReasons };
    if (old.healthDays || habit.healthDays) {
      // A mark from the file goes with its count, so only for days taken from the file.
      const taken = Object.keys(old.healthDays ?? {}).filter((day) => habit.log[day] === undefined);
      next.healthDays = { ...Object.fromEntries(taken.map((day) => [day, true as const])), ...habit.healthDays };
    }
    return next;
  });
  return {
    habits: [...merged, ...usable([...incoming.values()], options)],
    settings: {
      energy: { ...backup.settings.energy, ...settings.energy },
      letters: { ...backup.settings.letters, ...settings.letters },
    },
  };
}

/** Puts the file's habits and settings in place of what's in the app. */
export function replaceWithBackup(backup: Backup, options: Options) {
  return { habits: usable(backup.habits, options), settings: backup.settings };
}
