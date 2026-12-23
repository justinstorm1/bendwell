import Foundation
import Observation
import SwiftUI
import WatchConnectivity

/// A build habit as the phone sends it, with today's progress. The phone's
/// side is sharedHabits in src/lib/controls.ts.
struct WatchHabit: Codable, Identifiable, Hashable {
  var id: String
  var name: String
  /// An SF Symbol name.
  var symbol: String
  var count: Double
  var target: Double
  /// The day's goal: the small version's amount on a low-energy day.
  var goal: Double
  var unit: String
  var done: Bool
  /// Daily goals count up to the goal; longer ones (3 times a week) are done for the day once logged.
  var daily: Bool
  /// How much of the day's goal is reached, from 0 to 1.
  var progress: Double
  var quickAdds: [Double]
}

struct Snapshot: Codable {
  /// The day the counts are for, yyyy-MM-dd.
  var day: String
  /// The color picked in the app's Settings, as #rrggbb.
  var tint: String?
  var habits: [WatchHabit]
}

/// Today as the app writes days: yyyy-MM-dd in local time.
func todayKey() -> String {
  let formatter = DateFormatter()
  formatter.calendar = Calendar(identifier: .gregorian)
  formatter.locale = Locale(identifier: "en_US_POSIX")
  formatter.dateFormat = "yyyy-MM-dd"
  return formatter.string(from: Date())
}

func formatAmount(_ value: Double) -> String {
  value.formatted(.number.precision(.fractionLength(0...2)))
}

/// Bendwell's coral, until the phone says otherwise.
private let defaultTint = Color(red: 238 / 255, green: 96 / 255, blue: 69 / 255)

private func color(hex: String?) -> Color? {
  guard let hex, hex.hasPrefix("#"), hex.count == 7, let value = Int(hex.dropFirst(), radix: 16) else { return nil }
  return Color(
    red: Double((value >> 16) & 255) / 255,
    green: Double((value >> 8) & 255) / 255,
    blue: Double(value & 255) / 255
  )
}

/// The watch's copy of today's habits. The phone's copy wins: each time the
/// phone sends one, it replaces this. Logs made here show at once and go to
/// the phone as user-info transfers, which WatchConnectivity delivers even
/// when the phone app isn't running.
@MainActor
@Observable
final class HabitStore: NSObject, WCSessionDelegate {
  private static let snapshotKey = "snapshot"

  private var snapshot: Snapshot?

  override init() {
    super.init()
    // The last copy, so the app opens with habits even before the phone answers.
    if let saved = UserDefaults.standard.string(forKey: Self.snapshotKey) {
      apply(json: saved)
    }
    if WCSession.isSupported() {
      WCSession.default.delegate = self
      WCSession.default.activate()
    }
  }

  var hasHabits: Bool { snapshot != nil }

  var tint: Color { color(hex: snapshot?.tint) ?? defaultTint }

  /// Today's habits. Past midnight, until the phone sends today's, the counts start over.
  var habits: [WatchHabit] {
    guard let snapshot else { return [] }
    if snapshot.day == todayKey() { return snapshot.habits }
    return snapshot.habits.map { habit in
      var fresh = habit
      fresh.count = 0
      fresh.done = false
      fresh.progress = 0
      return fresh
    }
  }

  /// The day's ring: each habit counts for its share of its goal.
  var dayProgress: Double {
    let list = habits
    guard !list.isEmpty else { return 0 }
    return list.reduce(0) { $0 + $1.progress } / Double(list.count)
  }

  func habit(id: String) -> WatchHabit? {
    habits.first { $0.id == id }
  }

  /// Adds an amount for today, like the + on the habit's screen in the app.
  func log(_ habitID: String, amount: Double) {
    guard amount > 0, let current = snapshot else { return }
    let day = todayKey()
    var list = habits
    guard let index = list.firstIndex(where: { $0.id == habitID }) else { return }
    var habit = list[index]
    habit.count = ((habit.count + amount) * 100).rounded() / 100
    if habit.daily {
      habit.done = habit.count >= habit.goal
      habit.progress = habit.goal > 0 ? min(1, habit.count / habit.goal) : 1
    } else {
      habit.done = true
      habit.progress = 1
    }
    list[index] = habit
    save(Snapshot(day: day, tint: current.tint, habits: list))

    guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
    WCSession.default.transferUserInfo([
      "type": "log",
      "id": UUID().uuidString,
      "habit": habitID,
      "day": day,
      "amount": amount,
    ])
  }

  private func apply(json: String) {
    guard let data = json.data(using: .utf8), let decoded = try? JSONDecoder().decode(Snapshot.self, from: data) else { return }
    snapshot = decoded
  }

  private func save(_ next: Snapshot) {
    snapshot = next
    if let data = try? JSONEncoder().encode(next), let json = String(data: data, encoding: .utf8) {
      UserDefaults.standard.set(json, forKey: Self.snapshotKey)
    }
  }

  private func receive(json: String) {
    apply(json: json)
    UserDefaults.standard.set(json, forKey: Self.snapshotKey)
  }

  // MARK: WCSessionDelegate

  nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    // Whatever the phone sent while this app wasn't running.
    guard let json = session.receivedApplicationContext["snapshot"] as? String else { return }
    Task { @MainActor in self.receive(json: json) }
  }

  nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    guard let json = applicationContext["snapshot"] as? String else { return }
    Task { @MainActor in self.receive(json: json) }
  }
}
