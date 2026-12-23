/** A calendar day in local time, written yyyy-mm-dd. Sorts as text. */
export type DateKey = string;

/** 0 = weeks start on Sunday, 1 = on Monday (matches Date.getDay()). */
export type WeekStart = 0 | 1;

export function toKey(date: Date): DateKey {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromKey(key: DateKey): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function todayKey(): DateKey {
  return toKey(new Date());
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

export function startOfWeek(date: Date, weekStartsOn: WeekStart): Date {
  const offset = (date.getDay() - weekStartsOn + 7) % 7;
  return addDays(date, -offset);
}

export function weekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function formatDay(key: DateKey, options: Intl.DateTimeFormatOptions): string {
  return fromKey(key).toLocaleDateString(undefined, options);
}

export function formatRange(start: Date, end: Date): string {
  const sameMonth = start.getMonth() === end.getMonth();
  const from = start.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const to = end.toLocaleDateString(undefined, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" });
  return `${from} – ${to}`;
}
