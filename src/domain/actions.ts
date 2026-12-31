import { assessRoom, unavailableReason } from "./assess";
import { COMPLAINT_CATEGORIES, HOTEL_NAME, isScented, NEUTRAL_PRODUCT, PREFERENCE_COMPLAINT, PREFERENCES } from "./config";
import { buildConfirmations } from "./passport";
import { buildTasks, sortTasks, waitingOn } from "./protocol";
import { activeProtocol, evaluateRelease, samePreferences } from "./release";
import type { Actor, ActorRole, AppState, Booking, Complaint, HistoryEntry, PreferenceKey, Protocol, ReleaseRecord, Room } from "./types";

/**
 * Every operational change goes through one of these functions. Each takes the
 * current state and returns a new one, or throws an ActionError whose message
 * can be shown to staff as it is.
 */
export class ActionError extends Error {}
const fail = (message: string): never => { throw new ActionError(message); };

const requireRole = (actor: Actor, role: ActorRole) => { if (actor.role !== role) fail(`Your role cannot do this. It needs: ${role}.`); };
const found = <T>(value: T | undefined | null, what: string): T => value ?? fail(`${what} was not found.`);
const findBooking = (s: AppState, ref: string) => found(s.bookings.find((b) => b.ref === ref), `Booking ${ref}`);
const findRoom = (s: AppState, number: string) => found(s.rooms.find((r) => r.number === number), `Room ${number}`);
const findProtocol = (s: AppState, id: string) => found(s.protocols.find((p) => p.id === id), `Protocol ${id}`);
const requireUpcoming = (b: Booking) => { if (b.status !== "Upcoming") fail("This stay is already complete."); };
const replace = <T>(list: T[], old: T, next: T) => list.map((x) => (x === old ? next : x));

function editRoom(s: AppState, number: string, patch: Partial<Room>, entries: HistoryEntry[] = []): AppState {
  const room = findRoom(s, number);
  return { ...s, rooms: replace(s.rooms, room, { ...room, ...patch, history: [...room.history, ...entries] }) };
}

function addRecord(s: AppState, booking: Booking, record: Pick<ReleaseRecord, "status" | "reasons" | "decidedBy"> & Partial<ReleaseRecord>, now: Date): AppState {
  const next: ReleaseRecord = {
    id: `REL-${5001 + s.releases.length}`, bookingRef: booking.ref, roomNumber: booking.roomNumber!, decidedAt: now.toISOString(),
    protocolId: activeProtocol(s, booking)?.id ?? null, preferences: s.profiles.find((p) => p.bookingRef === booking.ref)?.preferences ?? [],
    manual: false, materialChange: false, ...record,
  };
  return { ...s, releases: [...s.releases, next] };
}

/** Records the gate's decision for each affected stay whenever that decision changes. */
function logGates(s: AppState, affected: (b: Booking) => boolean, now: Date): AppState {
  for (const booking of s.bookings.filter((b) => b.status === "Upcoming" && b.roomNumber && affected(b))) {
    const gate = evaluateRelease(s, booking, now);
    const status = gate.status === "Reassignment Recommended" ? "Blocked" : gate.status;
    const last = s.releases.findLast((r) => r.bookingRef === booking.ref && r.roomNumber === booking.roomNumber);
    if (!status || status === last?.status) continue;
    s = addRecord(s, booking, { status, reasons: gate.reasons, decidedBy: "Release gate", materialChange: last?.status === "Approved" }, now);
  }
  return s;
}

export function submitPreferences(s: AppState, input: { ref: string; preferences: PreferenceKey[] }, now: Date): AppState {
  const booking = findBooking(s, input.ref);
  requireUpcoming(booking);
  const existing = s.profiles.find((p) => p.bookingRef === booking.ref);
  const preferences = [...new Set(input.preferences)];
  const profile = {
    id: existing?.id ?? `GCP-${3001 + s.profiles.length}`, bookingRef: booking.ref, guestName: booking.guestName,
    checkIn: booking.checkIn, checkOut: booking.checkOut, preferences, submittedAt: now.toISOString(),
  };
  s = { ...s, profiles: existing ? replace(s.profiles, existing, profile) : [...s.profiles, profile] };

  // Drop open tasks that only served a preference the guest has removed.
  const protocol = activeProtocol(s, booking);
  if (protocol && existing && !samePreferences(existing.preferences, preferences)) {
    const tasks = protocol.tasks.filter((t) => t.completedAt || !t.preferences.length || t.preferences.some((p) => preferences.includes(p)));
    const next = tasks.length ? { ...protocol, tasks } : { ...protocol, cancelledAt: now.toISOString() };
    s = { ...s, protocols: replace(s.protocols, protocol, next) };
  }
  return logGates(s, (b) => b.ref === booking.ref, now);
}

