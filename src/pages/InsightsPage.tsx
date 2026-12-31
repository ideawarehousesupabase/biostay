import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState, PageHeader, Panel, RoomPlate } from "@/components/shared";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { computeInsights } from "@/domain/insights";
import { formatDate } from "@/lib/format";
import { useAppState } from "@/store/store";

const axis = { tick: { fill: "var(--muted-foreground)", fontSize: 12 }, tickLine: false, axisLine: { stroke: "var(--border)" } };
const tooltip = { cursor: { fill: "var(--muted)" }, contentStyle: { borderRadius: 6, borderColor: "var(--border)", fontSize: 13 }, itemStyle: { color: "var(--foreground)" } };
const legendText = (value: string): ReactNode => <span className="text-xs text-foreground">{value}</span>;

export function InsightsPage() {
  const state = useAppState();
  const i = computeInsights(state);
  const outcomes = [...state.outcomes].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const metrics: [string, string, string][] = [
    ["Prepared rooms", String(i.preparedRooms), "Rooms with a verified protocol"],
    ["Completed protocols", String(i.completedProtocols), "Verified by a supervisor"],
    ["Protocol adherence", i.adherence === null ? "None yet" : `${i.adherence}%`, "Required tasks completed, all protocols"],
    ["Average satisfaction", i.averageRating === null ? "None yet" : `${i.averageRating.toFixed(1)} / 5`, `From ${outcomes.length} ${outcomes.length === 1 ? "stay" : "stays"}`],
    ["Fragrance and odour complaints", String(i.fragranceComplaints), "Reported in feedback"],
    ["Room change requests", String(i.roomChanges), "Reported in feedback"],
  ];
  return (
    <>
      <PageHeader title="Insights & Outcomes" description="How preparation is being completed and what guests said afterwards. Calculated from the records in this demonstration." />
      <dl className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map(([label, value, note]) => (
          <div key={label} className="flex flex-col rounded-lg border bg-card p-4">
            <dt className="order-2 mt-1 text-sm font-medium">{label}</dt><dd className="order-1 text-2xl font-semibold whitespace-nowrap">{value}</dd><dd className="order-3 mt-0.5 text-xs text-muted-foreground">{note}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Preparation tasks by type" description="Completed and still to do, across all protocols.">
          {i.tasksByType.length === 0 ? <EmptyState title="No preparation tasks yet" /> : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={i.tasksByType} layout="vertical" margin={{ left: 0, right: 16 }}>
                <CartesianGrid horizontal={false} stroke="var(--border)" />
                <XAxis type="number" allowDecimals={false} {...axis} />
                <YAxis type="category" dataKey="label" width={104} {...axis} />
                <Tooltip {...tooltip} />
                <Legend formatter={legendText} iconType="square" iconSize={10} itemSorter={null} />
                <Bar dataKey="completed" name="Completed" stackId="t" fill="var(--chart-done)" stroke="var(--card)" strokeWidth={2} maxBarSize={22} />
                <Bar dataKey="outstanding" name="Still to do" stackId="t" fill="var(--chart-open)" stroke="var(--card)" strokeWidth={2} maxBarSize={22} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>
        <Panel title="Guest satisfaction" description="Number of stays at each rating, from 1 (poor) to 5 (excellent).">
          {outcomes.length === 0 ? <EmptyState title="No feedback yet" /> : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={i.ratings} margin={{ top: 20, left: -24, right: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="rating" {...axis} />
                <YAxis allowDecimals={false} {...axis} />
                <Tooltip {...tooltip} labelFormatter={(r) => `Rating ${r}`} />
                <Bar dataKey="guests" name="Stays" fill="var(--chart-done)" maxBarSize={24} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="guests" position="top" fill="var(--foreground)" fontSize={12} formatter={(v) => (v ? v : "")} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>
      </div>
      <Panel title="Recent guest outcomes" flush>
        {outcomes.length === 0 ? <EmptyState title="No feedback yet">Guest feedback appears here after a stay.</EmptyState> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead className="pl-5">Guest</TableHead><TableHead>Room</TableHead><TableHead>Received</TableHead><TableHead>Rating</TableHead><TableHead>Preferences met</TableHead><TableHead>Odour reported</TableHead>
              <TableHead>Room change</TableHead><TableHead>Would rebook</TableHead><TableHead>Records</TableHead><TableHead className="pr-5">Comments</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {outcomes.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="pl-5"><Link to={`/profiles/${o.bookingRef}`} className="font-medium text-primary underline-offset-4 hover:underline">{state.bookings.find((b) => b.ref === o.bookingRef)?.guestName}</Link> <span className="text-xs text-muted-foreground">{o.bookingRef}</span></TableCell>
                  <TableCell><Link to={`/rooms/${o.roomNumber}`}><RoomPlate number={o.roomNumber} /></Link></TableCell>
                  <TableCell>{formatDate(o.submittedAt)}</TableCell>
                  <TableCell className="tabular-nums">{o.rating} / 5</TableCell>
                  <TableCell>{o.preferencesMet ? "Yes" : "No"}</TableCell>
                  <TableCell>{o.fragranceComplaint ? "Yes" : "No"}</TableCell>
                  <TableCell>{o.roomChangeRequested ? "Yes" : "No"}</TableCell>
                  <TableCell>{o.repeatBooking ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{o.protocolId ?? "No protocol needed"}<br />{o.releaseId}</TableCell>
                  <TableCell className="min-w-64 pr-5 whitespace-normal">{o.comments || <span className="text-muted-foreground">None</span>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </>
  );
}
