import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import type { Actor, AppState, Role } from "@/domain/types";
import { dispatch } from "./store";

export interface User { id: string; fullName: string; organisationName: string; email: string; role: Role }
export interface ApiError { message: string; code?: string; missing?: string[]; fields?: Record<string, string> }

/** Calls the account server. Resolves to an error object instead of throwing. */
export async function callApi<T>(path: string, body?: unknown): Promise<{ data: T | null; error: ApiError | null }> {
  try {
    const res = await fetch(`/api/auth/${path}`, body === undefined ? undefined : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const raw = await res.text();
    // The account server always explains a failure in JSON. Anything else came from a proxy in front of it.
    const json = raw || !res.ok ? JSON.parse(raw) : null;
    return res.ok ? { data: json as T, error: null } : { data: null, error: json as ApiError };
  } catch {
    return { data: null, error: { code: "SERVER_UNREACHABLE", message: "The account server is not responding. Check that it is running, then try again." } };
  }
}

interface Auth { user: User | null; loading: boolean; signIn: (email: string, password: string) => Promise<ApiError | null>; signOut: () => Promise<void> }
const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    void callApi<{ user: User }>("me").then(({ data }) => { if (live) { setUser(data?.user ?? null); setLoading(false); } });
    return () => { live = false; };
  }, []);
  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await callApi<{ user: User }>("login", { email, password });
    if (data) setUser(data.user);
    return error;
  }, []);
  const signOut = useCallback(async () => {
    const { error } = await callApi("logout", {});
    if (error) toast.error(error.message);
    else setUser(null);
  }, []);
  return <AuthContext value={{ user, loading, signIn, signOut }}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
/** For pages that are only rendered to signed-in staff. */
export const useStaff = (): User => useAuth().user!;

/** Returns a function that runs an action as the signed-in person and reports the result. */
export function useAction() {
  const user = useStaff();
  return (action: (s: AppState, actor: Actor, now: Date) => AppState, success: string): boolean => {
    const error = dispatch((s, now) => action(s, { name: user.fullName, role: user.role }, now));
    if (error) toast.error(error);
    else toast.success(success);
    return !error;
  };
}
