import { describe, expect, it } from "vitest";
import { assessRoom, recommendRooms, unavailableReason } from "@/domain/assess";
import { CLEANING_PRODUCTS } from "@/domain/config";
import { buildTasks } from "@/domain/protocol";
import { complaint, iso, NOW, room, world } from "./fixtures";

const types = (...args: Parameters<typeof buildTasks>) => buildTasks(...args).map((t) => t.type);
const SCENTED = CLEANING_PRODUCTS.find((p) => p.scented)!.name;

describe("room suitability", () => {
  it("a clean room with nothing to fix is suitable", () => {
    expect(assessRoom(["low-fragrance", "feather-free"], room("1"), NOW)).toMatchObject({ status: "Suitable" });
  });

  it("explains each mismatch in the Room 204 example", () => {
    const r = room("204", { cleaningProduct: SCENTED, fragranceApplied: true, lastFragranceAt: iso(-90), beddingType: "Feather" });
    const a = assessRoom(["low-fragrance", "feather-free"], r, NOW);
    expect(a.status).toBe("Preparation Required");
    expect(a.reasons).toHaveLength(2);
    expect(a.reasons[0]).toMatch(/fragrance/i);
    expect(a.reasons[1]).toMatch(/bedding/i);
  });

  it("a clean room is not automatically suitable for every guest", () => {
    const r = room("1", { beddingType: "Feather" });
    expect(assessRoom([], r, NOW).status).toBe("Suitable");
    expect(assessRoom(["feather-free"], r, NOW).status).toBe("Preparation Required");
  });

  it("applies the two-hour window at its boundary", () => {
    const at = (m: number) => assessRoom(["low-fragrance"], room("1", { lastFragranceAt: iso(-m) }), NOW).status;
    expect(at(119)).toBe("Preparation Required");
    expect(at(120)).toBe("Preparation Required");
    expect(at(121)).toBe("Suitable");
  });

  it("recommends reassignment when a quiet room is requested and the room is not quiet", () => {
    expect(assessRoom(["quiet"], room("1"), NOW).status).toBe("Reassignment Recommended");
    expect(assessRoom(["quiet"], room("1", { quietRoom: true }), NOW).status).toBe("Suitable");
  });

  it("blocks for an unresolved relevant complaint, not for an irrelevant or resolved one", () => {
    const status = (c: object, prefs: Parameters<typeof assessRoom>[0] = ["low-fragrance"]) =>
      assessRoom(prefs, room("1", { complaints: [complaint(c)] }), NOW).status;
    expect(status({})).toBe("Blocked");
    expect(status({ category: "noise" })).toBe("Suitable");
    expect(status({ resolvedAt: iso(-1) })).toBe("Suitable");
    expect(status({}, ["feather-free"])).toBe("Suitable");
  });

  it("blocks an out-of-service room and asks for a clean when the room is not clean", () => {
    expect(assessRoom([], room("1", { housekeepingStatus: "Out of Service" }), NOW).status).toBe("Blocked");
    expect(assessRoom([], room("1", { housekeepingStatus: "Needs Cleaning" }), NOW).status).toBe("Preparation Required");
  });

  it("needs ventilation again once the room has been cleaned after airing", () => {
    const status = (over: object) => assessRoom(["ventilation"], room("1", over), NOW).status;
    expect(status({ ventilationMinutes: 60, ventilatedAt: iso(-200) })).toBe("Suitable");
    expect(status({ ventilationMinutes: 59, ventilatedAt: iso(-200) })).toBe("Preparation Required");
    expect(status({ ventilationMinutes: 60, ventilatedAt: iso(-400) })).toBe("Preparation Required");
  });
});

describe("protocol rules", () => {
  it("rule 1: low fragrance creates neutral clean, ventilation and odour check in order", () => {
    expect(types(["low-fragrance"], room("1", { lastFragranceAt: iso(-90) }), NOW)).toEqual(["neutral-prep", "ventilation", "odour-check"]);
    expect(types(["low-fragrance"], room("1", { lastFragranceAt: iso(-180) }), NOW)).toEqual([]);
  });
  it("rule 2: feather bedding", () => expect(types(["feather-free"], room("1", { beddingType: "Feather" }), NOW)).toEqual(["bedding"]));
  it("rule 3: additional ventilation", () => expect(types(["ventilation"], room("1"), NOW)).toEqual(["ventilation"]));
  it("rule 4: amenities", () => expect(types(["sensitive-skin"], room("1"), NOW)).toEqual(["amenities"]));
  it("rule 5: a quiet room cannot be prepared, so no task is created", () => expect(types(["quiet"], room("1"), NOW)).toEqual([]));

  it("merges the two ventilation needs into one task with the longer duration", () => {
    const tasks = buildTasks(["low-fragrance", "ventilation"], room("1", { lastFragranceAt: iso(-10) }), NOW);
    const vent = tasks.filter((t) => t.type === "ventilation");
    expect(vent).toHaveLength(1);
    expect(vent[0].requiredMinutes).toBe(60);
    expect(vent[0].reasons).toHaveLength(2);
  });

  it("adds a standard clean only when no neutral clean already covers it", () => {
    const dirty = { housekeepingStatus: "Needs Cleaning" as const };
    expect(types([], room("1", dirty), NOW)).toEqual(["standard-clean"]);
    expect(types(["low-fragrance"], room("1", { ...dirty, lastFragranceAt: iso(-10) }), NOW)).toEqual(["neutral-prep", "ventilation", "odour-check"]);
    // The clean resets earlier airing, so the ventilation the guest asked for is needed again.
    expect(types(["ventilation"], room("1", { ...dirty, ventilationMinutes: 90, ventilatedAt: iso(-5) }), NOW)).toEqual(["standard-clean", "ventilation"]);
  });

  it("gives every task at least one reason", () => {
    const tasks = buildTasks(["low-fragrance", "feather-free", "sensitive-skin"], room("1", { lastFragranceAt: iso(-90), beddingType: "Feather" }), NOW);
    expect(tasks).toHaveLength(5);
    expect(tasks.every((t) => t.reasons.length > 0)).toBe(true);
  });
});

describe("availability and alternatives", () => {
  it("ranks suitable rooms before rooms needing work, and leaves out rooms that cannot match", () => {
    const s = world(["quiet", "feather-free"], [
      room("1"), room("2", { quietRoom: true, beddingType: "Feather" }), room("3", { quietRoom: true }),
      room("4", { quietRoom: true, housekeepingStatus: "Out of Service" }),
    ]);
    expect(recommendRooms(s, s.bookings[0], NOW).map((r) => r.room.number)).toEqual(["3", "2"]);
  });

  it("treats a room as unavailable only when stays overlap", () => {
    const s = world([], [room("1")]);
    s.bookings[1].roomNumber = "1";
    expect(unavailableReason(s, s.rooms[0], s.bookings[0])).toBeNull();
    s.bookings[1].checkIn = "2026-03-11";
    expect(unavailableReason(s, s.rooms[0], s.bookings[0])).toMatch(/Ben Next|B2/);
    s.bookings[1].checkIn = "2026-03-12"; // same-day turnover is fine
    expect(unavailableReason(s, s.rooms[0], s.bookings[0])).toBeNull();
  });
});
