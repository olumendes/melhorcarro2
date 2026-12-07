import { describe, expect, it } from "vitest";
import { carsToCsv, parseCsvText, rowsToCars } from "./excel-utils";

describe("csv round trip", () => {
  it("keeps commas inside location and restores likes and tags", () => {
    const csv = carsToCsv([
      {
        id: "1",
        nome: 'Gol "G5"',
        valor: "R$ 20.000",
        km: "45.000 km",
        localizacao: "Belo Horizonte, MG",
        imagem: "https://img.olx.com.br/a.jpg",
        link: "https://example.com/car",
        portal: "OLX",
        ano: "2018",
        likes: 2,
        dislikes: 1,
        tags: ["família", "econômico"],
        palavrasProibidas: [],
      },
    ]);

    const cars = rowsToCars(parseCsvText("\uFEFF" + csv));
    expect(cars).toHaveLength(1);
    expect(cars[0].nome).toBe('Gol "G5"');
    expect(cars[0].localizacao).toBe("Belo Horizonte, MG");
    expect(cars[0].likes).toBe(2);
    expect(cars[0].dislikes).toBe(1);
    expect(cars[0].tags).toEqual(["família", "econômico"]);
    expect(cars[0].km).toBe("45.000 km");
  });

  it("does not use a date column as mileage", () => {
    const cars = rowsToCars([
      ["Data", "KM", "Nome do Carro"],
      ["2024-01-02", "12.000 km", "Onix"],
    ]);
    expect(cars[0].km).toBe("12.000 km");
    expect(cars[0].nome).toBe("Onix");
  });
});
