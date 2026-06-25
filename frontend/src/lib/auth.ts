import { useEffect, useState } from "react";
import { supabase } from "../integrations/client";
import type { Session, User } from "@supabase/supabase-js";

export interface AuthState {
  loading: boolean;
  user: User | null;
  session: Session | null;
  isAdmin: boolean;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({
    loading: true,
    user: null,
    session: null,
    isAdmin: false,
  });

  useEffect(() => {
    let cancelled = false;

    async function loadRole(user: User | null, session: Session | null) {
      if (!user) {
        if (!cancelled) setState({ loading: false, user: null, session: null, isAdmin: false });
        return;
      }
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);
      if (cancelled) return;
      const isAdmin = (data ?? []).some((r) => r.role === "admin");
      setState({ loading: false, user, session, isAdmin });
    }

    supabase.auth.getSession().then(({ data }) => {
      void loadRole(data.session?.user ?? null, data.session ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED" || event === "INITIAL_SESSION") return;
      void loadRole(session?.user ?? null, session ?? null);
    });

    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}

export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return input.startsWith("+") ? input : `+${digits}`;
}