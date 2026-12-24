import { BottomSheet, BottomSheetScrollView } from "@/components/bottom-sheet";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { useSheetRoute } from "@/components/sheet-screen";
import { Stepper } from "@/components/stepper";
import { Tabs, TabsList, TabsTrigger } from "@/components/tabs";
import { TimeWheelPicker } from "@/components/time-wheel-picker";
import { useColors } from "@/hooks/use-colors";
import type { WeekStart } from "@/lib/dates";
import { HABIT_ICONS, type HabitIcon, isEmojiIcon, lastEmoji, SUGGESTED_EMOJI } from "@/lib/habit-icons";
import {
  describeFrequency,
  describeGoal,
  type Frequency,
  FREQUENCY_PRESETS,
  type HabitKind,
  type HealthMetric,
  type Reminder,
  sameFrequency,
  type SmallVersion,
} from "@/lib/habits";
import { HEALTH_METRICS, HEALTH_SOURCE, healthAvailable, requestHealthAccess } from "@/lib/health";
import { describeDays, ensureNotificationPermission, formatTime, newReminder } from "@/lib/reminders";
import { usePro } from "@/lib/pro";
import { addHabit, deleteHabit, type HabitInput, newId, updateHabit, useHabits, useSettings } from "@/lib/store";
import { toolbarIcons } from "@/lib/toolbar-icons";
import * as Haptics from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { type ReactNode, useState } from "react";
import { Alert, Platform, Pressable, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const UNIT_SUGGESTIONS: Record<HabitKind, string[]> = {
  build: ["times", "minutes", "glasses", "pages", "km", "steps"],
  quit: ["times", "cigarettes", "drinks", "cups", "hours", "dollars"],
};

const DEFAULT_ICON: Record<HabitKind, HabitIcon> = { build: "check", quit: "leaf" };

const ANCHOR_SUGGESTIONS = ["After waking up", "After coffee", "After lunch", "After work", "Before bed"];

/** A starting small version: a tenth of the goal, such as 10 of 100 push-ups. */
function suggestSmall(target: number, unit: string): SmallVersion {
  if (target <= 1) return { target: 1, label: "" };
  const amount = Math.max(1, Math.round(target / 10));
  return { target: amount, label: `${amount} ${unit || "times"}` };
}

type SmallFieldProps = {
  small: SmallVersion | undefined;
  target: number;
  unit: string;
  onChange: (small: SmallVersion | undefined) => void;
};

/** A smaller goal for hard days: an amount for counted habits, a description for yes/no ones. */
function SmallField({ small, target, unit, onChange }: SmallFieldProps) {
  const counted = target > 1;
  const units = unit || "times";
  return (
    <Field
      label="Small version"
      hint={
        small
          ? "On hard days, doing just this keeps your streak bent, not broken. On a low-energy day it counts in full."
          : "A smaller goal for hard days, so a bad day still counts for something."
      }
    >
      <View className="flex-row flex-wrap gap-2">
        <Chip label="Off" selected={!small} onPress={() => onChange(undefined)} />
        <Chip label="On" selected={!!small} onPress={() => !small && onChange(suggestSmall(target, unit))} />
      </View>
      {small ? (
        <View className="gap-3">
          {counted ? (
            <View className="flex-row items-center gap-3">
              <Stepper
                value={Math.min(small.target, target - 1)}
                onValueChange={(amount) => {
                  // The label follows the amount until it's written by hand.
                  const auto = small.label === `${small.target} ${units}` || small.label === "";
                  onChange({ target: amount, label: auto ? `${amount} ${units}` : small.label });
                }}
                min={1}
                max={Math.max(1, target - 1)}
                accessibilityLabel={`Small version, in ${units}`}
              />
              <Text className="flex-1 text-sm text-muted">{units}, instead of {target}</Text>
            </View>
          ) : null}
          <Input
            placeholder={counted ? `${small.target} ${units}` : "Read one page, a 5-minute walk…"}
            value={small.label}
            onChangeText={(label) => onChange({ ...small, label })}
            autoCapitalize="sentences"
            accessibilityLabel="What the small version is"
          />
        </View>
      ) : null}
    </Field>
  );
}

const MAX_QUICK_ADDS = 4;

function formatAmount(value: number) {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

type QuickAddFieldProps = { amounts: number[]; unit: string; onChange: (amounts: number[]) => void };

/** Amounts the habit's screen offers as one-tap buttons under its ring, such as +250 ml. */
function QuickAddField({ amounts, unit, onChange }: QuickAddFieldProps) {
  const colors = useColors();
  const [draft, setDraft] = useState("");
  const units = unit || "times";
  // Amounts can be fractional, such as 0.5 km, written with a comma or a point.
  const amount = Math.round(Number(draft.replace(",", ".")) * 100) / 100;
  const full = amounts.length >= MAX_QUICK_ADDS;
  const valid = draft.trim() !== "" && Number.isFinite(amount) && amount > 0 && !amounts.includes(amount) && !full;
  const add = () => {
    if (!valid) return;
    Haptics.selectionAsync();
    onChange([...amounts, amount].sort((a, b) => a - b));
    setDraft("");
  };
  return (
    <Field
      label="Quick add"
      hint={
        full
          ? `That’s the most, ${MAX_QUICK_ADDS}. Tap one to remove it.`
          : `One-tap buttons under the ring on the habit’s screen, such as +2 ${units}. Up to ${MAX_QUICK_ADDS}.`
      }
    >
      {amounts.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {amounts.map((value) => (
            <Pressable
              key={value}
              onPress={() => onChange(amounts.filter((item) => item !== value))}
              accessibilityRole="button"
              accessibilityLabel={`Remove quick add of ${formatAmount(value)} ${units}`}
              className="flex-row items-center gap-1.5 rounded-full border border-border bg-surface py-1.5 ps-3 pe-2.5 active:opacity-70"
            >
              <Text className="text-sm font-medium text-foreground">
                +{formatAmount(value)} {units}
              </Text>
              <SymbolView name={{ ios: "xmark", android: "close" }} size={11} tintColor={colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {!full ? (
        <View className="flex-row items-center gap-3">
          <Input
            className="flex-1"
            placeholder={`Amount in ${units}`}
            value={draft}
            onChangeText={setDraft}
            keyboardType="decimal-pad"
            returnKeyType="done"
            onSubmitEditing={add}
            accessibilityLabel={`Quick add amount, in ${units}`}
          />
          <Button variant="outline" disabled={!valid} onPress={add}>
            Add
          </Button>
        </View>
      ) : null}
    </Field>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="px-1 text-sm font-medium text-foreground">{label}</Text>
      {children}
      {hint ? <Text className="px-1 text-xs text-muted">{hint}</Text> : null}
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={`rounded-full border px-3 py-1.5 active:opacity-70 ${selected ? "border-primary bg-primary" : "border-border bg-surface"}`}
    >
      <Text className={`text-sm font-medium ${selected ? "text-on-primary" : "text-foreground"}`}>{label}</Text>
    </Pressable>
  );
}

type RemindersFieldProps = {
  reminders: Reminder[];
  onChange: (reminders: Reminder[]) => void;
  weekStartsOn: WeekStart;
};

/** Reminder rows that open into a time wheel and weekday toggles. */
function RemindersField({ reminders, onChange, weekStartsOn }: RemindersFieldProps) {
  const colors = useColors();
  const [openId, setOpenId] = useState<string | null>(null);
  const weekdays = Array.from({ length: 7 }, (_, i) => (i + weekStartsOn) % 7);

  const update = (id: string, patch: Partial<Reminder>) =>
    onChange(reminders.map((reminder) => (reminder.id === id ? { ...reminder, ...patch } : reminder)));

  const add = async () => {
    if (!(await ensureNotificationPermission())) return;
    const reminder = newReminder(newId());
    onChange([...reminders, reminder]);
    setOpenId(reminder.id);
  };

  return (
    <Field label="Reminders" hint={reminders.length > 0 ? "A notification at each time, on the days you pick." : undefined}>
      <View className="overflow-hidden rounded-2xl border border-border bg-surface">
        {reminders.map((reminder, index) => {
          const open = reminder.id === openId;
          return (
            <View key={reminder.id} className={index > 0 ? "border-t border-border" : ""}>
              <Pressable
                onPress={() => setOpenId(open ? null : reminder.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={`Reminder at ${formatTime(reminder.hour, reminder.minute)}, ${describeDays(reminder.days, weekStartsOn)}`}
                className="min-h-14 flex-row items-center gap-3 px-4 py-2.5 active:opacity-70"
              >
                <SymbolView name={{ ios: "bell.fill", android: "notifications" }} size={18} tintColor={colors.primary} />
                <View className="flex-1">
                  <Text className="text-[17px] font-semibold text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                    {formatTime(reminder.hour, reminder.minute)}
                  </Text>
                  <Text className="text-xs text-muted">{describeDays(reminder.days, weekStartsOn)}</Text>
                </View>
                <SymbolView
                  name={open ? { ios: "chevron.up", android: "expand_less" } : { ios: "chevron.down", android: "expand_more" }}
                  size={14}
                  tintColor={colors.muted}
                />
              </Pressable>

              {open ? (
                <View className="gap-4 px-4 pb-4">
                  <TimeWheelPicker
                    hour={reminder.hour}
                    minute={reminder.minute}
                    onChange={(hour, minute) => update(reminder.id, { hour, minute })}
                  />
                  <View className="flex-row justify-between">
                    {weekdays.map((day) => {
                      const on = reminder.days.includes(day);
                      const name = new Date(2000, 0, 2 + day).toLocaleDateString(undefined, { weekday: "long" });
                      return (
                        <Pressable
                          key={day}
                          onPress={() => {
                            Haptics.selectionAsync();
                            // At least one day stays on; remove the reminder to turn it off.
                            const days = on ? reminder.days.filter((d) => d !== day) : [...reminder.days, day].sort();
                            if (days.length > 0) update(reminder.id, { days });
                          }}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          accessibilityLabel={name}
                          className={`size-10 items-center justify-center rounded-full active:opacity-70 ${on ? "bg-primary" : "bg-background"}`}
                        >
                          <Text className={`text-sm font-semibold ${on ? "text-on-primary" : "text-muted"}`}>{name.charAt(0)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Pressable
                    onPress={() => {
                      onChange(reminders.filter((item) => item.id !== reminder.id));
                      setOpenId(null);
                    }}
                    accessibilityRole="button"
                    className="items-center py-1 active:opacity-60"
                  >
                    <Text className="text-sm font-semibold text-destructive">Remove Reminder</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
        <Pressable
          onPress={add}
          accessibilityRole="button"
          className={`min-h-12 flex-row items-center gap-3 px-4 active:opacity-70 ${reminders.length > 0 ? "border-t border-border" : ""}`}
        >
          <SymbolView name={{ ios: "plus.circle.fill", android: "add_circle" }} size={20} tintColor={colors.primary} />
          <Text className="text-[15px] font-medium text-primary">Add Reminder</Text>
        </Pressable>
      </View>
    </Field>
  );
}

type IconFieldProps = { icon: string; onChange: (icon: string) => void };

/** Picks a symbol from the set, or any emoji: a suggested one or one typed. */
function IconField({ icon, onChange }: IconFieldProps) {
  const colors = useColors();
  const [mode, setMode] = useState<"symbol" | "emoji">(isEmojiIcon(icon) ? "emoji" : "symbol");
  const typed = isEmojiIcon(icon) && !SUGGESTED_EMOJI.includes(icon) ? icon : "";

  return (
    <Field label="Icon" hint={mode === "emoji" ? "Pick one, or type any emoji below." : undefined}>
      <Tabs variant="pill" value={mode} onValueChange={(value) => setMode(value as "symbol" | "emoji")}>
        <TabsList>
          <TabsTrigger value="symbol">Symbol</TabsTrigger>
          <TabsTrigger value="emoji">Emoji</TabsTrigger>
        </TabsList>
      </Tabs>
      {mode === "symbol" ? (
        <View className="flex-row flex-wrap gap-2">
          {(Object.keys(HABIT_ICONS) as HabitIcon[]).map((key) => {
            const selected = key === icon;
            return (
              <Pressable
                key={key}
                onPress={() => onChange(key)}
                accessibilityRole="button"
                accessibilityLabel={key}
                accessibilityState={{ selected }}
                className={`size-11 items-center justify-center rounded-full active:opacity-70 ${selected ? "bg-primary" : "bg-surface"}`}
              >
                <SymbolView name={HABIT_ICONS[key]} size={20} tintColor={selected ? "#ffffff" : colors.foreground} />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <>
          <View className="flex-row flex-wrap gap-2">
            {SUGGESTED_EMOJI.map((emoji) => {
              const selected = emoji === icon;
              return (
                <Pressable
                  key={emoji}
                  onPress={() => onChange(emoji)}
                  accessibilityRole="button"
                  accessibilityLabel={emoji}
                  accessibilityState={{ selected }}
                  className={`size-11 items-center justify-center rounded-full active:opacity-70 ${selected ? "border-2 border-primary bg-surface" : "bg-surface"}`}
                >
                  <Text allowFontScaling={false} style={{ fontSize: 22 }}>
                    {emoji}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Input
            placeholder="Any other emoji"
            value={typed}
            onChangeText={(text) => {
              const emoji = lastEmoji(text);
              if (emoji) onChange(emoji);
            }}
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Type an emoji"
          />
        </>
      )}
    </Field>
  );
}

type HealthFieldProps = {
  value: HealthMetric | undefined;
  onChange: (metric: HealthMetric | undefined) => void;
};

/** Links a build habit to a Health measurement, after asking to read it. */
function HealthField({ value, onChange }: HealthFieldProps) {
  const [asking, setAsking] = useState(false);
  const unlocked = usePro().has("health");

  const pick = async (metric: HealthMetric) => {
    if (!unlocked) {
      router.push({ pathname: "/pro", params: { feature: "health" } });
      return;
    }
    if (metric === value || asking) return;
    setAsking(true);
    const allowed = await requestHealthAccess(metric);
    setAsking(false);
    // iOS never says whether reading was allowed, so it links either way.
    if (!allowed && Platform.OS !== "ios") {
      Alert.alert(
        `${HEALTH_SOURCE} isn't available`,
        `Allow access in ${HEALTH_SOURCE}, or install it from the Play Store, then try again.`,
      );
      return;
    }
    Haptics.selectionAsync();
    onChange(metric);
  };

  return (
    <Field
      label={`Fill in from ${HEALTH_SOURCE}`}
      hint={
        !unlocked
          ? value
            ? `Paused. Habits that log themselves are part of Pro.`
            : `Habits that log themselves are part of Pro.`
          : value
          ? `Logged for you each time you open the app. You can still add to it by hand.`
          : `Pick what to read, and the habit logs itself.`
      }
    >
      <View className="flex-row flex-wrap gap-2">
        <Chip label="Off" selected={!value} onPress={() => onChange(undefined)} />
        {HEALTH_METRICS.map((item) => (
          <Chip key={item.metric} label={item.label} selected={item.metric === value} onPress={() => pick(item.metric)} />
        ))}
      </View>
    </Field>
  );
}

type SheetHeaderProps = { title: string; canSave: boolean; onCancel: () => void; onSave: () => void };

/** Android's stand-in for the iOS sheet's toolbar: cancel, title, save. */
function SheetHeader({ title, canSave, onCancel, onSave }: SheetHeaderProps) {
  const colors = useColors();
  return (
    <View className="flex-row items-center justify-between px-4 pb-3">
      <Pressable
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        className="size-11 items-center justify-center rounded-full bg-surface active:opacity-70"
      >
        <SymbolView name={{ ios: "xmark", android: "close" }} size={18} tintColor={colors.foreground} />
      </Pressable>
      <Text className="text-[17px] font-semibold text-foreground">{title}</Text>
      <Pressable
        onPress={onSave}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityLabel="Save"
        accessibilityState={{ disabled: !canSave }}
        className={`size-11 items-center justify-center rounded-full bg-primary active:opacity-70 ${canSave ? "" : "opacity-40"}`}
      >
        <SymbolView name={{ ios: "checkmark", android: "check" }} size={18} tintColor="#ffffff" />
      </Pressable>
    </View>
  );
}

export default function HabitFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const habits = useHabits();
  const habit = id ? habits.find((item) => item.id === id) : undefined;
  const { weekStartsOn } = useSettings();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? "build");
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit?.icon ?? DEFAULT_ICON.build);
  const [target, setTarget] = useState(habit?.target ?? 1);
  const [unit, setUnit] = useState(habit?.unit ?? "times");
  const [frequency, setFrequency] = useState<Frequency>(habit?.frequency ?? { every: 1, unit: "day" });
  const [note, setNote] = useState(habit?.note ?? "");
  const [reminders, setReminders] = useState<Reminder[]>(habit?.reminders ?? []);
  const [health, setHealth] = useState<HealthMetric | undefined>(habit?.health);
  const [small, setSmall] = useState<SmallVersion | undefined>(habit?.small);
  const [anchor, setAnchor] = useState(habit?.anchor ?? "");
  const [quickAdds, setQuickAdds] = useState<number[]>(habit?.quickAdds ?? []);
  // Android shows the form in beUI's sheet, which slides away before the route closes.
  const { open: sheetOpen, close } = useSheetRoute();

  const title = habit ? "Edit Habit" : "New Habit";
  const trimmedName = name.trim();
  const canSave = trimmedName.length > 0;
  const quitCompletely = kind === "quit" && target === 0;
  const per = describeFrequency(frequency);
  const linked = kind === "build" ? HEALTH_METRICS.find((item) => item.metric === health) : undefined;
  // Small versions are for daily build habits: they stand in for a day's goal.
  const smallAllowed = kind === "build" && sameFrequency(frequency, { every: 1, unit: "day" });
  const cleanSmall = (value: SmallVersion): SmallVersion => {
    const amount = target > 1 ? Math.min(Math.max(1, value.target), target - 1) : 1;
    return { target: amount, label: value.label.trim() || (target > 1 ? `${amount} ${unit.trim() || "times"}` : "Small version") };
  };


  const changeKind = (next: HabitKind) => {
    if (next === kind) return;
    setKind(next);
    // Starting points that fit the kind: do it once, or stop completely.
    setTarget(next === "build" ? 1 : 0);
    if (icon === DEFAULT_ICON[kind]) setIcon(DEFAULT_ICON[next]);
  };

  const input: HabitInput = {
    kind,
    name: trimmedName,
    icon,
    target,
    unit: unit.trim() || "times",
    frequency: quitCompletely ? { every: 1, unit: "day" } : frequency,
    note: note.trim(),
    reminders,
    health: kind === "build" ? health : undefined,
    small: smallAllowed && small ? cleanSmall(small) : undefined,
    anchor: anchor.trim() || undefined,
    quickAdds: quickAdds.length > 0 ? quickAdds : undefined,
  };

  // Linking a measurement takes its unit, and its usual goal while the goal is still untouched.
  const changeHealth = (metric: HealthMetric | undefined) => {
    setHealth(metric);
    const next = HEALTH_METRICS.find((item) => item.metric === metric);
    const previous = HEALTH_METRICS.find((item) => item.metric === health);
    if (!next) {
      // Unlinked: back to the plain starting point, unless the goal was changed by hand.
      if (target === previous?.target) setTarget(1);
      if (unit === previous?.unit) setUnit("times");
      return;
    }
    if (target === 1 || target === previous?.target) setTarget(next.target);
    setUnit(next.unit);
  };

  const save = () => {
    if (!canSave) return;
    if (habit) updateHabit(habit.id, input);
    else addHabit(input);
    close();
  };

  const confirmDelete = () => {
    if (!habit) return;
    Alert.alert(`Delete “${habit.name}”?`, "Its history, streak and reminders will be deleted too.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteHabit(habit.id);
          close();
        },
      },
    ]);
  };

  const fields = (
    <>
      <Tabs variant="pill" value={kind} onValueChange={(value) => changeKind(value as HabitKind)}>
        <TabsList>
          <TabsTrigger value="build">Build a habit</TabsTrigger>
          <TabsTrigger value="quit">Quit a habit</TabsTrigger>
        </TabsList>
      </Tabs>

      <Input
        label="Name"
        placeholder={kind === "build" ? "Go to the gym, drink water…" : "Smoking, drinking, junk food…"}
        value={name}
        onChangeText={setName}
        autoFocus={!habit}
        autoCapitalize="sentences"
        returnKeyType="done"
      />

      <IconField icon={icon} onChange={setIcon} />

      {kind === "build" ? (
        <Field label="Goal" hint={describeGoal(input)}>
          <View className="flex-row items-center gap-3">
            <Stepper
              value={target}
              onValueChange={setTarget}
              min={linked?.step ?? 1}
              max={100_000}
              step={linked?.step ?? 1}
              accessibilityLabel={`${unit || "times"} per ${per}`} />
            <Input
              className="flex-1"
              placeholder="times"
              value={unit}
              onChangeText={setUnit}
              autoCapitalize="none"
              accessibilityLabel="Unit"
            />
          </View>
        </Field>
      ) : (
        <Field
          label="Allowed"
          hint={
            quitCompletely
              ? "Quitting completely. Your streak counts clean days in a row."
              : `${describeGoal(input)}. Your streak counts ${per}s within the limit.`
          }
        >
          <View className="flex-row items-center gap-3">
            <Stepper value={target} onValueChange={setTarget} min={0} accessibilityLabel={`${unit || "times"} allowed per ${per}`} />
            <Input
              className="flex-1"
              placeholder="cigarettes"
              value={unit}
              onChangeText={setUnit}
              autoCapitalize="none"
              accessibilityLabel="Unit"
            />
          </View>
        </Field>
      )}

      <View className="-mt-3 flex-row flex-wrap gap-2">
        {UNIT_SUGGESTIONS[kind].map((suggestion) => (
          <Chip key={suggestion} label={suggestion} selected={unit.trim() === suggestion} onPress={() => setUnit(suggestion)} />
        ))}
      </View>

      {kind === "build" && healthAvailable() ? <HealthField value={health} onChange={changeHealth} /> : null}

      {!quitCompletely ? (
        <Field label="Per" hint={kind === "build" ? `Counts reset every ${per}.` : `The limit resets every ${per}.`}>
          <View className="flex-row flex-wrap gap-2">
            {FREQUENCY_PRESETS.map((preset) => (
              <Chip
                key={preset.label}
                label={preset.label}
                selected={sameFrequency(preset.frequency, frequency)}
                onPress={() => setFrequency(preset.frequency)}
              />
            ))}
          </View>
        </Field>
      ) : null}

      {smallAllowed ? <SmallField small={small} target={target} unit={unit.trim()} onChange={setSmall} /> : null}

      <QuickAddField amounts={quickAdds} unit={unit.trim()} onChange={setQuickAdds} />

      <Field label="Anchor" hint="The routine it follows. It shows with the habit, and in its reminders.">
        <Input
          placeholder="After coffee, after brushing teeth…"
          value={anchor}
          onChangeText={setAnchor}
          autoCapitalize="sentences"
          accessibilityLabel="Anchor"
        />
        <View className="flex-row flex-wrap gap-2">
          {ANCHOR_SUGGESTIONS.map((suggestion) => (
            <Chip
              key={suggestion}
              label={suggestion}
              selected={anchor.trim() === suggestion}
              onPress={() => setAnchor(anchor.trim() === suggestion ? "" : suggestion)}
            />
          ))}
        </View>
      </Field>

      <RemindersField reminders={reminders} onChange={setReminders} weekStartsOn={weekStartsOn} />

      <Input
        label="Note"
        placeholder={kind === "build" ? "20 minutes, after lunch…" : "Why you're quitting…"}
        value={note}
        onChangeText={setNote}
        autoCapitalize="sentences"
      />

      {habit ? (
        <Pressable
          onPress={confirmDelete}
          accessibilityRole="button"
          className="mt-2 h-12 items-center justify-center rounded-xl bg-surface active:opacity-70"
        >
          <Text className="text-base font-semibold text-destructive">Delete Habit</Text>
        </Pressable>
      ) : null}
    </>
  );

  // Android: beUI's bottom sheet over the screen below, like the iOS sheet.
  if (Platform.OS === "android") {
    return (
      <BottomSheet
        open={sheetOpen}
        onClose={close}
        snapPoints={["100%"]}
        topInset={insets.top + 12}
        bottomInset={insets.bottom}
        accessibilityLabel={title}
      >
        <SheetHeader title={title} canSave={canSave} onCancel={close} onSave={save} />
        <BottomSheetScrollView
          // The sheet is already full height, so the form scrolls to keep fields above the keyboard.
          avoidKeyboard
          contentContainerStyle={{ gap: 24, padding: 16, paddingBottom: 40 + insets.bottom, width: "100%", maxWidth: 640, alignSelf: "center" }}
        >
          {fields}
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }

  // iOS: the native sheet, with its header and toolbar.
  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: title,
          headerTitleStyle: { color: colors.foreground },
        }}
      />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button icon={toolbarIcons.close} accessibilityLabel="Cancel" onPress={close} />
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon={toolbarIcons.save}
          accessibilityLabel="Save"
          variant="prominent"
          tintColor={colors.primary}
          disabled={!canSave}
          onPress={save}
        />
      </Stack.Toolbar>

      <KeyboardAwareScrollView
        // Keeps the focused field clear of the keyboard.
        bottomOffset={24}
        // Not a core component, so Uniwind classes don't reach it: plain styles.
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ gap: 24, padding: 16, paddingBottom: 40, width: "100%", maxWidth: 640, alignSelf: "center" }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {fields}
      </KeyboardAwareScrollView>
    </>
  );
}
