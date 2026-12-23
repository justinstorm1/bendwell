import ExpoModulesCore

/// Starts the watch link as the app launches, before any JS runs, so logs the
/// watch sent while the app was closed are delivered and kept for the app.
public class WatchLinkAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    WatchLink.shared.activate()
    return true
  }
}
