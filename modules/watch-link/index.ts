import { type EventSubscription, requireOptionalNativeModule } from "expo";

/** A log made on the watch, waiting to be applied. */
export type WatchLog = { id: string; habit: string; day: string; amount: number };

type WatchLinkModule = {
  /** Sends today's habits to the watch as JSON. Does nothing without a watch running the app. */
  updateContext(json: string): void;
  /** Logs received from the watch since the last call, oldest first. Taking them clears them. */
  takePending(): WatchLog[];
  isWatchAppInstalled(): boolean;
  addListener(event: "onLog", listener: () => void): EventSubscription;
};

/** Null on Android, on builds made before this module, and on the web. */
export const WatchLink = requireOptionalNativeModule<WatchLinkModule>("WatchLink");
