import React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import type { SessionInfo } from "@shared/types";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { MarketingLayout } from "@/components/MarketingLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Entrar() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setSession } = useSession();
  const [pending, setPending] = React.useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const session = await api<SessionInfo>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      setSession(session);
      navigate(params.get("next") || "/app");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <MarketingLayout>
      <form onSubmit={onSubmit} className="mx-auto grid max-w-md gap-4 px-4 py-16">
        <h1 className="font-display text-3xl">Entrar</h1>
        <p className="text-sm text-muted-foreground">
          Use o e-mail da loja. Ainda não tem conta? <Link className="underline" to="/criar-conta">Crie uma</Link>.
        </p>
        <div className="grid gap-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" name="email" type="email" required data-testid="login-email" autoComplete="username" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password">Senha</Label>
          <Input id="password" name="password" type="password" required data-testid="login-password" autoComplete="current-password" />
        </div>
        <Button type="submit" disabled={pending} data-testid="login-submit">
          {pending ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </MarketingLayout>
  );
}
