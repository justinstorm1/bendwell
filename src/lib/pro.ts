import Storage from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";
import { getSettings } from "./store";

// Who has Pro, and what it unlocks. The rest of the app only asks usePro or
// hasFeature; everything about buying is in this file.
//
// MOCK: nothing is charged. To go live with RevenueCat, replace the bodies of
// purchase and restore, take PLANS' prices from its offerings, and call
// setPlan from its customer info listener. Release builds refuse to buy until then.

export type ProFeature = "sync" | "health" | "insights" | "letters" | "colors";
export type PlanId = "monthly" | "yearly" | "lifetime";

export type Plan = {
  id: PlanId;
  name: string;
  /** In dollars, for working out savings. */
  amount: number;
  price: string;
  /** What the price buys, such as "a year". */
  per: string;
  trialDays?: number;
};

export const PLANS: Record<PlanId, Plan> = {
  yearly: { id: "yearly", name: "Yearly", amount: 19.99, price: "$19.99", per: "a year", trialDays: 7 },
  monthly: { id: "monthly", name: "Monthly", amount: 2.99, price: "$2.99", per: "a month" },
  lifetime: { id: "lifetime", name: "Lifetime", amount: 49.99, price: "$49.99", per: "once" },
};

/** Weekly letters everyone gets before they're part of Pro. */
export const FREE_LETTERS = 3;

/** What people who had the app before Pro existed keep. Sync came with Pro. */
const KEPT_FEATURES: readonly ProFeature[] = ["health", "insights", "letters", "colors"];

/** Development only: act as if Pro were on or off, whatever was bought. */
export type ProOverride = "off" | "free" | "pro";

type ProState = {
  plan: PlanId | null;
  /** Had the app before Pro existed. */
  early: boolean;
  override: ProOverride;
  /** MOCK: what the store account owns, which outlives a reinstall. */
  owned: PlanId | null;
};

const KEY = "pro/state";

function load(): ProState {
  try {
    const saved = Storage.getItemSync(KEY);
    if (saved) return JSON.parse(saved) as ProState;
  } catch {
    // Unreadable: start over. Restore Purchases brings back what was bought.
  }
  // First launch with Pro in the app: anyone already past the walkthrough was here before it.
  const first: ProState = { plan: null, early: getSettings().onboarded, override: "off", owned: null };
  Storage.setItemSync(KEY, JSON.stringify(first));
  return first;
}

let state = load();
const listeners = new Set<() => void>();

function update(next: Partial<ProState>) {
  state = { ...state, ...next };
  Storage.setItemSync(KEY, JSON.stringify(state));
  listeners.forEach((listener) => listener());
}

export function subscribeToPro(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function unlocks(current: ProState, feature: ProFeature) {
  const override = __DEV__ ? current.override : "off";
  if (override !== "off") return override === "pro";
  return current.plan !== null || (current.early && KEPT_FEATURES.includes(feature));
}

export function hasFeature(feature: ProFeature) {
  return unlocks(state, feature);
}

/** The plan in effect, and whether a feature is unlocked. */
export function usePro() {
  const current = useSyncExternalStore(subscribeToPro, () => state);
  const override = __DEV__ ? current.override : "off";
  return {
    plan: current.plan,
    isPro: override === "off" ? current.plan !== null : override === "pro",
    has: (feature: ProFeature) => unlocks(current, feature),
    override: current.override,
  };
}

function setPlan(plan: PlanId | null) {
  update({ plan, override: "off" });
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 900));

function refuseOutsideDevelopment() {
  if (!__DEV__) throw new Error("Purchases aren’t set up in this build.");
}

/** Buys a plan. False when the person backed out; throws when it failed. */
export async function purchase(id: PlanId): Promise<boolean> {
  refuseOutsideDevelopment();
  await pause();
  update({ owned: id });
  setPlan(id);
  return true;
}

/** Looks for an earlier purchase on the store account. False when there is none. */
export async function restore(): Promise<boolean> {
  refuseOutsideDevelopment();
  await pause();
  if (!state.owned) return false;
  setPlan(state.owned);
  return true;
}

export function setProOverride(override: ProOverride) {
  if (__DEV__) update({ override });
}

/** MOCK: forgets the purchase on this device but not in the store, as a reinstall does. */
export function simulateReinstall() {
  if (__DEV__) update({ plan: null, early: false, override: "off" });
}
