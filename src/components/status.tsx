import { ArrowLeftRight, Ban, CircleCheck, CircleDashed, ClipboardCheck, Paintbrush, ShieldAlert, type LucideIcon } from "lucide-react";
import type { SuitabilityStatus } from "@/domain/assess";
import { STAGE_LABEL, type Gate, type GateStatus } from "@/domain/release";
import type { HousekeepingStatus, ProtocolStatus } from "@/domain/types";
import { cn } from "cn";

type Tone = "ok" | "prep" | "stop" | "review" | "info" | "neutral";
const TONES: Record<Tone, [LucideIcon, string]> = {
  ok: [CircleCheck, "bg-ok-bg text-ok-fg"],
  prep: [Paintbrush, "bg-prep-bg text-prep-fg"],
  stop: [Ban, "bg-stop-bg text-stop-fg"],
  review: [ShieldAlert, "bg-review-bg text-review-fg"],
  info: [ClipboardCheck, "bg-info-bg text-info-fg"],
  neutral: [CircleDashed, "bg-muted text-muted-foreground"],
};

type Known = GateStatus | SuitabilityStatus | ProtocolStatus | HousekeepingStatus | (typeof STAGE_LABEL)[keyof typeof STAGE_LABEL];
const TONE_OF: Record<string, Tone> = {
  Approved: "ok", Suitable: "ok", Verified: "ok", Clean: "ok",
  "Preparation Required": "prep", "Preparation required": "prep", "In Progress": "prep", "Cleaning In Progress": "prep",
  Blocked: "stop", "Out of Service": "stop", "Withheld by supervisor": "stop", "Needs Cleaning": "stop",
  Escalated: "review", "Supervisor review": "review",
  "Awaiting Verification": "info", "Awaiting verification": "info",
  "Reassignment Recommended": "prep", "Reassignment recommended": "prep",
};
const ICON_OF: Record<string, LucideIcon> = { "Reassignment Recommended": ArrowLeftRight, "Reassignment recommended": ArrowLeftRight, Reassigned: ArrowLeftRight };

export function StatusBadge({ status, className }: { status: Known | string; className?: string }) {
  const [ToneIcon, classes] = TONES[TONE_OF[status] ?? "neutral"];
  const Icon = ICON_OF[status] ?? ToneIcon;
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap", classes, className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />{status}
    </span>
  );
}
export const ReadinessBadge = ({ gate }: { gate: Gate }) => <StatusBadge status={STAGE_LABEL[gate.stage]} />;
