import { describe, expect, it } from "vitest";
import * as act from "@/domain/actions";
import { CLEANING_PRODUCTS, NEUTRAL_PRODUCT } from "@/domain/config";
import { computeInsights, computeDashboard } from "@/domain/insights";
import { getPassport } from "@/domain/passport";
import { protocolProgress, protocolStatus } from "@/domain/protocol";
import { evaluateRelease } from "@/domain/release";
import { createSeed } from "@/domain/seed";
import type { AppState } from "@/domain/types";
import { boss, complaint, desk, guest, iso, keeper, minutes, NOW, room, world } from "./fixtures";

const SCENTED = CLEANING_PRODUCTS.find((p) => p.scented)!.name;
const gate = (s: AppState, ref = "B1", now = NOW) => evaluateRelease(s, s.bookings.find((b) => b.ref === ref)!, now);
const feedback = {
  rating: 4, preferencesMet: true, unmetPreferences: [], fragranceComplaint: false,
  roomChangeRequested: false, repeatBooking: true, comments: "",
};
const room204 = () => room("204", { cleaningProduct: SCENTED, fragranceApplied: true, lastFragranceAt: iso(-90), beddingType: "Feather" });

function completeAll(s: AppState, protocolId: string, now = NOW) {
  for (const t of s.protocols.find((p) => p.id === protocolId)!.tasks.filter((t) => !t.completedAt)) {
    s = act.completeTask(s, keeper, { protocolId, taskId: t.id, cleaningProduct: NEUTRAL_PRODUCT, ventilationMinutes: t.requiredMinutes, odourClear: true }, now);
  }
  return s;
}
function prepared() {
  let s = world(["low-fragrance", "feather-free"], [room204(), room("205")]);
  s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "204" }, NOW);
  s = act.generateProtocol(s, desk, { ref: "B1" }, NOW);
  s = completeAll(s, s.protocols[0].id);
  return act.submitProtocol(s, keeper, { protocolId: s.protocols[0].id }, NOW);
}
const approved = () => act.approveRelease(prepared(), boss, { ref: "B1", confirmed: true }, NOW);

describe("Room 204 end to end", () => {
  it("runs from guest preferences to outcomes that influence the next assessment", () => {
    let s = world([], [room204(), room("205")]);
    s = act.submitPreferences(s, { ref: "B1", preferences: ["low-fragrance", "feather-free"] }, NOW);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "204" }, NOW);
    expect(gate(s)).toMatchObject({ status: "Blocked", canApprove: false, assessment: { status: "Preparation Required" } });

    s = act.generateProtocol(s, desk, { ref: "B1" }, NOW);
    const p = s.protocols[0];
    expect(p.tasks.map((t) => t.type)).toEqual(["neutral-prep", "bedding", "ventilation", "odour-check"]);
    expect(protocolStatus(p)).toBe("Pending");
    expect(() => act.approveRelease(s, boss, { ref: "B1", confirmed: true }, NOW)).toThrow();

    s = completeAll(s, p.id);
    expect(protocolProgress(s.protocols[0])).toMatchObject({ done: 4, total: 4, percent: 100 });
    expect(s.rooms[0]).toMatchObject({ beddingType: "Feather-free", cleaningProduct: NEUTRAL_PRODUCT, fragranceApplied: false, ventilationMinutes: 30 });
    expect(gate(s).canApprove).toBe(false); // not yet submitted

    s = act.submitProtocol(s, keeper, { protocolId: p.id }, NOW);
    expect(protocolStatus(s.protocols[0])).toBe("Awaiting Verification");
    expect(gate(s)).toMatchObject({ status: "Blocked", canApprove: true });
    expect(() => act.generatePassport(s, boss, { ref: "B1" }, NOW)).toThrow();

    s = act.approveRelease(s, boss, { ref: "B1", confirmed: true }, NOW);
    expect(gate(s).status).toBe("Approved");
    expect(s.releases.at(-1)).toMatchObject({ status: "Approved", decidedBy: "Sam Super", decidedAt: NOW.toISOString() });
    expect(protocolStatus(s.protocols[0])).toBe("Verified");
    expect(s.rooms[0].signOff?.by).toBe("Sam Super");

    s = act.generatePassport(s, boss, { ref: "B1" }, NOW);
    expect(getPassport(s, "B1")!.activities.map((a) => a.type)).toEqual(["neutral-prep", "bedding", "ventilation", "odour-check"]);
    expect(getPassport(s, "B1")!.confirmations.map((c) => c.text)).toEqual(["Fragrance-conscious preparation", "Feather-free bedding", "Room ventilation"]);

    s = act.submitFeedback(s, { ref: "B1", ...feedback, rating: 2, preferencesMet: false, unmetPreferences: ["low-fragrance"], fragranceComplaint: true }, NOW);
    expect(s.outcomes[0]).toMatchObject({ bookingRef: "B1", roomNumber: "204", profileId: "P1", protocolId: p.id, releaseId: s.passports[0].releaseId });
    expect(s.rooms[0].complaints).toHaveLength(1); // one odour complaint, not two
    expect(getPassport(s, "B1")).not.toBeNull(); // the past stay keeps its passport

    s = act.submitPreferences(s, { ref: "B2", preferences: ["low-fragrance"] }, NOW);
    s = act.assignRoom(s, desk, { ref: "B2", roomNumber: "204" }, NOW);
    expect(gate(s, "B2").assessment!.status).toBe("Blocked");
    expect(gate(s, "B2").reasons.join(" ")).toMatch(/complaint/i);
  });
});

