import { describe, expect, it } from "vitest";
import {
  carMatches,
  factsFromCarName,
  webmotorsSlicePlan,
  combineSources,
  doorsFromWebmotorsUrl,
  formatBrl,
  listingsFromWebmotorsHtml,
  mercadoLivreErrorNote,
  looseInt,
  mercadoLivreCars,
  searchOutcome,
  unidasCarsFromPayload,
  unidasLocation,
  webmotorsPageFromHtml,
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

  it("keeps the Webmotors catalog time and does not call a saved copy live", () => {
    const stamped = html.replace(
      '<script id="__NEXT_DATA__" type="application/json">',
      '<script id="__NEXT_DATA__" type="application/json">',
    );
    const page = webmotorsPageFromHtml(
      `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
        props: {
          pageProps: {
            date: "2026-12-10T20:40:00.000Z",
            count: 1002,
            catalogProps: JSON.parse(html.slice(html.indexOf("{"), html.lastIndexOf("}") + 1)).props.pageProps.catalogProps,
          },
        },
      })}</script>`,
      "sao-paulo",
    );
    expect(page.parsed).toBe(true);
    expect(page.catalogAt).toBe("2026-12-10T20:40:00.000Z");
    expect(page.total).toBe(1002);
    expect(page.cars).toHaveLength(2);
    expect(stamped).toContain("__NEXT_DATA__");
    const live = searchOutcome({ webmotors: { ok: true, cars: page.cars, catalogAt: page.catalogAt, total: page.total }, snapshot: [{ nome: "antigo" }] });
    expect(live).toMatchObject({ live: true, source: "webmotors", catalogAt: "2026-12-10T20:40:00.000Z", totalOnSource: 1002 });
    const fallback = searchOutcome({ webmotors: { ok: false, cars: [] }, snapshot: [{ nome: "antigo" }] });
    expect(fallback).toMatchObject({ live: false, source: "snapshot" });
    expect(fallback.cars).toEqual([{ nome: "antigo" }]);
    const empty = searchOutcome({ webmotors: { ok: true, cars: [], catalogAt: page.catalogAt, total: 0 }, snapshot: [{ nome: "antigo" }] });
    expect(empty).toMatchObject({ live: true, source: "webmotors" });
    expect(empty.cars).toEqual([]);
  });

  it("maps a Unidas payload and keeps a blocked source out of the live list", () => {
    const cars = unidasCarsFromPayload({
      at: "2026-12-10T18:06:23.9105212-03:00",
      data: {
        totalRegistros: 21,
        data: [{
          veiculo: "HYUNDAI HB20 1.0 12V FLEX SENSE MANUAL",
          valor: 59900,
          quilometragem: 46966,
          anoModelo: 2022,
          cidadeLoja: "Belo Horizonte",
          ufEstadoLoja: "MG",
          slug: "hyundai-hb20-2022",
          fotos: [{ uri: "https://www.autocerto.com/fotos/hb20.jpg" }],
        }],
      },
    });
    expect(cars[0]).toMatchObject({
      Portal: "Unidas",
      Valor: "R$ 59.900",
      KM: "46.966 km",
      Ano: "2022",
      Link: "https://seminovos.unidas.com.br/veiculo/hyundai-hb20-2022",
    });
    expect(unidasLocation([{ titulo: "Belo Horizonte - MG", chave: "belo horizonte-mg" }], { cidade: "belo-horizonte" })).toEqual({
      city: "Belo Horizonte",
      uf: "MG",
    });
    const ml = mercadoLivreCars({
      results: [{
        title: "Onix 2022",
        price: 62000,
        permalink: "https://carro.mercadolivre.com.br/MLB-1",
        thumbnail: "https://http2.mlstatic.com/onix.jpg",
        address: { city_name: "São Paulo", state_name: "São Paulo" },
        attributes: [{ id: "VEHICLE_YEAR", value_name: "2022" }, { id: "KILOMETERS", value_name: "30000 km" }],
      }],
    });
    expect(ml[0]).toMatchObject({ Portal: "Mercado Livre", Ano: "2022", Valor: "R$ 62.000", KM: "30.000 km" });
    const combined = combineSources([
      { portal: "Unidas", ok: true, source: "unidas", scrapedAt: "2026-12-10T21:00:00.000Z", catalogAt: "2026-12-10T18:00:00-03:00", cars, total: 21 },
      { portal: "OLX", ok: false, source: "blocked", scrapedAt: "2026-12-10T21:00:01.000Z", cars: [], total: 0, note: "OLX bloqueia este servidor gratuito (HTTP 403)." },
    ], [{ nome: "antigo" }]);
    expect(combined.live).toBe(true);
    expect(combined.cars).toHaveLength(1);
    expect(combined.sources.map((source) => source.portal)).toEqual(["Unidas", "OLX"]);
    expect(combined.sources[1].live).toBe(false);
    const cached = combineSources([
      { portal: "OLX", ok: true, live: false, source: "olx-cache", scrapedAt: "2026-12-11T11:00:00.000Z", cars: [{ nome: "HB20" }], total: 1, note: "cache" },
    ], [{ nome: "antigo" }]);
    expect(cached.live).toBe(false);
    expect(cached.cars).toEqual([{ nome: "HB20" }]);
    expect(cached.sources[0].source).toBe("olx-cache");
    expect(mercadoLivreErrorNote("o token client_credentials", 403, '{"message":"unauthorized_application","error":"unauthorized","status":403}')).toContain("HTTP 403");
    expect(mercadoLivreErrorNote("o token client_credentials", 403, '{"message":"unauthorized_application","error":"unauthorized","status":403}')).toContain("unauthorized_application");
  });

  it("splits a Webmotors page that is only the first slice of the catalog", () => {
    const slices = webmotorsSlicePlan({ anoMin: 2019, anoMax: 2023, precoMin: 0, precoMax: 80000 }, { total: 48, count: 24 });
    expect(slices).toEqual([
      { anoMin: 2019, anoMax: 2023, precoMin: 0, precoMax: 40000 },
      { anoMin: 2019, anoMax: 2023, precoMin: 40001, precoMax: 80000 },
    ]);
    expect(webmotorsSlicePlan({ anoMin: 2019, anoMax: 2023, precoMin: 0, precoMax: 80000 }, { total: 16, count: 16 })).toEqual([]);
    expect(factsFromCarName("HYUNDAI HB20 1.0 12V FLEX VISION MANUAL")).toMatchObject({
      cambio: "Manual",
      combustivel: "Flex",
      motor: "1.0",
    });
  });

  it("parses Brazilian prices", () => {
    expect(looseInt("R$ 196.900")).toBe(196900);
    expect(formatBrl(8000)).toBe("R$ 8.000");
    expect(yearFromWebmotorsUrl("https://www.webmotors.com.br/comprar/x/2-portas/2022-2023/9")).toBe("2023");
    expect(doorsFromWebmotorsUrl("https://www.webmotors.com.br/comprar/x/2-portas/2022-2023/9")).toBe("2");
  });
});
