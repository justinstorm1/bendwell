import SwiftUI

@main
struct BendwellWatchApp: App {
  @State private var store = HabitStore()

  var body: some Scene {
    WindowGroup {
      TodayView()
        .environment(store)
        .tint(store.tint)
    }
  }
}

/// A progress ring in the tint color, drawn from the top.
struct Ring: View {
  var progress: Double
  var lineWidth: CGFloat

  var body: some View {
    ZStack {
      Circle()
        .stroke(.tint.opacity(0.25), lineWidth: lineWidth)
      Circle()
        .trim(from: 0, to: max(0, min(1, progress)))
        .stroke(.tint, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
        .rotationEffect(.degrees(-90))
    }
    .padding(lineWidth / 2)
    .animation(.snappy, value: progress)
  }
}

/// What a habit's row says under its name, such as "5/8 glasses".
func progressText(_ habit: WatchHabit) -> String {
  if habit.daily && habit.goal > 1 {
    return "\(formatAmount(habit.count))/\(formatAmount(habit.goal)) \(habit.unit)"
  }
  return habit.done ? "Done" : "Not done yet"
}

struct TodayView: View {
  @Environment(HabitStore.self) private var store

  var body: some View {
    NavigationStack {
      Group {
        if store.habits.isEmpty {
          EmptyState(synced: store.hasHabits)
        } else {
          List {
            DaySummary(habits: store.habits, progress: store.dayProgress)
              .listRowBackground(Color.clear)
            ForEach(store.habits) { habit in
              NavigationLink(value: habit.id) {
                HabitRow(habit: habit)
              }
            }
          }
        }
      }
      .navigationTitle("Today")
      .navigationDestination(for: String.self) { id in
        HabitDetailView(habitID: id)
      }
    }
  }
}

private struct DaySummary: View {
  var habits: [WatchHabit]
  var progress: Double

  var body: some View {
    let done = habits.filter(\.done).count
    HStack(spacing: 10) {
      Ring(progress: progress, lineWidth: 5)
        .frame(width: 36, height: 36)
      VStack(alignment: .leading, spacing: 0) {
        Text("\(done) of \(habits.count) done")
          .font(.headline)
        Text(Date.now, format: .dateTime.weekday(.wide).month().day())
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
    }
    .accessibilityElement(children: .combine)
  }
}

private struct HabitRow: View {
  var habit: WatchHabit

  var body: some View {
    HStack(spacing: 10) {
      Ring(progress: habit.progress, lineWidth: 3.5)
        .frame(width: 30, height: 30)
        .overlay {
          Image(systemName: habit.symbol)
            .font(.system(size: 11, weight: .semibold))
            .foregroundStyle(habit.done ? AnyShapeStyle(.tint) : AnyShapeStyle(.secondary))
        }
      VStack(alignment: .leading, spacing: 0) {
        Text(habit.name)
          .lineLimit(1)
        Text(progressText(habit))
          .font(.footnote)
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
    }
    .accessibilityElement(children: .combine)
  }
}

private struct EmptyState: View {
  /// Whether the phone has sent habits before: then there are just none to show today.
  var synced: Bool

  var body: some View {
    VStack(spacing: 8) {
      Image(systemName: synced ? "checklist" : "iphone")
        .font(.title2)
        .foregroundStyle(.tint)
      Text(synced ? "No habits to build today." : "Open Bendwell on your iPhone to see today’s habits.")
        .font(.footnote)
        .multilineTextAlignment(.center)
        .foregroundStyle(.secondary)
    }
    .padding()
  }
}

struct HabitDetailView: View {
  @Environment(HabitStore.self) private var store
  let habitID: String

  var body: some View {
    if let habit = store.habit(id: habitID) {
      ScrollView {
        VStack(spacing: 10) {
          ZStack {
            Ring(progress: habit.progress, lineWidth: 9)
            VStack(spacing: 0) {
              Image(systemName: habit.symbol)
                .font(.footnote)
                .foregroundStyle(.secondary)
              Text(formatAmount(habit.count))
                .font(.title2.bold())
                .contentTransition(.numericText(value: habit.count))
              Text(ringCaption(habit))
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
            }
          }
          .frame(width: 112, height: 112)
          .accessibilityElement(children: .combine)

          if habit.daily && habit.goal == 1 && habit.quickAdds.isEmpty {
            // A yes/no habit: one button that checks it off.
            Button(habit.done ? "Done" : "Mark Done", systemImage: "checkmark") {
              log(habit, 1)
            }
            .disabled(habit.done)
          } else {
            ForEach(amounts(for: habit), id: \.self) { amount in
              Button("+\(formatAmount(amount)) \(habit.unit)") {
                log(habit, amount)
              }
            }
          }
        }
        .padding(.horizontal)
      }
      .navigationTitle(habit.name)
      .sensoryFeedback(.increase, trigger: habit.count)
    } else {
      Text("This habit isn’t on Today anymore.")
        .font(.footnote)
        .multilineTextAlignment(.center)
        .foregroundStyle(.secondary)
        .padding()
    }
  }

  /// Under the count: the goal for amounts ("of 8 glasses"), and plain words
  /// for a yes/no habit, where "of 1 times" would read oddly.
  private func ringCaption(_ habit: WatchHabit) -> String {
    if habit.daily && habit.goal > 1 { return "of \(formatAmount(habit.goal)) \(habit.unit)" }
    if habit.daily { return habit.done ? "Done" : "Not done yet" }
    return "\(habit.unit) today"
  }

  /// One, then the habit's quick adds, smallest first.
  private func amounts(for habit: WatchHabit) -> [Double] {
    [1] + habit.quickAdds.filter { $0 != 1 }
  }

  private func log(_ habit: WatchHabit, _ amount: Double) {
    withAnimation(.snappy) {
      store.log(habit.id, amount: amount)
    }
  }
}
