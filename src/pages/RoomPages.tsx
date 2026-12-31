import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ComplaintList } from "@/components/ComplaintList";
import { Facts, Field, NotFound, PageHeader, Panel, RoomPlate, SelectField } from "@/components/shared";
import { ReadinessBadge, StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { updateRoom, type RoomPatch } from "@/domain/actions";
import { AMENITY_TYPES, BEDDING_TYPES, CLEANING_PRODUCTS, HOUSEKEEPING_STATUSES } from "@/domain/config";
import { upcomingGates } from "@/domain/insights";
import type { Room } from "@/domain/types";
import { formatAgo, formatDate, formatDateTime, fromInputValue, toInputValue } from "@/lib/format";
import { useAction, useStaff } from "@/store/auth";
import { useAppState, useNow } from "@/store/store";

export function RoomsPage() {
  const state = useAppState();
  const now = useNow();
  const navigate = useNavigate();
  const gates = upcomingGates(state, now);
  return (
    <>
      <PageHeader title="Room Health Twin" description="Each room's preparation record. A Clean room is not automatically ready for every guest: readiness depends on who it is allocated to." />
      <Panel flush>
        <Table>
          <TableHeader><TableRow>
            <TableHead className="pl-5">Room</TableHead><TableHead>Type</TableHead><TableHead>Housekeeping</TableHead><TableHead>Last cleaned</TableHead>
            <TableHead>Fragrance</TableHead><TableHead>Bedding</TableHead><TableHead className="pr-5">Guest readiness</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {state.rooms.map((r) => {
              const stays = gates.filter((g) => g.booking.roomNumber === r.number);
              return (
                <TableRow key={r.number} className="cursor-pointer" onClick={() => navigate(`/rooms/${r.number}`)}>
                  <TableCell className="pl-5"><Link to={`/rooms/${r.number}`} onClick={(e) => e.stopPropagation()}><RoomPlate number={r.number} /></Link></TableCell>
                  <TableCell>{r.type}</TableCell>
                  <TableCell><StatusBadge status={r.housekeepingStatus} /></TableCell>
                  <TableCell>{formatDateTime(r.lastCleanedAt)}</TableCell>
                  <TableCell>{r.fragranceApplied && r.lastFragranceAt ? `Applied ${formatAgo(r.lastFragranceAt, now)}` : "None applied"}</TableCell>
                  <TableCell>{r.beddingType}</TableCell>
                  <TableCell className="pr-5">
                    {stays.length === 0 ? <span className="text-muted-foreground">Not allocated</span>
                      : <div className="grid gap-1.5">{stays.map((g) => <span key={g.booking.ref} className="flex items-center gap-2"><ReadinessBadge gate={g} /><span className="text-xs text-muted-foreground">{g.booking.guestName}</span></span>)}</div>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Panel>
    </>
  );
}

const toForm = (r: Room) => ({
  housekeepingStatus: r.housekeepingStatus as string, cleaningProduct: r.cleaningProduct, lastCleanedAt: toInputValue(r.lastCleanedAt),
  fragranceApplied: r.fragranceApplied ? "Yes" : "No", lastFragranceAt: toInputValue(r.lastFragranceAt),
  ventilationMinutes: String(r.ventilationMinutes), ventilatedAt: toInputValue(r.ventilatedAt), beddingType: r.beddingType as string, amenityType: r.amenityType as string,
});
type Form = ReturnType<typeof toForm>;

/** Sends only what was edited: the inputs drop seconds, which would otherwise look like changes. */
function toPatch(initial: Form, form: Form): RoomPatch {
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(form) as (keyof Form)[]) {
    if (form[key] === initial[key]) continue;
    patch[key] = key.endsWith("At") ? fromInputValue(form[key])
      : key === "fragranceApplied" ? form[key] === "Yes"
      : key === "ventilationMinutes" ? (form[key].trim() ? Number(form[key]) : Number.NaN) : form[key];
  }
  return patch as RoomPatch;
}

function RoomForm({ room, onDone }: { room: Room; onDone: () => void }) {
  const act = useAction();
  const [initial] = useState(() => toForm(room));
  const [form, setForm] = useState(initial);
  const set = (key: keyof Form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const latest = toInputValue(new Date().toISOString());
  function save(e: FormEvent) {
    e.preventDefault();
    const patch = toPatch(initial, form);
    if (!Object.keys(patch).length) { toast.info("Nothing was changed"); return onDone(); }
    if (patch.lastCleanedAt === null) return void toast.error("Enter the date and time the room was last cleaned.");
    if (act((s, actor, now) => updateRoom(s, actor, { roomNumber: room.number, patch }, now), `Room ${room.number} updated`)) onDone();
  }
  const time = (key: "lastCleanedAt" | "lastFragranceAt" | "ventilatedAt", label: string, hint?: string) => (
    <Field label={label} hint={hint}>{(p) => <Input {...p} type="datetime-local" max={latest} value={form[key]} onChange={(e) => set(key)(e.target.value)} />}</Field>
  );
  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
      <SelectField label="Housekeeping status" value={form.housekeepingStatus} onChange={set("housekeepingStatus")} options={HOUSEKEEPING_STATUSES} />
      {time("lastCleanedAt", "Last cleaned")}
      <SelectField label="Cleaning product used" value={form.cleaningProduct} onChange={set("cleaningProduct")} options={CLEANING_PRODUCTS.map((p) => p.name)} hint="A scented product is recorded as fragrance use." className="sm:col-span-2" />
      <SelectField label="Fragrance applied" value={form.fragranceApplied} onChange={set("fragranceApplied")} options={["Yes", "No"]} />
      {time("lastFragranceAt", "Last fragrance application", "Leave blank if none.")}
      <Field label="Ventilation (minutes)">{(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={1440} step={1} value={form.ventilationMinutes} onChange={(e) => set("ventilationMinutes")(e.target.value)} />}</Field>
      {time("ventilatedAt", "Ventilation finished", "Only counts if it is after the last clean.")}
      <SelectField label="Bedding" value={form.beddingType} onChange={set("beddingType")} options={BEDDING_TYPES} />
      <SelectField label="Amenities" value={form.amenityType} onChange={set("amenityType")} options={AMENITY_TYPES} />
      <div className="flex gap-2 sm:col-span-2"><Button type="submit">Save room record</Button><Button type="button" variant="outline" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

export function RoomDetailPage() {
  const { roomNumber = "" } = useParams();
  const state = useAppState();
  const now = useNow();
  const { role } = useStaff();
  const [editing, setEditing] = useState(false);
  const room = state.rooms.find((r) => r.number === roomNumber);
  if (!room) return <NotFound what="Room" back={{ to: "/rooms", label: "Back to rooms" }} />;
  const stays = upcomingGates(state, now).filter((g) => g.booking.roomNumber === room.number);
  const history = [...room.history].reverse().sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <PageHeader back={{ to: "/rooms", label: "Room Health Twin" }} title={<span className="flex items-center gap-3"><RoomPlate number={room.number} size="lg" />{room.type}</span>}>
        {role === "Housekeeping Staff" && !editing && <Button onClick={() => setEditing(true)}>Update room record</Button>}
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <Panel title={editing ? "Update room record" : "Current record"} action={<StatusBadge status={room.housekeepingStatus} />}>
            {editing ? <RoomForm room={room} onDone={() => setEditing(false)} /> : (
              <Facts className="lg:grid-cols-3" items={[
                ["Room number", room.number], ["Room type", room.type], ["Housekeeping status", room.housekeepingStatus],
                ["Cleaning product used", room.cleaningProduct],
                ["Last cleaned", `${formatDateTime(room.lastCleanedAt)} (${formatAgo(room.lastCleanedAt, now)})`],
                ["Fragrance applied", room.fragranceApplied ? "Yes" : "No"],
                ["Last fragrance application", room.lastFragranceAt ? `${formatDateTime(room.lastFragranceAt)} (${formatAgo(room.lastFragranceAt, now)})` : "None recorded"],
                ["Odour check", room.odourCheckedAt ? `Clear, ${formatDateTime(room.odourCheckedAt)}` : "None recorded"],
                ["Ventilation", room.ventilatedAt ? `${room.ventilationMinutes} minutes, finished ${formatDateTime(room.ventilatedAt)}` : "None recorded"],
                ["Bedding", room.beddingType], ["Amenities", room.amenityType], ["Designated quiet room", room.quietRoom ? "Yes" : "No"],
                ["Supervisor sign-off", room.signOff ? `${room.signOff.by}, ${formatDateTime(room.signOff.at)}` : "Not signed off since the last change"],
              ]} />
            )}
          </Panel>
          <Panel title="Comfort complaints" description="Unresolved complaints are taken into account when this room is assessed for a guest they are relevant to."><ComplaintList room={room} complaints={room.complaints} /></Panel>
          <Panel title="Preparation history">
            <ol className="space-y-4 border-l pl-5">
              {history.map((h, i) => (
                <li key={`${h.at}-${i}`} className="relative">
                  <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full border-2 border-card bg-primary" aria-hidden />
                  <p className="text-sm">{h.activity}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(h.at)}, {h.by}</p>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        <Panel title="Readiness by guest" description="Separate from housekeeping status." className="self-start">
          {stays.length === 0 ? <p className="text-sm text-muted-foreground">This room is not allocated to an upcoming guest.</p> : (
            <ul className="divide-y">
              {stays.map((g) => (
                <li key={g.booking.ref} className="py-3 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium">{g.booking.guestName}</p>
                  <p className="mb-2 text-xs text-muted-foreground">{g.booking.ref}, arriving {formatDate(g.booking.checkIn)}</p>
                  <ReadinessBadge gate={g} />
                  {g.stage !== "approved" && <p className="mt-2 text-sm">{g.reasons[0]}</p>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
