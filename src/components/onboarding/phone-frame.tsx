import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { StyleSheet, Text, View, type ViewProps } from "react-native";

/**
 * The phone's screen is laid out at this size, in points, then scaled to fit,
 * so the mini screens look the same on every device.
 */
export const PHONE_WIDTH = 260;
export const PHONE_HEIGHT = 540;
const BEZEL = 9;
export const SCREEN_WIDTH = PHONE_WIDTH - BEZEL * 2;
export const SCREEN_HEIGHT = PHONE_HEIGHT - BEZEL * 2;

// The device is always black, whatever the theme, like the real thing.
const DEVICE = "#0a0a0b";

type PhoneFrameProps = ViewProps & {
  /** How much to scale the phone from its layout size. */
  scale: number;
  /** Light text in the status bar, for dark or colored screens. */
  lightStatusBar?: boolean;
  children: ReactNode;
};

/** A phone with a Dynamic Island and side buttons, holding a mini screen. */
export function PhoneFrame({ scale, lightStatusBar, children, style, ...props }: PhoneFrameProps) {
  return (
    <View style={[{ width: PHONE_WIDTH * scale, height: PHONE_HEIGHT * scale }, style]} {...props}>
      <View
        style={[
          styles.device,
          {
            // Scaled around its centre, so shift it to sit in the box.
            left: (PHONE_WIDTH * scale - PHONE_WIDTH) / 2,
            top: (PHONE_HEIGHT * scale - PHONE_HEIGHT) / 2,
            transform: [{ scale }],
          },
        ]}
      >
        <View style={[styles.button, { left: -3, top: 92, height: 26 }]} />
        <View style={[styles.button, { left: -3, top: 134, height: 46 }]} />
        <View style={[styles.button, { left: -3, top: 188, height: 46 }]} />
        <View style={[styles.button, { right: -3, top: 150, height: 70 }]} />
        <View className="bg-background" style={styles.screen}>
          {children}
          <StatusBar light={lightStatusBar} />
          <View style={styles.island} />
        </View>
      </View>
    </View>
  );
}

function StatusBar({ light }: { light?: boolean }) {
  const color = light ? "#ffffff" : undefined;
  return (
    <View style={styles.status} pointerEvents="none">
      <Text className={light ? "" : "text-foreground"} style={[styles.time, color ? { color } : null]}>
        9:41
      </Text>
      <View style={styles.icons}>
        <SymbolView name={{ ios: "cellularbars", android: "signal_cellular_alt" }} size={11} tintColor={color ?? "#888"} />
        <SymbolView name={{ ios: "wifi", android: "wifi" }} size={11} tintColor={color ?? "#888"} />
        <SymbolView name={{ ios: "battery.100percent", android: "battery_full" }} size={14} tintColor={color ?? "#888"} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  device: {
    position: "absolute",
    width: PHONE_WIDTH,
    height: PHONE_HEIGHT,
    borderRadius: 46,
    padding: BEZEL,
    backgroundColor: DEVICE,
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 18 },
    elevation: 18,
  },
  screen: {
    flex: 1,
    borderRadius: 37,
    overflow: "hidden",
  },
  button: {
    position: "absolute",
    width: 3,
    borderRadius: 2,
    backgroundColor: DEVICE,
  },
  island: {
    position: "absolute",
    top: 9,
    alignSelf: "center",
    width: 76,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#000",
  },
  status: {
    position: "absolute",
    top: 11,
    left: 0,
    right: 0,
    height: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
  },
  time: { fontSize: 12, fontWeight: "600" },
  icons: { flexDirection: "row", alignItems: "center", gap: 4 },
});
