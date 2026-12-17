import React from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DemoForm() {
  const [pending, setPending] = React.useState(false);
  const [sent, setSent] = React.useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    try {
      await api("/api/demo-requests", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone"),
          storeName: form.get("storeName"),
          city: form.get("city"),
          message: form.get("message"),
        }),
      });
      setSent(true);
      event.currentTarget.reset();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <p className="rounded-lg border bg-card p-4 text-sm" data-testid="demo-success">
        Recebemos seu pedido. Vamos responder no e-mail informado para combinar a demonstração.
      </p>
    );
  }

  return (
    <form id="demonstracao" onSubmit={onSubmit} className="grid gap-3 rounded-xl border bg-card p-5 shadow-sm">
      <div>
        <h2 className="font-display text-2xl">Peça uma demonstração</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Conte da sua loja. Sem compromisso e sem cartão.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" name="name" required />
        <Field label="E-mail" name="email" type="email" required />
        <Field label="Telefone" name="phone" />
        <Field label="Nome da loja" name="storeName" required />
        <Field label="Cidade" name="city" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="message">Mensagem</Label>
        <textarea
          id="message"
          name="message"
          className="min-h-24 rounded-md border bg-background px-3 py-2 text-sm"
          placeholder="Quantos seminovos vocês têm em estoque?"
        />
      </div>
      <Button type="submit" disabled={pending} data-testid="demo-submit">
        {pending ? "Enviando…" : "Peça uma demonstração"}
      </Button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} required={required} />
    </div>
  );
}