export function assignRoom(s: AppState, actor: Actor, input: { ref: string; roomNumber: string }, now: Date): AppState {
  requireRole(actor, "Front Desk Staff");
  const booking = findBooking(s, input.ref);
  requireUpcoming(booking);
  const room = findRoom(s, input.roomNumber);
  const profile = s.profiles.find((p) => p.bookingRef === booking.ref) ?? fail("Ask the guest to submit their comfort profile first.");
  if (booking.roomNumber === room.number) return s;
  const taken = unavailableReason(s, room, booking);
  if (taken) fail(`Room ${room.number} is not available: ${taken}.`);
  if (assessRoom(profile.preferences, room, now).status === "Reassignment Recommended") {
    fail(`Room ${room.number} cannot meet this guest's preferences, even with preparation. Choose another room.`);
  }
  if (booking.roomNumber) {
    s = addRecord(s, booking, { status: "Reassigned", reasons: [`Guest moved from Room ${booking.roomNumber} to Room ${room.number}.`], decidedBy: actor.name }, now);
    const old = activeProtocol(s, booking);
    if (old && !old.verifiedAt) s = { ...s, protocols: replace(s.protocols, old, { ...old, cancelledAt: now.toISOString() }) };
  }
  s = { ...s, bookings: replace(s.bookings, booking, { ...booking, roomNumber: room.number }) };
  return logGates(s, (b) => b.ref === booking.ref, now);
}

export function generateProtocol(s: AppState, actor: Actor, input: { ref: string }, now: Date): AppState {
  requireRole(actor, "Front Desk Staff");
  const booking = findBooking(s, input.ref);
  requireUpcoming(booking);
  const gate = evaluateRelease(s, booking, now);
  const room = gate.room ?? fail("Allocate a room before requesting preparation.");
  if (gate.stage === "reassign") fail("Preparation cannot make this room suitable. Choose another room.");
  const existing = gate.protocol;
  const needed = buildTasks(gate.profile?.preferences ?? [], room, now);
  if (!needed.length) fail("This room needs no extra preparation for this guest.");

  const added = needed.filter((t) => !existing?.tasks.some((e) => e.type === t.type && !e.completedAt));
  if (existing && !added.length) return s;
  const id = existing?.id ?? `BTP-${1001 + s.protocols.length}`;
  const start = existing?.tasks.length ?? 0;
  const tasks = [...(existing?.tasks ?? []), ...added.map((t, i) => ({ ...t, id: `${id}-${start + i + 1}`, completedAt: null, completedBy: null, recorded: null }))];
  const protocol: Protocol = {
    id, bookingRef: booking.ref, roomNumber: room.number, generatedAt: now.toISOString(), generatedBy: actor.name, cancelledAt: null,
    ...existing, tasks: sortTasks(tasks), submittedAt: null, submittedBy: null, verifiedAt: null, verifiedBy: null,
  };
  s = { ...s, protocols: existing ? replace(s.protocols, existing, protocol) : [...s.protocols, protocol] };
  s = editRoom(s, room.number, {}, [{ at: now.toISOString(), by: actor.name, activity: `Preparation requested for ${booking.guestName} (${id})` }]);
  return logGates(s, (b) => b.roomNumber === room.number, now);
}

export interface TaskCompletion { protocolId: string; taskId: string; cleaningProduct?: string; ventilationMinutes?: number; odourClear?: boolean }

