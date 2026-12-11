import { describe, expect, it } from "vitest";
import { applyOlxDetail, inferFromName, withBlankFirst } from "./car-facts";

describe("filter option lists", () => {
  it("keeps a blank all-option first even when empty values were stripped", () => {
    expect(withBlankFirst(["", "Branco", "Preto", "Branco", ""])).toEqual(["", "Branco", "Preto"]);
  });

  it("copies the OLX description and every property onto the card", () => {
    const car = applyOlxDetail(
      { id: "1", nome: "HB20", valor: "R$ 1", km: "", localizacao: "", imagem: "", link: "https://olx.com.br/x", portal: "OLX" },
      {
        descricao: "Único dono.",
        propriedades: { Cor: "Branco", Portas: "4", "Final de placa": "7", Opcionais: "Ar" },
      },
    );
    expect(car.descricao).toBe("Único dono.");
    expect(car.cor).toBe("Branco");
    expect(car.portas).toBe("4");
    expect(car.info).toContain("Final de placa: 7");
    expect(car.info).toContain("Opcionais: Ar");
  });

  it("reads fuel, gearbox and engine from a Webmotors title", () => {
    expect(inferFromName("HYUNDAI HB20 1.0 12V FLEX VISION MANUAL")).toEqual({
      combustivel: "Flex",
      transmissao: "Manual",
      motor: "1.0",
    });
  });
});