describe("release gate", () => {
  it("lets a room that already suits the guest be approved without a protocol", () => {
    let s = world(["feather-free"], [room("1")]);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "1" }, NOW);
    expect(gate(s)).toMatchObject({ canApprove: true, stage: "verification" });
    s = act.approveRelease(s, boss, { ref: "B1", confirmed: true }, NOW);
    s = act.generatePassport(s, boss, { ref: "B1" }, NOW);
    const p = getPassport(s, "B1")!;
    expect(p.activities).toEqual([]); // nothing was done, so nothing is claimed
    expect(p.confirmations).toMatchObject([{ preference: "feather-free", basis: "Already in place" }]);
  });

  it("requires the supervisor's explicit confirmation", () => {
    expect(() => act.approveRelease(prepared(), boss, { ref: "B1", confirmed: false }, NOW)).toThrow(/confirm/i);
  });

  it("escalates for a relevant complaint until a supervisor reviews it", () => {
    let s = world(["low-fragrance"], [room("1", { complaints: [complaint()] })]);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "1" }, NOW);
    expect(gate(s)).toMatchObject({ status: "Escalated", canApprove: false });
    expect(() => act.reviewComplaint(s, boss, { roomNumber: "1", complaintId: "C1", note: " " }, NOW)).toThrow(/note/i);
    s = act.reviewComplaint(s, boss, { roomNumber: "1", complaintId: "C1", note: "Vent serviced" }, NOW);
    expect(gate(s).canApprove).toBe(true);
  });

  it("stays Blocked, not Escalated, while mandatory tasks are open", () => {
    let s = world(["low-fragrance", "feather-free"], [room("1", { beddingType: "Feather", complaints: [complaint()] })]);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "1" }, NOW);
    expect(gate(s).status).toBe("Blocked");
  });

  it("withdraws approval and passport after a material change, and still needs the supervisor once it is put right", () => {
    let s = act.generatePassport(approved(), boss, { ref: "B1" }, NOW);
    s = act.updateRoom(s, keeper, { roomNumber: "204", patch: { beddingType: "Feather" } }, minutes(5));
    expect(gate(s)).toMatchObject({ status: "Blocked", canApprove: false });
    expect(gate(s).reasons.join(" ")).toMatch(/changed after approval/i);
    expect(getPassport(s, "B1")).toBeNull();
    s = act.updateRoom(s, keeper, { roomNumber: "204", patch: { beddingType: "Feather-free" } }, minutes(6));
    expect(gate(s)).toMatchObject({ status: "Blocked", canApprove: true });
    s = act.approveRelease(s, boss, { ref: "B1", confirmed: true }, minutes(7));
    expect(gate(s).status).toBe("Approved");
    expect(getPassport(s, "B1")).toBeNull(); // the old passport belonged to the old approval
  });

  it("keeps approval when a change does not affect this guest", () => {
    const s = act.updateRoom(approved(), keeper, { roomNumber: "204", patch: { amenityType: "Sensitive-skin" } }, minutes(5));
    expect(gate(s).status).toBe("Approved");
  });

  it("asks for reassessment when the guest changes preferences after approval", () => {
    const s = act.submitPreferences(approved(), { ref: "B1", preferences: ["feather-free"] }, minutes(5));
    expect(gate(s).status).toBe("Blocked");
  });

  it("lets a supervisor withhold release with a reason", () => {
    expect(() => act.blockRelease(prepared(), boss, { ref: "B1", note: "" }, NOW)).toThrow();
    const s = act.blockRelease(prepared(), boss, { ref: "B1", note: "Re-check wardrobe" }, NOW);
    expect(gate(s)).toMatchObject({ status: "Blocked", stage: "withheld" });
    expect(gate(s).reasons.join(" ")).toMatch(/Re-check wardrobe/);
  });

  it("records a reassignment and drops the unfinished protocol for the old room", () => {
    let s = world(["feather-free"], [room("1", { beddingType: "Feather" }), room("2")]);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "1" }, NOW);
    s = act.generateProtocol(s, desk, { ref: "B1" }, NOW);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "2" }, NOW);
    expect(s.releases.some((r) => r.roomNumber === "1" && r.status === "Reassigned")).toBe(true);
    expect(s.protocols[0].cancelledAt).not.toBeNull();
    expect(gate(s)).toMatchObject({ canApprove: true, protocol: null });
  });

  it("does not revive an old approval if the guest moves away and back", () => {
    let s = act.assignRoom(approved(), desk, { ref: "B1", roomNumber: "205" }, NOW);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "204" }, NOW);
    expect(gate(s).status).not.toBe("Approved");
  });

  it("refuses to allocate a room that cannot meet the guest's preference or is taken", () => {
    const s = world(["quiet"], [room("1"), room("2", { quietRoom: true })]);
    expect(() => act.assignRoom(s, desk, { ref: "B1", roomNumber: "1" }, NOW)).toThrow();
    s.bookings[1] = { ...s.bookings[1], checkIn: "2026-03-10", roomNumber: "2" };
    expect(() => act.assignRoom(s, desk, { ref: "B1", roomNumber: "2" }, NOW)).toThrow();
  });
});

