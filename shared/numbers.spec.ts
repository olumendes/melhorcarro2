import { describe, expect, it } from "vitest";
import { extractYear, isBeloHorizonteRegion, parseLocaleInteger, placeIncludes } from "./numbers";
import { locationFromCity } from "./locations";

describe("parseLocaleInteger", () => {
  it("reads Brazilian prices and mileage", () => {
    expect(parseLocaleInteger("R$ 20.000")).toBe(20000);
    expect(parseLocaleInteger("R$ 8.000,50")).toBe(8000);
    expect(parseLocaleInteger("180.000 km")).toBe(180000);
    expect(parseLocaleInteger("50000")).toBe(50000);
    expect(parseLocaleInteger("")).toBeNull();
  });
});

describe("extractYear", () => {
  it("uses the model year instead of every digit in the title", () => {
    expect(extractYear("Honda Civic 2018 1.6")).toBe(2018);
    expect(extractYear("2018/2019")).toBe(2018);
    expect(extractYear("sem ano")).toBeNull();
  });
});

describe("place matching", () => {
  it("matches slugs to display names and keeps the BH region open", () => {
    expect(placeIncludes("Nova Lima, MG", "nova-lima")).toBe(true);
    expect(placeIncludes("Contagem, Jardim Industrial", "belo-horizonte")).toBe(false);
    expect(isBeloHorizonteRegion("belo-horizonte")).toBe(true);
    expect(isBeloHorizonteRegion("BH")).toBe(true);
    expect(isBeloHorizonteRegion("Contagem")).toBe(false);
  });
});

describe("locationFromCity", () => {
  it("does not leave other cities pointed at Belo Horizonte", () => {
    expect(locationFromCity("Contagem")).toMatchObject({
      cidadeUf: "mg-contagem",
      cidadeMl: "contagem-minas-gerais",
      cidadeCodigo: "2922",
    });
    expect(locationFromCity("São Paulo")).toMatchObject({
      cidadeUf: "sp-sao-paulo",
      cidadeMl: "sao-paulo-sao-paulo",
    });
    expect(locationFromCity("belo-horizonte").cidadeCodigo).toBe("2700");
  });
});
