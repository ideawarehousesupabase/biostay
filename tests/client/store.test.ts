import { beforeEach, describe, expect, it } from "vitest";
import * as act from "@/domain/actions";
import { dispatch, getState, reload, resetDemoData, STORAGE_KEYS } from "@/store/store";
import { keeper } from "./fixtures";

const change = (bedding: "Feather" | "Feather-free") =>
  dispatch((s, now) => act.updateRoom(s, keeper, { roomNumber: "204", patch: { beddingType: bedding } }, now));
const bedding = () => getState().rooms.find((r) => r.number === "204")!.beddingType;

beforeEach(() => { localStorage.clear(); reload(); });

describe("localStorage data", () => {
  it("uses exactly the seven agreed keys and seeds them once", () => {
    expect(Object.keys(localStorage).sort()).toEqual([
      "biostay_bookings", "biostay_guest_outcomes", "biostay_guest_profiles", "biostay_passports",
      "biostay_preparation_protocols", "biostay_room_release_records", "biostay_rooms",
    ]);
  });
  it("keeps changes after a refresh instead of seeding again", () => {
    expect(change("Feather-free")).toBeNull();
    reload();
    expect(bedding()).toBe("Feather-free");
  });
  it("returns the reason and saves nothing when an action is refused", () => {
    const before = localStorage.getItem(STORAGE_KEYS.rooms);
    const error = dispatch((s, now) => act.updateRoom(s, { name: "x", role: "Guest" }, { roomNumber: "204", patch: { beddingType: "Feather-free" } }, now));
    expect(error).toMatch(/role/i);
    expect(localStorage.getItem(STORAGE_KEYS.rooms)).toBe(before);
  });
  it("builds on another tab's saved work rather than overwriting it", () => {
    const rooms = JSON.parse(localStorage.getItem(STORAGE_KEYS.rooms)!);
    rooms.find((r: { number: string }) => r.number === "101").beddingType = "Feather";
    localStorage.setItem(STORAGE_KEYS.rooms, JSON.stringify(rooms));
    change("Feather-free");
    expect(getState().rooms.find((r) => r.number === "101")!.beddingType).toBe("Feather");
  });
  it("starts again from sample data if what is stored is damaged", () => {
    localStorage.setItem(STORAGE_KEYS.rooms, "{broken");
    reload();
    expect(getState().rooms.length).toBeGreaterThan(9);
    expect(() => JSON.parse(localStorage.getItem(STORAGE_KEYS.rooms)!)).not.toThrow();
  });
  it("reset restores the walkthrough starting point", () => {
    change("Feather-free");
    resetDemoData();
    expect(bedding()).toBe("Feather");
  });
});
