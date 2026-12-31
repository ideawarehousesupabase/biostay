import { NEUTRAL_PRODUCT } from "@/domain/config";
import type { Actor, AppState, PreferenceKey, Room } from "@/domain/types";

export const NOW = new Date("2026-03-10T14:00:00");
export const minutes = (n: number, from = NOW) => new Date(from.getTime() + n * 60_000);
export const iso = (n: number) => minutes(n).toISOString();

export const desk: Actor = { name: "Fran Desk", role: "Front Desk Staff" };
export const keeper: Actor = { name: "Hal Keeper", role: "Housekeeping Staff" };
export const boss: Actor = { name: "Sam Super", role: "Supervisor / Hotel Manager" };
export const guest: Actor = { name: "Guest", role: "Guest" };

export function room(number: string, over: Partial<Room> = {}): Room {
  return {
    number, type: "Superior King", housekeepingStatus: "Clean", cleaningProduct: NEUTRAL_PRODUCT,
    lastCleanedAt: iso(-300), fragranceApplied: false, lastFragranceAt: null, odourCheckedAt: null,
    ventilationMinutes: 0, ventilatedAt: null, beddingType: "Feather-free", amenityType: "Standard",
    quietRoom: false, signOff: null, complaints: [], history: [], ...over,
  };
}

/** One guest (B1) with the given preferences, and the given rooms. Nothing assigned. */
export function world(preferences: PreferenceKey[], rooms: Room[]): AppState {
  const stay = { guestName: "Ada Guest", checkIn: "2026-03-10", checkOut: "2026-03-12" };
  return {
    rooms,
    bookings: [
      { ref: "B1", ...stay, roomNumber: null, status: "Upcoming" },
      { ref: "B2", guestName: "Ben Next", checkIn: "2026-03-20", checkOut: "2026-03-22", roomNumber: null, status: "Upcoming" },
    ],
    profiles: [
      { id: "P1", bookingRef: "B1", ...stay, preferences, submittedAt: iso(-1000) },
      { id: "P2", bookingRef: "B2", guestName: "Ben Next", checkIn: "2026-03-20", checkOut: "2026-03-22", preferences, submittedAt: iso(-1000) },
    ],
    protocols: [], releases: [], passports: [], outcomes: [],
  };
}

export const complaint = (over = {}) => ({
  id: "C1", category: "fragrance" as const, description: "Strong scent", reportedAt: iso(-5000), bookingRef: "B0",
  outcomeId: null, resolvedAt: null, resolvedBy: null, resolutionNote: null, ...over,
});
