import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, tokens } from "./api";
import type { User } from "./types";

type Auth = {
  user: User | null | undefined; // undefined = still loading
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
};

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [hasToken, setHasToken] = useState(() => !!tokens.get());
  useEffect(() => {
    const sync = () => setHasToken(!!tokens.get());
    window.addEventListener("marginalia:auth", sync);
    window.addEventListener("storage", sync); // logout in another tab
    return () => {
      window.removeEventListener("marginalia:auth", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const me = useQuery({ queryKey: ["me"], queryFn: api.me, enabled: hasToken, retry: false, staleTime: 5 * 60_000 });

  const login = useCallback(async (email: string, password: string) => {
    const r = await api.login({ email, password });
    tokens.set(r.tokens);
    qc.setQueryData(["me"], r.user);
  }, [qc]);
  const signup = useCallback(async (email: string, password: string, name?: string) => {
    const r = await api.signup({ email, password, name });
    tokens.set(r.tokens);
    qc.setQueryData(["me"], r.user);
  }, [qc]);
  const logout = useCallback(() => {
    tokens.set(null);
    qc.clear();
  }, [qc]);

  const user = !hasToken ? null : me.isError ? null : me.data;
  return <Ctx.Provider value={{ user, login, signup, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
