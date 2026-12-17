import { describe, expect, it } from "vitest";
import { hasAccess } from "./subscription";

describe("hasAccess", () => {
  it("libera assinatura ativa e teste dentro do prazo", () => {
    expect(hasAccess("active", null)).toBe(true);
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(hasAccess("trial", future)).toBe(true);
  });

  it("bloqueia teste vencido, atraso e cancelamento", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    expect(hasAccess("trial", past)).toBe(false);
    expect(hasAccess("past_due", null)).toBe(false);
    expect(hasAccess("canceled", null)).toBe(false);
  });
});
