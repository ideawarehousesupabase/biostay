import { Check, ChevronLeft, Inbox, X, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "cn";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PREFERENCES } from "@/domain/config";
import type { PreferenceKey } from "@/domain/types";

export function PageHeader({ title, description, back, children }: { title: ReactNode; description?: ReactNode; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-3xl">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden />{back.label}
          </Link>
        )}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, description, action, children, className, flush }: { title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <Card className={cn("gap-0 overflow-hidden py-0 shadow-none", className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-semibold">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-4 sm:p-5"}>{children}</div>
    </Card>
  );
}

/** A room number styled like the plate on a hotel door. */
export function RoomPlate({ number, size = "sm" }: { number: string | null; size?: "sm" | "lg" }) {
  if (!number) return <span className="text-muted-foreground">Not allocated</span>;
  return (
    <span className={cn("inline-flex items-center justify-center rounded-sm bg-primary font-semibold text-primary-foreground tabular-nums ring-1 ring-white/40 ring-inset",
      size === "lg" ? "h-10 min-w-14 px-3 text-lg" : "h-6 min-w-10 px-1.5 text-xs")}>
      <span className="sr-only">Room </span>{number}
    </span>
  );
}

export function PreferenceChips({ preferences }: { preferences?: PreferenceKey[] }) {
  if (!preferences) return <span className="text-muted-foreground">Not submitted</span>;
  if (!preferences.length) return <span className="text-muted-foreground">No particular preferences</span>;
  return (
    <ul className="flex flex-wrap gap-1">
      {preferences.map((p) => <li key={p} className="rounded-sm bg-secondary px-2 py-0.5 text-xs whitespace-nowrap text-secondary-foreground">{PREFERENCES[p].label}</li>)}
    </ul>
  );
}

export function EmptyState({ title, children, icon: Icon = Inbox }: { title: string; children?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <Icon className="mb-3 size-6 text-muted-foreground" aria-hidden />
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function NotFound({ what, back }: { what: string; back: { to: string; label: string } }) {
  return (
    <Panel>
      <EmptyState title={`${what} not found`}>
        <p>Check the reference and try again.</p>
        <Link to={back.to} className="mt-3 inline-block font-medium text-primary underline underline-offset-4">{back.label}</Link>
      </EmptyState>
    </Panel>
  );
}

export function CheckList({ items }: { items: { key: string; label: string; met: boolean; detail: string }[] }) {
  return (
    <ul className="divide-y">
      {items.map((c) => (
        <li key={c.key} className="flex gap-3 py-3 first:pt-0 last:pb-0">
          <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full", c.met ? "bg-ok-bg text-ok-fg" : "bg-stop-bg text-stop-fg")}>
            {c.met ? <Check className="size-3.5" aria-label="Met" /> : <X className="size-3.5" aria-label="Not met" />}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium">{c.label}</p>
            <p className="text-sm text-muted-foreground">{c.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Reasons({ reasons }: { reasons: string[] }) {
  return <ul className="list-disc space-y-1 pl-5 text-sm">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>;
}

export function ProgressLine({ done, total, percent }: { done: number; total: number; percent: number }) {
  return (
    <div className="flex min-w-32 items-center gap-2">
      <Progress value={percent} className="h-1.5" aria-label={`${done} of ${total} tasks complete`} />
      <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{done} of {total}</span>
    </div>
  );
}

export function Facts({ items, className }: { items: [label: string, value: ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4 sm:grid-cols-2", className)}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-0.5 text-sm font-medium break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; className?: string; children: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>{note}</p>}
    </div>
  );
}

export function SelectField({ label, value, onChange, options, error, hint, placeholder, className }: {
  label: string; value: string; onChange: (value: string) => void; options: readonly (string | { value: string; label: string })[];
  error?: string; hint?: string; placeholder?: string; className?: string;
}) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(props) => (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger {...props} className="w-full bg-card"><SelectValue placeholder={placeholder} /></SelectTrigger>
          <SelectContent>
            {options.map((o) => {
              const option = typeof o === "string" ? { value: o, label: o } : o;
              return <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>;
            })}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}

/** Radio buttons drawn as a row of segments. */
export function Choice<T extends string | number | boolean>({ legend, value, onChange, options, error }: { legend: string; value: T | null; onChange: (value: T) => void; options: { value: T; label: string }[]; error?: string }) {
  const name = useId();
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label key={String(o.value)} className="flex min-w-12 cursor-pointer items-center justify-center rounded-md border border-input bg-card px-4 py-2 text-sm font-medium has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
            <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />{o.label}
          </label>
        ))}
      </div>
      {error && <p id={`${name}-error`} className="mt-1.5 text-xs text-destructive">{error}</p>}
    </fieldset>
  );
}
