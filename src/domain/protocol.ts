import { hasRecentFragrance, isWellVentilated } from "./assess";
import { PROTOCOL_RULES, TASK_ORDER, TASK_PREREQUISITES } from "./config";
import type { PreferenceKey, Protocol, ProtocolStatus, ProtocolTask, Room, TaskTemplate, TaskType } from "./types";

/** BioTurnover Protocol Engine: fixed rules, no scoring and no prediction. */
export function buildTasks(preferences: PreferenceKey[], room: Room, now: Date): TaskTemplate[] {
  const wants = (p: PreferenceKey) => preferences.includes(p);
  const tasks: TaskTemplate[] = [];
  const recentFragrance = wants("low-fragrance") && hasRecentFragrance(room, now);
  const hours = PROTOCOL_RULES.fragranceWindowMinutes / 60;
  const needsClean = room.housekeepingStatus !== "Clean";

  // Rule 1: scented product inside the window, guest prefers low fragrance.
  if (recentFragrance) {
    tasks.push({
      type: "neutral-prep", title: "Re-clean surfaces with a neutral, unscented product", preferences: ["low-fragrance"],
      reasons: [`A scented product was used within the last ${hours} hours and the guest asked for a low-fragrance room.`],
    });
    tasks.push({
      type: "odour-check", title: "Check the room for noticeable odour", preferences: ["low-fragrance"],
      reasons: ["Confirms no scent remains after neutral cleaning and ventilation."],
    });
  } else if (needsClean) {
    tasks.push({
      type: "standard-clean", title: "Complete the standard room clean", preferences: [],
      reasons: [`Housekeeping status is "${room.housekeepingStatus}".${wants("low-fragrance") ? " Use an unscented product: the guest asked for a low-fragrance room." : ""}`],
    });
  }

  // Rule 2: feather bedding, guest prefers feather-free.
  if (wants("feather-free") && room.beddingType === "Feather") {
    tasks.push({
      type: "bedding", title: "Replace with feather-free bedding", preferences: ["feather-free"],
      reasons: ["Feather bedding is installed and the guest asked for feather-free bedding."],
    });
  }

  // Rules 1 and 3 can both call for airing; one task covers both, at the longer duration.
  const willClean = recentFragrance || needsClean;
  const extraAiring = wants("ventilation") && (willClean || !isWellVentilated(room));
  if (recentFragrance || extraAiring) {
    const requiredMinutes = Math.max(recentFragrance ? PROTOCOL_RULES.fragranceVentilationMinutes : 0, extraAiring ? PROTOCOL_RULES.additionalVentilationMinutes : 0);
    tasks.push({
      type: "ventilation", title: `Ventilate the room for at least ${requiredMinutes} minutes`, requiredMinutes,
      preferences: [...(recentFragrance ? ["low-fragrance" as const] : []), ...(extraAiring ? ["ventilation" as const] : [])],
      reasons: [
        ...(recentFragrance ? ["Clears recent fragrance before a low-fragrance stay."] : []),
        ...(extraAiring ? ["The guest asked for additional ventilation and it has not been completed since the last clean."] : []),
      ],
    });
  }

  // Rule 4: standard amenities, guest prefers sensitive-skin amenities.
  if (wants("sensitive-skin") && room.amenityType === "Standard") {
    tasks.push({
      type: "amenities", title: "Replace with sensitive-skin amenities", preferences: ["sensitive-skin"],
      reasons: ["Standard amenities are in the room and the guest asked for sensitive-skin amenities."],
    });
  }
  // Rules 5 (quiet room) and 6 (complaints) are not housekeeping tasks: assess.ts
  // recommends another room or sends the room for supervisor review.
  return sortTasks(tasks);
}

export const sortTasks = <T extends { type: TaskType }>(tasks: T[]): T[] =>
  [...tasks].sort((a, b) => TASK_ORDER.indexOf(a.type) - TASK_ORDER.indexOf(b.type));

export function protocolProgress(p: Protocol) {
  const total = p.tasks.length;
  const done = p.tasks.filter((t) => t.completedAt).length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function protocolStatus(p: Protocol): ProtocolStatus {
  if (p.verifiedAt) return "Verified";
  if (p.submittedAt) return "Awaiting Verification";
  return p.tasks.some((t) => t.completedAt) ? "In Progress" : "Pending";
}

/** Open tasks that must be finished before this one can be. */
export const waitingOn = (p: Protocol, task: ProtocolTask): ProtocolTask[] =>
  p.tasks.filter((t) => !t.completedAt && TASK_PREREQUISITES[task.type].includes(t.type));
