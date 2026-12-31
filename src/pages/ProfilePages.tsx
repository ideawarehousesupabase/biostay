import { Copy, ExternalLink } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Facts, NotFound, PageHeader, Panel, PreferenceChips, Reasons, RoomPlate } from "@/components/shared";
import { ReadinessBadge, StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PREFERENCES } from "@/domain/config";
import { upcomingGates } from "@/domain/insights";
import { getPassport } from "@/domain/passport";
import { protocolStatus } from "@/domain/protocol";
import { evaluateRelease } from "@/domain/release";
import { formatDate, formatDateTime } from "@/lib/format";
import { useStaff } from "@/store/auth";
import { useAppState, useNow } from "@/store/store";

export function ProfilesPage() {
  const state = useAppState();
  const now = useNow();
  const past = state.bookings.filter((b) => b.status === "Completed").sort((a, b) => b.checkIn.localeCompare(a.checkIn)).map((b) => evaluateRelease(state, b, now));
  const gates = [...upcomingGates(state, now), ...past];
  return (
    <>
      <PageHeader title="Guest Comfort Profiles" description="What each guest asked for before arrival. These are comfort preferences only, not medical information." />
      <Panel flush>
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-5">Guest</TableHead><TableHead>Booking</TableHead><TableHead>Arrival</TableHead><TableHead>Comfort preferences</TableHead>
            <TableHead>Room</TableHead><TableHead>Preparation status</TableHead><TableHead className="pr-5"><span className="sr-only">Profile</span></TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {gates.map((g) => (
              <TableRow key={g.booking.ref}>
                <TableCell className="pl-5 font-medium">{g.booking.guestName}</TableCell>
                <TableCell className="tabular-nums">{g.booking.ref}</TableCell>
                <TableCell>{formatDate(g.booking.checkIn)}</TableCell>
                <TableCell className="min-w-56 whitespace-normal"><PreferenceChips preferences={g.profile?.preferences} /></TableCell>
                <TableCell><RoomPlate number={g.booking.roomNumber} /></TableCell>
                <TableCell><ReadinessBadge gate={g} /></TableCell>
                <TableCell className="pr-5 text-right"><Link to={`/profiles/${g.booking.ref}`} className="font-medium text-primary underline-offset-4 hover:underline">View profile<span className="sr-only"> for {g.booking.guestName}</span></Link></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}

function GuestLink({ path, label, note }: { path: string; label: string; note: string }) {
  const copy = async () => {
    try { await navigator.clipboard.writeText(window.location.origin + path); toast.success("Link copied"); }
    catch { toast.error("The link could not be copied. Open it and copy the address instead."); }
  };
  return (
    <li className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">{note}</p></div>
      <div className="flex shrink-0 gap-1">
        <Button variant="ghost" size="icon" aria-label={`Copy link: ${label}`} onClick={() => void copy()}><Copy /></Button>
        <Button variant="ghost" size="icon" asChild><a href={path} target="_blank" rel="noreferrer" aria-label={`Open: ${label}`}><ExternalLink /></a></Button>
      </div>
    </li>
  );
}

export function ProfileDetailPage() {
  const { bookingRef = "" } = useParams();
  const state = useAppState();
  const now = useNow();
  const { role } = useStaff();
  const booking = state.bookings.find((b) => b.ref === bookingRef);
  if (!booking) return <NotFound what="Booking" back={{ to: "/profiles", label: "Back to guest comfort profiles" }} />;
  const gate = evaluateRelease(state, booking, now);
  const { profile, protocol } = gate;
  const outcome = state.outcomes.find((o) => o.bookingRef === booking.ref);
  return (
    <>
      <PageHeader title={booking.guestName} description={`Booking ${booking.ref}`} back={{ to: "/profiles", label: "Guest Comfort Profiles" }}>
        {booking.status === "Upcoming" && profile && <Button asChild variant={role === "Front Desk Staff" ? "default" : "outline"}><Link to={`/suitability?booking=${booking.ref}`}>{role === "Front Desk Staff" ? "Assess and allocate room" : "View room assessment"}</Link></Button>}
        {role === "Supervisor / Hotel Manager" && booking.roomNumber && <Button asChild><Link to={`/release/${booking.ref}`}>Open release gate</Link></Button>}
        {getPassport(state, booking.ref) && <Button asChild variant="outline"><Link to={`/passports/${booking.ref}`}>View passport</Link></Button>}
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Panel title="Comfort preferences" description={profile ? `Submitted ${formatDateTime(profile.submittedAt)}` : undefined}>
            {!profile ? <p className="text-sm">{booking.guestName} has not submitted a comfort profile yet. Send them the preferences link to get started.</p>
              : !profile.preferences.length ? <p className="text-sm">The guest has no particular preferences.</p>
              : <ul className="divide-y">{profile.preferences.map((p) => <li key={p} className="py-2.5 first:pt-0 last:pb-0"><p className="text-sm font-medium">{PREFERENCES[p].label}</p><p className="text-sm text-muted-foreground">{PREFERENCES[p].description}</p></li>)}</ul>}
          </Panel>
          <Panel title="Room readiness" action={<ReadinessBadge gate={gate} />}><Reasons reasons={gate.reasons} /></Panel>
          {outcome && <Panel title="Stay feedback"><Facts items={[["Satisfaction", `${outcome.rating} out of 5`], ["Preferences met", outcome.preferencesMet ? "Yes" : "No"], ["Comments", outcome.comments || "None"]]} /></Panel>}
        </div>
        <div className="grid content-start gap-6">
          <Panel title="Stay">
            <Facts className="sm:grid-cols-2 lg:grid-cols-1" items={[
              ["Check-in", formatDate(booking.checkIn)], ["Check-out", formatDate(booking.checkOut)], ["Room", <RoomPlate number={booking.roomNumber} />],
              ["Preparation protocol", protocol ? <StatusBadge status={protocolStatus(protocol)} /> : "None requested"],
            ]} />
          </Panel>
          <Panel title="Guest pages">
            <ul className="divide-y">
              {booking.status === "Upcoming" && <GuestLink path={`/guest/${booking.ref}/preferences`} label="Comfort preferences" note="Before arrival" />}
              <GuestLink path={`/guest/${booking.ref}/passport`} label="StayWell Passport" note="Once the room is approved" />
              <GuestLink path={`/guest/${booking.ref}/feedback`} label="Stay feedback" note="After check-out" />
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
