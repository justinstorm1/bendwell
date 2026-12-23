import Foundation
import WatchConnectivity

/// The phone's end of the link to the Bendwell watch app.
///
/// Phone to watch: today's habits as one JSON string in the application
/// context, which always holds only the latest copy. Watch to phone: each log
/// as a user-info transfer, which WatchConnectivity queues and delivers even
/// when the phone app wasn't running. Logs wait here, saved, until the app's
/// JS takes them (see src/lib/watch.ts), so none is lost or applied twice.
final class WatchLink: NSObject, WCSessionDelegate {
  static let shared = WatchLink()

  private static let pendingKey = "watchLink.pending"
  private let lock = NSLock()

  /// Called on the main thread when a log arrives while JS is listening.
  var onLog: (() -> Void)?

  /// The latest habits from the app. Kept so they can go out once the session
  /// is ready: the app sends them as it launches, before activation finishes.
  private var latestContext: String?

  func activate() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    if session.delegate == nil { session.delegate = self }
    if session.activationState != .activated { session.activate() }
  }

  /// Sends today's habits, now if a watch with the app is there to take them,
  /// or else as soon as one is.
  func update(context json: String) {
    lock.lock()
    latestContext = json
    lock.unlock()
    sendLatestContext()
  }

  private func sendLatestContext() {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }
    lock.lock()
    let json = latestContext
    lock.unlock()
    guard let json else { return }
    try? session.updateApplicationContext(["snapshot": json])
  }

  var isWatchAppInstalled: Bool {
    guard WCSession.isSupported() else { return false }
    let session = WCSession.default
    return session.activationState == .activated && session.isPaired && session.isWatchAppInstalled
  }

  /// Logs received since the last call, oldest first. Taking them clears them.
  func takePending() -> [[String: Any]] {
    lock.lock()
    defer { lock.unlock() }
    let pending = UserDefaults.standard.array(forKey: Self.pendingKey) as? [[String: Any]] ?? []
    UserDefaults.standard.removeObject(forKey: Self.pendingKey)
    return pending
  }

  private func receive(_ payload: [String: Any]) {
    guard payload["type"] as? String == "log",
          let id = payload["id"] as? String,
          let habit = payload["habit"] as? String,
          let day = payload["day"] as? String,
          let amount = payload["amount"] as? Double
    else { return }
    lock.lock()
    var pending = UserDefaults.standard.array(forKey: Self.pendingKey) as? [[String: Any]] ?? []
    // A transfer can arrive twice; the id keeps it to one log.
    if !pending.contains(where: { $0["id"] as? String == id }) {
      pending.append(["id": id, "habit": habit, "day": day, "amount": amount])
      UserDefaults.standard.set(pending, forKey: Self.pendingKey)
    }
    lock.unlock()
    DispatchQueue.main.async { self.onLog?() }
  }

  // MARK: WCSessionDelegate

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    sendLatestContext()
  }

  /// Pairing a watch, or installing the watch app, changes this: send it what it missed.
  func sessionWatchStateDidChange(_ session: WCSession) {
    sendLatestContext()
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    receive(userInfo)
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    receive(message)
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  /// Switching to another watch deactivates the session: start again for the new one.
  func sessionDidDeactivate(_ session: WCSession) {
    session.activate()
  }
}
