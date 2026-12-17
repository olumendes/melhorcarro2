const FIPE_ROOT = "https://parallelum.com.br/fipe/api/v1";
const cache = new Map<string, { at: number; body: unknown }>();
const TTL_MS = 12 * 60 * 60 * 1000;

export async function fetchFipe(path: string): Promise<unknown> {
  const key = path.startsWith("/") ? path : `/${path}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.body;

  const response = await fetch(`${FIPE_ROOT}${key}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`A consulta FIPE respondeu ${response.status}.`);
  }
  const body = await response.json();
  cache.set(key, { at: Date.now(), body });
  return body;
}

export function clearFipeCache() {
  cache.clear();
}
