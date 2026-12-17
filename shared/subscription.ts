export const PLAN = {
  id: "revenda",
  name: "Revenda",
  priceCents: 14900,
  priceLabel: "R$ 149",
  intervalLabel: "mês",
  trialDays: 14,
  vehicleLimit: 5000,
} as const;

export const FEATURES = [
  "Estoque da própria loja, até 5.000 veículos",
  "Cadastro manual e importação de CSV ou Excel",
  "Filtros, curtidos e descartados",
  "Comparação lado a lado",
  "Ranking pelo que o cliente prioriza (km, potência, portas e ano)",
  "Referência de preço da tabela FIPE",
  "Exportação para Excel",
  "Dados separados por loja",
] as const;

export type SubscriptionStatus = "trial" | "active" | "past_due" | "canceled";

export function hasAccess(
  status: string,
  trialEndsAt: string | null | undefined,
  now = Date.now(),
): boolean {
  if (status === "active") return true;
  if (status === "trial") {
    if (!trialEndsAt) return false;
    const end = Date.parse(trialEndsAt);
    return Number.isFinite(end) && end > now;
  }
  return false;
}

export function statusLabel(
  status: string,
  access: boolean,
): string {
  if (status === "active") return "Assinatura ativa";
  if (status === "trial" && access) return "Período de teste";
  if (status === "trial") return "Teste encerrado";
  if (status === "past_due") return "Pagamento pendente";
  if (status === "canceled") return "Assinatura cancelada";
  return "Sem acesso";
}

export function trialEndsAtFromNow(now = Date.now()): string {
  return new Date(now + PLAN.trialDays * 24 * 60 * 60 * 1000).toISOString();
}
