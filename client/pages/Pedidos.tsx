import React from "react";
import { api, ApiError } from "@/lib/api";
import { RequireUser } from "@/components/Guard";

interface DemoRequest {
  id: string;
  name: string;
  email: string;
  phone: string;
  store_name: string;
  city: string;
  message: string;
  email_status: string;
  created_at: string;
}

export default function Pedidos() {
  return (
    <RequireUser>
      <DemoList />
    </RequireUser>
  );
}

function emailStatusLabel(status: string) {
  if (status === "enviado") return "E-mail de aviso enviado.";
  if (status === "falhou") return "Pedido salvo. O envio do e-mail falhou.";
  return "Pedido salvo. O e-mail de aviso ainda não está configurado.";
}

function DemoList() {
  const [requests, setRequests] = React.useState<DemoRequest[] | null>(null);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    api<{ requests: DemoRequest[] }>("/api/admin/demo-requests")
      .then((data) => setRequests(data.requests))
      .catch((reason) => {
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar os pedidos.");
        setRequests([]);
      });
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <h1 className="font-display text-3xl">Pedidos de demonstração</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Visível só para quem entrou com o e-mail de ADMIN_EMAIL. O aviso por e-mail usa esse mesmo endereço, ou NOTIFY_EMAIL se estiver definido.
      </p>
      {error ? (
        <p className="mt-4 text-sm text-destructive">{error}</p>
      ) : !requests ? (
        <p className="mt-6 text-muted-foreground">Carregando…</p>
      ) : requests.length === 0 ? (
        <p className="mt-6 text-muted-foreground">Nenhum pedido ainda.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {requests.map((request) => (
            <li key={request.id} className="rounded-lg border bg-card p-3 text-sm">
              <p className="font-medium">{request.store_name}</p>
              <p>
                {request.name} · {request.email}
                {request.phone ? ` · ${request.phone}` : ""}
              </p>
              <p className="text-muted-foreground">
                {request.city} · {new Date(request.created_at).toLocaleString("pt-BR")}
              </p>
              {request.message && <p className="mt-1">{request.message}</p>}
              <p className="mt-1 text-muted-foreground">{emailStatusLabel(request.email_status)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
