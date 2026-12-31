import type { AppState, Passport, PassportConfirmation, PreferenceKey, ProtocolTask, TaskType } from "./types";

const CONFIRMATION: Record<PreferenceKey, { text: string; tasks: TaskType[] }> = {
  "low-fragrance": { text: "Fragrance-conscious preparation", tasks: ["neutral-prep", "odour-check"] },
  "feather-free": { text: "Feather-free bedding", tasks: ["bedding"] },
  ventilation: { text: "Additional ventilation", tasks: ["ventilation"] },
  "sensitive-skin": { text: "Sensitive-skin amenities", tasks: ["amenities"] },
  quiet: { text: "Designated quiet room", tasks: [] },
};

export function buildConfirmations(preferences: PreferenceKey[], tasks: ProtocolTask[]): PassportConfirmation[] {
  const completed = (types: TaskType[]) => tasks.some((t) => t.completedAt && types.includes(t.type));
  const confirmations = preferences.map((preference): PassportConfirmation => {
    const { text, tasks: types } = CONFIRMATION[preference];
    return { preference, text, basis: completed(types) ? "Prepared for this stay" : "Already in place" };
  });
  // Ventilation is also carried out for low-fragrance stays, without being a preference of its own.
  if (!preferences.includes("ventilation") && completed(["ventilation"])) {
    confirmations.push({ preference: "ventilation", text: "Room ventilation", basis: "Prepared for this stay" });
  }
  return confirmations;
}

/** The booking's passport, but only while the approval it was issued for still stands. */
export function getPassport(state: AppState, bookingRef: string): Passport | null {
  const last = state.releases.findLast((r) => r.bookingRef === bookingRef);
  if (last?.status !== "Approved") return null;
  return state.passports.findLast((p) => p.bookingRef === bookingRef && p.releaseId === last.id) ?? null;
}
