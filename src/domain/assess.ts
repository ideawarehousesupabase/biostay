import { COMPLAINT_CATEGORIES, PREFERENCES, PROTOCOL_RULES } from "./config";
import type { AppState, Booking, Complaint, PreferenceKey, Room } from "./types";

export type SuitabilityStatus = "Suitable" | "Preparation Required" | "Blocked" | "Reassignment Recommended";
/** How an unmet check can be put right. */
export type Resolution = "prepare" | "review" | "reassign";

export interface Check {
  key: string;
  preference: PreferenceKey | null;
  label: string;
  met: boolean;
  detail: string;
  resolution: Resolution;
}
export interface Assessment { status: SuitabilityStatus; checks: Check[]; reasons: string[] }

export const minutesSince = (iso: string, now: Date) => Math.floor((now.getTime() - Date.parse(iso)) / 60_000);

/** Scented product used inside the window, with no odour check recorded since. */
export function hasRecentFragrance(room: Room, now: Date): boolean {
  if (!room.lastFragranceAt) return false;
  if (room.odourCheckedAt && room.odourCheckedAt >= room.lastFragranceAt) return false;
  return minutesSince(room.lastFragranceAt, now) <= PROTOCOL_RULES.fragranceWindowMinutes;
}

/** Airing only counts if it happened after the most recent clean. */
export const isWellVentilated = (room: Room) =>
  !!room.ventilatedAt && room.ventilatedAt >= room.lastCleanedAt && room.ventilationMinutes >= PROTOCOL_RULES.additionalVentilationMinutes;

export const relevantComplaints = (room: Room, preferences: PreferenceKey[]): Complaint[] =>
  room.complaints.filter((c) => COMPLAINT_CATEGORIES[c.category].relevantTo.some((p) => preferences.includes(p)));

function checkPreference(key: PreferenceKey, room: Room, now: Date): Check {
  const result = (met: boolean, yes: string, no: string, resolution: Resolution = "prepare"): Check =>
    ({ key, preference: key, label: PREFERENCES[key].label, met, detail: met ? yes : no, resolution });
  switch (key) {
    case "low-fragrance":
      return result(!hasRecentFragrance(room, now),
        "No recent fragrance exposure is outstanding.",
        `Recent fragrance exposure does not meet the guest's preference: a scented product was used ${room.lastFragranceAt ? minutesSince(room.lastFragranceAt, now) : 0} minutes ago, inside the ${PROTOCOL_RULES.fragranceWindowMinutes / 60}-hour window.`);
    case "feather-free":
      return result(room.beddingType === "Feather-free",
        "Feather-free bedding is in place.",
        "Current bedding does not meet the requested bedding preference: feather bedding is installed.");
    case "ventilation":
      return result(isWellVentilated(room),
        `The room was aired for ${room.ventilationMinutes} minutes after its last clean.`,
        `The room has not been aired for ${PROTOCOL_RULES.additionalVentilationMinutes} minutes since its last clean.`);
    case "sensitive-skin":
      return result(room.amenityType === "Sensitive-skin",
        "Sensitive-skin amenities are in place.",
        "Standard amenities are in the room; the guest asked for sensitive-skin amenities.");
    case "quiet":
      return result(room.quietRoom,
        "This is a designated quiet room.",
        "This room is not a designated quiet room, and preparation cannot change that.", "reassign");
  }
}

/** Compares one guest's preferences with one room's current record. */
export function assessRoom(preferences: PreferenceKey[], room: Room, now: Date): Assessment {
  const outOfService = room.housekeepingStatus === "Out of Service";
  const checks: Check[] = [
    {
      key: "housekeeping", preference: null, label: "Housekeeping status", met: room.housekeepingStatus === "Clean",
      detail: outOfService ? "The room is out of service."
        : room.housekeepingStatus === "Clean" ? "Housekeeping has marked the room Clean."
        : `Housekeeping status is "${room.housekeepingStatus}"; the room needs its standard clean.`,
      resolution: outOfService ? "reassign" : "prepare",
    },
    ...preferences.map((p) => checkPreference(p, room, now)),
  ];
  const open = relevantComplaints(room, preferences).filter((c) => !c.resolvedAt);
  if (open.length) {
    checks.push({
      key: "complaints", preference: null, label: "Previous relevant complaints", met: false, resolution: "review",
      detail: `${open.length === 1 ? "An unresolved complaint is" : `${open.length} unresolved complaints are`} relevant to this guest (${open.map((c) => COMPLAINT_CATEGORIES[c.category].label.toLowerCase()).join(", ")}). A supervisor needs to review it.`,
    });
  }
  const unmet = checks.filter((c) => !c.met);
  const has = (r: Resolution) => unmet.some((c) => c.resolution === r);
  const status: SuitabilityStatus = outOfService ? "Blocked"
    : has("reassign") ? "Reassignment Recommended"
    : has("review") ? "Blocked"
    : has("prepare") ? "Preparation Required" : "Suitable";
  return { status, checks, reasons: unmet.map((c) => c.detail) };
}

/** Why a room cannot be offered for this stay, or null if it is free. */
export function unavailableReason(state: AppState, room: Room, booking: Booking): string | null {
  if (room.housekeepingStatus === "Out of Service") return "Out of service";
  const clash = state.bookings.find((b) => b.ref !== booking.ref && b.status === "Upcoming" && b.roomNumber === room.number
    && b.checkIn < booking.checkOut && booking.checkIn < b.checkOut);
  return clash ? `Allocated to ${clash.guestName} (${clash.ref})` : null;
}

export interface RoomOption { room: Room; assessment: Assessment }
const RANK: Record<SuitabilityStatus, number> = { Suitable: 0, "Preparation Required": 1, Blocked: 2, "Reassignment Recommended": 3 };

/** Every room free for the stay, best match first. */
export function rankRooms(state: AppState, booking: Booking, now: Date): RoomOption[] {
  const preferences = state.profiles.find((p) => p.bookingRef === booking.ref)?.preferences ?? [];
  return state.rooms
    .filter((room) => !unavailableReason(state, room, booking))
    .map((room) => ({ room, assessment: assessRoom(preferences, room, now) }))
    .sort((a, b) => RANK[a.assessment.status] - RANK[b.assessment.status]
      || a.assessment.reasons.length - b.assessment.reasons.length
      || a.room.number.localeCompare(b.room.number));
}

/** Alternatives worth offering: free, and suitable now or after preparation. */
export const recommendRooms = (state: AppState, booking: Booking, now: Date): RoomOption[] =>
  rankRooms(state, booking, now).filter((o) => o.room.number !== booking.roomNumber && RANK[o.assessment.status] <= 1);