describe("protocol workflow", () => {
  const started = () => {
    let s = world(["low-fragrance", "feather-free"], [room204()]);
    s = act.assignRoom(s, desk, { ref: "B1", roomNumber: "204" }, NOW);
    return act.generateProtocol(s, desk, { ref: "B1" }, NOW);
  };
  const task = (s: AppState, type: string) => s.protocols[0].tasks.find((t) => t.type === type)!.id;

  it("enforces the order cleaning, ventilation, odour check", () => {
    const s = started();
    expect(() => act.completeTask(s, keeper, { protocolId: s.protocols[0].id, taskId: task(s, "ventilation"), ventilationMinutes: 30 }, NOW)).toThrow(/first/i);
  });

  it("rejects too little ventilation, a scented product and a failed odour check", () => {
    let s = started();
    const id = s.protocols[0].id;
    expect(() => act.completeTask(s, keeper, { protocolId: id, taskId: task(s, "neutral-prep"), cleaningProduct: SCENTED }, NOW)).toThrow();
    s = act.completeTask(s, keeper, { protocolId: id, taskId: task(s, "neutral-prep"), cleaningProduct: NEUTRAL_PRODUCT }, NOW);
    expect(protocolStatus(s.protocols[0])).toBe("In Progress");
    expect(() => act.completeTask(s, keeper, { protocolId: id, taskId: task(s, "ventilation"), ventilationMinutes: 29 }, NOW)).toThrow();
    s = act.completeTask(s, keeper, { protocolId: id, taskId: task(s, "ventilation"), ventilationMinutes: 30 }, NOW);
    expect(() => act.completeTask(s, keeper, { protocolId: id, taskId: task(s, "odour-check"), odourClear: false }, NOW)).toThrow();
  });

  it("cannot be submitted with open tasks", () => {
    const s = started();
    expect(() => act.submitProtocol(s, keeper, { protocolId: s.protocols[0].id }, NOW)).toThrow();
  });

  it("adds only the missing work when requested again, and reopens the protocol", () => {
    let s = act.generateProtocol(started(), desk, { ref: "B1" }, NOW);
    expect(s.protocols).toHaveLength(1);
    expect(s.protocols[0].tasks).toHaveLength(4);
    s = act.updateRoom(approved(), keeper, { roomNumber: "204", patch: { beddingType: "Feather" } }, NOW);
    s = act.generateProtocol(s, desk, { ref: "B1" }, NOW);
    expect(s.protocols[0].tasks).toHaveLength(5);
    expect(protocolStatus(s.protocols[0])).toBe("In Progress");
  });

  it("drops open tasks for a preference the guest removes", () => {
    const s = act.submitPreferences(started(), { ref: "B1", preferences: ["feather-free"] }, NOW);
    expect(s.protocols[0].tasks.map((t) => t.type)).toEqual(["bedding"]);
  });
});

