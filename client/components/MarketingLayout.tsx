import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CarFront } from "lucide-react";
import { useSession } from "@/lib/session";
import { Button } from "@/components/ui/button";

export function MarketingLayout({ children }: { children: ReactNode }) {
  const { session } = useSession();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-display text-xl text-primary">
            <CarFront className="h-5 w-5" />
            MelhorCarro
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <Link to="/precos" className="px-3 py-2 text-muted-foreground hover:text-foreground">
              Preços
            </Link>
            {session ? (
              <Button asChild size="sm">
                <Link to="/app">Abrir estoque</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/entrar">Entrar</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/criar-conta">Criar conta</Link>
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:justify-between">
          <p>MelhorCarro · Belo Horizonte</p>
          <p>Ferramenta de estoque para lojas e revendas de seminovos.</p>
        </div>
      </footer>
    </div>
  );
}
