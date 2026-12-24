import { addDays, type DateKey, fromKey, startOfWeek, toKey, type WeekStart } from "./dates";

/** Build: something to do. Quit: something to stop or cut back on. */
export type HabitKind = "build" | "quit";

export type PeriodUnit = "day" | "week" | "month";

/** How long one round of the habit lasts, such as every 2 weeks. */
export type Frequency = { every: number; unit: PeriodUnit };

/** A notification at a time of day, repeating on the chosen weekdays. */
export type Reminder = {
  id: string;
  hour: number;
  minute: number;
  /** Weekdays it repeats on, 0 for Sunday through 6 for Saturday. */
  days: number[];
};

/** What Apple Health or Health Connect can fill in for a build habit. */
export type HealthMetric = "steps" | "exercise" | "workouts" | "mindful" | "sleep" | "water";

/** A smaller goal for hard days, such as 10 push-ups instead of 100. */
export type SmallVersion = {
  /** Habits counted in amounts: the smaller amount. Yes/no habits: 1. */
  target: number;
  /** What the small version is, such as "Read one page". */
  label: string;
};

/** What got in the way of a missed day. */
export type MissReason = "tired" | "busy" | "away" | "sick" | "forgot";

export const MISS_REASONS: { id: MissReason; label: string; icon: { ios: string; android: string } }[] = [
  { id: "tired", label: "Tired", icon: { ios: "battery.25percent", android: "battery_2_bar" } },
  { id: "busy", label: "Busy", icon: { ios: "calendar.badge.clock", android: "event_busy" } },
  { id: "away", label: "Away", icon: { ios: "airplane", android: "flight" } },
  { id: "sick", label: "Sick", icon: { ios: "bandage.fill", android: "healing" } },
  { id: "forgot", label: "Forgot", icon: { ios: "questionmark.circle", android: "help" } },
];

/** How many days a habit needs to be steady before it can graduate. */
export const GRADUATION_DAYS = 66;
/** The share of its periods a habit has to keep, in that stretch, to graduate. */
const GRADUATION_RATE = 0.9;

export type Habit = {
  id: string;
  kind: HabitKind;
  name: string;
  /** A key of HABIT_ICONS, or an emoji. */
  icon: string;
  /**
   * Build: how many times per period counts as done.
   * Quit: how many are allowed per period. 0 means quitting completely.
   */
  target: number;
  /** What gets counted, such as "times", "glasses" or "cigarettes". */
  unit: string;
  frequency: Frequency;
  /** Optional detail, such as "20 minutes before bed". */
  note: string;
  /** The day the habit was added. Periods such as "every 2 weeks" count from it. */
  createdAt: DateKey;
  /** The first day that counts. Moves back when you log an earlier day. */
  since: DateKey;
  /** How many times the habit happened each day. Days with none are left out. */
  log: Record<DateKey, number>;
  reminders: Reminder[];
  /** Quit habits: cravings ridden out each day. */
  urges: Record<DateKey, number>;
  /**
   * Days taken off, such as a sick day or a planned night out. A skipped day
   * neither keeps nor breaks a streak, and for quit habits what's logged on it
   * doesn't count against the limit.
   */
  skips: Record<DateKey, true>;
  /**
   * Build habits only: filled in from Apple Health or Health Connect. A day's
   * count is raised to what Health measured; amounts added by hand on top stay.
   */
  health?: HealthMetric;
  /**
   * Days whose count came from Health. Those counts never leave this device.
   * Missing on a linked habit that arrived by sync, until its history is read here.
   */
  healthDays?: Record<DateKey, true>;
  /** Daily build habits: a smaller goal for hard days. */
  small?: SmallVersion;
  /** Days the small version was done, for habits where it isn't an amount. */
  smallDone?: Record<DateKey, true>;
  /** The routine the habit follows, such as "After coffee". */
  anchor?: string;
  /** Amounts the habit's screen adds in one tap, such as 250 for "+250 ml". Smallest first. */
  quickAdds?: number[];
  /** Why missed days were missed, as the person said. */
  missReasons?: Record<DateKey, MissReason>;
  /** The day the habit graduated: it's automatic now, off Today and on the Mastered shelf. */
  graduatedAt?: DateKey;
  /** "Not yet" to graduating: no offer again before this day. */
  graduationSnoozedUntil?: DateKey;
};

