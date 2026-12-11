import type { CarData } from "./excel-utils";

const DETAIL_FIELDS: Record<string, keyof CarData> = {
  quilometragem: "km",
  km: "km",
  ano: "ano",
  câmbio: "cambio",
  cambio: "cambio",
  combustível: "combustivel",
  combustivel: "combustivel",
  cor: "cor",
  portas: "portas",
  motor: "motor",
  direção: "direcao",
  direcao: "direcao",
};

export function applyOlxDetail(
  car: CarData,
  detail: { descricao?: string; propriedades?: Record<string, string>; imagens?: string[] },
): CarData {
  const next: CarData = { ...car, descricao: detail.descricao || car.descricao };
  const lines: string[] = [];
  for (const [label, value] of Object.entries(detail.propriedades || {})) {
    if (!value) continue;
    lines.push(`${label}: ${value}`);
    const field = DETAIL_FIELDS[label.toLowerCase()];
    if (field === "km") next.km = /km/i.test(value) ? value : `${value} km`;
    else if (field) next[field] = value as never;
    if (label.toLowerCase() === "câmbio" || label.toLowerCase() === "cambio") next.transmissao = value;
  }
  if (lines.length) next.info = lines.join("\n");
  if (detail.imagens?.length) next.imagens = detail.imagens;
  return next;
}

export function withBlankFirst(options: string[]): string[] {
  const rest: string[] = [];
  const seen = new Set<string>();
  for (const option of options) {
    const value = String(option || "").trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    rest.push(value);
  }
  return ["", ...rest];
}

export function inferFromName(nome: string): { combustivel: string; transmissao: string; motor: string } {
  const text = String(nome || "").toUpperCase();
  let transmissao = "";
  if (/\bCVT\b/.test(text)) transmissao = "CVT";
  else if (/AUTOM[ÁA]TICO|\bAUTOMATICO\b|TIPTRONIC/.test(text)) transmissao = "Automático";
  else if (/\bMANUAL\b|\bMEC\b/.test(text)) transmissao = "Manual";
  let combustivel = "";
  if (/\bFLEX\b/.test(text)) combustivel = "Flex";
  else if (/\bDIESEL\b/.test(text)) combustivel = "Diesel";
  else if (/\bGASOLINA\b/.test(text)) combustivel = "Gasolina";
  else if (/EL[ÉE]TRICO/.test(text)) combustivel = "Elétrico";
  else if (/H[ÍI]BRIDO|\bHYBRID\b/.test(text)) combustivel = "Híbrido";
  const motor = (text.match(/\b(\d\.\d)\b/) || [])[1] || "";
  return { combustivel, transmissao, motor };
}
