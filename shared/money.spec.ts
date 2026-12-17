import { describe, expect, it } from "vitest";
import { formatCents, parseMoneyToCents } from "./money";

describe("parseMoneyToCents", () => {
  it("lê real com milhar e centavos", () => {
    expect(parseMoneyToCents("R$ 98.900")).toBe(9_890_000);
    expect(parseMoneyToCents("R$ 98.900,50")).toBe(9_890_050);
    expect(parseMoneyToCents(98900)).toBe(9_890_000);
    expect(parseMoneyToCents("")).toBeNull();
    expect(parseMoneyToCents("N/A")).toBeNull();
  });

  it("formata de volta em real", () => {
    expect(formatCents(9_890_050)).toBe("R$\u00a098.900,50");
  });
});
