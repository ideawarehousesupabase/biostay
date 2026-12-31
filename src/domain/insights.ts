import { protocolProgress, protocolStatus } from "./protocol";
import { evaluateRelease, type Gate } from "./release";
import type { AppState, TaskType } from "./types";

export const upcomingGates = (state: AppState, now: Date): Gate[] =>
  state.bookings.filter((b) => b.status === "Upcoming")
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.ref.localeCompare(b.ref))
    .map((b) => evaluateRelease(state, b, now));

export function computeDashboard(state: AppState, now: Date) {
  const gates = upcomingGates(state, now);
  const count = (test: (g: Gate) => boolean) => gates.filter(test).length;
  return {
    upcomingArrivals: gates.length,
    withRequirements: count((g) => !!g.profile?.preferences.length),
    awaitingPreparation: count((g) => !!g.room && g.stage === "preparation"),
    awaitingVerification: count((g) => g.stage === "verification"),
    approved: count((g) => g.status === "Approved"),
    blocked: count((g) => g.status === "Blocked"),
  };
}

export const TASK_LABEL: Record<TaskType, string> = {
  "standard-clean": "Standard clean",
  "neutral-prep": "Neutral clean",
  bedding: "Bedding change",
  amenities: "Amenity change",
  ventilation: "Ventilation",
  "odour-check": "Odour check",
};

export function computeInsights(state: AppState) {
  const protocols = state.protocols.filter((p) => !p.cancelledAt);
  const verified = protocols.filter((p) => protocolStatus(p) === "Verified");
  const totals = protocols.map(protocolProgress).reduce((a, p) => ({ done: a.done + p.done, total: a.total + p.total }), { done: 0, total: 0 });
  const { outcomes } = state;
  const tasks = protocols.flatMap((p) => p.tasks);
  return {
    preparedRooms: new Set(verified.map((p) => p.roomNumber)).size,
    completedProtocols: verified.length,
    /** Completed tasks as a share of every mandatory task generated. Null when there are none. */
    adherence: totals.total ? Math.round((totals.done / totals.total) * 100) : null,
    averageRating: outcomes.length ? outcomes.reduce((n, o) => n + o.rating, 0) / outcomes.length : null,
    fragranceComplaints: outcomes.filter((o) => o.fragranceComplaint).length,
    roomChanges: outcomes.filter((o) => o.roomChangeRequested).length,
    tasksByType: (Object.keys(TASK_LABEL) as TaskType[]).map((type) => {
      const ofType = tasks.filter((t) => t.type === type);
      const completed = ofType.filter((t) => t.completedAt).length;
      return { label: TASK_LABEL[type], completed, outstanding: ofType.length - completed };
    }).filter((t) => t.completed + t.outstanding > 0),
    ratings: [1, 2, 3, 4, 5].map((rating) => ({ rating, guests: outcomes.filter((o) => o.rating === rating).length })),
  };
}
