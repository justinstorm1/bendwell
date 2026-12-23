import { LetterWriter } from "../../modules/letter-writer";
import { addDays, type DateKey, fromKey, toKey, type WeekStart } from "./dates";
import { readSleepHours } from "./health";
import {
  dueOn,
  type Habit,
  isDaily,
  isDoneOn,
  isLowDay,
  MISS_REASONS,
  type MissReason,
  missedOn,
  onlySmallOn,
  periodToDate,
} from "./habits";
import type { WeekSummary } from "./insights";
import { getSettings, type Letter, saveLetter } from "./store";

/** A night shorter than this counts as short. */
const SHORT_NIGHT = 6;

type HabitWeek = {
  name: string;
  /** Daily build habits: days the goal was met, of days it was due. */
  kept: number;
  due: number;
  /** Days only the small version was done, on days that weren't low-energy days. */
  small: number;
  missed: number;
  reasons: Partial<Record<MissReason, number>>;
};

export type WeekFacts = {
  percent: number;
  perfectDays: number;
  comebacks: number;
  daily: HabitWeek[];
  /** Weekly and monthly goals met by the end of the week. */
  longerMet: string[];
  longerOpen: string[];
  /** Quit habits: days within the limit, of days due. */
  quitting: { name: string; clean: number; due: number }[];
  lowDays: number;
  /** Small versions done on low-energy days. */
  lowDaySmalls: number;
  reasons: Partial<Record<MissReason, number>>;
  /** Only when sleep can be read: misses after short nights, compared with other days. */
  sleep?: { shortNights: number; missRateShort: number; missRateOther: number };
};

const REASON_WORDS: Record<MissReason, string> = {
  tired: "you were tired",
  busy: "you were busy",
  away: "you were away",
  sick: "you were sick",
  forgot: "it slipped your mind",
};

function topReason(reasons: Partial<Record<MissReason, number>>): MissReason | undefined {
  let best: MissReason | undefined;
  for (const { id } of MISS_REASONS) if ((reasons[id] ?? 0) > (best ? reasons[best] ?? 0 : 0)) best = id;
  return best;
}

/** What happened in a week, as numbers the letter can be written from. */
export async function weekFacts(
  habits: Habit[],
  days: DateKey[],
  today: DateKey,
  weekStartsOn: WeekStart,
  summary: WeekSummary,
): Promise<WeekFacts> {
  const reasons: Partial<Record<MissReason, number>> = {};
  const daily: HabitWeek[] = [];
  const longerMet: string[] = [];
  const longerOpen: string[] = [];
  const quitting: WeekFacts["quitting"] = [];
  let lowDaySmalls = 0;

  for (const habit of habits) {
    const due = days.filter((day) => dueOn(habit, day));
    if (due.length === 0) continue;
    if (habit.kind === "quit") {
      quitting.push({ name: habit.name, clean: due.filter((day) => isDoneOn(habit, day, weekStartsOn)).length, due: due.length });
      continue;
    }
    if (!isDaily(habit)) {
      const last = days[days.length - 1];
      (periodToDate(habit, last, weekStartsOn) >= habit.target ? longerMet : longerOpen).push(habit.name);
      continue;
    }
    const week: HabitWeek = { name: habit.name, kept: 0, due: due.length, small: 0, missed: 0, reasons: {} };
    for (const day of due) {
      if (isDoneOn(habit, day, weekStartsOn)) {
        week.kept += 1;
        if (isLowDay(day) && onlySmallOn(habit, day)) lowDaySmalls += 1;
      } else if (onlySmallOn(habit, day)) {
        week.small += 1;
      } else if (missedOn(habit, day, today, weekStartsOn)) {
        week.missed += 1;
        const reason = habit.missReasons?.[day];
        if (reason) {
          week.reasons[reason] = (week.reasons[reason] ?? 0) + 1;
          reasons[reason] = (reasons[reason] ?? 0) + 1;
        }
      }
    }
    daily.push(week);
  }

  const facts: WeekFacts = {
    percent: summary.percent,
    perfectDays: summary.perfectDays,
    comebacks: summary.comebacks,
    daily,
    longerMet,
    longerOpen,
    quitting,
    lowDays: days.filter(isLowDay).length,
    lowDaySmalls,
    reasons,
  };

  // Sleep, when the person turned on sleep suggestions: are misses more common after a short night?
  if (getSettings().sleepHint) {
    const hours = await readSleepHours(days);
    if (hours) {
      const dailyHabits = habits.filter((habit) => habit.kind === "build" && isDaily(habit));
      const missRate = (list: DateKey[]) => {
        let due = 0;
        let missed = 0;
        for (const day of list) {
          for (const habit of dailyHabits) {
            if (!dueOn(habit, day)) continue;
            due += 1;
            if (missedOn(habit, day, today, weekStartsOn)) missed += 1;
          }
        }
        return due === 0 ? 0 : missed / due;
      };
      const measured = days.filter((day) => hours[day] !== undefined);
      const short = measured.filter((day) => hours[day] < SHORT_NIGHT);
      const other = measured.filter((day) => hours[day] >= SHORT_NIGHT);
      if (short.length > 0 && other.length > 0) {
        facts.sleep = { shortNights: short.length, missRateShort: missRate(short), missRateOther: missRate(other) };
      }
    }
  }
  return facts;
}

