import type { SymbolViewProps } from "expo-symbols";

type SymbolName = SymbolViewProps["name"];

/** Icons a habit can use: an SF Symbol on iOS and a Material Symbol on Android. */
export const HABIT_ICONS = {
  check: { ios: "checkmark", android: "check" },
  walk: { ios: "figure.walk", android: "directions_walk" },
  run: { ios: "figure.run", android: "directions_run" },
  gym: { ios: "dumbbell.fill", android: "fitness_center" },
  water: { ios: "drop.fill", android: "water_drop" },
  read: { ios: "book.fill", android: "menu_book" },
  write: { ios: "pencil", android: "edit" },
  sleep: { ios: "bed.double.fill", android: "bed" },
  mind: { ios: "brain.head.profile", android: "psychology" },
  heart: { ios: "heart.fill", android: "favorite" },
  food: { ios: "fork.knife", android: "restaurant" },
  leaf: { ios: "leaf.fill", android: "eco" },
  sun: { ios: "sun.max.fill", android: "light_mode" },
  pill: { ios: "pills.fill", android: "medication" },
  music: { ios: "music.note", android: "music_note" },
  phone: { ios: "phone.fill", android: "call" },
  money: { ios: "dollarsign.circle.fill", android: "payments" },
  clean: { ios: "sparkles", android: "cleaning_services" },
  smoke: { ios: "smoke.fill", android: "smoking_rooms" },
  drink: { ios: "wineglass.fill", android: "wine_bar" },
  coffee: { ios: "cup.and.saucer.fill", android: "coffee" },
  screen: { ios: "iphone", android: "smartphone" },
  game: { ios: "gamecontroller.fill", android: "sports_esports" },
  shop: { ios: "cart.fill", android: "shopping_cart" },
} satisfies Record<string, Extract<SymbolName, { ios?: unknown }>>;

export type HabitIcon = keyof typeof HABIT_ICONS;

export function habitIcon(key: string): SymbolName {
  return HABIT_ICONS[key as HabitIcon] ?? HABIT_ICONS.check;
}

/** A habit's icon is either a HABIT_ICONS key or an emoji the person picked. */
export function isEmojiIcon(icon: string) {
  return icon.length > 0 && !(icon in HABIT_ICONS);
}

/** Emoji offered first in the picker; any other can be typed. */
export const SUGGESTED_EMOJI = [
  "💪", "🏃", "🧘", "🚴", "🏊", "🥗", "💧", "📚",
  "✍️", "😴", "🧠", "🎸", "🎨", "🌱", "☀️", "🦷",
  "💊", "🚭", "🍺", "☕️", "📵", "🎮", "💸", "🍬",
];

const ZWJ = 0x200d;

/** Code points that attach to the emoji before them: variation selectors, skin tones, keycaps and tags. */
function attaches(cp: number) {
  return cp === 0xfe0f || cp === 0x20e3 || (cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0xe0020 && cp <= 0xe007f);
}

function isRegionalIndicator(cp: number) {
  return cp >= 0x1f1e6 && cp <= 0x1f1ff;
}

/**
 * The last emoji in typed text, or null if there's none, so typing a second
 * emoji replaces the first. Letters, digits and spaces are dropped.
 */
export function lastEmoji(text: string): string | null {
  const points = Array.from(text.replace(/[\sA-Za-z0-9.,!?'"()-]/g, ""));
  if (points.length === 0) return null;
  const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) {
    const segments = Array.from(new Segmenter(undefined, { granularity: "grapheme" }).segment(points.join("")));
    return segments[segments.length - 1]?.segment ?? null;
  }
  // No grapheme support: walk back over joined parts (👨‍👩‍👧), modifiers and flag pairs.
  let start = points.length - 1;
  const cp = (index: number) => points[index].codePointAt(0) ?? 0;
  while (start > 0) {
    const current = cp(start);
    const before = cp(start - 1);
    if (attaches(current) || current === ZWJ || before === ZWJ) start -= 1;
    else if (isRegionalIndicator(current) && isRegionalIndicator(before) && (points.length - start) % 2 === 1) start -= 1;
    else break;
  }
  const emoji = points.slice(start).join("");
  return attaches(cp(start)) ? null : emoji;
}
