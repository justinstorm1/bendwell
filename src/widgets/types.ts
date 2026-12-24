// Shapes shared by the app and the widget layouts. Types only: widget layouts
// run in their own runtime and can't import app code.

/** One habit as a widget shows it for a day. */
export type WidgetHabit = {
  id: string;
  name: string;
  quit: boolean;
  /** Today's amount, or the period so far for longer periods. */
  value: number;
  target: number;
  done: boolean;
  skipped: boolean;
  /**
   * What a tap in the widget does: add one toward the goal, mark the day done
   * (for goals like 3 times a week), or nothing.
   */
  mode: "count" | "mark" | "none";
  /** Opens the habit in the app. */
  url: string;
};

export type TodayWidgetProps = {
  /** The day the entry shows, as YYYY-MM-DD. */
  day: string;
  habits: WidgetHabit[];
  /** The app's primary color, as hex. */
  tint: string;
  /** Counts taps made in the widget, so the app applies each one once. */
  seq: number;
  /** Taps the app hasn't applied yet, each "seq|habitId|day". */
  taps: string[];
};

export type TodayActivityProps = {
  done: number;
  total: number;
  /** The next habit to do, or "" when everything is done. */
  next: string;
  tint: string;
};

export type UrgeActivityProps = {
  habit: string;
  /** When the breathing timer starts and ends, in ms since 1970. */
  startedAt: number;
  endsAt: number;
  tint: string;
};

/** The landscape widget: a reed-and-sun scene that grows with steady habits. */
export type LandscapeWidgetProps = {
  /** 0 to 1: how steady the last two weeks were. Steadier reeds grow taller. */
  growth: number;
  /** 0 to 1: the share of yesterday's habits missed. Misses bend the reeds, never break them. */
  bend: number;
  /** One reed per habit in progress, 3 to 7. */
  reeds: number;
  headline: string;
  detail: string;
  /** The scene's background, the app's primary color as hex. */
  tint: string;
  /** Soft whites already mixed with the tint, for Android, which draws no see-through shapes: the sun and the ground. */
  sun: string;
  ground: string;
};
