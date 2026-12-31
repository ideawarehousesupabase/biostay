import { assessRoom, relevantComplaints, type Assessment } from "./assess";
import { protocolProgress } from "./protocol";
import type { AppState, Booking, GuestProfile, PreferenceKey, Protocol, ReleaseRecord, ReleaseStatus, Room } from "./types";

export type GateStatus = ReleaseStatus | "Reassignment Recommended";
export type Stage = "no-profile" | "unassigned" | "preparation" | "verification" | "review" | "reassign" | "withheld" | "approved" | "completed";

export interface Condition { key: string; label: string; met: boolean; detail: string }

export interface Gate {
  booking: Booking;
  profile: GuestProfile | null;
  room: Room | null;
  protocol: Protocol | null;
  assessment: Assessment | null;
  /** Null until a room is allocated: there is nothing to release yet. */
  status: GateStatus | null;
  stage: Stage;
  reasons: string[];
  conditions: Condition[];
  /** True when everything except the supervisor's own confirmation is satisfied. */
  canApprove: boolean;
  approval: ReleaseRecord | null;
}

export const samePreferences = (a: PreferenceKey[], b: PreferenceKey[]) => a.length === b.length && a.every((p) => b.includes(p));

export const activeProtocol = (state: AppState, booking: Booking): Protocol | null =>
  state.protocols.find((p) => p.bookingRef === booking.ref && p.roomNumber === booking.roomNumber && !p.cancelledAt) ?? null;

/** Room Release Gate: decides whether this room can go to this guest, and says why. */
export function evaluateRelease(state: AppState, booking: Booking, now: Date): Gate {
  const profile = state.profiles.find((p) => p.bookingRef === booking.ref) ?? null;
  const room = state.rooms.find((r) => r.number === booking.roomNumber) ?? null;
  const base = { booking, profile, room, protocol: null, assessment: null, status: null, conditions: [], canApprove: false, approval: null };
  if (!room) {
    return profile
      ? { ...base, stage: "unassigned", reasons: ["No room has been allocated yet."] }
      : { ...base, stage: "no-profile", reasons: ["The guest has not submitted a comfort profile yet."] };
  }

  const records = state.releases.filter((r) => r.bookingRef === booking.ref && r.roomNumber === room.number);
  const last = records.at(-1);
  const protocol = activeProtocol(state, booking);
  const preferences = profile?.preferences ?? [];
  const assessment = assessRoom(preferences, room, now);

  if (booking.status === "Completed") {
    const approval = records.findLast((r) => r.status === "Approved") ?? null;
    return { ...base, protocol, assessment, status: "Approved", stage: "completed", reasons: ["The stay is complete."], approval };
  }

  const unmet = assessment.checks.filter((c) => !c.met);
  const prepUnmet = unmet.filter((c) => c.resolution === "prepare");
  const cannotMeet = unmet.filter((c) => c.resolution === "reassign");
  const complaints = relevantComplaints(room, preferences);
  const openComplaints = complaints.filter((c) => !c.resolvedAt);
  const progress = protocol ? protocolProgress(protocol) : null;
  const pending = protocol?.tasks.filter((t) => !t.completedAt) ?? [];
  const submitted = !protocol || !!protocol.submittedAt;

  const conditions: Condition[] = [
    ...(profile ? [] : [{ key: "profile", label: "Guest comfort profile", met: false, detail: "The guest has not submitted a comfort profile yet." }]),
    ...assessment.checks.filter((c) => c.key !== "complaints"),
    {
      key: "tasks", label: "Mandatory preparation tasks",
      met: pending.length === 0 && (!!protocol || prepUnmet.length === 0),
      detail: !progress ? (prepUnmet.length ? "Preparation is needed but has not been requested." : "No extra preparation is needed for this guest.")
        : pending.length ? `${progress.done} of ${progress.total} tasks complete. Still to do: ${pending.map((t) => t.title.toLowerCase()).join("; ")}.`
        : `All ${progress.total} tasks are complete.`,
    },
    ...(protocol ? [{
      key: "submitted", label: "Submitted by housekeeping", met: submitted,
      detail: submitted ? `Submitted by ${protocol.submittedBy}.` : "Housekeeping has not submitted the protocol for verification.",
    }] : []),
    {
      key: "complaints", label: "Previous relevant complaints", met: openComplaints.length === 0,
      detail: openComplaints.length ? unmet.find((c) => c.key === "complaints")!.detail
        : complaints.length ? "Relevant complaints have been reviewed by a supervisor." : "No relevant complaints are on record.",
    },
  ];
  const ready = conditions.every((c) => c.met);
  const failing = conditions.filter((c) => !c.met).map((c) => c.detail);
  const approvalStands = last?.status === "Approved" && ready && samePreferences(last.preferences, preferences);
  const shared = { booking, profile, room, protocol, assessment };

  if (approvalStands) {
    const confirmed = { key: "supervisor", label: "Supervisor confirmation", met: true, detail: `Confirmed by ${last.decidedBy}.` };
    return {
      ...shared, status: "Approved", stage: "approved", canApprove: false, approval: last,
      conditions: [...conditions, confirmed], reasons: [...conditions, confirmed].map((c) => c.detail),
    };
  }

  // Look only at what has happened since the last approval or reassignment.
  const since = records.slice(records.findLastIndex((r) => r.status === "Approved" || r.status === "Reassigned") + 1);
  const withheld = since.findLast((r) => r.manual);
  const changed = last?.status === "Approved" || since.some((r) => r.materialChange);

  const [status, stage]: [GateStatus, Stage] =
    cannotMeet.length ? ["Reassignment Recommended", "reassign"]
    : prepUnmet.length || pending.length || !submitted || !profile ? ["Blocked", profile ? "preparation" : "no-profile"]
    : openComplaints.length ? ["Escalated", "review"]
    : withheld ? ["Blocked", "withheld"] : ["Blocked", "verification"];

  return {
    ...shared, status, stage, canApprove: ready, approval: null,
    conditions: [...conditions, { key: "supervisor", label: "Supervisor confirmation", met: false, detail: "A supervisor has not confirmed release." }],
    reasons: [
      ...(changed ? ["Something relevant to this guest changed after approval, so the room must be reassessed."] : []),
      ...(withheld ? withheld.reasons : []),
      ...failing,
      ...(ready ? ["All conditions are met. A supervisor still needs to confirm release."] : []),
    ],
  };
}

export const STAGE_LABEL: Record<Stage, string> = {
  "no-profile": "Awaiting guest profile",
  unassigned: "No room allocated",
  preparation: "Preparation required",
  verification: "Awaiting verification",
  review: "Supervisor review",
  reassign: "Reassignment recommended",
  withheld: "Withheld by supervisor",
  approved: "Approved",
  completed: "Stay completed",
};
