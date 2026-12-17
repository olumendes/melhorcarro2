import { describe, expect, it } from "vitest";
import { fipeComparison, filterVehicles } from "./inventory";
import type { Vehicle } from "./types";

function vehicle(partial: Partial<Vehicle>): Vehicle {
  return {
    id: partial.id || "1",
    nome: partial.nome || "Carro",
    marca: partial.marca || "",
    modelo: partial.modelo || "",
    versao: "",
    ano: partial.ano || "2020",
    valor: partial.valor || "R$ 10.000",
    valorCentavos: partial.valorCentavos ?? 1_000_000,
    km: partial.km || "10.000 km",
    kmNum: partial.kmNum ?? 10000,
    localizacao: partial.localizacao || "Belo Horizonte, MG",
    combustivel: partial.combustivel || "Flex",
    portas: "4",
    cambio: partial.cambio || "Manual",
    cor: "Prata",
    motor: "1.0",
    potenciaMotor: "80 cv",
    direcao: "Elétrica",
    tracao: "",
    situacao: partial.situacao || "Seminovo",
    descricao: "",
    link: "",
    imagem: "",
    temFoto: false,
    origem: "Estoque",
    codigoFipe: "",
    precoFipe: "",
    precoFipeCentavos: partial.precoFipeCentavos ?? null,
    fipeMesReferencia: "",
    likes: partial.likes ?? 0,
    dislikes: 0,
    ignored: partial.ignored ?? false,
    tags: [],
    notas: "",
    rankingPos: null,
    createdAt: "",
    updatedAt: "",
  };
}

describe("estoque", () => {
  it("esconde descartados e aplica km, preço e cidade", () => {
    const cars = [
      vehicle({ id: "a", nome: "Civic", kmNum: 20000, valorCentavos: 9_000_000 }),
      vehicle({ id: "b", nome: "Celta", kmNum: 180000, ignored: true }),
      vehicle({ id: "c", nome: "Toro", localizacao: "Contagem, MG", kmNum: 10000 }),
    ];
    const filtered = filterVehicles(cars, {
      ocultarDescartados: true,
      kmMax: "50000",
      precoMin: "80000",
      cidade: "Belo Horizonte",
    });
    expect(filtered.map((car) => car.id)).toEqual(["a"]);
  });

  it("compara o preço da loja com a FIPE", () => {
    const below = fipeComparison(9_890_000, 11_240_000);
    expect(below?.label).toContain("abaixo da FIPE");
    const above = fipeComparison(12_000_000, 10_000_000);
    expect(above?.label).toContain("acima da FIPE");
  });
});
