import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { addBackup, type Backup, readBackup, replaceWithBackup, writeBackup } from "./backup";
import { wasDeletedInSync } from "./cloud-sync";
import { todayKey } from "./dates";
import { applySynced, getHabits, getSettings, newId } from "./store";
import { applyPrimaryColor } from "./theme";

/** Writes everything to a file and opens the share sheet, to save or send it. */
export async function exportData() {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn’t available on this device.");
  const file = new File(Paths.cache, `Bendwell ${todayKey()}.json`);
  await file.write(writeBackup(getHabits(), getSettings(), new Date().toISOString()));
  await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: "Export Bendwell data" });
}

/** Asks for a file and checks it. Null when the person backed out. */
export async function pickBackup(): Promise<Backup | null> {
  // Any file can be picked: apps disagree on what type a .json file is.
  const picked = await File.pickFileAsync();
  return picked.canceled ? null : readBackup(await picked.result.text());
}

export function importBackup(backup: Backup, mode: "add" | "replace") {
  const options = { wasDeleted: wasDeletedInSync, newId };
  const next = mode === "add" ? addBackup(getHabits(), getSettings(), backup, options) : replaceWithBackup(backup, options);
  applySynced(next.habits, next.settings);
  applyPrimaryColor(getSettings().primaryColor);
}
