import { useColors } from "@/hooks/use-colors";
import * as Haptics from "expo-haptics";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";

type StepperProps = {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** How much each press adds or takes away. */
  step?: number;
  /** Spoken with the value, such as "Times per week". */
  accessibilityLabel: string;
};

// Holding a button repeats it: after a pause, then quickly, then in tens of steps.
const HOLD_DELAY = 350;
const REPEAT_MS = 90;
const BIG_STEPS_AFTER = 12;

function round(value: number) {
  // Rounded so half steps don't drift, such as 7.499999 hours.
  return Math.round(value * 100) / 100;
}

/**
 * A number with minus and plus buttons. Tap the number to type one, such as
 * 100; hold a button to count quickly.
 */
export function Stepper({ value, onValueChange, min = 0, max = 999, step = 1, accessibilityLabel }: StepperProps) {
  const colors = useColors();
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeats = useRef(0);

  useEffect(() => {
    latest.current = value;
  }, [value]);

  const change = (next: number) => {
    const clamped = Math.min(max, Math.max(min, round(next)));
    if (clamped === latest.current) return false;
    latest.current = clamped;
    Haptics.selectionAsync();
    onValueChange(clamped);
    return true;
  };

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    repeats.current = 0;
  };

  useEffect(() => stop, []);

  /** Repeats a press while the finger stays down, in bigger steps once it has run a while. */
  const hold = (direction: 1 | -1) => {
    stop();
    const tick = () => {
      repeats.current += 1;
      const big = repeats.current > BIG_STEPS_AFTER;
      const size = big ? step * 10 : step;
      // Big steps land on round numbers: 100, 110, 120, not 103, 113.
      const next = big
        ? Math.round((latest.current + direction * size) / size) * size
        : latest.current + direction * size;
      if (!change(next)) {
        stop();
        return;
      }
      timer.current = setTimeout(tick, REPEAT_MS);
    };
    tick();
  };

  const commitDraft = () => {
    if (draft === null) return;
    const typed = Number(draft.replace(",", "."));
    setDraft(null);
    if (draft.trim() !== "" && Number.isFinite(typed)) change(typed);
  };

  const decimals = !Number.isInteger(step) || !Number.isInteger(min);

  return (
    <View className="h-11 flex-row items-center self-start rounded-full border border-border bg-background">
      <Pressable
        onPress={() => change(value - step)}
        onLongPress={() => hold(-1)}
        onPressOut={stop}
        delayLongPress={HOLD_DELAY}
        disabled={value - step < min}
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${accessibilityLabel}`}
        className={`h-11 w-12 items-center justify-center active:opacity-60 ${value - step < min ? "opacity-30" : ""}`}
      >
        <SymbolView name={{ ios: "minus", android: "remove" }} size={16} tintColor={colors.foreground} />
      </Pressable>
      <TextInput
        value={draft ?? String(value)}
        onChangeText={setDraft}
        onFocus={() => setDraft(String(value))}
        onBlur={commitDraft}
        onSubmitEditing={commitDraft}
        keyboardType={decimals ? "decimal-pad" : "number-pad"}
        returnKeyType="done"
        selectTextOnFocus
        maxLength={7}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint="Type a number"
        className="h-11 min-w-10 px-1 text-center font-semibold text-foreground"
        // A line height (as text-base sets) pushes a text field's text off center on iOS.
        style={{ fontSize: 16, paddingVertical: 0, textAlignVertical: "center", fontVariant: ["tabular-nums"] }}
      />
      <Pressable
        onPress={() => change(value + step)}
        onLongPress={() => hold(1)}
        onPressOut={stop}
        delayLongPress={HOLD_DELAY}
        disabled={value + step > max}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${accessibilityLabel}`}
        className={`h-11 w-12 items-center justify-center active:opacity-60 ${value + step > max ? "opacity-30" : ""}`}
      >
        <SymbolView name={{ ios: "plus", android: "add" }} size={16} tintColor={colors.foreground} />
      </Pressable>
    </View>
  );
}
