import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { Alert, AppState, Platform } from "react-native";
import { connectDrive, disconnectDrive, driveToken, forgetDriveToken } from "./google-drive";
import { healthAvailable, requestHealthAccess, syncHealth } from "./health";
import { hasFeature, subscribeToPro } from "./pro";
import { applySynced, DEFAULT_SETTINGS, getHabits, getSettings, newId, subscribe } from "./store";
import type { Habit } from "./habits";
import { covers, habitIds, mergeDoc, readDoc, recordState, type SyncDoc } from "./sync-doc";
import { applyPrimaryColor } from "./theme";

// Sync through the person's own cloud: iCloud on iOS, Google Drive on Android. Each device writes one file of
// its own and reads everyone's, so two devices never write over each other;
// sync-doc.ts merges what they say. The cloud moves files in its own time, so
// the app looks for news when it opens, after changes, and while it's in front.

type CloudStorageModule = typeof import("react-native-cloud-storage");
type SyncFile = { format: number; savedAt: number; doc: SyncDoc };

export type SyncStatus = {
  on: boolean;
  phase: "idle" | "syncing" | "signed-out" | "no-build" | "error";
  /** When files were last read and written. The cloud may still be uploading. */
  lastSynced: number | null;
};

const META_KEY = "cloud-sync/meta";
const DOC_KEY = "cloud-sync/doc";
const FORMAT = 1;
const FILE = /^sync-.+\.json$/;
const AFTER_CHANGE_MS = 1500;
// iCloud keeps the files on the device; every look at Drive goes over the network.
const WHILE_OPEN_MS = Platform.OS === "ios" ? 30_000 : 60_000;
const DRIVE_TIMEOUT_MS = 20_000;
/** Files from devices quiet this long are cleared once merged. A device that returns writes its file again. */
const STALE_MS = 90 * 24 * 60 * 60 * 1000;

function readJson<T>(key: string): T | null {
  try {
    const saved = Storage.getItemSync(key);
    return saved ? (JSON.parse(saved) as T) : null;
  } catch {
    return null;
  }
}

const meta = readJson<{ on: boolean; device: string; lastSynced: number | null }>(META_KEY) ?? {
  on: false,
  device: newId(),
  lastSynced: null,
};
let doc: SyncDoc = (meta.on && readJson<SyncDoc>(DOC_KEY)) || {};
let recorded: Habit[] | null = null;
let status: SyncStatus = { on: meta.on, phase: "idle", lastSynced: meta.lastSynced };
const listeners = new Set<() => void>();

function setStatus(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  listeners.forEach((listener) => listener());
}

/** Turned on, and part of what this person has. When Pro ends, sync waits; nothing is deleted. */
function active() {
  return meta.on && hasFeature("sync");
}

function saveMeta() {
  Storage.setItemSync(META_KEY, JSON.stringify(meta));
}

function subscribeToStatus(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSyncStatus() {
  return useSyncExternalStore(subscribeToStatus, () => status);
}

export const CLOUD_NAME = Platform.OS === "ios" ? "iCloud" : "Google Drive";

export function cloudSyncSupported() {
  return Platform.OS === "ios" || Platform.OS === "android";
}

/** Null in builds made before the library was added. */
function loadCloud() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cloud = (require("react-native-cloud-storage") as CloudStorageModule).CloudStorage;
    if (Platform.OS === "android") cloud.setProviderOptions({ accessToken: driveToken, timeout: DRIVE_TIMEOUT_MS });
    return cloud;
  } catch {
    return null;
  }
}

/** Notes what changed in the app since last time, stamped with now. */
function record() {
  // No habits at launch where the doc has some means the saved data was lost, not
  // that everything was deleted. Recording that would delete them on every device.
  if (recorded === null && getHabits().length === 0 && habitIds(doc).size > 0) applyDoc(new Set(Object.keys(doc)));
  const habits = getHabits();
  const changed = recordState(doc, habits, getSettings(), { now: Date.now(), defaults: DEFAULT_SETTINGS, previous: recorded });
  recorded = habits;
  if (changed) Storage.setItemSync(DOC_KEY, JSON.stringify(doc));
  return changed;
}

