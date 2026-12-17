import { describe, expect, it } from "vitest";
import { brandsFromTabela, yearsFromTabela } from "./fipe";

describe("tabela FIPE", () => {
  it("normaliza marcas e anos com preço", () => {
    expect(brandsFromTabela({ brands: [{ name: "Fiat", slug: "fiat" }] })).toEqual([
      { nome: "Fiat", codigo: "fiat" },
    ]);
    const years = yearsFromTabela({
      model_name: "Argo",
      years: [
        { model_year: 32000, is_zero_km: true, value_label: null },
        {
          model_year: 2020,
          is_zero_km: false,
          fuel_name: "Flex",
          value_label: "R$ 56.200,00",
          codigo_fipe: "001461-3",
          model_name: "Argo Drive",
        },
      ],
    });
    expect(years).toHaveLength(1);
    expect(years[0].ano).toBe("2020");
    expect(years[0].valor).toBe("R$ 56.200,00");
    expect(years[0].codigoFipe).toBe("001461-3");
  });
});