export function completeTask(s: AppState, actor: Actor, input: TaskCompletion, now: Date): AppState {
  requireRole(actor, "Housekeeping Staff");
  const protocol = findProtocol(s, input.protocolId);
  const task = found(protocol.tasks.find((t) => t.id === input.taskId), "Task");
  if (protocol.cancelledAt) fail("This protocol was cancelled because the guest moved room.");
  if (task.completedAt) return s;
  const blockers = waitingOn(protocol, task);
  if (blockers.length) fail(`Finish this first: ${blockers.map((t) => t.title.toLowerCase()).join("; ")}.`);
  const room = findRoom(s, protocol.roomNumber);
  const at = now.toISOString();
  let patch: Partial<Room> = {};
  let recorded = "";

  switch (task.type) {
    case "neutral-prep":
    case "standard-clean": {
      const product = input.cleaningProduct ?? NEUTRAL_PRODUCT;
      const lowFragrance = s.profiles.find((p) => p.bookingRef === protocol.bookingRef)?.preferences.includes("low-fragrance");
      if (isScented(product) && (task.type === "neutral-prep" || lowFragrance)) fail("Choose an unscented product for this guest.");
      patch = {
        cleaningProduct: product, lastCleanedAt: at, housekeepingStatus: "Clean", fragranceApplied: isScented(product),
        ...(isScented(product) ? { lastFragranceAt: at } : {}),
      };
      recorded = `Product used: ${product}`;
      break;
    }
    case "ventilation": {
      const mins = input.ventilationMinutes ?? 0;
      if (!Number.isInteger(mins) || mins < task.requiredMinutes!) fail(`Record at least ${task.requiredMinutes} minutes of ventilation.`);
      if (mins > 1440) fail("Ventilation time cannot be longer than 24 hours.");
      patch = { ventilationMinutes: mins, ventilatedAt: at };
      recorded = `Ventilated for ${mins} minutes`;
      break;
    }
    case "odour-check":
      if (!input.odourClear) fail("If an odour is still noticeable, air the room again before completing this check.");
      patch = { odourCheckedAt: at };
      recorded = "No noticeable odour";
      break;
    case "bedding":
      patch = { beddingType: "Feather-free" };
      recorded = "Feather-free bedding installed";
      break;
    case "amenities":
      patch = { amenityType: "Sensitive-skin" };
      recorded = "Sensitive-skin amenities placed";
      break;
  }
  const done = { ...task, completedAt: at, completedBy: actor.name, recorded };
  s = { ...s, protocols: replace(s.protocols, protocol, { ...protocol, tasks: replace(protocol.tasks, task, done) }) };
  s = editRoom(s, room.number, { ...patch, signOff: null }, [{ at, by: actor.name, activity: `${task.title}. ${recorded}.` }]);
  return logGates(s, (b) => b.roomNumber === room.number, now);
}

export function submitProtocol(s: AppState, actor: Actor, input: { protocolId: string }, now: Date): AppState {
  requireRole(actor, "Housekeeping Staff");
  const protocol = findProtocol(s, input.protocolId);
  if (protocol.cancelledAt) fail("This protocol was cancelled because the guest moved room.");
  if (protocol.tasks.some((t) => !t.completedAt)) fail("Complete every task before submitting for verification.");
  if (protocol.submittedAt) return s;
  s = { ...s, protocols: replace(s.protocols, protocol, { ...protocol, submittedAt: now.toISOString(), submittedBy: actor.name }) };
  s = editRoom(s, protocol.roomNumber, {}, [{ at: now.toISOString(), by: actor.name, activity: `Submitted for supervisor verification (${protocol.id})` }]);
  return logGates(s, (b) => b.ref === protocol.bookingRef, now);
}

export type RoomPatch = Partial<Pick<Room, "housekeepingStatus" | "cleaningProduct" | "lastCleanedAt" | "fragranceApplied" | "lastFragranceAt" | "ventilationMinutes" | "ventilatedAt" | "beddingType" | "amenityType">>;

const FIELD_LABEL: Record<keyof RoomPatch, string> = {
  housekeepingStatus: "Housekeeping status", cleaningProduct: "Cleaning product", lastCleanedAt: "Last cleaned", fragranceApplied: "Fragrance applied",
  lastFragranceAt: "Last fragrance", ventilationMinutes: "Ventilation", ventilatedAt: "Ventilated at", beddingType: "Bedding", amenityType: "Amenities",
};
const describeValue = (key: keyof RoomPatch, value: unknown) =>
  value === null ? "none"
  : typeof value === "boolean" ? (value ? "yes" : "no")
  : key === "ventilationMinutes" ? `${value} minutes`
  : key.endsWith("At") ? new Date(value as string).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
  : String(value);

