import type { Frequency } from "./habits";
import type { HabitInput } from "./store";

export type HabitTemplate = { id: string; label: string; input: HabitInput };

const daily: Frequency = { every: 1, unit: "day" };
const weekly: Frequency = { every: 1, unit: "week" };

function build(id: string, label: string, icon: string, target: number, unit: string, frequency = daily): HabitTemplate {
  return { id, label, input: { kind: "build", name: label, icon, target, unit, frequency, note: "", reminders: [] } };
}

function quit(id: string, label: string, icon: string, target: number, unit: string, frequency = daily): HabitTemplate {
  return { id, label, input: { kind: "quit", name: label, icon, target, unit, frequency, note: "", reminders: [] } };
}

/** Starter habits for the walkthrough: picked in a tap, edited any time after. */
export const BUILD_TEMPLATES: HabitTemplate[] = [
  build("water", "Drink water", "water", 8, "glasses"),
  build("walk", "Walk", "walk", 1, "times"),
  build("read", "Read", "read", 1, "times"),
  build("gym", "Work out", "gym", 3, "times", weekly),
  build("meditate", "Meditate", "mind", 1, "times"),
  build("sleep", "Sleep by 11", "sleep", 1, "times"),
  build("journal", "Journal", "write", 1, "times"),
  build("vitamins", "Take vitamins", "pill", 1, "times"),
];

export const QUIT_TEMPLATES: HabitTemplate[] = [
  quit("smoke", "Smoking", "smoke", 0, "cigarettes"),
  quit("drink", "Drinking", "drink", 4, "drinks", weekly),
  quit("social", "Doomscrolling", "phone", 1, "sessions"),
  quit("sugar", "Sugary snacks", "food", 2, "snacks", weekly),
  quit("coffee", "Late coffee", "coffee", 0, "cups"),
];

export const TEMPLATES = [...BUILD_TEMPLATES, ...QUIT_TEMPLATES];
