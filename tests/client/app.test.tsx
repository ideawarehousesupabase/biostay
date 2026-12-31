import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { reload, getState } from "@/store/store";
import type { Role } from "@/domain/types";

type Reply = { status: number; body?: unknown };
function api(replies: Record<string, Reply>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const r = replies[url] ?? { status: 401, body: { message: "Not signed in." } };
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status });
  }));
}
const as = (role: Role) => api({
  "/api/auth/me": { status: 200, body: { user: { id: "1", fullName: "Test Person", organisationName: "Larkmere", email: "t@example.com", role } } },
  "/api/auth/logout": { status: 204 },
});
const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);

beforeEach(() => { localStorage.clear(); reload(); });
afterEach(() => vi.unstubAllGlobals());

describe("access", () => {
  it("sends signed-out visitors to the login page", async () => {
    api({});
    open("/dashboard");
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeVisible();
    expect(screen.queryByText("Upcoming arrivals")).toBeNull();
  });
  it("shows which settings are missing when Firebase is not configured", async () => {
    api({ "/api/auth/login": { status: 503, body: { code: "CONFIG_REQUIRED", message: "Firebase configuration is required.", missing: ["FIREBASE_PROJECT_ID"] } } });
    open("/login");
    await userEvent.type(await screen.findByLabelText("Email address"), "a@b.co");
    await userEvent.type(screen.getByLabelText("Password"), "whatever1");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("FIREBASE_PROJECT_ID");
  });
  it("validates registration before contacting the server", async () => {
    api({});
    open("/register");
    await userEvent.type(await screen.findByLabelText("Password"), "long enough");
    await userEvent.type(screen.getByLabelText("Confirm password"), "different");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("The passwords do not match.")).toBeVisible();
    expect(screen.getByText("Enter your full name.")).toBeVisible();
    expect(vi.mocked(fetch).mock.calls.map((c) => c[0])).not.toContain("/api/auth/register");
  });
  it("keeps housekeeping out of the release gate and insights", async () => {
    as("Housekeeping Staff");
    open("/release");
    expect(await screen.findByText(/not available for your role/i)).toBeVisible();
    expect(screen.queryByRole("link", { name: "Insights & Outcomes" })).toBeNull();
    expect(screen.getByRole("link", { name: "BioTurnover Protocols" })).toBeVisible();
  });
});

describe("screens", () => {
  it.each(["/dashboard", "/profiles", "/profiles/BS-2402", "/rooms", "/rooms/203", "/suitability?booking=BS-2403", "/protocols", "/protocols/BTP-1005",
    "/release", "/release/BS-2407", "/passports", "/passports/BS-2402", "/insights"])("a supervisor can open %s", async (path) => {
    as("Supervisor / Hotel Manager");
    open(path);
    // The insights page is a separate chunk, which the test runner compiles on first use.
    expect(await screen.findByRole("heading", { level: 1 }, { timeout: 4000 })).toBeVisible();
    expect(screen.queryByText(/not found|not available for your role/i)).toBeNull();
  });
  it.each(["/profiles/NOPE", "/rooms/999", "/protocols/NOPE", "/release/NOPE", "/guest/NOPE"])("%s explains that the record is missing", async (path) => {
    as("Supervisor / Hotel Manager");
    open(path);
    expect(await screen.findByText(/not found/i)).toBeVisible();
  });
  it("only enables approval once conditions are met and the supervisor confirms", async () => {
    as("Supervisor / Hotel Manager");
    open("/release/BS-2403");
    expect(await screen.findByRole("button", { name: "Approve release" })).toBeDisabled();
    expect(screen.getByRole("checkbox")).toBeDisabled();
  });
  it("approves a prepared room and issues its passport", async () => {
    as("Supervisor / Hotel Manager");
    open("/release/BS-2405");
    const approve = await screen.findByRole("button", { name: "Approve release" });
    expect(approve).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(approve);
    await userEvent.click(await screen.findByRole("button", { name: "Generate StayWell Passport" }));
    await waitFor(() => expect(getState().passports.some((p) => p.bookingRef === "BS-2405")).toBe(true));
    expect(getState().releases.at(-1)).toMatchObject({ status: "Approved", decidedBy: "Test Person" });
  });
});

describe("guest pages work without an account", () => {
  it("saves comfort preferences against the booking", async () => {
    api({});
    open("/guest/BS-2401/preferences");
    await userEvent.click(await screen.findByRole("checkbox", { name: /Low-fragrance room/ }));
    await userEvent.click(screen.getByRole("checkbox", { name: /Feather-free bedding/ }));
    await userEvent.click(screen.getByRole("button", { name: "Send my preferences" }));
    expect(getState().profiles.find((p) => p.bookingRef === "BS-2401")?.preferences).toEqual(["low-fragrance", "feather-free"]);
  });
  it("keeps both choices when two are ticked in quick succession", async () => {
    api({});
    open("/guest/BS-2401/preferences");
    const [first, second] = await screen.findAllByRole("checkbox");
    act(() => { first.click(); second.click(); });
    expect(first).toBeChecked();
    expect(second).toBeChecked();
  });
  it("shows a passport only for an approved room", async () => {
    api({});
    const { unmount } = open("/guest/BS-2402/passport");
    const passport = await screen.findByRole("article");
    expect(within(passport).getByText(/does not constitute medical certification/)).toBeVisible();
    expect(within(passport).queryByText(/Feather-free bedding/)).toBeNull();
    unmount();
    open("/guest/BS-2403/passport");
    expect(await screen.findByText(/not ready yet/i)).toBeVisible();
    expect(screen.queryByRole("article")).toBeNull();
  });
});
