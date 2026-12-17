import React from "react";
import { api, type SessionInfo } from "@/lib/api";

interface SessionContextValue {
  session: SessionInfo | null | undefined;
  refresh: () => Promise<void>;
  setSession: (session: SessionInfo | null) => void;
}

const SessionContext = React.createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<SessionInfo | null | undefined>(undefined);

  const refresh = React.useCallback(async () => {
    try {
      const data = await api<SessionInfo | { user: null }>("/api/auth/me");
      setSession("tenant" in data && data.user ? data : null);
    } catch {
      setSession(null);
    }
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <SessionContext.Provider value={{ session, refresh, setSession }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const value = React.useContext(SessionContext);
  if (!value) throw new Error("Sessão indisponível.");
  return value;
}
