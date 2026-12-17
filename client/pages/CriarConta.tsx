import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { PLAN } from "@shared/subscription";
import type { SessionInfo } from "@shared/types";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { MarketingLayout } from "@/components/MarketingLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function CriarConta() {
  const navigate = useNavigate();
  const { setSession } = useSession();
  const [pending, setPending] = React.useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      const session = await api<SessionInfo>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          storeName: form.get("storeName"),
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      setSession(session);
      navigate("/app");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar a conta.");
    } finally {
      setPending(false);
    }
  }

  return (
    <MarketingLayout>
      <form onSubmit={onSubmit} className="mx-auto grid max-w-md gap-4 px-4 py-16">
        <h1 className="font-display text-3xl">Criar conta da loja</h1>
        <p className="text-sm text-muted-foreground">
          O teste dura {PLAN.trialDays} dias. Depois, a assinatura {PLAN.name} fica {PLAN.priceLabel} por {PLAN.intervalLabel}. Já tem conta? <Link className="underline" to="/entrar">Entrar</Link>.
        </p>
        <Field label="Seu nome" name="name" />
        <Field label="Nome da loja" name="storeName" />
        <Field label="E-mail" name="email" type="email" />
        <Field label="Senha" name="password" type="password" />
        <Button type="submit" disabled={pending} data-testid="register-submit">
          {pending ? "Criando…" : "Começar o teste"}
        </Button>
      </form>
    </MarketingLayout>
  );
}

function Field({ label, name, type = "text" }: { label: string; name: string; type?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required minLength={type === "password" ? 8 : 2} />
    </div>
  );
}
