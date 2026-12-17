import {
  FIPE_UPSTREAM,
  brandsFromTabela,
  familiesFromTabela,
  versionsFromTabela,
  yearsFromTabela,
  type FipeOption,
  type FipeYear,
} from "../shared/fipe";
import type { SqlDb } from "./db";

const TTL_MS = 24 * 60 * 60 * 1000;

async function upstream(path: string): Promise<unknown> {
  const response = await fetch(`${FIPE_UPSTREAM}${path}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`A consulta FIPE respondeu ${response.status}.`);
  }
  return response.json();
}

async function cached<T>(db: SqlDb, key: string, load: () => Promise<T>): Promise<T> {
  const row = await db
    .prepare("SELECT body, fetched_at FROM fipe_cache WHERE cache_key = ?")
    .bind(key)
    .first<{ body: string; fetched_at: string }>();
  const fresh = row && Date.now() - Date.parse(row.fetched_at) < TTL_MS;
  if (row && fresh) return JSON.parse(row.body) as T;

  try {
    const body = await load();
    await db
      .prepare(
        `INSERT INTO fipe_cache (cache_key, body, fetched_at) VALUES (?, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET body = excluded.body, fetched_at = excluded.fetched_at`,
      )
      .bind(key, JSON.stringify(body), new Date().toISOString())
      .run();
    return body;
  } catch (error) {
    if (row?.body) return JSON.parse(row.body) as T;
    throw error;
  }
}

export async function fipeBrands(db: SqlDb): Promise<FipeOption[]> {
  return cached(db, "marcas", async () => brandsFromTabela(await upstream("/carros/marcas")));
}

export async function fipeFamilies(db: SqlDb, marca: string): Promise<FipeOption[]> {
  return cached(db, `familias:${marca}`, async () =>
    familiesFromTabela(await upstream(`/carros/${encodeURIComponent(marca)}/modelos`)),
  );
}

export async function fipeVersions(db: SqlDb, marca: string, familia: string): Promise<FipeOption[]> {
  return cached(db, `versoes:${marca}:${familia}`, async () =>
    versionsFromTabela(
      await upstream(`/carros/${encodeURIComponent(marca)}/familia/${encodeURIComponent(familia)}`),
    ),
  );
}

export async function fipeYears(db: SqlDb, marca: string, versao: string): Promise<FipeYear[]> {
  return cached(db, `anos:${marca}:${versao}`, async () =>
    yearsFromTabela(
      await upstream(`/carros/${encodeURIComponent(marca)}/${encodeURIComponent(versao)}/anos`),
    ),
  );
}

export function clearFipeCache() {
  // O cache fica no banco de cada requisição, não em memória do isolate.
}