const pct = (value: number) => `${Math.round(value * 100)}%`;

/** The facts as plain lines, for the on-device model's prompt. */
export function describeFacts(facts: WeekFacts) {
  const lines = [`On track: ${facts.percent}% of habits across the week.`, `Perfect days: ${facts.perfectDays}.`];
  if (facts.comebacks > 0) lines.push(`Comebacks (a miss followed by getting back on track): ${facts.comebacks}.`);
  for (const habit of facts.daily) {
    let line = `${habit.name}: done ${habit.kept} of ${habit.due} days`;
    if (habit.small > 0) line += `, small version on ${habit.small} more`;
    if (habit.missed > 0) {
      const given = Object.entries(habit.reasons).map(([reason, count]) => `${reason} ${count}`);
      line += `, missed ${habit.missed}${given.length > 0 ? ` (reasons given: ${given.join(", ")})` : ""}`;
    }
    lines.push(`${line}.`);
  }
  if (facts.longerMet.length > 0) lines.push(`Weekly goals met: ${facts.longerMet.join(", ")}.`);
  if (facts.longerOpen.length > 0) lines.push(`Weekly goals not met: ${facts.longerOpen.join(", ")}.`);
  for (const habit of facts.quitting) lines.push(`Quitting ${habit.name}: within the limit ${habit.clean} of ${habit.due} days.`);
  if (facts.lowDays > 0) {
    lines.push(`Low-energy days: ${facts.lowDays}, with ${facts.lowDaySmalls} small versions done on them.`);
  }
  if (facts.sleep) {
    lines.push(
      `Nights under ${SHORT_NIGHT} hours of sleep: ${facts.sleep.shortNights}. Habits missed the next day: ${pct(facts.sleep.missRateShort)}, compared with ${pct(facts.sleep.missRateOther)} after longer nights.`,
    );
  }
  return lines.join("\n");
}