export const FREQUENCY_PRESETS: { label: string; frequency: Frequency }[] = [
  { label: "Day", frequency: { every: 1, unit: "day" } },
  { label: "Week", frequency: { every: 1, unit: "week" } },
  { label: "2 Weeks", frequency: { every: 2, unit: "week" } },
  { label: "Month", frequency: { every: 1, unit: "month" } },
  { label: "3 Months", frequency: { every: 3, unit: "month" } },
  { label: "Year", frequency: { every: 12, unit: "month" } },
];

const DAY_MS = 24 * 60 * 60 * 1000;

export function diffDays(from: DateKey, to: DateKey) {
  return Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / DAY_MS);
}

function monthNumber(key: DateKey) {
  const date = fromKey(key);
  return date.getFullYear() * 12 + date.getMonth();
}

export function sameFrequency(a: Frequency, b: Frequency) {
  return a.every === b.every && a.unit === b.unit;
}

/** Quitting completely is tracked day by day, whatever period was picked. */
export function frequencyOf(habit: Pick<Habit, "kind" | "target" | "frequency">): Frequency {
  return habit.kind === "quit" && habit.target === 0 ? { every: 1, unit: "day" } : habit.frequency;
}

/** True when each period is a single day. */
export function isDaily(habit: Habit) {
  return sameFrequency(frequencyOf(habit), { every: 1, unit: "day" });
}

export function countOn(habit: Habit, day: DateKey) {
  return habit.log[day] ?? 0;
}

// Low-energy days. The store keeps them and hands them over here, so every
// check below can count a small version in full on those days.
let lowDays: ReadonlySet<DateKey> = new Set();

export function setLowEnergyDays(days: Iterable<DateKey>) {
  lowDays = new Set(days);
}

export function isLowDay(day: DateKey) {
  return lowDays.has(day);
}

/** Habits still being worked on: graduated ones live on the Mastered shelf. */
export function inProgress<T extends Pick<Habit, "graduatedAt">>(habits: T[]): T[] {
  return habits.filter((habit) => !habit.graduatedAt);
}

/** Whether the habit has a small version to fall back on. */
export function hasSmall(habit: Habit): habit is Habit & { small: SmallVersion } {
  return habit.kind === "build" && !!habit.small && isDaily(habit);
}

/** Whether the small version was done on a day (or more). */
export function smallReached(habit: Habit, day: DateKey) {
  if (!hasSmall(habit)) return false;
  if (habit.smallDone?.[day]) return true;
  return habit.target > 1 && countOn(habit, day) >= habit.small.target;
}

/** The day's goal: the small version's amount on a low-energy day, the full goal otherwise. */
export function goalOn(habit: Habit, day: DateKey) {
  return hasSmall(habit) && isLowDay(day) ? habit.small.target : habit.target;
}

/**
 * The small version was done, but not the full goal. On a low-energy day that
 * counts in full; on other days it bends the streak instead of breaking it.
 */
export function onlySmallOn(habit: Habit, day: DateKey) {
  return smallReached(habit, day) && countOn(habit, day) < habit.target;
}

export function activeOn(habit: Habit, day: DateKey) {
  return habit.since <= day;
}

export function isSkipped(habit: Habit, day: DateKey) {
  return habit.skips[day] === true;
}

/** Whether the habit is expected on a day: started, and not skipped. */
export function dueOn(habit: Habit, day: DateKey) {
  return activeOn(habit, day) && !isSkipped(habit, day);
}

/** What a day adds toward the period: quit habits leave out skipped days. */
function countedOn(habit: Habit, day: DateKey, count = countOn(habit, day)) {
  return habit.kind === "quit" && isSkipped(habit, day) ? 0 : count;
}

// Periods are numbered from the one that holds createdAt, which is 0.

export function periodIndex(habit: Habit, day: DateKey, weekStartsOn: WeekStart) {
  const { every, unit } = frequencyOf(habit);
  if (unit === "day") return Math.floor(diffDays(habit.createdAt, day) / every);
  if (unit === "week") {
    const anchor = toKey(startOfWeek(fromKey(habit.createdAt), weekStartsOn));
    return Math.floor(diffDays(anchor, day) / (7 * every));
  }
  return Math.floor((monthNumber(day) - monthNumber(habit.createdAt)) / every);
}