export function updateRoom(s: AppState, actor: Actor, input: { roomNumber: string; patch: RoomPatch }, now: Date): AppState {
  requireRole(actor, "Housekeeping Staff");
  const room = findRoom(s, input.roomNumber);
  const next = { ...room, ...input.patch };
  const keys = Object.keys(FIELD_LABEL) as (keyof RoomPatch)[];
  if (keys.every((k) => next[k] === room[k])) return s;

  if (!Number.isInteger(next.ventilationMinutes) || next.ventilationMinutes < 0 || next.ventilationMinutes > 1440) fail("Ventilation must be a whole number of minutes between 0 and 1440.");
  if (next.ventilationMinutes === 0) next.ventilatedAt = null;
  else if (!next.ventilatedAt) fail("Add the date and time the room was ventilated.");
  // Cleaning with a scented product is itself a fragrance exposure.
  if (isScented(next.cleaningProduct) && (next.cleaningProduct !== room.cleaningProduct || next.lastCleanedAt !== room.lastCleanedAt)) {
    next.fragranceApplied = true;
    if (!next.lastFragranceAt || next.lastFragranceAt < next.lastCleanedAt) next.lastFragranceAt = next.lastCleanedAt;
  }
  if (next.fragranceApplied && !next.lastFragranceAt) fail("Add the date and time the fragrance was applied.");
  for (const k of ["lastCleanedAt", "lastFragranceAt", "ventilatedAt"] as const) {
    const value = next[k];
    if (value === null) continue;
    if (Number.isNaN(Date.parse(value))) fail(`${FIELD_LABEL[k]}: enter a valid date and time.`);
    if (Date.parse(value) > now.getTime()) fail(`${FIELD_LABEL[k]} cannot be in the future.`);
  }
  const changes = keys.filter((k) => next[k] !== room[k]).map((k) => `${FIELD_LABEL[k]}: ${describeValue(k, next[k])}`);
  const { history: _history, ...values } = next;
  s = editRoom(s, room.number, { ...values, signOff: null }, [{ at: now.toISOString(), by: actor.name, activity: `Record updated. ${changes.join("; ")}` }]);
  return logGates(s, (b) => b.roomNumber === room.number, now);
}

export function reviewComplaint(s: AppState, actor: Actor, input: { roomNumber: string; complaintId: string; note: string }, now: Date): AppState {
  requireRole(actor, "Supervisor / Hotel Manager");
  const room = findRoom(s, input.roomNumber);
  const item = found(room.complaints.find((c) => c.id === input.complaintId), "Complaint");
  const note = input.note.trim() || fail("Add a short note on what was checked or done.");
  const at = now.toISOString();
  const complaints = replace(room.complaints, item, { ...item, resolvedAt: at, resolvedBy: actor.name, resolutionNote: note });
  s = editRoom(s, room.number, { complaints }, [{ at, by: actor.name, activity: `${COMPLAINT_CATEGORIES[item.category].label} complaint reviewed: ${note}` }]);
  return logGates(s, (b) => b.roomNumber === room.number, now);
}

export function approveRelease(s: AppState, actor: Actor, input: { ref: string; confirmed: boolean }, now: Date): AppState {
  requireRole(actor, "Supervisor / Hotel Manager");
  const booking = findBooking(s, input.ref);
  const gate = evaluateRelease(s, booking, now);
  if (!gate.canApprove) fail(`This room cannot be released yet. ${gate.reasons[0]}`);
  if (!input.confirmed) fail("Confirm that you have reviewed the preparation record.");
  const at = now.toISOString();
  const reasons = [...gate.conditions.filter((c) => c.met).map((c) => c.detail), `Confirmed by ${actor.name}.`];
  s = addRecord(s, booking, { status: "Approved", reasons, decidedBy: actor.name }, now);
  if (gate.protocol) s = { ...s, protocols: replace(s.protocols, gate.protocol, { ...gate.protocol, verifiedAt: at, verifiedBy: actor.name }) };
  return editRoom(s, booking.roomNumber!, { signOff: { by: actor.name, at } }, [{ at, by: actor.name, activity: `Release approved for ${booking.guestName} (${booking.ref})` }]);
}

export function blockRelease(s: AppState, actor: Actor, input: { ref: string; note: string }, now: Date): AppState {
  requireRole(actor, "Supervisor / Hotel Manager");
  const booking = findBooking(s, input.ref);
  requireUpcoming(booking);
  if (!booking.roomNumber) fail("No room is allocated to this booking.");
  const note = input.note.trim() || fail("Add the reason for blocking release.");
  s = addRecord(s, booking, { status: "Blocked", reasons: [`Withheld by ${actor.name}: ${note}`], decidedBy: actor.name, manual: true }, now);
  return editRoom(s, booking.roomNumber!, { signOff: null }, [{ at: now.toISOString(), by: actor.name, activity: `Release withheld for ${booking.ref}: ${note}` }]);
}

