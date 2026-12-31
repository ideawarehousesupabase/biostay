import { Link } from "react-router-dom";
import { cn } from "cn";
import { EmptyState, PageHeader, Panel, PreferenceChips, ProgressLine, RoomPlate } from "@/components/shared";
import { ReadinessBadge, StatusBadge } from "@/components/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { computeDashboard, upcomingGates } from "@/domain/insights";
import { protocolProgress, protocolStatus } from "@/domain/protocol";
import type { Gate } from "@/domain/release";
import type { Role } from "@/domain/types";
import { canOpen } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/format";
import { useStaff } from "@/store/auth";
import { useAppState, useNow } from "@/store/store";

/** The most useful page about this stay that the person is allowed to open. */
function detailPath(role: Role, gate: Gate) {
  if (canOpen(role, "/profiles")) return `/profiles/${gate.booking.ref}`;
  if (gate.protocol) return `/protocols/${gate.protocol.id}`;
  return gate.room ? `/rooms/${gate.room.number}` : null;
}

export function DashboardPage() {
  const state = useAppState();
  const now = useNow();
  const { role, fullName } = useStaff();
  const gates = upcomingGates(state, now);
  const counts = computeDashboard(state, now);
  const cards = [
    { label: "Upcoming arrivals", value: counts.upcomingArrivals, note: "Stays not yet completed", to: "/profiles" },
    { label: "Guests with comfort requirements", value: counts.withRequirements, note: "Of those upcoming arrivals", to: "/profiles" },
    { label: "Rooms awaiting preparation", value: counts.awaitingPreparation, note: "Tasks needed or in progress", to: "/protocols" },
    { label: "Rooms awaiting verification", value: counts.awaitingVerification, note: "Ready for a supervisor", to: "/release" },
    { label: "Approved rooms", value: counts.approved, note: "Released to a guest", to: "/release" },
    { label: "Blocked rooms", value: counts.blocked, note: "Includes rooms still in preparation", to: "/release" },
  ];
  const open = gates.filter((g) => g.protocol && ["Pending", "In Progress"].includes(protocolStatus(g.protocol)));
  const review = gates.filter((g) => g.stage === "verification" || g.stage === "review" || g.stage === "withheld");
  const recent = [...state.releases].reverse().sort((a, b) => b.decidedAt.localeCompare(a.decidedAt)).slice(0, 6);
  const reviewLink = (g: Gate) => (canOpen(role, "/release") ? `/release/${g.booking.ref}` : detailPath(role, g)!);

  return (
    <>
      <PageHeader title="Dashboard" description={`Signed in as ${fullName}. Room readiness for each arriving guest.`} />
      <ul className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => {
          const body = (
            <>
              <span className="block text-3xl font-semibold tabular-nums">{c.value}</span>
              <span className="mt-1 block text-sm font-medium">{c.label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{c.note}</span>
            </>
          );
          const box = "block h-full rounded-lg border bg-card p-4";
          return <li key={c.label}>{canOpen(role, c.to) ? <Link to={c.to} className={cn(box, "hover:border-primary")}>{body}</Link> : <div className={box}>{body}</div>}</li>;
        })}
      </ul>

      <Panel title="Upcoming arrivals" flush className="mb-6">
        {gates.length === 0 ? <EmptyState title="No upcoming arrivals">Every stay in the demo is complete. Use Reset demo data in the menu to start again.</EmptyState> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-5">Guest and booking</TableHead><TableHead>Check-in</TableHead><TableHead>Room</TableHead>
              <TableHead>Comfort preferences</TableHead><TableHead>Readiness</TableHead><TableHead className="pr-5"><span className="sr-only">Details</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {gates.map((g) => {
                const to = detailPath(role, g);
                return (
                  <TableRow key={g.booking.ref}>
                    <TableCell className="pl-5"><span className="block font-medium">{g.booking.guestName}</span><span className="text-xs text-muted-foreground tabular-nums">{g.booking.ref}</span></TableCell>
                    <TableCell>{formatDate(g.booking.checkIn)}</TableCell>
                    <TableCell><RoomPlate number={g.booking.roomNumber} /></TableCell>
                    <TableCell className="min-w-40 whitespace-normal"><PreferenceChips preferences={g.profile?.preferences} /></TableCell>
                    <TableCell><ReadinessBadge gate={g} /></TableCell>
                    <TableCell className="pr-5 text-right">{to && <Link to={to} className="font-medium text-primary underline-offset-4 hover:underline">View details<span className="sr-only"> for {g.booking.guestName}</span></Link>}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Pending preparation protocols" flush>
          {open.length === 0 ? <EmptyState title="Nothing waiting to be prepared" /> : (
            <ul className="divide-y">
              {open.map((g) => {
                const row = (
                  <>
                    <span className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm font-medium"><RoomPlate number={g.booking.roomNumber} />{g.booking.guestName}</span><StatusBadge status={protocolStatus(g.protocol!)} /></span>
                    <span className="mt-2 block"><ProgressLine {...protocolProgress(g.protocol!)} /></span>
                  </>
                );
                return <li key={g.booking.ref}>{canOpen(role, "/protocols") ? <Link to={`/protocols/${g.protocol!.id}`} className="block px-5 py-3 hover:bg-muted">{row}</Link> : <div className="px-5 py-3">{row}</div>}</li>;
              })}
            </ul>
          )}
        </Panel>
        <Panel title="Rooms requiring supervisor review" flush>
          {review.length === 0 ? <EmptyState title="No rooms need a supervisor" /> : (
            <ul className="divide-y">
              {review.map((g) => (
                <li key={g.booking.ref}>
                  <Link to={reviewLink(g)} className="block px-5 py-3 hover:bg-muted">
                    <span className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm font-medium"><RoomPlate number={g.booking.roomNumber} />{g.booking.guestName}</span><ReadinessBadge gate={g} /></span>
                    <span className="mt-1.5 block text-xs text-muted-foreground">{g.reasons[0]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Recent room release decisions" flush>
          <ul className="divide-y">
            {recent.map((r) => (
              <li key={r.id} className="px-5 py-3">
                <span className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm font-medium"><RoomPlate number={r.roomNumber} />{r.bookingRef}</span><StatusBadge status={r.status} /></span>
                <span className="mt-1.5 block text-xs text-muted-foreground">{formatDateTime(r.decidedAt)}, {r.decidedBy}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
