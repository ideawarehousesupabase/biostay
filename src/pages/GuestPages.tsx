import { CircleCheck } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Outlet, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { PassportCard } from "@/components/PassportCard";
import { Choice, EmptyState, Facts, Field, Panel } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitFeedback, submitPreferences } from "@/domain/actions";
import { HOTEL_NAME, PREFERENCE_KEYS, PREFERENCES } from "@/domain/config";
import { getPassport } from "@/domain/passport";
import { evaluateRelease } from "@/domain/release";
import type { Booking, PreferenceKey } from "@/domain/types";
import { formatDate } from "@/lib/format";
import { dispatch, useAppState, useNow } from "@/store/store";

export function GuestLayout() {
  return (
    <div className="min-h-svh">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <Link to="/guest" className="font-serif text-xl text-primary">{HOTEL_NAME}</Link>
          <span className="text-xs text-muted-foreground">Guest pages by BioStay OS</span>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-8"><Outlet /></main>
    </div>
  );
}

const Title = ({ children, intro }: { children: ReactNode; intro?: ReactNode }) => (
  <div className="mb-6"><h1 className="font-serif text-3xl text-balance">{children}</h1>{intro && <p className="mt-2 text-muted-foreground">{intro}</p>}</div>
);

function useBooking(): Booking | null {
  const { bookingRef = "" } = useParams();
  return useAppState().bookings.find((b) => b.ref === bookingRef.toUpperCase()) ?? null;
}
const BookingMissing = () => (
  <Panel><EmptyState title="Booking not found">
    <p>Check the reference in your confirmation email.</p>
    <Link to="/guest" className="mt-3 inline-block font-medium text-primary underline underline-offset-4">Enter your booking reference</Link>
  </EmptyState></Panel>
);

export function GuestStartPage() {
  const navigate = useNavigate();
  const { bookings } = useAppState();
  const [ref, setRef] = useState("");
  const [error, setError] = useState("");
  function submit(e: FormEvent) {
    e.preventDefault();
    const found = bookings.find((b) => b.ref === ref.trim().toUpperCase());
    if (!found) return setError(ref.trim() ? "We could not find that booking. Check the reference and try again." : "Enter your booking reference.");
    navigate(`/guest/${found.ref}`);
  }
  return (
    <>
      <Title intro="Tell us how you like your room, view your preparation record, or share feedback after your stay.">Welcome</Title>
      <Panel>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <Field label="Booking reference" error={error || undefined} hint="For the demonstration, try BS-2401.">{(p) => <Input {...p} autoCapitalize="characters" value={ref} onChange={(e) => { setRef(e.target.value); setError(""); }} />}</Field>
          <Button type="submit" className="w-fit">Continue</Button>
        </form>
      </Panel>
    </>
  );
}

export function GuestHomePage() {
  const state = useAppState();
  const now = useNow();
  const booking = useBooking();
  if (!booking) return <BookingMissing />;
  const profile = state.profiles.find((p) => p.bookingRef === booking.ref);
  const upcoming = booking.status === "Upcoming";
  const released = evaluateRelease(state, booking, now).status === "Approved";
  const links = [
    ...(upcoming ? [{ to: "preferences", title: "Comfort preferences", note: profile ? "Sent. You can still change them." : "Tell us how you like your room." }] : []),
    { to: "passport", title: "StayWell Passport", note: getPassport(state, booking.ref) ? "Your preparation record is ready." : "Available once your room is approved." },
    { to: "feedback", title: "Stay feedback", note: !upcoming ? "Received. Thank you." : released ? "Tell us how your stay went." : "Opens after your stay." },
  ];
  return (
    <>
      <Title intro={`${formatDate(booking.checkIn)} to ${formatDate(booking.checkOut)}, booking ${booking.ref}`}>Hello, {booking.guestName}</Title>
      <ul className="grid gap-3">
        {links.map((l) => <li key={l.to}><Link to={`/guest/${booking.ref}/${l.to}`} className="block rounded-lg border bg-card p-4 hover:border-primary"><span className="font-medium">{l.title}</span><span className="block text-sm text-muted-foreground">{l.note}</span></Link></li>)}
      </ul>
    </>
  );
}

function Done({ title, children, booking }: { title: string; children: ReactNode; booking: Booking }) {
  return (
    <Panel><div role="status"><EmptyState title={title} icon={CircleCheck}>
      <p>{children}</p>
      <Link to={`/guest/${booking.ref}`} className="mt-3 inline-block font-medium text-primary underline underline-offset-4">Back to your stay</Link>
    </EmptyState></div></Panel>
  );
}

const toggle = (list: PreferenceKey[], key: PreferenceKey, on: boolean) => (on ? [...list, key] : list.filter((k) => k !== key));

function PreferenceOptions({ keys, value, onToggle, describe }: { keys: PreferenceKey[]; value: PreferenceKey[]; onToggle: (key: PreferenceKey, on: boolean) => void; describe?: boolean }) {
  return (
    <div className="grid gap-2">
      {keys.map((k) => (
        <label key={k} className="flex cursor-pointer items-start gap-3 rounded-md border bg-card p-3 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-secondary">
          <Checkbox className="mt-0.5 bg-card" checked={value.includes(k)} onCheckedChange={(on) => onToggle(k, on === true)} />
          <span className="text-sm"><span className="font-medium">{PREFERENCES[k].label}</span>{describe && <span className="block text-muted-foreground">{PREFERENCES[k].description}</span>}</span>
        </label>
      ))}
    </div>
  );
}

