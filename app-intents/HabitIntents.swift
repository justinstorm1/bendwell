import AppIntents
internal import ExpoAppIntents
import Foundation
import UserNotifications

/// Today as the app writes days: yyyy-MM-dd in local time.
private func todayKey() -> String {
  let formatter = DateFormatter()
  formatter.calendar = Calendar(identifier: .gregorian)
  formatter.locale = Locale(identifier: "en_US_POSIX")
  formatter.dateFormat = "yyyy-MM-dd"
  return formatter.string(from: Date())
}

/// Logs a habit for today: one more toward a build goal (or the amount said),
/// or a slip for a habit being quit. The app opens to save it and shows the habit.
struct LogHabitIntent: AppIntent {
  static let title: LocalizedStringResource = "Log a Habit"
  static let description = IntentDescription("Logs a habit for today.")
  static let openAppWhenRun = true

  @Parameter(title: "Habit")
  var habit: HabitEntity

  @Parameter(title: "Amount", description: "How much to add. Leave empty to add one.", inclusiveRange: (0.01, 10_000))
  var amount: Double?

  static var parameterSummary: some ParameterSummary {
    Summary("Log \(\.$habit)") {
      \.$amount
    }
  }

  @MainActor
  func perform() async throws -> some IntentResult {
    var params: AppIntentParams = ["habitId": .string(habit.id)]
    if let amount { params["amount"] = .double(amount) }
    await AppIntentDispatcher.shared.dispatch(name: "logHabit", params: params)
    return .result()
  }
}

/// Opens the 90-second breathing timer for a craving.
struct ResistUrgeIntent: AppIntent {
  static let title: LocalizedStringResource = "Ride Out a Craving"
  static let description = IntentDescription("Opens a 90-second breathing timer for a habit you're quitting.")
  static let openAppWhenRun = true

  @Parameter(title: "Habit")
  var habit: QuitHabitEntity

  static var parameterSummary: some ParameterSummary {
    Summary("Ride out a craving for \(\.$habit)")
  }

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "resistUrge", params: ["habitId": .string(habit.id)])
    return .result()
  }
}

/// Shows a reminder for a habit right away, without opening the app. Made for
/// personal automations in Shortcuts, so a habit can follow a real cue such as
/// arriving home, a workout ending or a Focus turning on. Stays quiet when the
/// habit is already done today, or skipped.
struct RemindHabitIntent: AppIntent {
  static let title: LocalizedStringResource = "Remind Me of a Habit"
  static let description = IntentDescription(
    "Shows a reminder for a habit now, unless it's already done or skipped today. Use it in an automation, such as when you arrive home.",
    searchKeywords: ["cue", "nudge", "notification", "automation"]
  )
  static let openAppWhenRun = false

  @Parameter(title: "Habit")
  var habit: HabitEntity

  static var parameterSummary: some ParameterSummary {
    Summary("Remind me of \(\.$habit)")
  }

  func perform() async throws -> some IntentResult {
    let today = todayKey()
    let record = try await AppIntentEntityStore.shared.entities(ofKind: "habit", matching: [habit.id]).first
    let doneThrough = record?.metadata["doneThrough"] ?? ""
    let skipped = record?.metadata["skipped"]?.split(separator: ",").contains(Substring(today)) == true
    if doneThrough >= today || skipped { return .result() }

    let content = UNMutableNotificationContent()
    content.title = habit.name
    let anchor = record?.metadata["anchor"] ?? ""
    content.body = anchor.isEmpty ? "Time for your habit. \(habit.goal)." : "\(anchor). Time for your habit. \(habit.goal)."
    content.sound = .default
    // The app opens this path when the reminder is tapped, as it does for its own reminders.
    let url = "/habit/\(habit.id)"
    content.userInfo = ["url": url, "body": ["url": url]]
    let request = UNNotificationRequest(identifier: "cue-\(habit.id)", content: content, trigger: nil)
    try await UNUserNotificationCenter.current().add(request)
    return .result()
  }
}

/// Answers how today is going without opening the app, from what the app last
/// published: each habit says through which day its current goal is met.
struct TodayProgressIntent: AppIntent {
  static let title: LocalizedStringResource = "Today's Habit Progress"
  static let description = IntentDescription("Tells you how many of today's habits are done.")

  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    let today = todayKey()

    let habits = try await AppIntentEntityStore.shared.entities(ofKind: "habit").filter { record in
      record.metadata["kind"] == "build"
        && (record.metadata["since"] ?? "") <= today
        && record.metadata["skipped"]?.split(separator: ",").contains(Substring(today)) != true
    }
    guard !habits.isEmpty else {
      return .result(dialog: "You have no habits to build today.")
    }
    let left = habits.filter { (($0.metadata["doneThrough"]) ?? "") < today }.map(\.title)
    let done = habits.count - left.count
    if left.isEmpty {
      return .result(dialog: "All \(habits.count) habits are done today. Nice work.")
    }
    let list = ListFormatter.localizedString(byJoining: left)
    return .result(dialog: "\(done) of \(habits.count) done. Still to go: \(list).")
  }
}

struct HabitShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: LogHabitIntent(),
      phrases: [
        "Log \(\.$habit) in \(.applicationName)",
        "Log a habit in \(.applicationName)",
        "Check off \(\.$habit) in \(.applicationName)",
      ],
      shortTitle: "Log a Habit",
      systemImageName: "checkmark.circle"
    )
    AppShortcut(
      intent: ResistUrgeIntent(),
      phrases: [
        "I'm craving \(\.$habit) in \(.applicationName)",
        "Help me resist a craving in \(.applicationName)",
        "Start a craving timer in \(.applicationName)",
      ],
      shortTitle: "Ride Out a Craving",
      systemImageName: "wind"
    )
    AppShortcut(
      intent: TodayProgressIntent(),
      phrases: [
        "How are my habits in \(.applicationName)",
        "What's left today in \(.applicationName)",
      ],
      shortTitle: "Today's Progress",
      systemImageName: "chart.pie"
    )
  }
}
