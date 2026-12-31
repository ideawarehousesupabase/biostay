import { Check } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { PASSPORT_DISCLAIMER } from "@/domain/config";
import type { Passport } from "@/domain/types";
import { formatDateTime } from "@/lib/format";

export function PassportCard({ passport }: { passport: Passport }) {
  const url = `${window.location.origin}/guest/${passport.bookingRef}/passport`;
  return (
    <article aria-label="StayWell Passport" className="mx-auto w-full max-w-lg overflow-hidden rounded-xl border bg-card shadow-sm">
      <header className="bg-primary px-6 pt-5 pb-6 text-primary-foreground">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex items-center gap-2"><img src="/favicon.svg" alt="" className="size-6 rounded-sm ring-1 ring-white/30" />BioStay OS</span>
          <span className="tabular-nums">{passport.id}</span>
        </div>
        <h2 className="mt-6 font-serif text-3xl">StayWell Passport</h2>
        <p className="mt-1 text-sm text-white/85">{passport.hotelName}</p>
        <dl className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div><dt className="text-xs text-white/75">Room</dt><dd className="font-serif text-5xl leading-none tabular-nums">{passport.roomNumber}</dd></div>
          <div><dt className="text-xs text-white/75">Guest</dt><dd className="font-medium">{passport.guestName}</dd></div>
          <div><dt className="text-xs text-white/75">Booking</dt><dd className="font-medium tabular-nums">{passport.bookingRef}</dd></div>
        </dl>
      </header>
      <div className="grid gap-6 p-6">
        {passport.confirmations.length > 0 && (
          <section>
            <h3 className="mb-3 font-semibold">Confirmed for your stay</h3>
            <ul className="grid gap-2.5">
              {passport.confirmations.map((c) => (
                <li key={c.preference} className="flex items-start gap-3 text-sm">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-ok-bg text-ok-fg"><Check className="size-3.5" aria-hidden /></span>
                  <span><span className="font-medium">{c.text}</span><span className="block text-xs text-muted-foreground">{c.basis}</span></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="mb-3 font-semibold">Completed preparation</h3>
          {passport.activities.length === 0 ? <p className="text-sm text-muted-foreground">Your room already matched your preferences, so no extra preparation was needed.</p> : (
            <ol className="grid gap-3">
              {passport.activities.map((a) => <li key={a.type} className="text-sm"><span className="font-medium">{a.title}</span><span className="block text-xs text-muted-foreground">{a.recorded}, {formatDateTime(a.completedAt)}</span></li>)}
            </ol>
          )}
        </section>
        <section className="flex items-end justify-between gap-6 border-t pt-5">
          <dl className="grid gap-3 text-sm">
            <div><dt className="text-xs text-muted-foreground">Prepared</dt><dd className="font-medium">{formatDateTime(passport.preparedAt)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Verified by</dt><dd className="font-medium">{passport.supervisorName}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Release status</dt><dd className="font-medium">Approved, {formatDateTime(passport.releasedAt)}</dd></div>
          </dl>
          <QRCodeSVG value={url} size={104} fgColor="#0f5552" title={`QR code for booking ${passport.bookingRef}`} className="shrink-0" />
        </section>
        <p className="border-t pt-4 text-xs text-muted-foreground">{PASSPORT_DISCLAIMER}</p>
      </div>
    </article>
  );
}
