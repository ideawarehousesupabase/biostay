import { useEffect, useState, useSyncExternalStore } from "react";
import { ActionError } from "@/domain/actions";
import { createSeed } from "@/domain/seed";
import type { AppState } from "@/domain/types";

export const STORAGE_KEYS: Record<keyof AppState, string> = {
  rooms: "biostay_rooms",
  bookings: "biostay_bookings",
  profiles: "biostay_guest_profiles",
  protocols: "biostay_preparation_protocols",
  releases: "biostay_room_release_records",
  passports: "biostay_passports",
  outcomes: "biostay_guest_outcomes",
};
const FIELDS = Object.keys(STORAGE_KEYS) as (keyof AppState)[];

let state: AppState | null = null;
const listeners = new Set<() => void>();

function readStored(): AppState | null {
  try {
    const entries = FIELDS.map((f) => [f, JSON.parse(localStorage.getItem(STORAGE_KEYS[f]) ?? "null")] as const);
    // The records refer to each other, so a partial set cannot be topped up safely.
    return entries.every(([, value]) => Array.isArray(value)) ? (Object.fromEntries(entries) as unknown as AppState) : null;
  } catch {
    return null;
  }
}

function write(next: AppState, previous: AppState | null) {
  for (const f of FIELDS) if (next[f] !== previous?.[f]) localStorage.setItem(STORAGE_KEYS[f], JSON.stringify(next[f]));
}
function publish(next: AppState) {
  state = next;
  listeners.forEach((notify) => notify());
}

/** Loads saved data, seeding sample data only when there is none to use. */
export function reload() {
  const stored = readStored();
  const next = stored ?? createSeed(new Date());
  if (!stored) write(next, null);
  publish(next);
}
export function getState(): AppState {
  if (!state) reload();
  return state!;
}
export function resetDemoData() {
  const next = createSeed(new Date());
  write(next, null);
  publish(next);
}

/** Runs an action on the latest saved data. Returns null, or the reason it was refused. */
export function dispatch(action: (state: AppState, now: Date) => AppState): string | null {
  const current = readStored() ?? getState();
  try {
    const next = action(current, new Date());
    write(next, current);
    publish(next);
    return null;
  } catch (error) {
    if (error instanceof ActionError) return error.message;
    if (error instanceof DOMException) return "This browser could not save the change. Check that storage is allowed and not full.";
    throw error;
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => { if (e.key === null || Object.values(STORAGE_KEYS).includes(e.key)) reload(); });
}
const subscribe = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };
export const useAppState = () => useSyncExternalStore(subscribe, getState);

/** The current time, refreshed so time-based rules stay accurate on an open page. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  const current = useAppState();
  useEffect(() => { setNow(new Date()); }, [current]);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
