import AppIntents
import SwiftUI
import WidgetKit

// The app shares today's build habits here, and taps wait here until the app
// applies them the next time it's open. Both are JSON strings; the app's side
// is src/lib/controls.ts, and the two must agree on these keys and shapes.
private let appGroup = "group.com.stormxr.bendwell"
private let habitsKey = "controls.habits"
private let tapsKey = "controls.taps"
let logHabitControlKind = "com.stormxr.bendwell.controls.log-habit"

/// A build habit as the app shares it, with today's progress.
struct SharedHabit: Codable, Hashable {
  var id: String
  var name: String
  /// An SF Symbol name.
  var symbol: String
  var count: Double
  var target: Double
  var unit: String
  var done: Bool
  /// Daily goals count up to the target; longer ones (3 times a week) mark the day done.
  var daily: Bool
}

struct SharedHabits: Codable {
  /// The day the counts are for, yyyy-MM-dd.
  var day: String
  var habits: [SharedHabit]
}

/// A tap waiting for the app. The id lets the app remove only the taps it applied.
struct QueuedTap: Codable {
  var id: String
  var habit: String
  var day: String
  /// Missing on taps queued before amounts existed: those add one.
  var amount: Double?
}

/// Today as the app writes days: yyyy-MM-dd in local time.
func todayKey() -> String {
  let formatter = DateFormatter()
  formatter.calendar = Calendar(identifier: .gregorian)
  formatter.locale = Locale(identifier: "en_US_POSIX")
  formatter.dateFormat = "yyyy-MM-dd"
  return formatter.string(from: Date())
}

enum SharedStore {
  private static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

  private static func read<T: Decodable>(_ key: String, as type: T.Type) -> T? {
    guard let text = defaults?.string(forKey: key), let data = text.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(T.self, from: data)
  }

  private static func write<T: Encodable>(_ value: T, to key: String) {
    guard let data = try? JSONEncoder().encode(value), let text = String(data: data, encoding: .utf8) else { return }
    defaults?.set(text, forKey: key)
  }

  /// Today's habits. Past midnight, before the app has been opened, the counts start over.
  static func habits() -> [SharedHabit] {
    guard let shared = read(habitsKey, as: SharedHabits.self) else { return [] }
    if shared.day == todayKey() { return shared.habits }
    return shared.habits.map { habit in
      var fresh = habit
      fresh.count = 0
      fresh.done = false
      return fresh
    }
  }

  static func habit(id: String) -> SharedHabit? {
    habits().first { $0.id == id }
  }

  /// Logs an amount for today. A daily goal takes it until the goal is reached
  /// (the last press may go past it); a longer goal (3 times a week) takes it
  /// once a day. The shared count moves at once, so the control shows it
  /// before the app opens. The app applies the same rule: see applyTap.
  @discardableResult
  static func log(habitID: String, amount: Double) -> Bool {
    guard amount > 0 else { return false }
    var list = habits()
    guard let index = list.firstIndex(where: { $0.id == habitID }) else { return false }
    var habit = list[index]
    if habit.daily {
      guard habit.count < habit.target else { return false }
      habit.count = ((habit.count + amount) * 100).rounded() / 100
      habit.done = habit.count >= habit.target
    } else {
      guard habit.count == 0 else { return false }
      habit.count = amount
      habit.done = true
    }
    list[index] = habit
    let day = todayKey()
    write(SharedHabits(day: day, habits: list), to: habitsKey)
    var taps = read(tapsKey, as: [QueuedTap].self) ?? []
    taps.append(QueuedTap(id: UUID().uuidString, habit: habitID, day: day, amount: amount))
    write(taps, to: tapsKey)
    return true
  }
}

private func formatAmount(_ value: Double) -> String {
  value.formatted(.number.precision(.fractionLength(0...2)))
}

/// What the control says under the habit's name, such as "5/8 glasses".
private func progress(of habit: SharedHabit) -> String {
  if habit.daily && habit.target > 1 {
    return "\(formatAmount(habit.count))/\(formatAmount(habit.target)) \(habit.unit)"
  }
  return habit.done ? "Done" : "Not done yet"
}

// MARK: - Choosing the habit

struct ControlHabitEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Habit"
  static let defaultQuery = ControlHabitQuery()

  var id: String
  var name: String

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)")
  }
}

struct ControlHabitQuery: EntityQuery {
  func entities(for identifiers: [String]) async throws -> [ControlHabitEntity] {
    SharedStore.habits()
      .filter { identifiers.contains($0.id) }
      .map { ControlHabitEntity(id: $0.id, name: $0.name) }
  }

  func suggestedEntities() async throws -> [ControlHabitEntity] {
    SharedStore.habits().map { ControlHabitEntity(id: $0.id, name: $0.name) }
  }
}

struct HabitControlConfiguration: ControlConfigurationIntent {
  static let title: LocalizedStringResource = "Log a Habit"

  @Parameter(title: "Habit")
  var habit: ControlHabitEntity?

  @Parameter(
    title: "Amount per Press",
    description: "How much each press adds, in the habit's unit. Leave empty to add one.",
    inclusiveRange: (0.01, 10_000)
  )
  var amount: Double?

  init() {}

  func perform() async throws -> some IntentResult {
    .result()
  }
}

// MARK: - The control

struct HabitControlValue {
  var habitID: String
  var amount: Double
  var name: String
  var symbol: String
  var progress: String
}

struct HabitControlProvider: AppIntentControlValueProvider {
  func previewValue(configuration: HabitControlConfiguration) -> HabitControlValue {
    let amount = configuration.amount ?? 1
    guard let chosen = configuration.habit else {
      return HabitControlValue(habitID: "", amount: amount, name: "Log a Habit", symbol: "checkmark.circle", progress: "Choose a habit")
    }
    guard let habit = SharedStore.habit(id: chosen.id) else {
      // Deleted or graduated in the app since the control was set up.
      return HabitControlValue(habitID: "", amount: amount, name: chosen.name, symbol: "questionmark.circle", progress: "Not on Today")
    }
    return HabitControlValue(habitID: habit.id, amount: amount, name: habit.name, symbol: habit.symbol, progress: progress(of: habit))
  }

  func currentValue(configuration: HabitControlConfiguration) async throws -> HabitControlValue {
    previewValue(configuration: configuration)
  }
}

/// Runs in this extension, so the app stays closed.
struct LogHabitFromControl: AppIntent {
  static let title: LocalizedStringResource = "Log Habit from Control Center"
  // Siri and Shortcuts already have the app's own Log a Habit.
  static let isDiscoverable = false

  @Parameter(title: "Habit ID")
  var habitID: String

  @Parameter(title: "Amount")
  var amount: Double

  init() {}

  init(habitID: String, amount: Double) {
    self.habitID = habitID
    self.amount = amount
  }

  func perform() async throws -> some IntentResult {
    SharedStore.log(habitID: habitID, amount: amount)
    ControlCenter.shared.reloadControls(ofKind: logHabitControlKind)
    return .result()
  }
}

struct LogHabitControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    AppIntentControlConfiguration(kind: logHabitControlKind, provider: HabitControlProvider()) { value in
      ControlWidgetButton(action: LogHabitFromControl(habitID: value.habitID, amount: value.amount)) {
        Label {
          Text(value.name)
          Text(value.progress)
        } icon: {
          Image(systemName: value.symbol)
        }
      }
    }
    .displayName("Log a Habit")
    .description("Adds to a habit without opening Bendwell. Choose how much each press adds.")
    .promptsForUserConfiguration()
  }
}

@main
struct BendwellControls: WidgetBundle {
  var body: some Widget {
    LogHabitControl()
  }
}