export function periodBounds(habit: Habit, index: number, weekStartsOn: WeekStart) {
  const { every, unit } = frequencyOf(habit);
  let start: Date;
  let next: Date;
  if (unit === "day") {
    start = addDays(fromKey(habit.createdAt), index * every);
    next = addDays(start, every);
  } else if (unit === "week") {
    start = addDays(startOfWeek(fromKey(habit.createdAt), weekStartsOn), index * every * 7);
    next = addDays(start, every * 7);
  } else {
    const created = fromKey(habit.createdAt);
    start = new Date(created.getFullYear(), created.getMonth() + index * every, 1);
    next = new Date(start.getFullYear(), start.getMonth() + every, 1);
  }
  return { start: toKey(start), end: toKey(addDays(next, -1)) };
}

/** The total logged in the period holding `day`, up to and including `day`. */
export function periodToDate(habit: Habit, day: DateKey, weekStartsOn: WeekStart) {
  const { start } = periodBounds(habit, periodIndex(habit, day, weekStartsOn), weekStartsOn);
  let total = 0;
  for (const [key, count] of Object.entries(habit.log)) {
    if (key >= start && key <= day) total += countedOn(habit, key, count);
  }
  return total;
}

/** The total logged across the whole period holding `day`. */
export function periodTotal(habit: Habit, day: DateKey, weekStartsOn: WeekStart) {
  const { start, end } = periodBounds(habit, periodIndex(habit, day, weekStartsOn), weekStartsOn);
  let total = 0;
  for (const [key, count] of Object.entries(habit.log)) {
    if (key >= start && key <= end) total += count;
  }
  return total;
}

function totalsByPeriod(habit: Habit, weekStartsOn: WeekStart) {
  const totals = new Map<number, number>();
  for (const [key, count] of Object.entries(habit.log)) {
    const index = periodIndex(habit, key, weekStartsOn);
    totals.set(index, (totals.get(index) ?? 0) + countedOn(habit, key, count));
  }
  return totals;
}

/**
 * Whether the habit is in good shape on a day.
 * Build, daily: the day's goal was reached.
 * Build, longer periods: done that day, or the period's goal was already reached.
 * Quit: the period so far is within the limit.
 */
export function isDoneOn(habit: Habit, day: DateKey, weekStartsOn: WeekStart) {
  if (habit.kind === "quit") return periodToDate(habit, day, weekStartsOn) <= habit.target;
  if (isDaily(habit)) return countOn(habit, day) >= habit.target || (isLowDay(day) && smallReached(habit, day));
  return countOn(habit, day) > 0 || periodToDate(habit, day, weekStartsOn) >= habit.target;
}

/**
 * How much of a day's goal was reached, from 0 to 1, for rings that sum up a
 * day: 50 of 100 push-ups is half. Daily build habits fill part-way; a yes/no
 * habit's small version is half, unless it counts in full that day. Everything
 * else is all or nothing: a quit habit is within its limit or not, and a
 * longer-period habit is done that day or not.
 */
export function progressOn(habit: Habit, day: DateKey, weekStartsOn: WeekStart) {
  if (isDoneOn(habit, day, weekStartsOn)) return 1;
  if (habit.kind === "quit" || !isDaily(habit)) return 0;
  if (habit.target === 1) return onlySmallOn(habit, day) ? 0.5 : 0;
  return Math.min(1, countOn(habit, day) / goalOn(habit, day));
}

export type StreakState = "active" | "bent" | "none";

export type StreakInfo = {
  /** Periods kept in the current run. */
  current: number;
  /** The longest run the habit ever had. */
  best: number;
  /**
   * active: the run is alive. bent: the last period was missed, and the run
   * survives only if this one is kept. none: no run right now.
   */
  state: StreakState;
  /** Times a missed period was followed by a kept one. */
  comebacks: number;
};

/**
 * Streaks that forgive: "never miss twice". One missed period bends the run
 * without breaking it (it just doesn't add to it); two in a row break it.
 *
 * Build: a period is kept when it reaches the goal. The current period stays
 * open until then, so it neither adds nor breaks.
 * Quit: a period is kept while it's within the limit, the current one included.
 * Quitting completely goes day by day.
 * Skips: a skipped day is neutral. A longer period that falls short but holds
 * a skipped day is neutral too, rather than a miss.
 */
