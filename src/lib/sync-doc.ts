import type { Habit } from "./habits";
import type { Settings } from "./store";

// What travels between devices, and how two copies become one. The app's state
// is broken into small entries (a habit's name, one day's count), each with the
// time it last changed. Merging keeps the newer of each, so logging on a phone
// and editing on an iPad both survive. No native code or storage here.

/** An entry's value and when it changed. A null value is one that was removed. */
type Entry = [value: unknown, time: number];
export type SyncDoc = Record<string, Entry>;

/** The settings that follow the person. The rest belong to each device. */
export type SyncedSettings = Pick<Settings, "weekStartsOn" | "primaryColor" | "sounds" | "energyCheck" | "energy">;

const SETTINGS = ["weekStartsOn", "primaryColor", "sounds", "energyCheck"] as const;

/** Habit fields kept day by day: each day is an entry of its own. */
const DAY_FIELDS = ["log", "urges", "skips", "smallDone", "missReasons"] as const;

/** Habit fields kept whole. healthDays is left out: it's about this device's Health data. */
const FIELDS = [
  "kind",
  "name",
  "icon",
  "target",
  "unit",
  "frequency",
  "note",
  "createdAt",
  "since",
  "reminders",
  "health",
  "small",
  "anchor",
  "quickAdds",
  "graduatedAt",
  "graduationSnoozedUntil",
] as const;

// Fails to compile when a habit gains a field that isn't listed above.
type Unlisted = Exclude<keyof Habit, (typeof FIELDS)[number] | (typeof DAY_FIELDS)[number] | "id" | "healthDays">;
const everyFieldListed: [Unlisted] extends [never] ? true : Unlisted = true;
void everyFieldListed;

// Keys: "h|<habit>|<field>", "h|<habit>|<field>|<day>", "del|<habit>", "order", "s|<setting>", "energy|<day>".

function same(a: unknown, b: unknown) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** Days whose count came from Health stay on this device. */
function staysHere(habit: Habit, field: string, day: string) {
  return field === "log" && habit.healthDays?.[day] === true;
}

export function habitIds(doc: SyncDoc) {
  const ids = new Set<string>();
  for (const key of Object.keys(doc)) {
    const [type, id, field, day] = key.split("|");
    if (type === "h" && field === "name" && day === undefined) ids.add(id);
  }
  return ids;
}

function dropHabits(doc: SyncDoc, ids: Set<string>) {
  if (ids.size === 0) return;
  for (const key of Object.keys(doc)) {
    const [type, id] = key.split("|");
    if (type === "h" && ids.has(id)) delete doc[key];
  }
}

type RecordOptions = {
  now: number;
  defaults: SyncedSettings;
  /** The habits as last recorded, to skip those that didn't change. Null the first time after launch. */
  previous: readonly Habit[] | null;
};

/**
 * Notes in the doc (in place) what changed in the app. Returns whether anything did.
 * The first record of an empty doc is a starting point, not an edit: it gives way
 * to anything already synced, and settings never touched give way to everything.
 */
export function recordState(doc: SyncDoc, habits: readonly Habit[], settings: SyncedSettings, options: RecordOptions) {
  const { now, defaults, previous } = options;
  const starting = Object.keys(doc).length === 0;
  let changed = false;

  const put = (key: string, value: unknown, isDefault = false) => {
    const old = doc[key];
    if (old ? same(old[0], value) : value === null) return;
    doc[key] = [value, starting ? (isDefault ? 0 : 1) : Math.max(now, (old?.[1] ?? 0) + 1)];
    changed = true;
  };

  const before = new Set(previous);
  const edited = new Map(habits.filter((habit) => !before.has(habit)).map((habit) => [habit.id, habit]));
  for (const habit of edited.values()) {
    for (const field of FIELDS) put(`h|${habit.id}|${field}`, habit[field] ?? null);
    for (const field of DAY_FIELDS) {
      for (const [day, value] of Object.entries(habit[field] ?? {})) {
        if (!staysHere(habit, field, day)) put(`h|${habit.id}|${field}|${day}`, value);
      }
    }
  }

  // Days that are gone from a habit, or from the energy check, were cleared.
  for (const key of Object.keys(doc)) {
    const [type, id, field, day] = key.split("|");
    if (type === "energy" && settings.energy[id] === undefined) put(key, null);
    if (type !== "h" || day === undefined) continue;
    const habit = edited.get(id);
    const name = DAY_FIELDS.find((item) => item === field);
    if (!habit || !name || staysHere(habit, name, day)) continue;
    if (habit[name]?.[day] === undefined) put(key, null);
  }

  const here = new Set(habits.map((habit) => habit.id));
  const deleted = new Set([...habitIds(doc)].filter((id) => !here.has(id)));
  dropHabits(doc, deleted);
  for (const id of deleted) put(`del|${id}`, true);
  put("order", habits.map((habit) => habit.id), habits.length === 0);

  for (const name of SETTINGS) put(`s|${name}`, settings[name], same(settings[name], defaults[name]));
  for (const [day, value] of Object.entries(settings.energy)) put(`energy|${day}`, value);
  return changed;
}

