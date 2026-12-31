import { Check } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { cn } from "cn";
import { EmptyState, Facts, Field, NotFound, PageHeader, Panel, PreferenceChips, ProgressLine, RoomPlate, SelectField } from "@/components/shared";
import { StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { completeTask, submitProtocol } from "@/domain/actions";
import { CLEANING_PRODUCTS, NEUTRAL_PRODUCT } from "@/domain/config";
import { protocolProgress, protocolStatus, waitingOn } from "@/domain/protocol";
import type { Protocol, ProtocolTask } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import { useAction, useStaff } from "@/store/auth";
import { useAppState } from "@/store/store";

const ORDER = ["In Progress", "Pending", "Awaiting Verification", "Verified"];

export function ProtocolsPage() {
  const state = useAppState();
  const protocols = state.protocols.filter((p) => !p.cancelledAt)
    .sort((a, b) => ORDER.indexOf(protocolStatus(a)) - ORDER.indexOf(protocolStatus(b)) || b.generatedAt.localeCompare(a.generatedAt));
  return (
    <>
      <PageHeader title="BioTurnover Protocols" description="Preparation checklists generated from each guest's preferences and their room's record." />
      <Panel flush>
        {protocols.length === 0 ? <EmptyState title="No protocols yet">A checklist appears here when front desk staff request preparation for a guest's room.</EmptyState> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-5">Protocol</TableHead><TableHead>Room</TableHead><TableHead>Guest</TableHead><TableHead>Generated</TableHead>
              <TableHead>Tasks complete</TableHead><TableHead>Status</TableHead><TableHead className="pr-5"><span className="sr-only">Open</span></TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {protocols.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="pl-5 tabular-nums">{p.id}</TableCell>
                  <TableCell><RoomPlate number={p.roomNumber} /></TableCell>
                  <TableCell><span className="font-medium">{state.bookings.find((b) => b.ref === p.bookingRef)?.guestName}</span> <span className="text-xs text-muted-foreground">{p.bookingRef}</span></TableCell>
                  <TableCell>{formatDateTime(p.generatedAt)}</TableCell>
                  <TableCell><ProgressLine {...protocolProgress(p)} /></TableCell>
                  <TableCell><StatusBadge status={protocolStatus(p)} /></TableCell>
                  <TableCell className="pr-5 text-right"><Link to={`/protocols/${p.id}`} className="font-medium text-primary underline-offset-4 hover:underline">Open<span className="sr-only"> {p.id}</span></Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}

function CompleteForm({ protocol, task, onDone }: { protocol: Protocol; task: ProtocolTask; onDone: () => void }) {
  const act = useAction();
  const state = useAppState();
  const [product, setProduct] = useState(NEUTRAL_PRODUCT);
  const [minutes, setMinutes] = useState(String(task.requiredMinutes ?? ""));
  const [confirmed, setConfirmed] = useState(false);
  const cleaning = task.type === "neutral-prep" || task.type === "standard-clean";
  const unscentedOnly = task.type === "neutral-prep" || !!state.profiles.find((p) => p.bookingRef === protocol.bookingRef)?.preferences.includes("low-fragrance");
  const confirmation = {
    "neutral-prep": "All surfaces have been re-cleaned", "standard-clean": "The standard clean is finished", bedding: "Feather-free pillows and duvet are on every bed",
    amenities: "All standard toiletries have been replaced", ventilation: "The room was aired for this long after cleaning", "odour-check": "There is no noticeable odour in the room",
  }[task.type];
  const id = `confirm-${task.id}`;
  return (
    <form className="mt-3 grid gap-4 rounded-md bg-muted p-4" onSubmit={(e) => {
      e.preventDefault();
      if (act((s, actor, now) => completeTask(s, actor, { protocolId: protocol.id, taskId: task.id, cleaningProduct: product, ventilationMinutes: Number(minutes), odourClear: confirmed }, now), "Task completed and room record updated")) onDone();
    }}>
      {cleaning && <SelectField label="Product used" value={product} onChange={setProduct} options={CLEANING_PRODUCTS.filter((p) => !unscentedOnly || !p.scented).map((p) => p.name)} className="max-w-sm" />}
      {task.type === "ventilation" && <Field label="Minutes ventilated" hint={`At least ${task.requiredMinutes} minutes.`} className="max-w-40">{(p) => <Input {...p} type="number" inputMode="numeric" className="bg-card" min={task.requiredMinutes} max={1440} step={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />}</Field>}
      <div className="flex items-start gap-2.5"><Checkbox id={id} checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} className="mt-0.5 bg-card" /><Label htmlFor={id} className="leading-snug">{confirmation}</Label></div>
      <div className="flex gap-2"><Button type="submit" size="sm" disabled={!confirmed}>Mark as complete</Button><Button type="button" size="sm" variant="outline" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

export function ProtocolDetailPage() {
  const { protocolId = "" } = useParams();
  const state = useAppState();
  const { role } = useStaff();
  const act = useAction();
  const [active, setActive] = useState<string | null>(null);
  const protocol = state.protocols.find((p) => p.id === protocolId);
  const booking = state.bookings.find((b) => b.ref === protocol?.bookingRef);
  if (!protocol || !booking) return <NotFound what="Protocol" back={{ to: "/protocols", label: "Back to protocols" }} />;
  const status = protocolStatus(protocol);
  const progress = protocolProgress(protocol);
  const keeper = role === "Housekeeping Staff";
  const working = keeper && !protocol.cancelledAt && (status === "Pending" || status === "In Progress");
  return (
    <>
      <PageHeader back={{ to: "/protocols", label: "BioTurnover Protocols" }} title={<span className="flex flex-wrap items-center gap-3"><RoomPlate number={protocol.roomNumber} size="lg" />Protocol {protocol.id}</span>}>
        {role === "Supervisor / Hotel Manager" && !protocol.cancelledAt && booking.status === "Upcoming" && <Button asChild><Link to={`/release/${booking.ref}`}>Open release gate</Link></Button>}
      </PageHeader>
      {protocol.cancelledAt && <p className="mb-6 rounded-md bg-prep-bg p-3 text-sm text-prep-fg">This protocol was cancelled on {formatDateTime(protocol.cancelledAt)} because it is no longer needed for this stay.</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Required preparation" action={<ProgressLine {...progress} />} className="self-start lg:col-span-2">
          <ol className="divide-y">
            {protocol.tasks.map((t, i) => {
              const blockers = waitingOn(protocol, t);
              return (
                <li key={t.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                  <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", t.completedAt ? "bg-ok-bg text-ok-fg" : "border border-input text-muted-foreground")}>
                    {t.completedAt ? <Check className="size-4" aria-label="Complete" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t.title}</p>
                    {t.reasons.map((r) => <p key={r} className="text-sm text-muted-foreground">{r}</p>)}
                    {t.completedAt ? <p className="mt-1.5 text-xs text-ok-fg">{t.recorded}. {t.completedBy}, {formatDateTime(t.completedAt)}</p>
                      : !working ? null
                      : blockers.length ? <p className="mt-1.5 text-xs text-prep-fg">Finish first: {blockers.map((b) => b.title.toLowerCase()).join("; ")}.</p>
                      : active === t.id ? <CompleteForm protocol={protocol} task={t} onDone={() => setActive(null)} />
                      : <Button size="sm" variant="outline" className="mt-2.5" onClick={() => setActive(t.id)}>Complete task<span className="sr-only">: {t.title}</span></Button>}
                  </div>
                </li>
              );
            })}
          </ol>
          {working && (
            <div className="mt-5 border-t pt-4">
              <Button disabled={progress.done < progress.total} onClick={() => act((s, actor, now) => submitProtocol(s, actor, { protocolId: protocol.id }, now), "Submitted for supervisor verification")}>Submit for verification</Button>
              {progress.done < progress.total && <p className="mt-2 text-sm text-muted-foreground">Complete every task to submit the room.</p>}
            </div>
          )}
          {status === "Awaiting Verification" && <p className="mt-5 border-t pt-4 text-sm">Submitted by {protocol.submittedBy} on {formatDateTime(protocol.submittedAt!)}. A supervisor needs to confirm release.</p>}
          {status === "Verified" && <p className="mt-5 border-t pt-4 text-sm">Verified by {protocol.verifiedBy} on {formatDateTime(protocol.verifiedAt!)}.</p>}
        </Panel>
        <Panel title="Protocol" className="self-start">
          <Facts className="lg:grid-cols-1" items={[
            ["Status", <StatusBadge status={status} />], ["Guest", booking.guestName], ["Booking", booking.ref],
            ["Comfort preferences", <PreferenceChips preferences={state.profiles.find((p) => p.bookingRef === booking.ref)?.preferences} />],
            ["Room record", <Link to={`/rooms/${protocol.roomNumber}`} className="text-primary underline underline-offset-4">Room {protocol.roomNumber}</Link>],
            ["Generated", `${formatDateTime(protocol.generatedAt)}, requested by ${protocol.generatedBy}`],
          ]} />
        </Panel>
      </div>
    </>
  );
}
