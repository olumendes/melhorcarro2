import { placeKey } from "./numbers";

export interface LocationFields {
  cidade: string;
  cidadeUf: string;
  cidadeMl: string;
  cidadeCodigo: string;
}

interface CityMeta {
  uf: string;
  stateSlug: string;
  codigo?: string;
}

/** Cities the scrapers already know, plus state capitals so the city field is not stuck on Belo Horizonte. */
const CITIES: Record<string, CityMeta> = {
  bh: { uf: "mg", stateSlug: "minas-gerais", codigo: "2700" },
  "belo-horizonte": { uf: "mg", stateSlug: "minas-gerais", codigo: "2700" },
  contagem: { uf: "mg", stateSlug: "minas-gerais", codigo: "2922" },
  ibirite: { uf: "mg", stateSlug: "minas-gerais", codigo: "3148" },
  betim: { uf: "mg", stateSlug: "minas-gerais", codigo: "2707" },
  "nova-lima": { uf: "mg", stateSlug: "minas-gerais", codigo: "3422" },
  sabara: { uf: "mg", stateSlug: "minas-gerais", codigo: "3666" },
  "santa-luzia": { uf: "mg", stateSlug: "minas-gerais", codigo: "3691" },
  "joao-monlevade": { uf: "mg", stateSlug: "minas-gerais", codigo: "3246" },
  "sao-paulo": { uf: "sp", stateSlug: "sao-paulo" },
  campinas: { uf: "sp", stateSlug: "sao-paulo" },
  "rio-de-janeiro": { uf: "rj", stateSlug: "rio-de-janeiro" },
  curitiba: { uf: "pr", stateSlug: "parana" },
  "porto-alegre": { uf: "rs", stateSlug: "rio-grande-do-sul" },
  salvador: { uf: "ba", stateSlug: "bahia" },
  fortaleza: { uf: "ce", stateSlug: "ceara" },
  recife: { uf: "pe", stateSlug: "pernambuco" },
  brasilia: { uf: "df", stateSlug: "distrito-federal" },
  goiania: { uf: "go", stateSlug: "goias" },
  manaus: { uf: "am", stateSlug: "amazonas" },
  belem: { uf: "pa", stateSlug: "para" },
  vitoria: { uf: "es", stateSlug: "espirito-santo" },
  florianopolis: { uf: "sc", stateSlug: "santa-catarina" },
};

function citySlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const DEFAULT_LOCATION: LocationFields = {
  cidade: "belo-horizonte",
  cidadeUf: "mg-belo-horizonte",
  cidadeMl: "belo-horizonte-minas-gerais",
  cidadeCodigo: "2700",
};

/**
 * Keep cidadeUf, cidadeMl and cidadeCodigo aligned with the city the user typed.
 * Unknown cities stay in Minas Gerais, which is the scraper's default region.
 */
export function locationFromCity(cidade: string): LocationFields {
  const typed = cidade ?? "";
  const slug = citySlug(typed);
  if (!slug) {
    return { ...DEFAULT_LOCATION, cidade: typed };
  }

  const known = CITIES[slug];
  const city = slug === "bh" ? "belo-horizonte" : slug;
  if (!known) {
    return {
      cidade: typed,
      cidadeUf: `mg-${city}`,
      cidadeMl: `${city}-minas-gerais`,
      cidadeCodigo: "",
    };
  }

  return {
    cidade: typed,
    cidadeUf: `${known.uf}-${city}`,
    cidadeMl: `${city}-${known.stateSlug}`,
    cidadeCodigo: known.codigo || "",
  };
}

export function fallbackCityCode(cidade: unknown, explicitCode?: string): string {
  if (explicitCode && String(explicitCode).trim()) return String(explicitCode).trim();
  const key = placeKey(cidade);
  if (!key || key === "belohorizonte") return "2700";
  return "";
}
