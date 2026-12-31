import { ArrowRight } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { cn } from "cn";
import { CheckList, EmptyState, PageHeader, Panel, PreferenceChips, ProgressLine, RoomPlate, SelectField } from "@/components/shared";
import { StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { assignRoom, generateProtocol } from "@/domain/actions";
import { assessRoom, rankRooms, recommendRooms, unavailableReason } from "@/domain/assess";
import { upcomingGates } from "@/domain/insights";
import { buildTasks, protocolProgress, protocolStatus } from "@/domain/protocol";
import type { Gate } from "@/domain/release";
import type { Room } from "@/domain/types";
import { canOpen } from "@/lib/access";
import { formatDate } from "@/lib/format";
import { useAction, useStaff } from "@/store/auth";
import { useAppState, useNow } from "@/store/store";

function Assessment({ gate, room, onSelect }: { gate: Gate; room: Room; onSelect: (number: string) => void }) {
  const state = useAppState();
  const now = useNow();
  const act = useAction();
  const { role } = useStaff();
  const { booking, protocol } = gate;
  const preferences = gate.profile!.preferences;
  const assessment = assessRoom(preferences, room, now);
  const allocated = booking.roomNumber === room.number;
  const free = !unavailableReason(state, room, booking);
  const tasks = buildTasks(preferences, room, now);
  const openTypes = (allocated && protocol ? protocol.tasks : []).filter((t) => !t.completedAt).map((t) => t.type);
  const missing = tasks.filter((t) => !openTypes.includes(t.type));
  const canPrepare = missing.length > 0 && !assessment.checks.some((c) => !c.met && c.resolution === "reassign");
  const alternatives = assessment.status === "Suitable" ? [] : recommendRooms(state, booking, now).filter((o) => o.room.number !== room.number).slice(0, 3);
  const desk = role === "Front Desk Staff";

  const allocate = (alsoPrepare: boolean) => act((s, actor, at) => {
    const next = assignRoom(s, actor, { ref: booking.ref, roomNumber: room.number }, at);
    return alsoPrepare ? generateProtocol(next, actor, { ref: booking.ref }, at) : next;
  }, alsoPrepare ? `Room ${room.number} allocated and preparation requested` : `Room ${room.number} allocated to ${booking.guestName}`);

  return (
    <Panel title={<span className="flex items-center gap-2"><RoomPlate number={room.number} />{room.type}</span>} action={<StatusBadge status={assessment.status} />}>
      <h3 className="mb-3 text-sm font-semibold">{booking.guestName}'s preferences against this room</h3>
      <CheckList items={assessment.checks} />

      {missing.length > 0 && canPrepare && (
        <div className="mt-5 rounded-md bg-muted p-3">
          <h3 className="text-sm font-semibold">Preparation that would resolve this</h3>
          <ul className="mt-1 list-disc pl-5 text-sm">{missing.map((t) => <li key={t.type}>{t.title}</li>)}</ul>
        </div>
      )}
      {allocated && protocol && (
        <div className="mt-5 rounded-md border p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Protocol {protocol.id}</p><StatusBadge status={protocolStatus(protocol)} />
          </div>
          <ProgressLine {...protocolProgress(protocol)} />
          {canOpen(role, "/protocols") && <Link to={`/protocols/${protocol.id}`} className="mt-2 inline-block text-sm font-medium text-primary underline underline-offset-4">Open protocol</Link>}
        </div>
      )}

      <div className="mt-5 border-t pt-4">
        {allocated && <p className="mb-3 text-sm">Room {room.number} is allocated to {booking.guestName}.{!canPrepare && gate.stage !== "approved" && gate.stage !== "reassign" ? ` ${gate.reasons[0]}` : ""}</p>}
        {!desk ? <p className="text-sm text-muted-foreground">Front desk staff allocate rooms and request preparation.</p> : (
          <div className="flex flex-wrap gap-2">
            {!allocated && free && assessment.status !== "Reassignment Recommended" && (canPrepare ? (
              <><Button onClick={() => allocate(true)}>Allocate and request preparation</Button><Button variant="outline" onClick={() => allocate(false)}>Allocate only</Button></>
            ) : <Button onClick={() => allocate(false)}>Allocate Room {room.number}</Button>)}
            {!allocated && assessment.status === "Reassignment Recommended" && <p className="text-sm">This room cannot be allocated to {booking.guestName}. Choose one of the alternatives below.</p>}
            {allocated && canPrepare && <Button onClick={() => act((s, actor, at) => generateProtocol(s, actor, { ref: booking.ref }, at), "Preparation requested")}>Request preparation</Button>}
          </div>
        )}
      </div>

      {alternatives.length > 0 && (
        <div className="mt-5 border-t pt-4">
          <h3 className="mb-2 text-sm font-semibold">Better matches for this guest</h3>
          <ul className="grid gap-2">
            {alternatives.map((o) => (
              <li key={o.room.number}>
                <button type="button" onClick={() => onSelect(o.room.number)} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-md border p-2.5 text-left text-sm hover:border-primary">
                  <span className="flex items-center gap-2"><RoomPlate number={o.room.number} />{o.room.type}</span>
                  <span className="flex items-center gap-2"><StatusBadge status={o.assessment.status} /><ArrowRight className="size-4" aria-hidden /></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

export function SuitabilityPage() {
  const state = useAppState();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const gates = upcomingGates(state, now);
  const gate = gates.find((g) => g.booking.ref === params.get("booking")) ?? null;
  const options = gate?.profile ? rankRooms(state, gate.booking, now) : [];
  const unavailable = gate ? state.rooms.flatMap((r) => { const why = unavailableReason(state, r, gate.booking); return why ? [{ room: r, why }] : []; }) : [];
  const selected = gate?.profile ? state.rooms.find((r) => r.number === (params.get("room") ?? gate.booking.roomNumber)) ?? null : null;
  const select = (room: string) => setParams({ booking: gate!.booking.ref, room }, { replace: true, preventScrollReset: true });

  return (
    <>
      <PageHeader title="Room Suitability & Allocation" description="Choose an arriving guest to compare their preferences with each room's current record." />
      <Panel className="mb-6">
        <div className="grid items-start gap-5 md:grid-cols-2">
          <SelectField label="Arriving guest" placeholder="Choose a guest" value={gate?.booking.ref ?? ""} onChange={(ref) => setParams({ booking: ref })}
            options={gates.map((g) => ({ value: g.booking.ref, label: `${g.booking.guestName} (${g.booking.ref}), ${formatDate(g.booking.checkIn)}` }))} />
          {gate && (
            <div>
              <p className="mb-2 text-sm font-medium">Comfort preferences</p>
              <PreferenceChips preferences={gate.profile?.preferences} />
              <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">Current room: <RoomPlate number={gate.booking.roomNumber} /></p>
            </div>
          )}
        </div>
      </Panel>

      {!gate ? <Panel><EmptyState title="Choose a guest to start">Rooms are assessed against that guest's own preferences.</EmptyState></Panel>
        : !gate.profile ? (
          <Panel><EmptyState title="No comfort profile yet">
            <p>{gate.booking.guestName} needs to submit their preferences before rooms can be assessed.</p>
            <Link to={`/profiles/${gate.booking.ref}`} className="mt-3 inline-block font-medium text-primary underline underline-offset-4">Get the guest's form link</Link>
          </EmptyState></Panel>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <div className={cn("lg:sticky lg:top-20 lg:order-2", !selected && "hidden lg:block")}>
              {selected ? <Assessment gate={gate} room={selected} onSelect={select} />
                : <Panel><EmptyState title="Choose a room to see its assessment">Each result comes from the room's current Room Health Twin record.</EmptyState></Panel>}
            </div>
            <div className="grid gap-6">
              <Panel title="Available rooms" description="Best match first." flush>
                {options.length === 0 ? <EmptyState title="No rooms are free for this stay" /> : (
                  <ul className="divide-y">
                    {options.map(({ room, assessment }) => (
                      <li key={room.number}>
                        <button type="button" onClick={() => select(room.number)} aria-pressed={selected?.number === room.number}
                          className={cn("block w-full px-4 py-3 text-left hover:bg-muted sm:px-5", selected?.number === room.number && "bg-secondary hover:bg-secondary")}>
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-sm font-medium"><RoomPlate number={room.number} />{room.type}{gate.booking.roomNumber === room.number && <span className="text-xs font-normal text-muted-foreground">Current room</span>}</span>
                            <StatusBadge status={assessment.status} />
                          </span>
                          {assessment.reasons.length > 0 && <span className="mt-1.5 block text-xs text-muted-foreground">{assessment.reasons.join(" ")}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
              {unavailable.length > 0 && (
                <Panel title="Not available for this stay">
                  <ul className="grid gap-2">{unavailable.map(({ room, why }) => <li key={room.number} className="flex items-center gap-3 text-sm"><RoomPlate number={room.number} /><span className="text-muted-foreground">{why}</span></li>)}</ul>
                </Panel>
              )}
            </div>
          </div>
        )}
    </>
  );
}