/** The letter written from the facts in the app, for phones without Apple's model and for Android. */
export function plainLetter(facts: WeekFacts) {
  const sentences: string[] = [];
  const counted = facts.daily.filter((habit) => habit.due >= 3);
  const steadiest = [...counted].sort((a, b) => b.kept / b.due - a.kept / a.due)[0];
  const struggling = [...facts.daily].sort((a, b) => b.missed - a.missed)[0];

  if (facts.percent >= 85) sentences.push(`You were on track ${facts.percent}% of the time last week. That’s a strong rhythm.`);
  else if (facts.percent >= 50) sentences.push(`You were on track ${facts.percent}% of the time last week. Steady progress.`);
  else if (facts.percent > 0) sentences.push(`Last week was a harder one, at ${facts.percent}% on track. Every week starts fresh.`);
  else sentences.push("Last week was quiet. Starting again is the whole skill.");

  if (steadiest && steadiest.kept > 0) {
    sentences.push(`${steadiest.name} was your steadiest habit: ${steadiest.kept} of ${steadiest.due} days.`);
  }
  if (facts.comebacks > 0) {
    sentences.push(`You came back after a miss ${facts.comebacks === 1 ? "once" : `${facts.comebacks} times`}. That’s what bending without breaking looks like.`);
  }
  const smalls = facts.daily.reduce((sum, habit) => sum + habit.small, 0) + facts.lowDaySmalls;
  if (smalls > 0) sentences.push(`Small versions kept ${smalls === 1 ? "one day" : `${smalls} days`} from becoming a miss.`);

  const reason = topReason(facts.reasons);
  if (struggling && struggling.missed >= 2 && struggling !== steadiest) {
    const habitReason = topReason(struggling.reasons);
    sentences.push(
      `${struggling.name} slipped ${struggling.missed} times${habitReason ? `, mostly when ${REASON_WORDS[habitReason]}` : ""}.`,
    );
  }
  if (facts.sleep && facts.sleep.missRateShort > facts.sleep.missRateOther + 0.15) {
    sentences.push(
      `After the ${facts.sleep.shortNights === 1 ? "night" : `${facts.sleep.shortNights} nights`} you slept under ${SHORT_NIGHT} hours, ${pct(facts.sleep.missRateShort)} of habits slipped, against ${pct(facts.sleep.missRateOther)} on other days.`,
    );
  }

  const focus = struggling && struggling.missed > 0 ? struggling.name : "one habit";
  const suggestion: Record<MissReason, string> = {
    tired: `Next week, give ${focus} a small version, so tired days still count.`,
    busy: `Next week, try ${focus} earlier in the day, before the day fills up.`,
    away: "Next time you travel, skip those days ahead of time so they don’t count against you.",
    sick: "Rest is part of it. Skip sick days so they don’t count against you.",
    forgot: `Next week, anchor ${focus} to something you already do, like after coffee.`,
  };
  sentences.push(reason ? suggestion[reason] : facts.sleep && facts.sleep.missRateShort > facts.sleep.missRateOther + 0.15
    ? "Next week, try marking short-night mornings as low days."
    : `Next week, give ${focus} a little extra care.`);
  return sentences.join(" ");
}

/** Whether letters are written by Apple's on-device model here. */
export function writesOnDevice() {
  try {
    return LetterWriter?.isAvailable() ?? false;
  } catch {
    return false;
  }
}

/**
 * The week's letter. Written once per set of facts and kept, so reopening the
 * review shows the same letter until something about the week changes (such
 * as a reason given for a miss). Falls back to the plain letter when the
 * on-device model isn't available or can't write it.
 */
export async function letterFor(weekStart: DateKey, facts: WeekFacts): Promise<Letter> {
  const described = describeFacts(facts);
  const saved = getSettings().letters[weekStart];
  if (saved && saved.facts === described) return saved;
  let letter: Letter = { facts: described, text: plainLetter(facts), onDevice: false };
  if (writesOnDevice() && LetterWriter) {
    try {
      const written = await LetterWriter.write(described);
      // The model sometimes leaves sentences starting in lowercase.
      const text = written.replace(/(^|[.!?]\s+)([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
      if (text) letter = { facts: described, text, onDevice: true };
    } catch (error) {
      console.warn("The on-device letter couldn't be written; using the plain one", error);
    }
  }
  saveLetter(weekStart, letter);
  return letter;
}

/** The first day of the week before the one holding today. */
export function lastWeekStart(today: DateKey, weekStartsOn: WeekStart) {
  const date = fromKey(today);
  const offset = (date.getDay() - weekStartsOn + 7) % 7;
  return toKey(addDays(date, -offset - 7));
}

