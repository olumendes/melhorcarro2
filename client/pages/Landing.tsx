import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { FEATURES, PLAN } from "@shared/subscription";
import { fipeComparison } from "@shared/inventory";
import { parseMoneyToCents } from "@shared/money";
import { CENTRO_SAMPLE } from "@shared/samples";
import { MarketingLayout } from "@/components/MarketingLayout";
import { DemoForm } from "@/components/DemoForm";
import { Button } from "@/components/ui/button";

export default function Landing() {
  return (
    <MarketingLayout>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-primary">
            Para lojas de seminovos
          </p>
          <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">
            O estoque da sua revenda, organizado para precificar e vender.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">
            Cadastre os carros da loja ou importe a planilha. Filtre, compare com a tabela FIPE,
            ranqueie pelo que o cliente prioriza e exporte a lista. Os dados de cada revenda ficam separados.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href="#demonstracao">Peça uma demonstração</a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/precos">Ver o plano de {PLAN.priceLabel}</Link>
            </Button>
          </div>
        </div>
        <Preview />
      </section>

      <section className="border-y bg-card">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 md:grid-cols-3">
          {[
            ["Seu estoque, não o dos portais", "A fonte é o pátio da loja: cadastro manual ou CSV/Excel. Não coletamos anúncios de terceiros."],
            ["Preço contra a FIPE", "Veja na hora se o pedido está abaixo ou acima da referência, antes da conversa com o cliente."],
            ["Ranking do que importa", "Pese quilometragem, potência, portas e ano. O carro que melhor encaixa sobe na lista."],
          ].map(([title, text]) => (
            <article key={title}>
              <h2 className="font-display text-2xl">{title}</h2>
              <p className="mt-2 text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-14 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl">Plano {PLAN.name}</h2>
          <p className="mt-2 text-4xl font-semibold">
            {PLAN.priceLabel}
            <span className="text-base font-normal text-muted-foreground"> / {PLAN.intervalLabel}</span>
          </p>
          <p className="mt-2 text-muted-foreground">
            {PLAN.trialDays} dias de teste ao criar a conta. A cobrança é feita na Hotmart, por link de pagamento.
          </p>
          <ul className="mt-5 space-y-2">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 text-primary" />
                {feature}
              </li>
            ))}
          </ul>
          <Button asChild className="mt-6" variant="outline">
            <Link to="/criar-conta">Começar o teste</Link>
          </Button>
        </div>
        <DemoForm />
      </section>
    </MarketingLayout>
  );
}

function Preview() {
  const cars = CENTRO_SAMPLE.slice(0, 3);
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between text-sm">
        <span className="font-medium">Revenda Centro BH</span>
        <span className="text-muted-foreground">exemplo</span>
      </div>
      <div className="space-y-2">
        {cars.map((car) => {
          const comparison = fipeComparison(
            parseMoneyToCents(car.valor),
            parseMoneyToCents(car.precoFipe),
          );
          return (
            <div key={car.nome} className="rounded-lg border px-3 py-2">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium">{car.nome}</p>
                <p>{car.valor}</p>
              </div>
              <p className="text-sm text-muted-foreground">
                {car.km} · {car.localizacao}
              </p>
              {comparison && <p className="text-sm text-primary">{comparison.label}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
