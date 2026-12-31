import * as act from "./actions";
import { CLEANING_PRODUCTS, NEUTRAL_PRODUCT } from "./config";
import type { Actor, AppState, Booking, PreferenceKey, Room } from "./types";

const desk: Actor = { name: "Imogen Clarke", role: "Front Desk Staff" };
const keeper: Actor = { name: "Mateusz Nowak", role: "Housekeeping Staff" };
const boss: Actor = { name: "Helen Ashworth", role: "Supervisor / Hotel Manager" };
const SCENTED = CLEANING_PRODUCTS.find((p) => p.scented)!.name;

const ROOMS: [number: string, type: string, extra?: Partial<Room>][] = [
  ["101", "Classic Double"],
  ["102", "Classic Double", { beddingType: "Feather" }],
  ["103", "Classic Twin", { beddingType: "Feather" }],
  ["104", "Accessible Double"],
  ["201", "Superior King", { beddingType: "Feather" }],
  ["202", "Superior King", { beddingType: "Feather" }],
  ["203", "Superior King"],
  ["204", "Superior King", { beddingType: "Feather" }],
  ["205", "Superior Twin", { beddingType: "Feather" }],
  ["301", "Deluxe King", { quietRoom: true, beddingType: "Feather" }],
  ["302", "Deluxe King", { quietRoom: true, beddingType: "Feather" }],
  ["303", "Junior Suite", { quietRoom: true }],
  ["401", "Garden Suite", { quietRoom: true, amenityType: "Sensitive-skin" }],
  ["402", "Garden Suite", { quietRoom: true, beddingType: "Feather", housekeepingStatus: "Out of Service" }],
];

export const toDateOnly = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Builds the fictional demonstration data by running the real workflow at past
 * times, so every seeded record is linked the same way a live one would be.
 */
