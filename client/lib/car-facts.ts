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
