import ExpoModulesCore

public class WatchLinkModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WatchLink")

    Events("onLog")

    OnStartObserving {
      WatchLink.shared.onLog = { [weak self] in
        self?.sendEvent("onLog", [:])
      }
    }

    OnStopObserving {
      WatchLink.shared.onLog = nil
    }

    Function("updateContext") { (json: String) in
      WatchLink.shared.update(context: json)
    }

    Function("takePending") { () -> [[String: Any]] in
      WatchLink.shared.takePending()
    }

    Function("isWatchAppInstalled") { () -> Bool in
      WatchLink.shared.isWatchAppInstalled
    }
  }
}
