import { openRemindersOnTap, reminderSignature, setUpNotifications, syncReminders } from "@/lib/reminders";
import { AnimatedSplash } from "@/components/animated-splash";
import { ConfettiHost } from "@/components/confetti";
import { DEFAULT_PRIMARY_COLOR, getHabits, getSettings, useHabits, useSettings } from "@/lib/store";
import { prepareSounds } from "@/lib/sounds";
import { startCloudSync } from "@/lib/cloud-sync";
import { usePro } from "@/lib/pro";
import { syncHealth } from "@/lib/health";
import { intentCatalogSignature, publishIntentCatalog, useSiriRequests } from "@/lib/intents";
import { sharedHabits } from "@/lib/controls";
import { listenForWidgetTaps, refreshWidgets, todayWidgetProps } from "@/lib/widgets";
import { useToday } from "@/hooks/use-today";
import { applyPrimaryColor } from "@/lib/theme";
import { DarkTheme, DefaultTheme, type NativeStackNavigationOptions, Stack, type Theme, ThemeProvider } from "expo-router";
import { NavigationBar } from "expo-navigation-bar";
import { useCallback, useEffect, useState } from "react";
import { AppState, Platform, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useColors } from "@/hooks/use-colors";
import "../../global.css";

// Paint the saved primary color before the first screen draws.
const { primaryColor } = getSettings();
if (primaryColor !== DEFAULT_PRIMARY_COLOR) applyPrimaryColor(primaryColor);
prepareSounds();
setUpNotifications();

/** Reschedules notifications whenever a habit's reminders, name or goal change. */
function useReminderSync() {
  const signature = reminderSignature(useHabits());

  useEffect(() => {
    syncReminders(getHabits()).catch(() => undefined);
  }, [signature]);
}

/**
 * Keeps the Home Screen widget, the Live Activity, the Control Center controls
 * and the watch current: whenever what they show changes, when the app comes
 * back to the front (taps and logs made in them meanwhile are applied first),
 * and when the widget is tapped or the watch logs something.
 */
function useWidgetSync() {
  const habits = useHabits();
  const { liveActivity } = useSettings();
  const today = useToday();
  // The controls and the watch read more than the widget, such as quick adds.
  const signature = JSON.stringify([todayWidgetProps(habits, today), sharedHabits(habits, today), liveActivity]);

  useEffect(() => {
    refreshWidgets();
  }, [signature]);

  useEffect(() => {
    const unsubscribe = listenForWidgetTaps();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshWidgets();
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, []);
}

/**
 * Fills in habits linked to Apple Health or Health Connect: on launch, when a
 * habit is linked or changes what it reads, and each time the app comes back.
 */
function useHealthSync() {
  const linked = useHabits()
    .filter((habit) => habit.kind === "build" && habit.health && !habit.graduatedAt)
    .map((habit) => `${habit.id}:${habit.health}`)
    .join(",");

  const allowed = usePro().has("health");

  useEffect(() => {
    if (linked && allowed) syncHealth();
  }, [linked, allowed]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") syncHealth();
    });
    return () => subscription.remove();
  }, []);
}

/** Keeps Siri's list of habits, and what's done today, up to date (iOS). */
function useSiriCatalog() {
  const signature = intentCatalogSignature(useHabits(), useToday());

  useEffect(() => {
    publishIntentCatalog();
  }, [signature]);
}

/**
 * Carries out Siri requests. It mounts once the app is past the walkthrough,
 * so requests made before then wait in the queue until the screens they open exist.
 */
function SiriRequests() {
  useSiriRequests();
  return null;
}

/**
 * The navigation theme, from the app's own light and dark tokens. Android's
 * native headers and screen backgrounds draw with it; without one they stay
 * on the light default whatever the system scheme.
 */
function useNavigationTheme(): Theme {
  const dark = useColorScheme() === "dark";
  const colors = useColors();
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.background,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

/** Screens over the one below. On Android beUI's bottom sheet draws them (components/sheet-screen.tsx). */
const sheetOptions = Platform.select<NativeStackNavigationOptions>({
  android: { presentation: "transparentModal", animation: "none", headerShown: false },
  default: { presentation: "modal" },
});

export default function RootLayout() {
  useReminderSync();
  useWidgetSync();
  useSiriCatalog();
  useHealthSync();
  useEffect(openRemindersOnTap, []);
  useEffect(startCloudSync, []);
  const theme = useNavigationTheme();
  const { onboarded } = useSettings();
  const [splash, setSplash] = useState(true);
  const hideSplash = useCallback(() => setSplash(false), []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={theme}>
        <KeyboardProvider>
          {/* Android only: keeps the system navigation bar hidden. Swipe up from the bottom edge to show it briefly. */}
          <NavigationBar hidden />
          <Stack>
            {/* First launch shows only the walkthrough; finishing it swaps in the app. */}
            <Stack.Protected guard={!onboarded}>
              <Stack.Screen name="onboarding" options={{ headerShown: false, animation: "fade" }} />
            </Stack.Protected>
            <Stack.Protected guard={onboarded}>
              <Stack.Screen
                name="(tabs)"
                options={{
                  headerShown: false,
                  animation: "fade",
                }}
              />
              <Stack.Screen name="habit/[id]" />
              <Stack.Screen
                name="habit-form"
                options={sheetOptions}
              />
              <Stack.Screen name="urge/[id]" options={{ presentation: "fullScreenModal", headerShown: false }} />
              <Stack.Screen name="review" options={sheetOptions} />
              <Stack.Screen name="reorder" options={sheetOptions} />
              <Stack.Screen name="year" options={{ headerBackButtonDisplayMode: "minimal" }} />
              <Stack.Screen name="pro" options={sheetOptions} />
              <Stack.Screen name="mastered" options={sheetOptions} />
              <Stack.Screen name="automations" options={sheetOptions} />
              <Stack.Screen name="graduate/[id]" options={{ presentation: "fullScreenModal", headerShown: false }} />
              {/* Opened from an NFC tag or a link: logs, then swaps itself for the habit. */}
              <Stack.Screen name="log/[id]" options={{ headerShown: false, animation: "none" }} />
            </Stack.Protected>
          </Stack>
          {onboarded && <SiriRequests />}
          <ConfettiHost />
          {splash && <AnimatedSplash onDone={hideSplash} />}
        </KeyboardProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}
