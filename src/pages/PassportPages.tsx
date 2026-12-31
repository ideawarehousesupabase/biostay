import { Link, useParams } from "react-router-dom";
import { PassportCard } from "@/components/PassportCard";
import { EmptyState, PageHeader, Panel, RoomPlate } from "@/components/shared";
import { StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getPassport } from "@/domain/passport";
import { formatDateTime } from "@/lib/format";
import { useAppState } from "@/store/store";

export function PassportsPage() {
  const state = useAppState();
  const passports = state.bookings.flatMap((b) => getPassport(state, b.ref) ?? []).sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  return (
    <>
      <PageHeader title="StayWell Passport" description="Preparation records issued to guests. Only approved rooms have one, and it is withdrawn if the approval no longer stands." />
      <Panel flush>
        {passports.length === 0 ? <EmptyState title="No passports yet">A supervisor can generate one from the Room Release Gate after approving a room.</EmptyState> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-5">Passport</TableHead><TableHead>Guest</TableHead><TableHead>Room</TableHead><TableHead>Prepared</TableHead><TableHead>Verified by</TableHead><TableHead>Release</TableHead><TableHead className="pr-5"><span className="sr-only">View</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {passports.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-5 tabular-nums">{p.id}</TableCell>
                  <TableCell><span className="font-medium">{p.guestName}</span> <span className="text-xs text-muted-foreground">{p.bookingRef}</span></TableCell>
                  <TableCell><RoomPlate number={p.roomNumber} /></TableCell>
                  <TableCell>{formatDateTime(p.preparedAt)}</TableCell>
                  <TableCell>{p.supervisorName}</TableCell>
                  <TableCell><StatusBadge status="Approved" /></TableCell>
                  <TableCell className="pr-5 text-right"><Link to={`/passports/${p.bookingRef}`} className="font-medium text-primary underline-offset-4 hover:underline">View<span className="sr-only"> passport for {p.guestName}</span></Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}

export function PassportDetailPage() {
  const { bookingRef = "" } = useParams();
  const passport = getPassport(useAppState(), bookingRef);
  return (
    <>
      <PageHeader title="StayWell Passport" description={`Booking ${bookingRef}`} back={{ to: "/passports", label: "All passports" }}>
        {passport && <Button asChild variant="outline"><a href={`/guest/${bookingRef}/passport`} target="_blank" rel="noreferrer">Open guest view</a></Button>}
      </PageHeader>
      {passport ? (
        <>
          <PassportCard passport={passport} />
          <p className="mx-auto mt-4 max-w-lg text-center text-xs text-muted-foreground">Demonstration note: this record is stored in this browser, so the QR link only opens it here. It will not load on another phone or computer.</p>
        </>
      ) : <Panel><EmptyState title="No passport for this booking">A passport is available only while the guest's room is approved.</EmptyState></Panel>}
    </>
  );
}
