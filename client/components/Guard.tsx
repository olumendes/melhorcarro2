import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CarFront } from "lucide-react";
import { statusLabel } from "@shared/subscription";
import { useSession } from "@/lib/session";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Paywall } from "@/components/Paywall";

export function AppHeader() {
  const { session, setSession } = useSession();
  const navigate = useNavigate();

  async function logout() {
    await api("/api/auth/logout", { method: "POST" });
    setSession(null);
    navigate("/");
  }

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Link to="/app" className="flex items-center gap-2 font-display text-xl text-primary">
          <CarFront className="h-5 w-5" />
          MelhorCarro
        </Link>
        <div className="flex items-center gap-2 text-sm">
          <Link to="/app" className="hidden px-2 text-muted-foreground hover:text-foreground sm:inline">
            Estoque
          </Link>
          <Link to="/app/ranking" className="hidden px-2 text-muted-foreground hover:text-foreground sm:inline">
            Ranking
          </Link>
          {session?.user.isAdmin && (
            <Link to="/app/pedidos" className="hidden px-2 text-muted-foreground hover:text-foreground sm:inline">
              Pedidos
            </Link>
          )}
          {session && (
            <span className="hidden text-muted-foreground md:inline">
              {session.tenant.name} · {statusLabel(session.tenant.subscriptionStatus, session.access)}
            </span>
          )}
          <Button variant="outline" size="sm" onClick={logout}>
            Sair
          </Button>
        </div>
      </div>
    </header>
  );
}

export function RequireAccess({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (session === null) {
      navigate(`/entrar?next=${encodeURIComponent(location.pathname)}`, { replace: true });
    }
  }, [session, navigate, location.pathname]);

  if (session === undefined) return <p className="p-8 text-muted-foreground">Carregando…</p>;
  if (!session) return null;
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      {session.access ? children : <Paywall session={session} />}
    </div>
  );
}

export function RequireUser({ children }: { children: React.ReactNode }) {
  const { session } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (session === null) {
      navigate(`/entrar?next=${encodeURIComponent(location.pathname)}`, { replace: true });
    }
  }, [session, navigate, location.pathname]);

  if (session === undefined || !session) {
    return <p className="p-8 text-muted-foreground">Carregando…</p>;
  }
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      {children}
    </div>
  );
}
