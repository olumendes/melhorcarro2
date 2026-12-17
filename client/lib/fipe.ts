import { api } from "@/lib/api";
import {
  FIPE_UPSTREAM,
  brandsFromTabela,
  familiesFromTabela,
  versionsFromTabela,
  yearsFromTabela,
  type FipeOption,
  type FipeYear,
} from "@shared/fipe";

async function load<T>(apiPath: string, upstreamPath: string, map: (payload: unknown) => T): Promise<T> {
  try {
    return await api<T>(apiPath);
  } catch {
    const response = await fetch(`${FIPE_UPSTREAM}${upstreamPath}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`A consulta FIPE respondeu ${response.status}.`);
    }
    return map(await response.json());
  }
}

export function loadBrands() {
  return load<FipeOption[]>("/api/fipe/carros/marcas", "/carros/marcas", brandsFromTabela);
}

export function loadFamilies(marca: string) {
  const slug = encodeURIComponent(marca);
  return load<FipeOption[]>(
    `/api/fipe/carros/marcas/${slug}/familias`,
    `/carros/${slug}/modelos`,
    familiesFromTabela,
  );
}

export function loadVersions(marca: string, familia: string) {
  const brand = encodeURIComponent(marca);
  const family = encodeURIComponent(familia);
  return load<FipeOption[]>(
    `/api/fipe/carros/marcas/${brand}/familias/${family}/versoes`,
    `/carros/${brand}/familia/${family}`,
    versionsFromTabela,
  );
}

export function loadYears(marca: string, versao: string) {
  const brand = encodeURIComponent(marca);
  const version = encodeURIComponent(versao);
  return load<FipeYear[]>(
    `/api/fipe/carros/marcas/${brand}/versoes/${version}/anos`,
    `/carros/${brand}/${version}/anos`,
    yearsFromTabela,
  );
}