// Files as last read, so an unchanged one isn't parsed again.
const parsed = new Map<string, { text: string; file: SyncFile | null }>();

function parseFile(name: string, text: string): SyncFile | null {
  const known = parsed.get(name);
  if (known?.text === text) return known.file;
  let file: SyncFile | null = null;
  try {
    const value = JSON.parse(text) as SyncFile;
    if (value.format === FORMAT && value.doc && typeof value.doc === "object") file = value;
  } catch {
    // Not readable: left alone, and passed over.
  }
  parsed.set(name, { text, file });
  return file;
}

function applyMerge(files: SyncFile[]) {
  // Changes made while the files were being read come first, or they'd be lost.
  record();
  const changed = new Set(files.flatMap((file) => [...mergeDoc(doc, file.doc)]));
  if (changed.size === 0) return;
  Storage.setItemSync(DOC_KEY, JSON.stringify(doc));
  applyDoc(changed);
}

/** Shows the doc in the app. */
function applyDoc(changed: Set<string>) {
  const { primaryColor } = getSettings();
  const next = readDoc(doc, changed, getHabits(), getSettings());
  recorded = next.habits;
  applySynced(next.habits, next.settings);
  if (next.settings.primaryColor !== primaryColor) applyPrimaryColor(next.settings.primaryColor);
}

/** Measurements asked about since launch, so a "no" isn't asked again every sync. */
const asked = new Set<string>();

/** A habit linked to Health on another device needs this device's permission, then its own numbers. */
async function fillFromHealth() {
  const metrics = new Set(getHabits().flatMap((habit) => (habit.health && !asked.has(habit.health) && !habit.healthDays && !habit.graduatedAt ? [habit.health] : [])));
  if (metrics.size === 0 || !healthAvailable() || !hasFeature("health")) return;
  for (const metric of metrics) {
    asked.add(metric);
    await requestHealthAccess(metric);
  }
  await syncHealth();
}

/** Drive turned the token down: it expired, or access was taken away. */
function isAuthFailure(error: unknown) {
  return Platform.OS === "android" && (error as { details?: { status?: number } } | null)?.details?.status === 401;
}

async function syncOnce(retried = false): Promise<void> {
  const cloud = loadCloud();
  if (!cloud) return setStatus({ phase: "no-build" });
  setStatus({ phase: "syncing" });
  try {
    if (!(await cloud.isCloudAvailable())) return setStatus({ phase: "signed-out" });
    const own = `sync-${meta.device}.json`;
    const files = new Map<string, SyncFile>();
    let unread = 0;
    for (const name of (await cloud.readdir("/")).filter((item) => FILE.test(item))) {
      try {
        const file = parseFile(name, await cloud.readFile(`/${name}`));
        if (file) files.set(name, file);
      } catch (error) {
        if (isAuthFailure(error)) throw error;
        unread += 1;
        console.warn(`Couldn't read ${name} from ${CLOUD_NAME}`, error);
      }
    }
    // Turned off while reading: leave everything as it is.
    if (!active()) return setStatus({ phase: "idle" });
    applyMerge([...files.values()]);

    const mine = files.get(own);
    if (!mine || !covers(mine.doc, doc)) {
      const file: SyncFile = { format: FORMAT, savedAt: Date.now(), doc };
      await cloud.writeFile(`/${own}`, JSON.stringify(file));
    }
    for (const [name, file] of files) {
      if (name === own || file.savedAt > Date.now() - STALE_MS || !covers(doc, file.doc)) continue;
      await cloud.unlink(`/${name}`).catch(() => undefined);
    }
    if (unread > 0) return setStatus({ phase: "error" });
    meta.lastSynced = Date.now();
    saveMeta();
    setStatus({ phase: "idle", lastSynced: meta.lastSynced });
  } catch (error) {
    if (isAuthFailure(error)) {
      await forgetDriveToken().catch(() => undefined);
      // A new token is all an expired one needs. Turned down twice, they have to sign in again.
      return retried ? setStatus({ phase: "signed-out" }) : syncOnce(true);
    }
    console.warn(`${CLOUD_NAME} sync failed`, error);
    setStatus({ phase: "error" });
  }
  fillFromHealth().catch(() => undefined);
}

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Syncs now. Asked for during a sync, one more follows it. */
export function syncNow(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  if (!active() || !cloudSyncSupported()) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = syncOnce().finally(() => {
    running = null;
    if (!again) return;
    again = false;
    syncNow();
  });
  return running;
}

