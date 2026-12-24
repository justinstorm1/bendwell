import { Platform } from "react-native";
import { addDays, type DateKey, fromKey, toKey, todayKey } from "./dates";
import type { Habit, HealthMetric } from "./habits";
import { hasFeature } from "./pro";
import { applyHealthCounts, getHabits } from "./store";

// Build habits can be filled in from Apple Health (iOS) or Health Connect
// (Android). The app reads the last week of the linked measurement whenever
// it comes to the front, and raises each day's count to it. Nothing is written
// to Health. Builds made before the health libraries were added have no native
// side, so they load lazily and everything here reports "unavailable".

type HealthKit = typeof import("@kingstinct/react-native-healthkit");
type HealthConnect = typeof import("react-native-health-connect");

export const HEALTH_SOURCE = Platform.OS === "ios" ? "Apple Health" : "Health Connect";

/** Each measurement, with the unit and starting goal the habit takes when linked. */
export const HEALTH_METRICS: { metric: HealthMetric; label: string; unit: string; target: number; step: number }[] = [
  { metric: "steps", label: "Steps", unit: "steps", target: 8000, step: 500 },
  { metric: "exercise", label: "Exercise", unit: "minutes", target: 30, step: 5 },
  { metric: "workouts", label: "Workouts", unit: "workouts", target: 1, step: 1 },
  { metric: "mindful", label: "Mindful", unit: "minutes", target: 10, step: 5 },
  { metric: "sleep", label: "Sleep", unit: "hours", target: 8, step: 0.5 },
  { metric: "water", label: "Water", unit: "ml", target: 2000, step: 250 },
];

/** How many days back each sync reads, so a few days away from the app still fill in. */
const DAYS_BACK = 7;
/** How far back the first read goes for a habit that arrived by sync, without its Health days. */
// Health Connect only shares the last 30 days before permission was given.
const FIRST_READ_DAYS = Platform.OS === "ios" ? 366 : 30;

let healthKit: HealthKit | null | undefined;
let healthConnect: HealthConnect | null | undefined;
let connectReady: Promise<boolean> | undefined;

function loadHealthKit(): HealthKit | null {
  if (healthKit !== undefined) return healthKit;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const module = require("@kingstinct/react-native-healthkit") as HealthKit;
    healthKit = module.isHealthDataAvailable() ? module : null;
  } catch {
    healthKit = null;
  }
  return healthKit;
}

function loadHealthConnect(): Promise<HealthConnect | null> {
  if (healthConnect === null) return Promise.resolve(null);
  if (!connectReady) {
    connectReady = (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const module = require("react-native-health-connect") as HealthConnect;
        const status = await module.getSdkStatus();
        if (status !== module.SdkAvailabilityStatus.SDK_AVAILABLE) return false;
        healthConnect = module;
        return await module.initialize();
      } catch {
        return false;
      }
    })();
  }
  return connectReady.then((ready) => {
    if (!ready) healthConnect = null;
    return healthConnect ?? null;
  });
}

/** Whether this device can link habits to Health. Health Connect is checked when first asked. */
export function healthAvailable() {
  if (Platform.OS === "ios") return loadHealthKit() !== null;
  return Platform.OS === "android";
}

// iOS

const HK_QUANTITY = {
  steps: { type: "HKQuantityTypeIdentifierStepCount", unit: "count" },
  exercise: { type: "HKQuantityTypeIdentifierAppleExerciseTime", unit: "min" },
  water: { type: "HKQuantityTypeIdentifierDietaryWater", unit: "mL" },
} as const;

const HK_CATEGORY = {
  mindful: "HKCategoryTypeIdentifierMindfulSession",
  sleep: "HKCategoryTypeIdentifierSleepAnalysis",
} as const;

function healthKitType(metric: HealthMetric) {
  if (metric === "workouts") return "HKWorkoutTypeIdentifier" as const;
  if (metric === "mindful" || metric === "sleep") return HK_CATEGORY[metric];
  return HK_QUANTITY[metric].type;
}

// Android

const HC_RECORD = {
  steps: "Steps",
  exercise: "ExerciseSession",
  workouts: "ExerciseSession",
  mindful: "MindfulnessSession",
  sleep: "SleepSession",
  water: "Hydration",
} as const;

/**
 * Asks to read the measurement. iOS never says whether reading was allowed,
 * so there the answer only means the question was shown.
 */
