import { parseLocaleInteger, extractYear, placeIncludes } from "./numbers";
import { parseMoneyToCents } from "./money";
import type { Vehicle } from "./types";

export interface InventoryFilters {
  q?: string;
  anoMin?: string;
  anoMax?: string;
  precoMin?: string;
  precoMax?: string;
  kmMax?: string;
  combustivel?: string;
  cambio?: string;
  cor?: string;
  situacao?: string;
  cidade?: string;
  somenteCurtidos?: boolean;
  ocultarDescartados?: boolean;
}

export interface FipeComparison {
  deltaCents: number;
  percent: number;
  label: string;
}

function includesFold(haystack: string, needle: string): boolean {
  return haystack
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .includes(
      needle
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase(),
    );
}

export function fipeComparison(
  priceCents: number | null | undefined,
  fipeCents: number | null | undefined,
): FipeComparison | null {
  if (priceCents == null || fipeCents == null || fipeCents <= 0) return null;
  const deltaCents = priceCents - fipeCents;
  const percent = (deltaCents / fipeCents) * 100;
  const abs = Math.abs(percent).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
  });
  let label = "Na faixa da FIPE";
  if (Math.abs(deltaCents) >= 100) {
    label = deltaCents < 0 ? `${abs}% abaixo da FIPE` : `${abs}% acima da FIPE`;
  }
  return { deltaCents, percent, label };
}

export function filterVehicles(
  vehicles: Vehicle[],
  filters: InventoryFilters,
): Vehicle[] {
  const q = (filters.q || "").trim();
  const anoMin = filters.anoMin ? extractYear(filters.anoMin) || Number(filters.anoMin) : null;
  const anoMax = filters.anoMax ? extractYear(filters.anoMax) || Number(filters.anoMax) : null;
  const precoMin = filters.precoMin ? parseMoneyToCents(filters.precoMin) : null;
  const precoMax = filters.precoMax ? parseMoneyToCents(filters.precoMax) : null;
  const kmMax = filters.kmMax ? parseLocaleInteger(filters.kmMax) : null;

  return vehicles.filter((car) => {
    if (filters.ocultarDescartados && car.ignored) return false;
    if (filters.somenteCurtidos && car.likes <= 0) return false;
    if (q) {
      const blob = [
        car.nome,
        car.marca,
        car.modelo,
        car.versao,
        car.descricao,
        car.localizacao,
        car.codigoFipe,
        car.cor,
      ].join(" ");
      if (!includesFold(blob, q)) return false;
    }
    const year = extractYear(car.ano) || extractYear(car.nome);
    if (anoMin && (!year || year < anoMin)) return false;
    if (anoMax && (!year || year > anoMax)) return false;
    if (precoMin != null && (car.valorCentavos == null || car.valorCentavos < precoMin)) {
      return false;
    }
    if (precoMax != null && (car.valorCentavos == null || car.valorCentavos > precoMax)) {
      return false;
    }
    if (kmMax != null && (car.kmNum == null || car.kmNum > kmMax)) return false;
    if (filters.combustivel && !includesFold(car.combustivel, filters.combustivel)) {
      return false;
    }
    if (filters.cambio && !includesFold(car.cambio, filters.cambio)) return false;
    if (filters.cor && !includesFold(car.cor, filters.cor)) return false;
    if (filters.situacao && !includesFold(car.situacao, filters.situacao)) return false;
    if (filters.cidade && !placeIncludes(car.localizacao, filters.cidade)) return false;
    return true;
  });
}