type Outcome = "kept" | "missed" | "neutral" | "open";

/**
 * How each period from the habit's start to today went.
 * kept / missed: as the goal says. neutral: a skipped day, or a longer period
 * that fell short but held a skipped day; or a day where only the small
 * version was done. Low-energy days count the small version as kept.
 * open: today's period for a build habit, which today can still keep.
 */
function outcomes(habit: Habit, today: DateKey, weekStartsOn: WeekStart) {
  const totals = totalsByPeriod(habit, weekStartsOn);
  const first = periodIndex(habit, habit.since, weekStartsOn);
  const last = periodIndex(habit, today, weekStartsOn);
  const daily = isDaily(habit);
  const small = hasSmall(habit);
  const skipped = new Set(
    Object.keys(habit.skips)
      .filter((key) => key <= today)
      .map((key) => periodIndex(habit, key, weekStartsOn)),
  );
  const result: { index: number; outcome: Outcome }[] = [];
  for (let index = first; index <= last; index++) {
    const total = totals.get(index) ?? 0;
    let kept = habit.kind === "quit" ? total <= habit.target : total >= habit.target;
    let outcome: Outcome;
    // A daily habit's period is one day, counted from createdAt.
    const day = small ? toKey(addDays(fromKey(habit.createdAt), index)) : "";
    if (!kept && small && smallReached(habit, day) && isLowDay(day)) kept = true;
    if (skipped.has(index) && (daily || !kept)) outcome = "neutral";
    else if (kept) outcome = "kept";
    else if (small && smallReached(habit, day)) outcome = "neutral";
    else if (habit.kind === "build" && index === last) outcome = "open";
    else outcome = "missed";
    result.push({ index, outcome });
  }
  return result;
}

export function streakInfo(habit: Habit, today: DateKey, weekStartsOn: WeekStart): StreakInfo {
  let run = 0;
  let best = 0;
  let misses = 0;
  let comebacks = 0;
  let first = true;
  for (const { outcome } of outcomes(habit, today, weekStartsOn)) {
    if (outcome === "kept") {
      if (misses > 0 && !first) comebacks += 1;
      run += 1;
      misses = 0;
    } else if (outcome === "missed") {
      misses += 1;
      if (misses >= 2) run = 0;
    }
    first = false;
    best = Math.max(best, run);
  }

  const state: StreakState = run === 0 ? "none" : misses === 1 ? "bent" : "active";
  return { current: run, best, state, comebacks };
}

/**
 * Whether the habit looks automatic: around since at least GRADUATION_DAYS,
 * and keeping nearly all of its periods over that stretch. Snoozed and
 * graduated habits aren't offered.
 */
export function readyToGraduate(habit: Habit, today: DateKey, weekStartsOn: WeekStart) {
  if (habit.graduatedAt || (habit.graduationSnoozedUntil && habit.graduationSnoozedUntil > today)) return false;
  if (diffDays(habit.since, today) < GRADUATION_DAYS) return false;
  const windowStart = periodIndex(habit, toKey(addDays(fromKey(today), -GRADUATION_DAYS)), weekStartsOn);
  const counted = outcomes(habit, today, weekStartsOn).filter(
    ({ index, outcome }) => index >= windowStart && (outcome === "kept" || outcome === "missed"),
  );
  // Weekly habits have about ten periods in the stretch, daily ones sixty-odd.
  if (counted.length < 3) return false;
  const kept = counted.filter(({ outcome }) => outcome === "kept").length;
  return kept / counted.length >= GRADUATION_RATE;
}

/** A daily build habit that was due on a past day and didn't happen, not even its small version. */
export function missedOn(habit: Habit, day: DateKey, today: DateKey, weekStartsOn: WeekStart) {
  if (habit.kind !== "build" || !isDaily(habit) || day >= today || !dueOn(habit, day)) return false;
  return !isDoneOn(habit, day, weekStartsOn) && !smallReached(habit, day);
}

export function currentStreak(habit: Habit, today: DateKey, weekStartsOn: WeekStart) {
  return streakInfo(habit, today, weekStartsOn).current;
}

export function bestStreak(habit: Habit, today: DateKey, weekStartsOn: WeekStart) {
  return streakInfo(habit, today, weekStartsOn).best;
}