function setCloudSync(on: boolean) {
  if (on === meta.on) return;
  meta.on = on;
  saveMeta();
  // Changes made while sync was off are found by comparing with the doc kept from before.
  if (on) doc = readJson<SyncDoc>(DOC_KEY) ?? {};
  recorded = null;
  setStatus({ on, phase: "idle" });
  if (!on) return;
  record();
  syncNow();
}

/** Turns sync on, on Android after connecting a Google account. Says so itself when that doesn't work. */
export async function turnOnSync() {
  if (Platform.OS === "android") {
    try {
      const result = await connectDrive();
      if (result === "cancelled") return;
      if (result === "no-build") return Alert.alert("Sync needs a newer version of the app");
      if (result === "not-allowed") {
        return Alert.alert("Bendwell needs a place for your habits", "Tick the Google Drive box when you connect. Bendwell only sees its own folder, not your files.");
      }
    } catch (error) {
      console.warn("Couldn't connect Google Drive", error);
      // Google doesn't know this build: no Android OAuth client has its package name and SHA-1.
      if (String(error).includes("DEVELOPER_ERROR")) {
        return Alert.alert(
          "Couldn’t connect Google Drive",
          __DEV__
            ? "Google doesn’t recognize this build. Add an Android OAuth client with its package name and SHA-1 in Google Cloud."
            : "Google sign-in isn’t working in this version of the app. Your habits are still saved on this device.",
        );
      }
      return Alert.alert("Couldn’t connect Google Drive", "Check your connection and try again.");
    }
  }
  // Already on, but signed out: try again with the new account.
  if (meta.on) await syncNow();
  else setCloudSync(true);
}

/** Turns sync off. The copy in the cloud stays, for the other devices. */
export function turnOffSync() {
  setCloudSync(false);
  if (Platform.OS === "android") disconnectDrive().catch(() => undefined);
}

/** Whether a habit was deleted while syncing, here or on another device. */
export function wasDeletedInSync(id: string) {
  return !!(meta.on ? doc : readJson<SyncDoc>(DOC_KEY))?.[`del|${id}`];
}

/** Keeps this device in step for as long as the app runs. Returns how to stop. */
export function startCloudSync() {
  if (!cloudSyncSupported()) return () => undefined;
  const unsubscribe = subscribe(() => {
    if (!active() || !record()) return;
    clearTimeout(timer);
    timer = setTimeout(syncNow, AFTER_CHANGE_MS);
  });
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") syncNow();
    // Hand over what's waiting before the app is paused.
    if (state === "background" && timer !== undefined) syncNow();
  });
  const poll = setInterval(() => {
    if (AppState.currentState === "active") syncNow();
  }, WHILE_OPEN_MS);
  const resume = () => {
    if (!active()) return;
    record();
    syncNow();
  };
  const unsubscribeFromPro = subscribeToPro(resume);
  resume();
  return () => {
    unsubscribe();
    unsubscribeFromPro();
    subscription.remove();
    clearInterval(poll);
    clearTimeout(timer);
    timer = undefined;
  };
}
