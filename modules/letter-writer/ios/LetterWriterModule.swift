import ExpoModulesCore
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Writes the weekly letter on the device with Apple's language model. The
/// facts about the week come from the app as the prompt; nothing leaves the phone.
public class LetterWriterModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LetterWriter")

    Function("isAvailable") { () -> Bool in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        let model = SystemLanguageModel.default
        guard case .available = model.availability else { return false }
        return model.supportsLocale()
      }
      #endif
      return false
    }

    AsyncFunction("write") { (facts: String) async throws -> String in
      #if canImport(FoundationModels)
      if #available(iOS 26.0, *) {
        // The instructions are fixed here. Habit names and other user text only arrive in the prompt.
        let session = LanguageModelSession {
          """
          You are a warm, encouraging habit coach inside a habit tracker called Bendwell, whose motto is \
          "Bend, don't break." The user gives you facts about their past week of habits. Write them a short \
          note of 40 to 70 words, speaking to them as "you". Mention one thing that went well, what got in the \
          way if the facts say so, and end with one small, specific suggestion for next week. Use only the \
          facts given: never invent numbers, and only name a reason for a miss when the facts give that reason. \
          Don't call something a pattern unless it happened at least three times. Be kind about misses. Write plain text in one \
          paragraph: no greeting, no sign-off, no lists, no emoji.
          """
        }
        let response = try await session.respond(to: facts)
        return response.content.trimmingCharacters(in: .whitespacesAndNewlines)
      }
      #endif
      throw LetterUnavailableException()
    }
  }
}

final class LetterUnavailableException: Exception {
  override var reason: String {
    "Apple's on-device language model isn't available on this device."
  }
}
