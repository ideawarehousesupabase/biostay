import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ComplaintList } from "@/components/ComplaintList";
import { CheckList, EmptyState, Facts, Field, NotFound, PageHeader, Panel, PreferenceChips, Reasons, RoomPlate } from "@/components/shared";
import { ReadinessBadge, StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { approveRelease, blockRelease, generatePassport } from "@/domain/actions";
import { recommendRooms, relevantComplaints } from "@/domain/assess";
import { upcomingGates } from "@/domain/insights";
import { getPassport } from "@/domain/passport";
import { protocolStatus } from "@/domain/protocol";
import { evaluateRelease, type Gate } from "@/domain/release";
import { formatDate, formatDateTime } from "@/lib/format";
import { useAction } from "@/store/auth";
import { useAppState, useNow } from "@/store/store";

export function ReleasePage() {
  const state = useAppState();
  const now = useNow();
  const gates = upcomingGates(state, now).filter((g) => g.room);
  return (
    <>
      <PageHeader title="Room Release Gate" description="Whether each allocated room can be released to its guest, and why." />
      <Panel flush>
        {gates.length === 0 ? <EmptyState title="No rooms to release">Rooms appear here once front desk staff allocate them to a guest.</EmptyState> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-5">Room</TableHead><TableHead>Guest</TableHead><TableHead>Check-in</TableHead><TableHead>Decision</TableHead><TableHead>Stage</TableHead>
              <TableHead>Main reason</TableHead><TableHead className="pr-5"><span className="sr-only">Review</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {gates.map((g) => (
                <TableRow key={g.booking.ref}>
                  <TableCell className="pl-5"><RoomPlate number={g.room!.number} /></TableCell>
                  <TableCell><span className="font-medium">{g.booking.guestName}</span> <span className="text-xs text-muted-foreground">{g.booking.ref}</span></TableCell>
                  <TableCell>{formatDate(g.booking.checkIn)}</TableCell>
                  <TableCell><StatusBadge status={g.status!} /></TableCell>
                  <TableCell><ReadinessBadge gate={g} /></TableCell>
                  <TableCell className="min-w-64 whitespace-normal text-muted-foreground">{g.stage === "approved" ? "All conditions are met and confirmed." : g.reasons[0]}</TableCell>
                  <TableCell className="pr-5 text-right"><Link to={`/release/${g.booking.ref}`} className="font-medium text-primary underline-offset-4 hover:underline">Review<span className="sr-only"> Room {g.room!.number} for {g.booking.guestName}</span></Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}

function Decision({ gate }: { gate: Gate }) {
  const state = useAppState();
  const act = useAction();
  const [confirmed, setConfirmed] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [note, setNote] = useState("");
  const { booking, room, canApprove, approval } = gate;
  const ref = booking.ref;
  const passport = getPassport(state, ref);

  const block = blocking ? (
    <form className="mt-4 grid gap-3 border-t pt-4" onSubmit={(e) => {
      e.preventDefault();
      if (act((s, actor, now) => blockRelease(s, actor, { ref, note }, now), "Release blocked")) { setBlocking(false); setNote(""); setConfirmed(false); }
    }}>
      <Field label="Reason for blocking release">{(p) => <Textarea {...p} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      <div className="flex gap-2"><Button type="submit" variant="destructive" disabled={!note.trim()}>Block release</Button><Button type="button" variant="outline" onClick={() => setBlocking(false)}>Cancel</Button></div>
    </form>
  ) : null;

  if (approval) {
    return (
      <Panel title="Release confirmed">
        <Facts className="lg:grid-cols-1" items={[["Approved by", approval.decidedBy], ["Approved at", formatDateTime(approval.decidedAt)], ["Release record", approval.id]]} />
        <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
          {passport ? <Button asChild><Link to={`/passports/${ref}`}>View StayWell Passport</Link></Button>
            : booking.status === "Upcoming" && <Button onClick={() => act((s, actor, now) => generatePassport(s, actor, { ref }, now), "StayWell Passport generated")}>Generate StayWell Passport</Button>}
          {booking.status === "Upcoming" && !blocking && <Button variant="outline" onClick={() => setBlocking(true)}>Block release</Button>}
        </div>
        {block}
      </Panel>
    );
  }
  return (
    <Panel title="Supervisor decision">
      <div className="flex items-start gap-2.5">
        <Checkbox id="confirm-release" className="mt-0.5" disabled={!canApprove} checked={confirmed && canApprove} onCheckedChange={(v) => setConfirmed(v === true)} />
        <Label htmlFor="confirm-release" className="leading-snug">I have reviewed the preparation record for Room {room!.number} and confirm it for {booking.guestName}.</Label>
      </div>
      {!canApprove && <p className="mt-3 text-sm text-muted-foreground">Approval becomes available when every condition is met.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={!canApprove || !confirmed} onClick={() => act((s, actor, now) => approveRelease(s, actor, { ref, confirmed }, now), `Room ${room!.number} approved for ${booking.guestName}`)}>Approve release</Button>
        {!blocking && <Button variant="outline" onClick={() => setBlocking(true)}>Block release</Button>}
      </div>
      {block}
    </Panel>
  );
}

export function ReleaseDetailPage() {
  const { bookingRef = "" } = useParams();
  const state = useAppState();
  const now = useNow();
  const booking = state.bookings.find((b) => b.ref === bookingRef);
  const back = { to: "/release", label: "Room Release Gate" };
  if (!booking) return <NotFound what="Booking" back={{ to: "/release", label: "Back to the release gate" }} />;
  const gate = evaluateRelease(state, booking, now);
  const { room, protocol, profile } = gate;
  if (!room) return <><PageHeader title={booking.guestName} back={back} /><Panel><EmptyState title="No room allocated yet">Front desk staff need to allocate a room before it can be released.</EmptyState></Panel></>;

  const preferences = profile?.preferences ?? [];
  const wants = (p: (typeof preferences)[number]) => preferences.includes(p);
  const roomFacts: [string, string][] = [
    ["Housekeeping status", room.housekeepingStatus], ["Last cleaned", formatDateTime(room.lastCleanedAt)],
    ...(wants("low-fragrance") ? [["Cleaning product", room.cleaningProduct], ["Last fragrance", room.lastFragranceAt ? formatDateTime(room.lastFragranceAt) : "None recorded"], ["Odour check", room.odourCheckedAt ? `Clear, ${formatDateTime(room.odourCheckedAt)}` : "None recorded"]] as [string, string][] : []),
    ...(wants("low-fragrance") || wants("ventilation") ? [["Ventilation", room.ventilatedAt ? `${room.ventilationMinutes} minutes, ${formatDateTime(room.ventilatedAt)}` : "None recorded"]] as [string, string][] : []),
    ...(wants("feather-free") ? [["Bedding", room.beddingType]] as [string, string][] : []),
    ...(wants("sensitive-skin") ? [["Amenities", room.amenityType]] as [string, string][] : []),
    ...(wants("quiet") ? [["Quiet room", room.quietRoom ? "Yes" : "No"]] as [string, string][] : []),
  ];
  const completed = protocol?.tasks.filter((t) => t.completedAt) ?? [];
  const pending = protocol?.tasks.filter((t) => !t.completedAt) ?? [];
  const decisions = state.releases.filter((r) => r.bookingRef === booking.ref).reverse();
  const alternatives = gate.stage === "reassign" ? recommendRooms(state, booking, now).slice(0, 3) : [];

  return (
    <>
      <PageHeader back={back} title={<span className="flex flex-wrap items-center gap-3"><RoomPlate number={room.number} size="lg" />{booking.guestName}</span>} description={`Booking ${booking.ref}, ${formatDate(booking.checkIn)} to ${formatDate(booking.checkOut)}`}>
        <StatusBadge status={gate.status!} className="px-3.5 py-1.5 text-sm" />
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          {gate.conditions.length > 0 && <Panel title="Release conditions" description="Every condition must be met before the room can be approved."><CheckList items={gate.conditions} /></Panel>}
          {alternatives.length > 0 && (
            <Panel title="Recommended rooms" description="Front desk staff can move the guest to one of these.">
              <ul className="grid gap-2">{alternatives.map((o) => <li key={o.room.number} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-sm"><span className="flex items-center gap-2"><RoomPlate number={o.room.number} />{o.room.type}</span><StatusBadge status={o.assessment.status} /></li>)}</ul>
            </Panel>
          )}
          <Panel title="Preparation protocol" action={protocol && <span className="flex items-center gap-3"><StatusBadge status={protocolStatus(protocol)} /><Link to={`/protocols/${protocol.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">Open {protocol.id}</Link></span>}>
            {!protocol ? <p className="text-sm text-muted-foreground">No protocol has been generated for this room and guest.</p> : (
              <div className="grid gap-5 sm:grid-cols-2">
                <div><h3 className="mb-2 text-sm font-semibold">Completed ({completed.length})</h3>{completed.length ? <ul className="space-y-2 text-sm">{completed.map((t) => <li key={t.id}>{t.title}<span className="block text-xs text-muted-foreground">{t.recorded}. {t.completedBy}, {formatDateTime(t.completedAt!)}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">None yet.</p>}</div>
                <div><h3 className="mb-2 text-sm font-semibold">Pending ({pending.length})</h3>{pending.length ? <ul className="space-y-2 text-sm">{pending.map((t) => <li key={t.id}>{t.title}</li>)}</ul> : <p className="text-sm text-muted-foreground">None.</p>}</div>
              </div>
            )}
          </Panel>
          <Panel title="Previous relevant complaints"><ComplaintList room={room} complaints={relevantComplaints(room, preferences)} /></Panel>
          <Panel title="Decision history">
            <ol className="divide-y">
              {decisions.map((r) => (
                <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm"><StatusBadge status={r.status} /><span>Room {r.roomNumber}</span><span className="text-xs text-muted-foreground">{formatDateTime(r.decidedAt)}, {r.decidedBy}</span></p>
                  <div className="mt-2 text-muted-foreground"><Reasons reasons={r.reasons} /></div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <div className="grid content-start gap-6">
          <Decision key={booking.ref} gate={gate} />
          <Panel title={gate.status === "Approved" ? "Why this room is approved" : "Why this room is not released"}><Reasons reasons={gate.reasons} /></Panel>
          <Panel title="Guest comfort preferences"><PreferenceChips preferences={profile?.preferences} /></Panel>
          <Panel title="Room Health Twin" action={<Link to={`/rooms/${room.number}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">Full record</Link>}><Facts className="lg:grid-cols-1" items={roomFacts} /></Panel>
        </div>
      </div>
    </>
  );
}
