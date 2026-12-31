import { BedDouble, ChartNoAxesColumn, ClipboardList, DoorOpen, KeyRound, LayoutDashboard, SlidersHorizontal, Ticket, type LucideIcon } from "lucide-react";
import type { Role } from "@/domain/types";

const DESK: Role = "Front Desk Staff";
const KEEPER: Role = "Housekeeping Staff";
const SUPERVISOR: Role = "Supervisor / Hotel Manager";

export const NAV: { path: string; label: string; icon: LucideIcon; roles: Role[] }[] = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: [DESK, KEEPER, SUPERVISOR] },
  { path: "/profiles", label: "Guest Comfort Profiles", icon: SlidersHorizontal, roles: [DESK, SUPERVISOR] },
  { path: "/rooms", label: "Room Health Twin", icon: BedDouble, roles: [DESK, KEEPER, SUPERVISOR] },
  { path: "/suitability", label: "Room Suitability & Allocation", icon: KeyRound, roles: [DESK, SUPERVISOR] },
  { path: "/protocols", label: "BioTurnover Protocols", icon: ClipboardList, roles: [KEEPER, SUPERVISOR] },
  { path: "/release", label: "Room Release Gate", icon: DoorOpen, roles: [SUPERVISOR] },
  { path: "/passports", label: "StayWell Passport", icon: Ticket, roles: [DESK, SUPERVISOR] },
  { path: "/insights", label: "Insights & Outcomes", icon: ChartNoAxesColumn, roles: [SUPERVISOR] },
];

export const canOpen = (role: Role, path: string) => NAV.some((n) => path.startsWith(n.path) && n.roles.includes(role));