export async function requestHealthAccess(metric: HealthMetric): Promise<boolean> {
  try {
    if (Platform.OS === "ios") {
      const kit = loadHealthKit();
      if (!kit) return false;
      return await kit.requestAuthorization({ toRead: [healthKitType(metric)] });
    }
    const connect = await loadHealthConnect();
    if (!connect) return false;
    const recordType = HC_RECORD[metric];
    const granted = await connect.requestPermission([{ accessType: "read", recordType }]);
    return granted.some((permission) => "recordType" in permission && permission.recordType === recordType);
  } catch {
    return false;
  }
}

/** The local days to read, oldest first, not before the habit was added. */
function daysToRead(habit: Habit, today: DateKey) {
  const days: DateKey[] = [];
  const daysBack = habit.healthDays ? DAYS_BACK : FIRST_READ_DAYS;
  for (let back = daysBack - 1; back >= 0; back--) {
    const day = toKey(addDays(fromKey(today), -back));
    if (day >= habit.createdAt) days.push(day);
  }
  return days;
}

function dayRange(day: DateKey) {
  const start = fromKey(day);
  return { start, end: addDays(start, 1) };
}

/** Total time covered by intervals, counting overlaps once (a watch and a phone both tracking sleep). */
function coveredMs(intervals: { start: number; end: number }[]) {
  const sorted = intervals.filter((item) => item.end > item.start).sort((a, b) => a.start - b.start);
  let total = 0;
  let runStart = -Infinity;
  let runEnd = -Infinity;
  for (const { start, end } of sorted) {
    if (start > runEnd) {
      if (runEnd > runStart) total += runEnd - runStart;
      runStart = start;
      runEnd = end;
    } else {
      runEnd = Math.max(runEnd, end);
    }
  }
  if (runEnd > runStart) total += runEnd - runStart;
  return total;
}

/**
 * Sleep and mindful minutes are intervals. A night's sleep belongs to the day
 * it ends on; other intervals to the day they start on.
 */
