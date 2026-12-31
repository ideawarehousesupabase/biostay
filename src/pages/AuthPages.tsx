import { TriangleAlert } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Field, SelectField } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ROLES } from "@/domain/config";
import { canOpen } from "@/lib/access";
import { callApi, useAuth, type ApiError } from "@/store/auth";

function AuthLayout({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col justify-between gap-6 bg-primary p-6 text-primary-foreground lg:p-12">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-9 rounded-md ring-1 ring-white/30" />
          <span className="font-serif text-2xl">BioStay OS</span>
        </div>
        <div className="max-w-md">
          <p className="font-serif text-2xl leading-snug text-balance lg:text-4xl">Is this room ready for this guest?</p>
          <p className="mt-3 hidden text-sm text-white/80 lg:block">Match each arrival's comfort preferences to the room's preparation record, complete what is missing, and release the room with a supervisor's confirmation.</p>
        </div>
        <Link to="/guest" className="hidden w-fit text-sm underline underline-offset-4 lg:block">Staying with us? Open the guest pages</Link>
      </div>
      <main className="flex items-start justify-center p-6 lg:items-center lg:p-12">
        <div className="w-full max-w-md">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">{intro}</p>
          {children}
          <Link to="/guest" className="mt-6 inline-block text-sm text-primary underline underline-offset-4 lg:hidden">Staying with us? Open the guest pages</Link>
        </div>
      </main>
    </div>
  );
}

function ErrorNotice({ error }: { error: ApiError }) {
  return (
    <div role="alert" className="mb-5 flex gap-3 rounded-md bg-stop-bg p-3 text-sm text-stop-fg">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">{error.message}</p>
        {error.missing && (
          <>
            <p className="mt-1">Add these to the .env file, then restart the server:</p>
            <ul className="mt-1 list-disc pl-5 font-mono text-xs break-all">{error.missing.map((m) => <li key={m}>{m}</li>)}</ul>
          </>
        )}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { user, loading, signIn } = useAuth();
  const { state } = useLocation() as { state: { from?: string; registered?: boolean } | null };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  if (!loading && user) return <Navigate to={state?.from && canOpen(user.role, state.from) ? state.from : "/dashboard"} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return setError({ message: "Enter your email address and password." });
    setBusy(true);
    setError(await signIn(email, password));
    setBusy(false);
  }
  return (
    <AuthLayout title="Sign in" intro="Use your staff account to continue.">
      {state?.registered && !error && <p role="status" className="mb-5 rounded-md bg-ok-bg p-3 text-sm text-ok-fg">Account created. Sign in to continue.</p>}
      {error && <ErrorNotice error={error} />}
      <form onSubmit={submit} noValidate className="grid gap-4">
        <Field label="Email address">{(p) => <Input {...p} type="email" autoComplete="email" className="bg-card" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Field label="Password">{(p) => <Input {...p} type="password" autoComplete="current-password" className="bg-card" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">New to BioStay OS? <Link to="/register" className="font-medium text-primary underline underline-offset-4">Create account</Link></p>
    </AuthLayout>
  );
}

const EMPTY = { fullName: "", organisationName: "", email: "", role: "", password: "", confirmPassword: "" };
function validate(v: typeof EMPTY) {
  const errors: Partial<typeof EMPTY> = {};
  if (!v.fullName.trim()) errors.fullName = "Enter your full name.";
  if (!v.organisationName.trim()) errors.organisationName = "Enter your hotel or organisation name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) errors.email = "Enter a valid email address.";
  if (!v.role) errors.role = "Choose your role.";
  if (v.password.length < 8) errors.password = "Use at least 8 characters.";
  if (v.password !== v.confirmPassword) errors.confirmPassword = "The passwords do not match.";
  return errors;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof EMPTY) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const result = await callApi("register", values);
    setBusy(false);
    if (!result.error) return navigate("/login", { state: { registered: true } });
    setErrors(result.error.fields ?? {});
    setError(result.error);
  }
  const input = (key: keyof typeof EMPTY, label: string, type: string, autoComplete: string, hint?: string) => (
    <Field label={label} error={errors[key]} hint={hint}>
      {(p) => <Input {...p} type={type} autoComplete={autoComplete} className="bg-card" value={values[key]} onChange={(e) => set(key)(e.target.value)} />}
    </Field>
  );
  return (
    <AuthLayout title="Create account" intro="Your role decides which pages and actions you can use.">
      {error && <ErrorNotice error={error} />}
      <form onSubmit={submit} noValidate className="grid gap-4">
        {input("fullName", "Full name", "text", "name")}
        {input("organisationName", "Hotel or organisation name", "text", "organization")}
        {input("email", "Email address", "email", "email")}
        <SelectField label="Role" value={values.role} onChange={set("role")} options={ROLES} placeholder="Choose a role" error={errors.role} />
        {input("password", "Password", "password", "new-password", "At least 8 characters.")}
        {input("confirmPassword", "Confirm password", "password", "new-password")}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Creating account…" : "Create account"}</Button>
      </form>
      <p className="mt-5 text-sm text-muted-foreground">Already registered? <Link to="/login" className="font-medium text-primary underline underline-offset-4">Sign in</Link></p>
    </AuthLayout>
  );
}