describe("room updates", () => {
  const s = () => world([], [room("1")]);
  it("treats a clean with a scented product as fragrance exposure", () => {
    const n = act.updateRoom(s(), keeper, { roomNumber: "1", patch: { cleaningProduct: SCENTED, lastCleanedAt: iso(-20) } }, NOW);
    expect(n.rooms[0]).toMatchObject({ fragranceApplied: true, lastFragranceAt: iso(-20) });
    expect(n.rooms[0].history.length).toBeGreaterThan(0);
  });
  it("rejects future times, missing fragrance time and bad durations", () => {
    const upd = (patch: act.RoomPatch) => () => act.updateRoom(s(), keeper, { roomNumber: "1", patch }, NOW);
    expect(upd({ lastCleanedAt: iso(10) })).toThrow(/future/i);
    expect(upd({ fragranceApplied: true })).toThrow(/fragrance/i);
    expect(upd({ ventilationMinutes: -1 })).toThrow();
    expect(upd({ ventilationMinutes: Number.NaN })).toThrow();
    expect(upd({ ventilationMinutes: 20 })).toThrow(/ventilat/i);
  });
  it("leaves state untouched when nothing changed", () => {
    const before = s();
    expect(act.updateRoom(before, keeper, { roomNumber: "1", patch: { beddingType: "Feather-free" } }, NOW)).toBe(before);
  });
});

describe("roles", () => {
  it("only lets each role take its own actions", () => {
    const s = prepared();
    expect(() => act.approveRelease(s, keeper, { ref: "B1", confirmed: true }, NOW)).toThrow(/role/i);
    expect(() => act.assignRoom(s, keeper, { ref: "B1", roomNumber: "205" }, NOW)).toThrow(/role/i);
    expect(() => act.updateRoom(s, desk, { roomNumber: "204", patch: { beddingType: "Feather" } }, NOW)).toThrow(/role/i);
    expect(() => act.generatePassport(approved(), guest, { ref: "B1" }, NOW)).toThrow(/role/i);
  });
});