export function GuestPreferencesPage() {
  const { profiles } = useAppState();
  const booking = useBooking();
  const [picked, setPicked] = useState<PreferenceKey[] | null>(null);
  const [sent, setSent] = useState(false);
  if (!booking) return <BookingMissing />;
  if (sent) return <Done booking={booking} title="Your preferences have been sent">Our team will match and prepare your room before you arrive.</Done>;
  if (booking.status === "Completed") return <Done booking={booking} title="This stay is complete">Preferences can no longer be changed for this booking.</Done>;
  const saved = profiles.find((p) => p.bookingRef === booking.ref)?.preferences ?? [];
  const value = picked ?? saved;
  function submit(e: FormEvent) {
    e.preventDefault();
    const preferences = PREFERENCE_KEYS.filter((k) => value.includes(k));
    const error = dispatch((s, now) => submitPreferences(s, { ref: booking!.ref, preferences }, now));
    if (error) toast.error(error); else setSent(true);
  }
  return (
    <>
      <Title intro="Choose anything that would make your room more comfortable. Please do not include medical information.">How would you like your room?</Title>
      <form onSubmit={submit} className="grid gap-6">
        <Panel title="Your booking"><Facts items={[["Guest name", booking.guestName], ["Booking reference", booking.ref], ["Check-in", formatDate(booking.checkIn)], ["Check-out", formatDate(booking.checkOut)]]} /></Panel>
        <fieldset><legend className="mb-3 font-semibold">Comfort preferences</legend><PreferenceOptions keys={PREFERENCE_KEYS} value={value} onToggle={(key, on) => setPicked((p) => toggle(p ?? saved, key, on))} describe /></fieldset>
        <div><Button type="submit" size="lg">{value.length ? "Send my preferences" : "Send with no preferences"}</Button></div>
      </form>
    </>
  );
}

export function GuestPassportPage() {
  const state = useAppState();
  const booking = useBooking();
  if (!booking) return <BookingMissing />;
  const passport = getPassport(state, booking.ref);
  if (!passport) return <Panel><EmptyState title="Your passport is not ready yet">It appears here once your room has been prepared and a supervisor has approved it for you.</EmptyState></Panel>;
  return <><h1 className="sr-only">StayWell Passport</h1><PassportCard passport={passport} /></>;
}

const YES_NO = [{ value: true, label: "Yes" }, { value: false, label: "No" }];

export function GuestFeedbackPage() {
  const state = useAppState();
  const now = useNow();
  const booking = useBooking();
  const [sent, setSent] = useState(false);
  const [tried, setTried] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [met, setMet] = useState<boolean | null>(null);
  const [unmet, setUnmet] = useState<PreferenceKey[]>([]);
  const [odour, setOdour] = useState<boolean | null>(null);
  const [change, setChange] = useState<boolean | null>(null);
  const [repeat, setRepeat] = useState<boolean | null>(null);
  const [comments, setComments] = useState("");
  if (!booking) return <BookingMissing />;
  if (sent) return <Done booking={booking} title="Thank you for your feedback">We have added it to the room's record so the team can act on it.</Done>;
  if (booking.status === "Completed") return <Done booking={booking} title="We already have your feedback">Thank you. Feedback can be sent once for each stay.</Done>;
  if (evaluateRelease(state, booking, now).status !== "Approved") return <Panel><EmptyState title="Feedback is not open yet">You can share feedback after your room has been released to you and your stay is over.</EmptyState></Panel>;

  const preferences = state.profiles.find((p) => p.bookingRef === booking.ref)?.preferences ?? [];
  const need = (v: unknown) => (tried && v === null ? "Choose an answer." : undefined);
  const unmetMissing = met === false && preferences.length > 0 && unmet.length === 0;
  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (rating === null || met === null || odour === null || change === null || repeat === null || unmetMissing) return;
    const error = dispatch((s, at) => submitFeedback(s, { ref: booking!.ref, rating, preferencesMet: met, unmetPreferences: unmet, fragranceComplaint: odour, roomChangeRequested: change, repeatBooking: repeat, comments }, at));
    if (error) toast.error(error); else setSent(true);
  }
  return (
    <>
      <Title intro="Your answers help us prepare this room better next time.">How was your stay?</Title>
      <form onSubmit={submit} className="grid gap-6">
        <Panel title="Your stay">
          <Facts items={[["Booking reference", booking.ref], ["Room", booking.roomNumber]]} />
          <p className="mt-4 text-xs text-muted-foreground">Demonstration note: sending feedback marks this stay as complete, whatever the check-out date.</p>
        </Panel>
        <Panel>
          <div className="grid gap-6">
            <Choice legend="How satisfied were you? (1 is poor, 5 is excellent)" value={rating} onChange={setRating} options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} error={need(rating)} />
            <Choice legend="Were your comfort preferences met?" value={met} onChange={setMet} options={YES_NO} error={need(met)} />
            {met === false && preferences.length > 0 && (
              <fieldset><legend className="mb-1.5 text-sm font-medium">Which were not met?</legend><PreferenceOptions keys={preferences} value={unmet} onToggle={(key, on) => setUnmet((u) => toggle(u, key, on))} />
                {tried && unmetMissing && <p className="mt-1.5 text-xs text-destructive">Choose at least one.</p>}</fieldset>
            )}
            <Choice legend="Did you notice an unwelcome fragrance or odour?" value={odour} onChange={setOdour} options={YES_NO} error={need(odour)} />
            <Choice legend="Did you ask to change room?" value={change} onChange={setChange} options={YES_NO} error={need(change)} />
            <Choice legend="Would you book with us again?" value={repeat} onChange={setRepeat} options={YES_NO} error={need(repeat)} />
            <Field label="Anything else? (optional)" hint="Please do not include medical information.">{(p) => <Textarea {...p} maxLength={500} value={comments} onChange={(e) => setComments(e.target.value)} />}</Field>
          </div>
        </Panel>
        <div><Button type="submit" size="lg">Send feedback</Button></div>
      </form>
    </>
  );
}
