export interface FipeOption {
  nome: string;
  codigo: string;
}

export interface FipeYear extends FipeOption {
  valor: string;
  codigoFipe: string;
  mesReferencia: string;
  ano: string;
  modelo: string;
}

export const FIPE_UPSTREAM = "https://api.tabelafipe.info/api/v1";
export const FIPE_SOURCE = "dados via tabelafipe.info (Tabela FIPE)";

type Row = Record<string, unknown>;

function list(value: unknown): Row[] {
  return Array.isArray(value) ? (value as Row[]) : [];
}

function text(value: unknown): string {
  return String(value ?? "").trim();
}

export function brandsFromTabela(payload: unknown): FipeOption[] {
  const data = payload as { brands?: unknown };
  return list(data?.brands)
    .map((brand) => ({ nome: text(brand.name), codigo: text(brand.slug) }))
    .filter((brand) => brand.nome && brand.codigo);
}

export function familiesFromTabela(payload: unknown): FipeOption[] {
  const data = payload as { families?: unknown };
  return list(data?.families)
    .map((family) => ({ nome: text(family.name), codigo: text(family.slug) }))
    .filter((family) => family.nome && family.codigo);
}

export function versionsFromTabela(payload: unknown): FipeOption[] {
  const data = payload as { versions?: unknown };
  return list(data?.versions)
    .map((version) => ({ nome: text(version.name), codigo: text(version.slug) }))
    .filter((version) => version.nome && version.codigo);
}

export function yearsFromTabela(payload: unknown): FipeYear[] {
  const data = payload as { years?: unknown; model_name?: unknown };
  const model = text(data?.model_name);
  return list(data?.years)
    .filter((year) => text(year.value_label) && !year.is_zero_km)
    .map((year) => {
      const ano = text(year.model_year);
      const fuel = text(year.fuel_name);
      return {
        nome: `${ano} · ${fuel} · ${text(year.value_label)}`,
        codigo: `${ano}-${fuel || "preco"}`,
        valor: text(year.value_label),
        codigoFipe: text(year.codigo_fipe),
        mesReferencia: FIPE_SOURCE,
        ano,
        modelo: text(year.model_name) || model,
      };
    });
}