describe("feedback", () => {
  it("needs a released stay, a valid rating, and is accepted once", () => {
    expect(() => act.submitFeedback(prepared(), { ref: "B1", ...feedback }, NOW)).toThrow();
    expect(() => act.submitFeedback(approved(), { ref: "B1", ...feedback, rating: 0 }, NOW)).toThrow(/rating/i);
    const s = act.submitFeedback(approved(), { ref: "B1", ...feedback }, NOW);
    expect(s.rooms[0].complaints).toHaveLength(0);
    expect(s.bookings[0].status).toBe("Completed");
    expect(() => act.submitFeedback(s, { ref: "B1", ...feedback }, NOW)).toThrow();
    expect(() => act.submitPreferences(s, { ref: "B1", preferences: [] }, NOW)).toThrow();
  });
  it("asks which preference was missed", () => {
    expect(() => act.submitFeedback(approved(), { ref: "B1", ...feedback, preferencesMet: false }, NOW)).toThrow(/which/i);
  });
});

describe("seed data", () => {
  const s = createSeed(NOW);
  it("has the requested volume and consistent references", () => {
    const upcoming = s.bookings.filter((b) => b.status === "Upcoming");
    expect(s.rooms.length).toBeGreaterThanOrEqual(10);
    expect(s.rooms.length).toBeLessThanOrEqual(15);
    expect(upcoming.length).toBeGreaterThanOrEqual(6);
    expect(upcoming.length).toBeLessThanOrEqual(8);
    const refs = new Set(s.bookings.map((b) => b.ref));
    const numbers = new Set(s.rooms.map((r) => r.number));
    for (const x of [...s.profiles, ...s.protocols, ...s.releases, ...s.passports, ...s.outcomes]) expect(refs.has(x.bookingRef)).toBe(true);
    for (const x of [...s.protocols, ...s.releases, ...s.passports, ...s.outcomes]) expect(numbers.has(x.roomNumber)).toBe(true);
    for (const list of [s.protocols, s.releases, s.passports, s.outcomes, s.profiles]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
  it("shows every situation the demonstration needs", () => {
    const stages = new Set(s.bookings.filter((b) => b.status === "Upcoming").map((b) => evaluateRelease(s, b, NOW).stage));
    for (const stage of ["unassigned", "preparation", "verification", "review", "reassign", "approved"]) expect(stages).toContain(stage);
  });
  it("sets Room 204 up for the walkthrough", () => {
    const r = s.rooms.find((x) => x.number === "204")!;
    expect(r).toMatchObject({ beddingType: "Feather", fragranceApplied: true, housekeepingStatus: "Clean" });
    expect(NOW.getTime() - Date.parse(r.lastFragranceAt!)).toBe(90 * 60_000);
  });
  it("never records anything in the future", () => {
    const times = JSON.stringify(s).match(/\d{4}-\d\d-\d\dT[\d:.]+Z/g)!;
    expect(times.filter((t) => Date.parse(t) > NOW.getTime())).toEqual([]);
  });
});

describe("statistics", () => {
  it("derives dashboard counts from the records", () => {
    const d = computeDashboard(approved(), NOW);
    expect(d).toMatchObject({ upcomingArrivals: 2, withRequirements: 2, awaitingPreparation: 0, awaitingVerification: 0, approved: 1, blocked: 0 });
    expect(computeDashboard(prepared(), NOW)).toMatchObject({ awaitingVerification: 1, approved: 0, blocked: 1 });
  });
  it("derives insights, and copes with no feedback at all", () => {
    expect(computeInsights(world([], []))).toMatchObject({ preparedRooms: 0, adherence: null, averageRating: null });
    const s = act.submitFeedback(approved(), { ref: "B1", ...feedback, fragranceComplaint: true, roomChangeRequested: true }, NOW);
    expect(computeInsights(s)).toMatchObject({ preparedRooms: 1, completedProtocols: 1, adherence: 100, averageRating: 4, fragranceComplaints: 1, roomChanges: 1 });
  });
});
