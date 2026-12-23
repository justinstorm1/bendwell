import AppIntents
internal import ExpoAppIntents
import Foundation

// The app publishes its habits as two catalogs (see src/lib/intents.ts):
// "habit" holds every habit and "quitHabit" only the ones being quit, which
// are the ones a craving can be about. IDs are the app's own habit IDs.

private func matching<Entity>(_ entities: [Entity], _ string: String, terms: (Entity) -> [String]) -> [Entity] {
  let search = string.trimmingCharacters(in: .whitespacesAndNewlines)
  guard !search.isEmpty else { return [] }
  return entities.filter { entity in
    terms(entity).contains { $0.range(of: search, options: [.caseInsensitive, .diacriticInsensitive]) != nil }
  }
}

struct HabitEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Habit"
  static let defaultQuery = HabitQuery()

  var id: String
  @Property(title: "Name") var name: String
  var goal: String
  var synonyms: [String]

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(goal)")
  }

  init(record: AppIntentEntityRecord) {
    // Plain properties first: @Property ones can only be set once these are.
    id = record.id
    goal = record.subtitle ?? ""
    synonyms = record.synonyms
    name = record.title
  }
}

struct HabitQuery: EntityStringQuery {
  func entities(for identifiers: [String]) async throws -> [HabitEntity] {
    try await AppIntentEntityStore.shared.entities(ofKind: "habit", matching: identifiers).map(HabitEntity.init(record:))
  }

  func suggestedEntities() async throws -> [HabitEntity] {
    try await AppIntentEntityStore.shared.entities(ofKind: "habit").map(HabitEntity.init(record:))
  }

  func entities(matching string: String) async throws -> [HabitEntity] {
    matching(try await suggestedEntities(), string) { [$0.name] + $0.synonyms }
  }
}

struct QuitHabitEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Habit to Quit"
  static let defaultQuery = QuitHabitQuery()

  var id: String
  @Property(title: "Name") var name: String
  var synonyms: [String]

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)")
  }

  init(record: AppIntentEntityRecord) {
    id = record.id
    synonyms = record.synonyms
    name = record.title
  }
}

struct QuitHabitQuery: EntityStringQuery {
  func entities(for identifiers: [String]) async throws -> [QuitHabitEntity] {
    try await AppIntentEntityStore.shared.entities(ofKind: "quitHabit", matching: identifiers).map(QuitHabitEntity.init(record:))
  }

  func suggestedEntities() async throws -> [QuitHabitEntity] {
    try await AppIntentEntityStore.shared.entities(ofKind: "quitHabit").map(QuitHabitEntity.init(record:))
  }

  func entities(matching string: String) async throws -> [QuitHabitEntity] {
    matching(try await suggestedEntities(), string) { [$0.name] + $0.synonyms }
  }
}
