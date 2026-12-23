import { addDays, type DateKey, fromKey, toKey, type WeekStart } from "./dates";
import { countOn, dueOn, type Habit, isDaily, isDoneOn, streakInfo } from "./habits";

/** How far back patterns look: eight weeks. */
const WINDOW = 56;
/** Fewer days than this on either side is too little to call a pattern. */
const MIN_SAMPLES = 5;

export type Insight = {
  id: string;
  /** The finding, such as "60% fewer cigarettes". */
  headline: string;
  /** What it compares, such as "on days you Walk". */
  detail: string;
  /** Strength from 0 to 1, for ordering. */
  strength: number;
  icon: { ios: string; android: string };
};

function pastDays(today: DateKey, count: number) {
  // Today is still going, so patterns use the days before it.
  return Array.from({ length: count }, (_, i) => toKey(addDays(fromKey(today), -(count - i))));
}

const percent = (value: number) => `${Math.round(value * 100)}%`;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * Pairs of habits that move together. On days a build habit gets logged, does
 * another build habit get done more often, or a quit habit get logged less?
 */
export function correlations(habits: Habit[], today: DateKey, weekStartsOn: WeekStart): Insight[] {
  const days = pastDays(today, WINDOW);
  const found: Insight[] = [];

  for (const cause of habits) {
    if (cause.kind !== "build" || !isDaily(cause)) continue;
    for (const effect of habits) {
      if (effect.id === cause.id || !isDaily(effect)) continue;
      // Skipped days say nothing about either habit, so they're left out.
      const shared = days.filter((day) => dueOn(cause, day) && dueOn(effect, day));
      const withDays = shared.filter((day) => countOn(cause, day) > 0);
      const withoutDays = shared.filter((day) => countOn(cause, day) === 0);
      if (withDays.length < MIN_SAMPLES || withoutDays.length < MIN_SAMPLES) continue;

      if (effect.kind === "quit") {
        const withAvg = mean(withDays.map((day) => countOn(effect, day)));
        const withoutAvg = mean(withoutDays.map((day) => countOn(effect, day)));
        if (withoutAvg <= 0) continue;
        const drop = 1 - withAvg / withoutAvg;
        if (drop < 0.25) continue;
        found.push({
          id: `${cause.id}:${effect.id}`,
          headline: `${percent(drop)} fewer ${effect.unit || "slips"}`,
          detail: `${effect.name}, on days you log ${cause.name}`,
          strength: drop,
          icon: { ios: "arrow.down.right.circle.fill", android: "trending_down" },
        });
      } else {
        const rate = (list: DateKey[]) => list.filter((day) => isDoneOn(effect, day, weekStartsOn)).length / list.length;
        const withRate = rate(withDays);
        const withoutRate = rate(withoutDays);
        const lift = withRate - withoutRate;
        if (lift < 0.2) continue;
        found.push({
          id: `${cause.id}:${effect.id}`,
          headline: `${effect.name}: ${percent(withRate)} vs ${percent(withoutRate)}`,
          detail: `How often it's done on days you log ${cause.name}, and on days you don't`,
          strength: lift,
          icon: { ios: "link.circle.fill", android: "link" },
        });
      }
    }
  }
  return found.sort((a, b) => b.strength - a.strength);
}

const WEEKDAY_NAMES = (() => {
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + i).toLocaleDateString(undefined, { weekday: "long" }));
})();

/** The weekday each daily habit slips most on, when it clearly stands out. */
export function weakestWeekdays(habits: Habit[], today: DateKey, weekStartsOn: WeekStart): Insight[] {
  const days = pastDays(today, WINDOW);
  const found: Insight[] = [];

  for (const habit of habits) {
    if (!isDaily(habit)) continue;
    const active = days.filter((day) => dueOn(habit, day));
    if (active.length < 21) continue;
    const overall = active.filter((day) => isDoneOn(habit, day, weekStartsOn)).length / active.length;

    let weakest: { weekday: number; rate: number } | null = null;
    for (let weekday = 0; weekday < 7; weekday++) {
      const sample = active.filter((day) => fromKey(day).getDay() === weekday);
      if (sample.length < 3) continue;
      const rate = sample.filter((day) => isDoneOn(habit, day, weekStartsOn)).length / sample.length;
      if (!weakest || rate < weakest.rate) weakest = { weekday, rate };
    }
    if (!weakest || overall - weakest.rate < 0.25) continue;
    found.push({
      id: `${habit.id}:weekday`,
      headline: `${WEEKDAY_NAMES[weakest.weekday]}s are hardest`,
      detail: `${habit.name} is on track ${percent(weakest.rate)} of ${WEEKDAY_NAMES[weakest.weekday]}s, ${percent(overall)} overall. A reminder that day could help.`,
      strength: overall - weakest.rate,
      icon: { ios: "calendar.badge.exclamationmark", android: "event_busy" },
    });
  }
  return found.sort((a, b) => b.strength - a.strength);
}

export function insights(habits: Habit[], today: DateKey, weekStartsOn: WeekStart) {
  return [...correlations(habits, today, weekStartsOn), ...weakestWeekdays(habits, today, weekStartsOn)].sort(
    (a, b) => b.strength - a.strength,
  );
}

export type WeekSummary = {
  /** Share of habit-days on track, 0 to 100. */
  percent: number;
  perfectDays: number;
  /** Days of the week that have happened. */
  daysCounted: number;
  comebacks: number;
  urges: number;
  slips: number;
  /** The habit-days logged, build habits only. */
  logged: number;
  bestDay: DateKey | null;
};

/** How a week went, counting only days up to `today`. */
export function summarizeWeek(habits: Habit[], days: DateKey[], today: DateKey, weekStartsOn: WeekStart): WeekSummary {
  const counted = days.filter((day) => day <= today);
  let possible = 0;
  let onTrack = 0;
  let perfectDays = 0;
  let urges = 0;
  let slips = 0;
  let logged = 0;
  let bestDay: DateKey | null = null;
  let bestRate = -1;

  for (const day of counted) {
    const dayHabits = habits.filter((habit) => dueOn(habit, day));
    const done = dayHabits.filter((habit) => isDoneOn(habit, day, weekStartsOn)).length;
    possible += dayHabits.length;
    onTrack += done;
    if (dayHabits.length > 0 && done === dayHabits.length) perfectDays += 1;
    const rate = dayHabits.length ? done / dayHabits.length : -1;
    if (rate > bestRate) {
      bestRate = rate;
      bestDay = day;
    }
    for (const habit of habits) {
      urges += habit.urges[day] ?? 0;
      if (habit.kind === "quit") slips += countOn(habit, day);
      else if (countOn(habit, day) > 0) logged += 1;
    }
  }

  // Comebacks made this week: the count at its end, less the count before it.
  const end = counted[counted.length - 1] ?? days[0];
  const before = toKey(addDays(fromKey(days[0]), -1));
  const comebacks = habits.reduce((sum, habit) => {
    const after = streakInfo(habit, end, weekStartsOn).comebacks;
    const prior = before >= habit.since ? streakInfo(habit, before, weekStartsOn).comebacks : 0;
    return sum + Math.max(0, after - prior);
  }, 0);

  return {
    percent: possible === 0 ? 0 : Math.round((onTrack / possible) * 100),
    perfectDays,
    daysCounted: counted.length,
    comebacks,
    urges,
    slips,
    logged,
    bestDay: bestRate > 0 ? bestDay : null,
  };
}
