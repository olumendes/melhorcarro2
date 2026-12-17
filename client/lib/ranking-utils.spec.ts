import { describe, expect, it } from "vitest";
import type { CarData } from "./excel-utils";
import { calculateCarScore, scoreAndRankCars } from "./ranking-utils";

function car(partial: Partial<CarData>): CarData {
  return {
    id: partial.id || "1",
    nome: partial.nome || "Carro",
    valor: partial.valor || "R$ 10.000",
    km: partial.km || "10.000 km",
    localizacao: partial.localizacao || "Belo Horizonte",
    imagem: partial.imagem || "",
    link: partial.link || "https://example.com",
    portal: partial.portal || "OLX",
    ...partial,
  };
}

const ranking = { quilometragem: 4, potenciaMotor: 3, portas: 2, ano: 1 };

describe("calculateCarScore", () => {
  it("does not treat a missing mileage as the best mileage", () => {
    const known = car({ id: "known", km: "80.000 km" });
    const missing = car({ id: "missing", km: "N/A" });
    const scored = calculateCarScore(missing, ranking, [known, missing]);
    expect(scored.scoreBreakdown.kmScore).toBe(50);
    expect(Number.isNaN(scored.score)).toBe(false);
  });

  it("returns a finite score when every weight is zero", () => {
    const scored = calculateCarScore(car({}), { quilometragem: 0, potenciaMotor: 0, portas: 0, ano: 0 }, [car({})]);
    expect(scored.score).toBe(0);
  });

  it("trata um carro sozinho como neutro, sem zerar ano e potência", () => {
    const only = car({
      id: "only",
      km: "20.000 km",
      ano: "2020",
      portas: "4",
      potenciaMotor: "150 cv",
    });
    const scored = calculateCarScore(only, ranking, [only]);
    expect(scored.scoreBreakdown.kmScore).toBe(50);
    expect(scored.scoreBreakdown.anoScore).toBe(50);
    expect(scored.score).toBe(50);
  });

  it("ranks a lower mileage above a higher one", () => {
    const ranked = scoreAndRankCars(
      [
        car({ id: "high", km: "120.000 km", ano: "2014" }),
        car({ id: "low", km: "20.000 km", ano: "2014" }),
      ],
      { quilometragem: 5, potenciaMotor: 0, portas: 0, ano: 0 },
    );
    expect(ranked[0].id).toBe("low");
  });

  it("does not turn a year range into a number larger than a newer car", () => {
    const ranked = scoreAndRankCars(
      [
        car({ id: "range", ano: "2018/2019", km: "10.000 km" }),
        car({ id: "newer", ano: "2020", km: "10.000 km" }),
      ],
      { quilometragem: 0, potenciaMotor: 0, portas: 0, ano: 5 },
    );
    expect(ranked[0].id).toBe("newer");
  });
});