export function createSeed(now: Date): AppState {
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
  const DAY = 1440;
  const date = (offset: number) => { const d = new Date(now); d.setDate(d.getDate() + offset); return toDateOnly(d); };
  const booking = (ref: string, guestName: string, from: number, to: number): Booking =>
    ({ ref, guestName, checkIn: date(from), checkOut: date(to), roomNumber: null, status: "Upcoming" });

  let s: AppState = {
    rooms: ROOMS.map(([number, type, extra]) => ({
      number, type, housekeepingStatus: "Clean", cleaningProduct: NEUTRAL_PRODUCT, lastCleanedAt: ago(20 * DAY).toISOString(),
      fragranceApplied: false, lastFragranceAt: null, odourCheckedAt: null, ventilationMinutes: 0, ventilatedAt: null,
      beddingType: "Feather-free", amenityType: "Standard", quietRoom: false, signOff: null, complaints: [],
      history: [{ at: ago(20 * DAY).toISOString(), by: keeper.name, activity: "Room Health Twin record created" }], ...extra,
    })),
    bookings: [
      booking("BS-2391", "Rowan Ellis", -13, -11), booking("BS-2392", "Grace Whitlock", -11, -8), booking("BS-2393", "Hugo Marchetti", -9, -7),
      booking("BS-2394", "Yasmin Khalil", -7, -4), booking("BS-2395", "Oliver Pemberton", -5, -3),
      booking("BS-2401", "Amelia Hartley", 0, 2), booking("BS-2402", "Daniel Okafor", 0, 3), booking("BS-2403", "Sofia Lindqvist", 1, 4),
      booking("BS-2404", "Marcus Bell", 1, 3), booking("BS-2405", "Priya Raman", 1, 5), booking("BS-2406", "Thomas Avery", 2, 4),
      booking("BS-2407", "Eleanor Voss", 2, 5), booking("BS-2408", "Noah Fitzgerald", 4, 6),
    ],
    profiles: [], protocols: [], releases: [], passports: [], outcomes: [],
  };

  const profile = (ref: string, preferences: PreferenceKey[], at: number) => { s = act.submitPreferences(s, { ref, preferences }, ago(at)); };
  const assign = (ref: string, roomNumber: string, at: number) => { s = act.assignRoom(s, desk, { ref, roomNumber }, ago(at)); };
  const request = (ref: string, at: number) => { s = act.generateProtocol(s, desk, { ref }, ago(at)); };
  const update = (roomNumber: string, patch: act.RoomPatch, at: number) => { s = act.updateRoom(s, keeper, { roomNumber, patch }, ago(at)); };
  /** Completes the first `count` tasks (all by default), ten minutes apart, and submits when all are done. */
  const prepare = (ref: string, startedAt: number, count = Infinity) => {
    const protocol = s.protocols.find((p) => p.bookingRef === ref)!;
    protocol.tasks.slice(0, count).forEach((t, i) => {
      s = act.completeTask(s, keeper, { protocolId: protocol.id, taskId: t.id, cleaningProduct: NEUTRAL_PRODUCT, ventilationMinutes: t.requiredMinutes, odourClear: true }, ago(startedAt - i * 10));
    });
    if (count >= protocol.tasks.length) s = act.submitProtocol(s, keeper, { protocolId: protocol.id }, ago(startedAt - protocol.tasks.length * 10));
  };
  const release = (ref: string, at: number) => {
    s = act.approveRelease(s, boss, { ref, confirmed: true }, ago(at));
    s = act.generatePassport(s, boss, { ref }, ago(at - 2));
  };
  const feedback = (ref: string, at: number, input: Partial<act.FeedbackInput>) => {
    s = act.submitFeedback(s, { ref, rating: 5, preferencesMet: true, unmetPreferences: [], fragranceComplaint: false, roomChangeRequested: false, repeatBooking: true, comments: "", ...input }, ago(at));
  };
  const turnover = (roomNumber: string, at: number, patch: act.RoomPatch = {}) =>
    update(roomNumber, { housekeepingStatus: "Clean", cleaningProduct: NEUTRAL_PRODUCT, lastCleanedAt: ago(at).toISOString(), ...patch }, at - 5);

  // Five completed stays.
  profile("BS-2391", ["feather-free"], 15 * DAY); assign("BS-2391", "205", 14 * DAY); request("BS-2391", 14 * DAY - 10); prepare("BS-2391", 13 * DAY + 300); release("BS-2391", 13 * DAY + 200);
  feedback("BS-2391", 11 * DAY - 60, { comments: "Bedding was exactly as I asked. Very comfortable stay." });
  turnover("205", 11 * DAY - 180);

  profile("BS-2392", ["sensitive-skin", "ventilation"], 13 * DAY); assign("BS-2392", "303", 12 * DAY); request("BS-2392", 12 * DAY - 10); prepare("BS-2392", 11 * DAY + 300); release("BS-2392", 11 * DAY + 200);
  feedback("BS-2392", 8 * DAY - 60, { rating: 4, comments: "Fresh room on arrival. Would have liked an extra set of toiletries." });
  turnover("303", 8 * DAY - 180, { amenityType: "Standard" });

  profile("BS-2393", ["quiet", "feather-free"], 11 * DAY); assign("BS-2393", "301", 10 * DAY); request("BS-2393", 10 * DAY - 10); prepare("BS-2393", 9 * DAY + 300); release("BS-2393", 9 * DAY + 200);
  feedback("BS-2393", 7 * DAY - 60, { comments: "Slept very well, no noise at all." });
  turnover("301", 7 * DAY - 180);

  update("203", { cleaningProduct: SCENTED, lastCleanedAt: ago(7 * DAY + 310).toISOString() }, 7 * DAY + 305);
  profile("BS-2394", ["low-fragrance"], 9 * DAY); assign("BS-2394", "203", 7 * DAY + 300); request("BS-2394", 7 * DAY + 295); prepare("BS-2394", 7 * DAY + 280); release("BS-2394", 7 * DAY + 200);
  feedback("BS-2394", 4 * DAY - 60, { rating: 2, preferencesMet: false, unmetPreferences: ["low-fragrance"], fragranceComplaint: true, roomChangeRequested: true, repeatBooking: false, comments: "A perfumed smell came back near the wardrobe on the second night." });
  turnover("203", 4 * DAY - 180);

  profile("BS-2395", ["feather-free"], 7 * DAY); assign("BS-2395", "104", 6 * DAY); release("BS-2395", 5 * DAY + 200);
  feedback("BS-2395", 3 * DAY - 60, { rating: 4, comments: "Good stay. Corridor lift was a little noisy." });
  turnover("104", 3 * DAY - 180);

  // Upcoming stays, one for each situation the demonstration needs.
  profile("BS-2402", ["low-fragrance", "ventilation"], 3 * DAY); update("301", { cleaningProduct: SCENTED, lastCleanedAt: ago(420).toISOString() }, 410);
  assign("BS-2402", "301", 400); request("BS-2402", 395); prepare("BS-2402", 340); release("BS-2402", 250);

  profile("BS-2403", ["feather-free"], 2 * DAY); assign("BS-2403", "202", 300); request("BS-2403", 295);

  profile("BS-2404", ["ventilation", "sensitive-skin"], 2 * DAY); assign("BS-2404", "303", 280); request("BS-2404", 275); prepare("BS-2404", 120, 1);

  update("302", { cleaningProduct: SCENTED, lastCleanedAt: ago(270).toISOString() }, 265);
  profile("BS-2405", ["low-fragrance", "feather-free"], 4 * DAY); assign("BS-2405", "302", 240); request("BS-2405", 235); prepare("BS-2405", 180);

  // Asked for a quiet room only after Room 102 had been allocated.
  profile("BS-2406", ["sensitive-skin"], 5 * DAY); assign("BS-2406", "102", 2 * DAY); profile("BS-2406", ["quiet", "sensitive-skin"], 200);

  profile("BS-2407", ["low-fragrance"], 3 * DAY); assign("BS-2407", "203", 190);

  profile("BS-2408", ["low-fragrance", "feather-free"], DAY);

  // BS-2401 has no profile yet and Room 204 is ready for the walkthrough.
  update("204", { cleaningProduct: SCENTED, lastCleanedAt: ago(90).toISOString() }, 85);
  update("103", { housekeepingStatus: "Needs Cleaning" }, 60);
  return s;
}
