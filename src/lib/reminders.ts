import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { Alert, Linking, Platform } from "react-native";
import { describeGoal, type Habit, inProgress, type Reminder } from "./habits";

const CHANNEL = "reminders";

/** How notifications look while the app is open, and the Android channel they use. */
export function setUpNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Habit reminders",
      importance: AndroidImportance.HIGH,
    }).catch(() => undefined);
  }
}

/**
 * Asks for permission the first time a reminder is added. When it was turned
 * down before, offers the Settings app instead, since the system won't ask again.
 */
export async function ensureNotificationPermission() {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (current.canAskAgain) {
    const asked = await Notifications.requestPermissionsAsync();
    if (asked.granted) return true;
  }
  Alert.alert("Notifications are off", "Turn on notifications for this app in Settings to get reminders.", [
    { text: "Not Now", style: "cancel" },
    { text: "Open Settings", onPress: () => Linking.openSettings() },
  ]);
  return false;
}

function body(habit: Habit) {
  const lead = habit.anchor ? `${habit.anchor}. ` : "";
  if (habit.kind === "quit") return `${lead}Stay on track. ${describeGoal(habit)}.`;
  // The small version makes a hard day easier to start.
  const fallback = habit.small ? ` Short on energy? ${habit.small.label} counts.` : "";
  return `${lead}Time for your habit. ${describeGoal(habit)}.${fallback}`;
}

/**
 * Replaces every scheduled reminder with the ones the habits ask for now. The
 * app schedules nothing else, so starting over is the simplest way to stay in
 * step after an edit or a delete. Every day is one daily trigger; chosen days
 * are a weekly trigger each.
 */
export function syncReminders(habits: Habit[]) {
  // One at a time: two overlapping runs could each schedule a full set.
  queue = queue.then(() => schedule(habits)).catch(() => undefined);
  return queue;
}

let queue: Promise<void> = Promise.resolve();

async function schedule(habits: Habit[]) {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  // Graduated habits are automatic now: no more reminders.
  for (const habit of inProgress(habits)) {
    for (const reminder of habit.reminders) {
      const content: Notifications.NotificationContentInput = {
        title: habit.name,
        body: body(habit),
        sound: "default",
        data: { url: `/habit/${habit.id}` },
      };
      const { hour, minute } = reminder;
      if (reminder.days.length === 7) {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL },
        });
        continue;
      }
      for (const day of reminder.days) {
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            // Notifications count weekdays from 1 for Sunday.
            weekday: day + 1,
            hour,
            minute,
            channelId: CHANNEL,
          },
        });
      }
    }
  }
}

/** What syncReminders depends on, to skip work when only the log changed. */
export function reminderSignature(habits: Habit[]) {
  return JSON.stringify(
    inProgress(habits)
      .filter((habit) => habit.reminders.length > 0)
      .map((habit) => [habit.id, habit.name, describeGoal(habit), body(habit), habit.reminders]),
  );
}

/** Opens the habit a tapped reminder is about, including one that launched the app. */
export function openRemindersOnTap() {
  const open = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url;
    if (typeof url === "string") router.push(url as never);
  };
  open(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  return () => subscription.remove();
}

// Words

export function formatTime(hour: number, minute: number) {
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** "Every day", "Weekdays", "Weekends" or the days, such as "Mon, Wed, Fri". */
export function describeDays(days: number[], weekStartsOn: 0 | 1) {
  const set = new Set(days);
  if (set.size === 7) return "Every day";
  if (set.size === 0) return "Never";
  if (set.size === 5 && [1, 2, 3, 4, 5].every((day) => set.has(day))) return "Weekdays";
  if (set.size === 2 && set.has(0) && set.has(6)) return "Weekends";
  const order = Array.from({ length: 7 }, (_, i) => (i + weekStartsOn) % 7);
  return order
    .filter((day) => set.has(day))
    .map((day) => new Date(2000, 0, 2 + day).toLocaleDateString(undefined, { weekday: "short" }))
    .join(", ");
}

export function newReminder(id: string): Reminder {
  return { id, hour: 9, minute: 0, days: [0, 1, 2, 3, 4, 5, 6] };
}
