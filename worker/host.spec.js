import { describe, expect, it } from "vitest";
import {
  carMatches,
  doorsFromWebmotorsUrl,
  formatBrl,
  listingsFromWebmotorsHtml,
  looseInt,
  webmotorsSearchUrl,
  yearFromWebmotorsUrl,
} from "./index.js";

const html = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
  props: {
    pageProps: {
      catalogProps: {
        items: [
          {
            name: "FORD BRONCO SPORT",
            image: ["https://image.webmotors.com.br/bronco.jpg"],
            offers: {
              price: "196900",
              url: "https://www.webmotors.com.br/comprar/ford/bronco/4-portas/2022-2023/82626082",
            },
          },
          {
            name: "FIAT GOL 2010",
            image: ["https://image.webmotors.com.br/gol.jpg"],
            offers: {
              price: "18000",
              url: "https://www.webmotors.com.br/comprar/fiat/gol/4-portas/2010/1",
            },
          },
        ],
      },
    },
  },
})}</script>`;

describe("hosted Webmotors extraction", () => {
  it("reads price, model year and doors from the catalog HTML", () => {
    const cars = listingsFromWebmotorsHtml(html, "belo-horizonte");
    expect(cars).toHaveLength(2);
    expect(cars[0].Valor).toBe("R$ 196.900");
    expect(cars[0].Ano).toBe("2023");
    expect(cars[0].Portas).toBe("4");
    expect(cars[0].Portal).toBe("Webmotors");
  });

  it("builds a Belo Horizonte search URL and applies the year filter", () => {
    const url = new URL(webmotorsSearchUrl({ cidade: "belo-horizonte", cidadeUf: "mg-belo-horizonte", anoMin: "2014", precoMax: "200000" }));
    expect(url.pathname).toBe("/carros/mg-belo-horizonte/de.2014");
    expect(url.searchParams.get("anode")).toBe("2014");
    expect(url.searchParams.get("precoate")).toBe("200000");
    const cars = listingsFromWebmotorsHtml(html, "belo-horizonte");
    const kept = cars.filter((car) => carMatches(car, { anoMin: "2014", precoMax: "200000" }));
    expect(kept.map((car) => car["Nome do Carro"])).toEqual(["FORD BRONCO SPORT"]);
  });

  it("parses Brazilian prices", () => {
    expect(looseInt("R$ 196.900")).toBe(196900);
    expect(formatBrl(8000)).toBe("R$ 8.000");
    expect(yearFromWebmotorsUrl("https://www.webmotors.com.br/comprar/x/2-portas/2022-2023/9")).toBe("2023");
    expect(doorsFromWebmotorsUrl("https://www.webmotors.com.br/comprar/x/2-portas/2022-2023/9")).toBe("2");
  });
});
