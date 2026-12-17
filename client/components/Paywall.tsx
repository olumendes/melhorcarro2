import React from "react";
import { Link } from "react-router-dom";
import { PLAN, statusLabel } from "@shared/subscription";
import { api } from "@/lib/api";
import type { SessionInfo } from "@shared/types";
import { Button } from "@/components/ui/button";

export function Paywall({ session }: { session: SessionInfo }) {
  const [checkoutUrl, setCheckoutUrl] = React.useState<string | null>(null);
  const label = statusLabel(session.tenant.subscriptionStatus, session.access);

  React.useEffect(() => {
    api<{ checkoutUrl: string | null }>("/api/billing")
      .then((billing) => setCheckoutUrl(billing.checkoutUrl))
      .catch(() => setCheckoutUrl(null));
  }, []);

  return (
    <div className="mx-auto max-w-lg px-4 py-16" data-testid="paywall">
      <p className="text-sm font-medium text-primary">{session.tenant.name}</p>
      <h1 className="mt-2 font-display text-3xl">{label}</h1>
      <p className="mt-3 text-muted-foreground">
        O estoque, a comparação e a exportação ficam disponíveis com o {PLAN.name} ({PLAN.priceLabel}/{PLAN.intervalLabel})
        ou durante os {PLAN.trialDays} dias de teste.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        {checkoutUrl ? (
          <Button asChild>
            <a href={checkoutUrl} target="_blank" rel="noreferrer">
              Assinar na Hotmart
            </a>
          </Button>
        ) : (
          <p className="text-sm text-muted-foreground">
            O link de pagamento Hotmart ainda não foi configurado. Peça o acesso em uma demonstração.
          </p>
        )}
        <Button asChild variant="outline">
          <Link to="/precos">Ver o plano</Link>
        </Button>
      </div>
    </div>
  );
}
