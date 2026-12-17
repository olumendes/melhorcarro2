import { Link } from "react-router-dom";
import React from "react";
import { Check } from "lucide-react";
import { FEATURES, PLAN } from "@shared/subscription";
import { api } from "@/lib/api";
import { MarketingLayout } from "@/components/MarketingLayout";
import { DemoForm } from "@/components/DemoForm";
import { Button } from "@/components/ui/button";

export default function Precos() {
  const [checkoutUrl, setCheckoutUrl] = React.useState<string | null>(null);

  React.useEffect(() => {
    api<{ checkoutUrl: string | null }>("/api/public/config")
      .then((config) => setCheckoutUrl(config.checkoutUrl))
      .catch(() => setCheckoutUrl(null));
  }, []);

  return (
    <MarketingLayout>
      <section className="mx-auto max-w-3xl px-4 py-14">
        <p className="text-sm font-medium uppercase tracking-wide text-primary">Preços</p>
        <h1 className="mt-2 font-display text-4xl">Um plano para a revenda inteira.</h1>
        <p className="mt-3 text-muted-foreground">
          Feito para lojas e revendas de seminovos no Brasil. Uma conta por loja, com o estoque separado das outras.
        </p>

        <article className="mt-8 rounded-2xl border bg-card p-6 shadow-sm">
          <h2 className="font-display text-3xl">{PLAN.name}</h2>
          <p className="mt-2 text-4xl font-semibold">
            {PLAN.priceLabel}
            <span className="text-base font-normal text-muted-foreground"> / {PLAN.intervalLabel}</span>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Teste de {PLAN.trialDays} dias. Depois, a assinatura segue pelo checkout da Hotmart.
          </p>
          <ul className="mt-5 space-y-2">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                {feature}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/criar-conta">Criar conta e testar</Link>
            </Button>
            {checkoutUrl && (
              <Button asChild variant="outline">
                <a href={checkoutUrl} target="_blank" rel="noreferrer">
                  Assinar na Hotmart
                </a>
              </Button>
            )}
            <Button asChild variant="ghost">
              <a href="#demonstracao">Peça uma demonstração</a>
            </Button>
          </div>
        </article>

        <div className="mt-10">
          <DemoForm />
        </div>
      </section>
    </MarketingLayout>
  );
}