/** Whether `next` replaces `old`. Ties go the same way on every device. */
function wins(next: Entry, old: Entry | undefined) {
  if (!old || next[1] !== old[1]) return !old || next[1] > old[1];
  return JSON.stringify(next[0]) > JSON.stringify(old[0]);
}

/** Brings another copy into the doc (in place). Returns the keys that changed. */
export function mergeDoc(doc: SyncDoc, other: SyncDoc): Set<string> {
  const changed = new Set<string>();
  const deleted = new Set<string>();
  for (const [key, entry] of Object.entries(other)) {
    if (!key.startsWith("del|") || doc[key]) continue;
    doc[key] = entry;
    changed.add(key);
    deleted.add(key.slice(4));
  }
  // A deleted habit stays deleted, whatever was logged elsewhere meanwhile.
  dropHabits(doc, deleted);
  for (const [key, entry] of Object.entries(other)) {
    const [type, id] = key.split("|");
    if (type === "del" || (type === "h" && doc[`del|${id}`])) continue;
    if (!wins(entry, doc[key])) continue;
    doc[key] = entry;
    changed.add(key);
  }
  return changed;
}

/** Whether `doc` already holds everything in `other`. */
export function covers(doc: SyncDoc, other: SyncDoc) {
  return Object.entries(other).every(([key, entry]) => {
    const [type, id] = key.split("|");
    return (type === "h" && !!doc[`del|${id}`]) || !(type === "del" ? !doc[key] : wins(entry, doc[key]));
  });
}

/** The app's state after a merge. Habits the merge didn't touch are kept as the same objects. */
export function readDoc(doc: SyncDoc, changed: Set<string>, habits: readonly Habit[], settings: SyncedSettings) {
  const local = new Map(habits.map((habit) => [habit.id, habit]));
  const touched = new Set([...changed].filter((key) => key.startsWith("h|")).map((key) => key.split("|")[1]));
  const built = new Map<string, Record<string, unknown>>();
  const nextSettings: Record<string, unknown> = {};
  const energy: Settings["energy"] = {};

  for (const [key, [value]] of Object.entries(doc)) {
    const [type, id, field, day] = key.split("|");
    if (type === "s" && value !== null && SETTINGS.some((name) => name === id)) nextSettings[id] = value;
    if (type === "energy" && value !== null) energy[id] = value as Settings["energy"][string];
    if (type !== "h" || (local.has(id) && !touched.has(id))) continue;
    let habit = built.get(id);
    if (!habit) built.set(id, (habit = { id, log: {}, urges: {}, skips: {}, reminders: [] }));
    if (value === null) continue;
    if (day === undefined) habit[field] = value;
    else ((habit[field] ??= {}) as Record<string, unknown>)[day] = value;
  }

  const all = new Map<string, Habit>();
  for (const id of habitIds(doc)) {
    const mine = local.get(id);
    const fresh = built.get(id) as Habit | undefined;
    if (!fresh) {
      if (mine) all.set(id, mine);
      continue;
    }
    if (mine?.healthDays) {
      fresh.healthDays = mine.healthDays;
      for (const day of Object.keys(mine.healthDays)) {
        if (mine.log[day] === undefined) delete fresh.log[day];
        else fresh.log[day] = mine.log[day];
      }
    }
    all.set(id, fresh);
  }

  const order = (doc.order?.[0] ?? []) as string[];
  const ordered = order.flatMap((id) => all.get(id) ?? []);
  const rest = [...all.values()]
    .filter((habit) => !order.includes(habit.id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return { habits: [...ordered, ...rest], settings: { ...settings, ...nextSettings, energy } as SyncedSettings };
}
