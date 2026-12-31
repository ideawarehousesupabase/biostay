import { useState } from "react";
import { Field } from "@/components/shared";
import { StatusBadge } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { reviewComplaint } from "@/domain/actions";
import { COMPLAINT_CATEGORIES } from "@/domain/config";
import type { Complaint, Room } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import { useAction, useStaff } from "@/store/auth";

function ReviewForm({ room, complaint, onDone }: { room: Room; complaint: Complaint; onDone: () => void }) {
  const act = useAction();
  const [note, setNote] = useState("");
  return (
    <form className="mt-3 grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (act((s, actor, now) => reviewComplaint(s, actor, { roomNumber: room.number, complaintId: complaint.id, note }, now), "Complaint marked as reviewed")) onDone();
    }}>
      <Field label="What was checked or done?">{(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />}</Field>
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={!note.trim()}>Save review</Button><Button size="sm" type="button" variant="outline" onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

export function ComplaintList({ room, complaints }: { room: Room; complaints: Complaint[] }) {
  const { role } = useStaff();
  const [reviewing, setReviewing] = useState<string | null>(null);
  if (!complaints.length) return <p className="text-sm text-muted-foreground">None on record.</p>;
  return (
    <ul className="divide-y">
      {[...complaints].reverse().map((c) => (
        <li key={c.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">{COMPLAINT_CATEGORIES[c.category].label}</p>
            <StatusBadge status={c.resolvedAt ? "Reviewed" : "Supervisor review"} />
          </div>
          <p className="mt-1 text-sm">{c.description}</p>
          <p className="mt-1 text-xs text-muted-foreground">Reported {formatDateTime(c.reportedAt)} from stay {c.bookingRef}</p>
          {c.resolvedAt && <p className="mt-2 rounded-md bg-muted p-2 text-sm">{c.resolutionNote} <span className="text-xs text-muted-foreground">{c.resolvedBy}, {formatDateTime(c.resolvedAt)}</span></p>}
          {!c.resolvedAt && role === "Supervisor / Hotel Manager" && (reviewing === c.id
            ? <ReviewForm room={room} complaint={c} onDone={() => setReviewing(null)} />
            : <Button className="mt-3" size="sm" variant="outline" onClick={() => setReviewing(c.id)}>Review complaint</Button>)}
        </li>
      ))}
    </ul>
  );
}
