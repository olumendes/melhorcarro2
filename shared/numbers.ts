/**
 * Parse integers typed the way Brazilian listings and filters are written.
 * "20.000", "R$ 20.000,50" and "180.000 km" become 20000, 20001 and 180000.
 * Returns null when the text has no number.
 */
export function parseLocaleInteger(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.round(value) : null;
  }

  const raw = String(value).trim();
  if (!raw) return null;

  const numeric = raw.replace(/[^\d,.-]/g, "");
  if (!numeric || !/\d/.test(numeric)) return null;

  let normalized = numeric;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");

  if (hasComma && hasDot) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  } else if (/^\d{1,3}(,\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/,/g, "");
  } else if (hasComma) {
    normalized = normalized.replace(",", ".");
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return Math.trunc(parsed);
}

/** First model year in a title or year field, ignoring other digits. */
export function extractYear(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const match = String(value).match(/\b(19|20)\d{2}\b/);
  if (!match) return null;
  const year = parseInt(match[0], 10);
  return Number.isNaN(year) ? null : year;
}

const PLACE_ALIASES: Record<string, string> = {
  bh: "belohorizonte",
};

/** Compare city names and slugs such as "belo-horizonte" and "Belo Horizonte". */
export function placeKey(value: unknown): string {
  const key = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
  return PLACE_ALIASES[key] || key;
}

export function placeIncludes(location: unknown, city: unknown): boolean {
  const needle = placeKey(city);
  if (!needle) return true;
  return placeKey(location).includes(needle);
}

/** Belo Horizonte region searches also return neighboring cities. */
export function isBeloHorizonteRegion(city: unknown): boolean {
  const key = placeKey(city);
  return key === "belohorizonte" || key === "";
}