export function generatePassport(s: AppState, actor: Actor, input: { ref: string }, now: Date): AppState {
  requireRole(actor, "Supervisor / Hotel Manager");
  const booking = findBooking(s, input.ref);
  requireUpcoming(booking);
  const { approval, status, protocol } = evaluateRelease(s, booking, now);
  if (status !== "Approved" || !approval) return fail("A passport is only available once the room is approved for this guest.");
  if (s.passports.some((p) => p.releaseId === approval.id)) return s;
  // If a task was repeated, only its latest completion describes the room now.
  const completed = (protocol?.tasks ?? []).filter((t) => t.completedAt);
  const latest = completed.filter((t) => !completed.some((o) => o.type === t.type && o !== t && (o.completedAt! > t.completedAt! || (o.completedAt === t.completedAt && completed.indexOf(o) > completed.indexOf(t)))));
  return {
    ...s,
    passports: [...s.passports, {
      id: `SWP-${7001 + s.passports.length}`, bookingRef: booking.ref, roomNumber: approval.roomNumber, hotelName: HOTEL_NAME, guestName: booking.guestName,
      releaseId: approval.id, protocolId: protocol?.id ?? null, generatedAt: now.toISOString(),
      preparedAt: latest.map((t) => t.completedAt!).sort().at(-1) ?? approval.decidedAt,
      activities: latest.map((t) => ({ type: t.type, title: t.title, completedAt: t.completedAt!, recorded: t.recorded })),
      confirmations: buildConfirmations(approval.preferences, latest),
      supervisorName: approval.decidedBy, releasedAt: approval.decidedAt,
    }],
  };
}

export interface FeedbackInput {
  ref: string; rating: number; preferencesMet: boolean; unmetPreferences: PreferenceKey[];
  fragranceComplaint: boolean; roomChangeRequested: boolean; repeatBooking: boolean; comments: string;
}

export function submitFeedback(s: AppState, input: FeedbackInput, now: Date): AppState {
  const booking = findBooking(s, input.ref);
  if (s.outcomes.some((o) => o.bookingRef === booking.ref)) fail("Feedback has already been received for this stay.");
  requireUpcoming(booking);
  const { approval, profile, protocol, status } = evaluateRelease(s, booking, now);
  if (status !== "Approved" || !approval || !profile) return fail("Feedback opens after your room has been released and your stay is complete.");
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) fail("Choose a satisfaction rating from 1 to 5.");
  const unmet = input.preferencesMet ? [] : input.unmetPreferences.filter((p) => profile.preferences.includes(p));
  if (!input.preferencesMet && profile.preferences.length && !unmet.length) fail("Tell us which preferences were not met.");

  const at = now.toISOString();
  const roomNumber = booking.roomNumber!;
  const outcomeId = `OUT-${9001 + s.outcomes.length}`;
  const comments = input.comments.trim();
  const categories = new Set([...(input.fragranceComplaint ? ["fragrance" as const] : []), ...unmet.map((p) => PREFERENCE_COMPLAINT[p])]);
  const complaints: Complaint[] = [...categories].map((category) => {
    const missed = unmet.filter((p) => PREFERENCE_COMPLAINT[p] === category).map((p) => PREFERENCES[p].label);
    const summary = missed.length ? `Guest reported a preference was not met: ${missed.join(", ")}.` : "Guest reported a fragrance or odour during their stay.";
    return {
      id: `${outcomeId}-${category}`, category, description: comments ? `${summary} "${comments}"` : summary, reportedAt: at,
      bookingRef: booking.ref, outcomeId, resolvedAt: null, resolvedBy: null, resolutionNote: null,
    };
  });
  s = {
    ...s,
    outcomes: [...s.outcomes, {
      id: outcomeId, bookingRef: booking.ref, roomNumber, profileId: profile.id, protocolId: protocol?.id ?? null, releaseId: approval.id,
      rating: input.rating, preferencesMet: input.preferencesMet, unmetPreferences: unmet, fragranceComplaint: input.fragranceComplaint,
      roomChangeRequested: input.roomChangeRequested, repeatBooking: input.repeatBooking, comments, submittedAt: at,
    }],
    bookings: replace(s.bookings, booking, { ...booking, status: "Completed" }),
  };
  s = editRoom(s, roomNumber, { housekeepingStatus: "Needs Cleaning", signOff: null, complaints: [...findRoom(s, roomNumber).complaints, ...complaints] }, [
    { at, by: "Guest feedback", activity: `Stay ${booking.ref} completed. Room needs cleaning.` },
    ...complaints.map((c) => ({ at, by: "Guest feedback", activity: `${COMPLAINT_CATEGORIES[c.category].label} complaint recorded from ${booking.ref}` })),
  ]);
  return logGates(s, (b) => b.roomNumber === roomNumber, now);
}