function intervalsByDay(intervals: { start: number; end: number }[], days: DateKey[], byEnd: boolean) {
  const values: Record<DateKey, number> = {};
  for (const day of days) {
    const { start, end } = dayRange(day);
    const inDay = intervals.filter((item) => {
      const at = byEnd ? item.end : item.start;
      return at >= start.getTime() && at < end.getTime();
    });
    values[day] = coveredMs(inDay);
  }
  return values;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Health's raw amounts in the habit's units: whole steps, minutes and ml; hours to one decimal. */
function toHabitUnits(metric: HealthMetric, values: Record<DateKey, number>) {
  const result: Record<DateKey, number> = {};
  for (const [day, value] of Object.entries(values)) {
    if (metric === "sleep") result[day] = Math.round((value / HOUR) * 10) / 10;
    else if (metric === "mindful") result[day] = Math.round(value / MINUTE);
    else result[day] = Math.round(value);
  }
  return result;
}

async function readHealthKit(kit: HealthKit, metric: HealthMetric, days: DateKey[]) {
  const first = dayRange(days[0]).start;
  const last = dayRange(days[days.length - 1]).end;
  const values: Record<DateKey, number> = {};

  if (metric === "steps" || metric === "exercise" || metric === "water") {
    const { type, unit } = HK_QUANTITY[metric];
    const buckets = await kit.queryStatisticsCollectionForQuantity(type, ["cumulativeSum"], first, { day: 1 }, {
      filter: { date: { startDate: first, endDate: last } },
      unit,
    });
    for (const bucket of buckets) {
      if (!bucket.startDate) continue;
      const day = toKey(bucket.startDate);
      if (days.includes(day)) values[day] = bucket.sumQuantity?.quantity ?? 0;
    }
    return values;
  }

  if (metric === "workouts") {
    const workouts = await kit.queryWorkoutSamples({ limit: 0, filter: { date: { startDate: first, endDate: last } } });
    for (const day of days) values[day] = 0;
    for (const workout of workouts) {
      const day = toKey(workout.startDate);
      if (day in values) values[day] += 1;
    }
    return values;
  }

  // A night can start the evening before the first day.
  const from = metric === "sleep" ? addDays(first, -1) : first;
  const samples = await kit.queryCategorySamples(HK_CATEGORY[metric], {
    limit: 0,
    filter: { date: { startDate: from, endDate: last } },
  });
  const asleep = new Set<number>([
    kit.CategoryValueSleepAnalysis.asleepUnspecified,
    kit.CategoryValueSleepAnalysis.asleepCore,
    kit.CategoryValueSleepAnalysis.asleepDeep,
    kit.CategoryValueSleepAnalysis.asleepREM,
  ]);
  const intervals = samples
    .filter((sample) => metric !== "sleep" || asleep.has(Number(sample.value)))
    .map((sample) => ({ start: sample.startDate.getTime(), end: sample.endDate.getTime() }));
  return intervalsByDay(intervals, days, metric === "sleep");
}

async function readHealthConnect(connect: HealthConnect, metric: HealthMetric, days: DateKey[]) {
  const values: Record<DateKey, number> = {};

  if (metric === "steps" || metric === "exercise" || metric === "water") {
    // One total per day: Health Connect leaves out duplicates from different apps.
    for (const day of days) {
      const { start, end } = dayRange(day);
      const timeRangeFilter = { operator: "between" as const, startTime: start.toISOString(), endTime: end.toISOString() };
      if (metric === "steps") {
        const result = await connect.aggregateRecord({ recordType: "Steps", timeRangeFilter });
        values[day] = result.COUNT_TOTAL;
      } else if (metric === "exercise") {
        const result = await connect.aggregateRecord({ recordType: "ExerciseSession", timeRangeFilter });
        values[day] = result.EXERCISE_DURATION_TOTAL.inSeconds / 60;
      } else {
        const result = await connect.aggregateRecord({ recordType: "Hydration", timeRangeFilter });
        values[day] = result.VOLUME_TOTAL.inMilliliters;
      }
    }
    return values;
  }

  const first = dayRange(days[0]).start;
  const from = metric === "sleep" ? addDays(first, -1) : first;
  const last = dayRange(days[days.length - 1]).end;
  const timeRangeFilter = { operator: "between" as const, startTime: from.toISOString(), endTime: last.toISOString() };
  const recordType = HC_RECORD[metric];
  const records: { startTime: string; endTime: string }[] = [];
  let pageToken: string | undefined;
  do {
    const page = await connect.readRecords(recordType, { timeRangeFilter, pageToken });
    records.push(...page.records);
    pageToken = page.pageToken || undefined;
  } while (pageToken);

  const intervals = records.map((record) => ({
    start: new Date(record.startTime).getTime(),
    end: new Date(record.endTime).getTime(),
  }));
  if (metric === "workouts") {
    for (const day of days) values[day] = 0;
    for (const { start } of intervals) {
      const day = toKey(new Date(start));
      if (day in values) values[day] += 1;
    }
    return values;
  }
  return intervalsByDay(intervals, days, metric === "sleep");
}

async function readMetric(metric: HealthMetric, days: DateKey[]): Promise<Record<DateKey, number> | null> {
  if (days.length === 0) return {};
  if (Platform.OS === "ios") {
    const kit = loadHealthKit();
    return kit ? readHealthKit(kit, metric, days) : null;
  }
  const connect = await loadHealthConnect();
  return connect ? readHealthConnect(connect, metric, days) : null;
}

let syncing: Promise<void> | null = null;

/**
 * Reads Health for every linked habit and raises the days it measured more
 * than was logged. A sync already running is reused rather than started twice.
 */
export function syncHealth(): Promise<void> {
  if (syncing) return syncing;
  syncing = (async () => {
    const today = todayKey();
    const linked = getHabits().filter((habit) => habit.kind === "build" && habit.health && !habit.graduatedAt);
    if (linked.length === 0 || !hasFeature("health") || !healthAvailable()) return;
    const counts: Record<string, Record<DateKey, number>> = {};
    for (const habit of linked) {
      const metric = habit.health as HealthMetric;
      try {
        const values = await readMetric(metric, daysToRead(habit, today));
        if (values) counts[habit.id] = toHabitUnits(metric, values);
      } catch (error) {
        console.warn(`Couldn't read ${metric} from ${HEALTH_SOURCE}`, error);
      }
    }
    applyHealthCounts(counts);
  })().finally(() => {
    syncing = null;
  });
  return syncing;
}

/**
 * Hours slept on each night, keyed by the day it ended. Nights with nothing
 * recorded (or no permission to read sleep) are left out. Null when Health
 * can't be read at all.
 */
export async function readSleepHours(days: DateKey[]): Promise<Record<DateKey, number> | null> {
  if (!healthAvailable()) return null;
  try {
    const values = await readMetric("sleep", days);
    if (!values) return null;
    return Object.fromEntries(Object.entries(toHabitUnits("sleep", values)).filter(([, hours]) => hours > 0));
  } catch {
    return null;
  }
}
