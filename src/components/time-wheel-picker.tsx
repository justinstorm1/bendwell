import { WheelPicker } from "@/components/wheel-picker";
import * as Haptics from "expo-haptics";
import { StyleSheet, View } from "react-native";

type TimeWheelPickerProps = {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
};

// Whether this device writes times on a 24-hour clock.
const uses24Hour = !/[ap]\.?m/i.test(new Date(2000, 0, 1, 13).toLocaleTimeString(undefined, { hour: "numeric" }));

const HOURS_24 = Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, "0"), value: String(h) }));
const HOURS_12 = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, m) => ({ label: String(m).padStart(2, "0"), value: String(m) }));
const PERIODS = ["AM", "PM"];
const ITEM_HEIGHT = 36;

/**
 * beUI wheels side by side under one shared band, like its date picker: hour,
 * minute, and AM/PM where the device uses a 12-hour clock.
 */
export function TimeWheelPicker({ hour, minute, onChange }: TimeWheelPickerProps) {
  const pm = hour >= 12;
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const tick = () => Haptics.selectionAsync();
  const shared = { visibleCount: 5, itemHeight: ITEM_HEIGHT, highlight: false };

  return (
    <View className="flex-row" accessibilityLabel="Reminder time">
      <View style={[StyleSheet.absoluteFill, styles.bandWrap]}>
        <View style={{ height: ITEM_HEIGHT }} className="w-full rounded-xl bg-foreground/5" />
      </View>
      {uses24Hour ? (
        <WheelPicker
          {...shared}
          options={HOURS_24}
          value={String(hour)}
          onValueChange={(next) => {
            tick();
            onChange(Number(next), minute);
          }}
          accessibilityLabel="Hour"
          className="flex-1"
        />
      ) : (
        <WheelPicker
          {...shared}
          options={HOURS_12}
          value={String(hour12)}
          onValueChange={(next) => {
            tick();
            onChange((Number(next) % 12) + (pm ? 12 : 0), minute);
          }}
          accessibilityLabel="Hour"
          className="flex-1"
        />
      )}
      <WheelPicker
        {...shared}
        options={MINUTES}
        value={String(minute)}
        onValueChange={(next) => {
          tick();
          onChange(hour, Number(next));
        }}
        accessibilityLabel="Minute"
        className="flex-1"
      />
      {uses24Hour ? null : (
        <WheelPicker
          {...shared}
          options={PERIODS}
          value={pm ? "PM" : "AM"}
          onValueChange={(next) => {
            tick();
            onChange((hour % 12) + (next === "PM" ? 12 : 0), minute);
          }}
          accessibilityLabel="AM or PM"
          className="flex-1"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bandWrap: { justifyContent: "center", pointerEvents: "none" },
});