/** A kind nudge for a bent streak, such as "Missed yesterday. Do it today to keep your streak." */
export function describeBent(habit: Habit) {
  const { every, unit } = frequencyOf(habit);
  const last = every !== 1 ? "the last round" : unit === "day" ? "yesterday" : `last ${unit}`;
  const now = every !== 1 ? "this round" : unit === "day" ? "today" : `this ${unit}`;
  if (habit.kind === "quit") {
    // A quit streak bends in the period being missed, so the next one saves it.
    const next = every !== 1 ? "next round" : unit === "day" ? "tomorrow" : `next ${unit}`;
    return `A slip, not a fall. Stay on track ${next} to keep your streak.`;
  }
  return `Missed ${last}. Do it ${now} to keep your streak.`;
}

// Words

export function describeFrequency({ every, unit }: Frequency) {
  if (unit === "month" && every === 12) return "year";
  if (every === 1) return unit;
  return `${every} ${unit}s`;
}

function plural(count: number, unit: string) {
  if (!unit) return `${count}`;
  if (count === 1 && unit.endsWith("s") && unit !== "times") return `${count} ${unit.slice(0, -1)}`;
  if (count === 1 && unit === "times") return "once";
  return `${count} ${unit}`;
}

/** The goal in a few words, such as "3 times per week" or "Max 2 drinks per week". */
export function describeGoal(habit: Pick<Habit, "kind" | "target" | "unit" | "frequency">) {
  const per = describeFrequency(frequencyOf(habit));
  if (habit.kind === "quit") {
    return habit.target === 0 ? "Quit completely" : `Max ${plural(habit.target, habit.unit)} per ${per}`;
  }
  if (habit.target === 1 && sameFrequency(habit.frequency, { every: 1, unit: "day" })) return "Every day";
  return `${plural(habit.target, habit.unit)} per ${per}`;
}

function periodName(habit: Habit) {
  const { every, unit } = frequencyOf(habit);
  if (every === 1) return unit === "day" ? "today" : `this ${unit}`;
  return "this period";
}

/** Where the habit stands on a day, such as "3/8 glasses" or "Clean today". */
export function describeProgress(habit: Habit, day: DateKey, weekStartsOn: WeekStart) {
  if (isSkipped(habit, day)) {
    return isDaily(habit) ? "Skipped" : `Skipped · ${periodToDate(habit, day, weekStartsOn)}/${plural(habit.target, habit.unit)} ${periodName(habit)}`;
  }
  if (habit.kind === "quit") {
    if (habit.target === 0) {
      const slips = countOn(habit, day);
      return slips === 0 ? "Clean" : `Slipped${slips > 1 ? ` ${slips}×` : ""}`;
    }
    return `${periodToDate(habit, day, weekStartsOn)}/${plural(habit.target, habit.unit)} ${periodName(habit)}`;
  }
  if (isDaily(habit)) {
    if (hasSmall(habit) && (isLowDay(day) || onlySmallOn(habit, day))) {
      // A low day aims for the small version; on other days it's a fallback that was used.
      const tag = isLowDay(day) ? "Low day" : "Small version";
      if (habit.target === 1 || smallReached(habit, day)) return `${tag} · ${habit.small.label}`;
      return `${tag} · ${countOn(habit, day)}/${plural(habit.small.target, habit.unit)}`;
    }
    return habit.target === 1
      ? habit.note || "Every day"
      : `${countOn(habit, day)}/${plural(habit.target, habit.unit)}`;
  }
  return `${periodToDate(habit, day, weekStartsOn)}/${plural(habit.target, habit.unit)} ${periodName(habit)}`;
}

/** The words after a streak's number, such as " days" or " in a row". */
export function streakUnit(habit: Habit, streak: number) {
  const { every, unit } = frequencyOf(habit);
  if (every !== 1) return " in a row";
  return ` ${unit}${streak === 1 ? "" : "s"}`;
}

/** A streak in words, such as "12 days" or "3 weeks". */
export function describeStreak(habit: Habit, streak: number) {
  return `${streak}${streakUnit(habit, streak)}`;
}

/** A streak short enough for a row, such as "12d" or "3w". */
export function shortStreak(habit: Habit, streak: number) {
  const { every, unit } = frequencyOf(habit);
  if (every !== 1) return `${streak}×`;
  return `${streak}${unit === "day" ? "d" : unit === "week" ? "w" : "mo"}`;
}
