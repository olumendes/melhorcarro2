/**
 * Cloudflare Pages function for MelhorCarro.
 *
 * Live browser scraping (Playwright) cannot run on the Workers free plan, and
 * OLX, Mercado Livre, Localiza and Unidas block this host. Webmotors publishes
 * its first page of results in the HTML, so that search runs here on request.
 */

const ALL_PORTALS = ["OLX", "Webmotors", "Mercado Livre", "Localiza", "Unidas", "Seminovos"];
const BLOCKED_PROBES = {
  Localiza: "https://seminovos.localiza.com/",
  Seminovos: "https://www.seminovos.com.br/",
};
const IMAGE_HOSTS = new Set(["img.olx.com.br", "image.webmotors.com.br"]);

export function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function looseInt(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return Number.isFinite(value) ? Math.trunc(value) : 0;
  const text = String(value).trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(text)) return parseInt(text.replace(/\./g, ""), 10);
  const digits = text.replace(/\D/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

export function formatBrl(value) {
  const amount = looseInt(value);
  if (amount <= 0) return "";
  const grouped = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${grouped}`;
}

export function yearFromWebmotorsUrl(url) {
  const match = String(url || "").match(/\/\d-portas\/((?:19|20)\d{2}(?:-(?:19|20)\d{2})?)\/\d+/);
  if (!match) return "";
  const years = match[1].match(/(?:19|20)\d{2}/g) || [];
  return years[years.length - 1] || "";
}

export function doorsFromWebmotorsUrl(url) {
  const match = String(url || "").match(/\/(\d)-portas\//);
  return match ? match[1] : "";
}

const STATE_NAMES = {
  mg: "Minas Gerais",
  sp: "São Paulo",
  rj: "Rio de Janeiro",
  es: "Espírito Santo",
  pr: "Paraná",
  rs: "Rio Grande do Sul",
  ba: "Bahia",
  sc: "Santa Catarina",
  df: "Distrito Federal",
  go: "Goiás",
};

export function webmotorsSearchUrl(filters, page = 1) {
  const uf = String(filters.cidadeUf || filters.cidade_uf || "mg-belo-horizonte").split("-")[0] || "mg";
  let city = slugify(filters.cidade || "belo-horizonte");
  if (city === "bh") city = "belo-horizonte";
  const anoMin = looseInt(filters.anoMin || filters.ano_min) || 2014;
  const anoMax = looseInt(filters.anoMax || filters.ano_max);
  const precoMin = looseInt(filters.precoMin || filters.preco_min);
  const precoMax = looseInt(filters.precoMax || filters.preco_max);
  const kmMin = looseInt(filters.kmMin || filters.km_min);
  const kmMax = looseInt(filters.kmMax || filters.km_max);
  const state = STATE_NAMES[uf] || uf.toUpperCase();
  const cityTitle = city.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  const params = new URLSearchParams({
    lkid: "1022",
    tipoveiculo: "carros",
    estadocidade: `${state}-${cityTitle}`,
    anode: String(anoMin),
    page: String(page),
  });
  if (anoMax) params.set("anoate", String(anoMax));
  if (precoMin) params.set("precode", String(precoMin));
  if (precoMax) params.set("precoate", String(precoMax));
  if (kmMin) params.set("kmde", String(kmMin));
  if (kmMax) params.set("kmate", String(kmMax));
  const marca = slugify(filters.marca || "");
  const modelo = slugify(filters.modelo || "");
  let path = `https://www.webmotors.com.br/carros/${uf}-${city}`;
  if (marca && modelo) path += `/${marca}/${modelo}`;
  else if (marca) path += `/${marca}`;
  return `${path}/de.${anoMin}?${params.toString()}`;
}

function readNextData(html) {
  const start = String(html || "").indexOf('<script id="__NEXT_DATA__"');
  if (start < 0) return null;
  const open = html.indexOf(">", start);
  const end = html.indexOf("</script>", open);
  if (open < 0 || end < 0) return null;
  try {
    return JSON.parse(html.slice(open + 1, end));
  } catch {
    return null;
  }
}

export function listingsFromWebmotorsHtml(html, cidade) {
  const payload = readNextData(html);
  if (!payload) return [];
  const items = payload?.props?.pageProps?.catalogProps?.items || [];
  const location = String(cidade || "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const cars = [];
  const seen = new Set();
  for (const item of items) {
    const offers = Array.isArray(item?.offers) ? item.offers[0] : item?.offers || {};
    const link = offers.url || "";
    const nome = String(item?.name || "").trim();
    if (!nome || !link || seen.has(link)) continue;
    seen.add(link);
    const images = item.image || [];
    const facts = factsFromCarName(nome);
    cars.push({
      "Nome do Carro": nome,
      Valor: formatBrl(offers.price),
      KM: "",
      Localização: location,
      Imagem: Array.isArray(images) ? images[0] || "" : images || "",
      Link: link,
      Portal: "Webmotors",
      Ano: yearFromWebmotorsUrl(link),
      Portas: doorsFromWebmotorsUrl(link),
      Câmbio: facts.cambio,
      Combustível: facts.combustivel,
      Motor: facts.motor,
    });
  }
  return cars;
}

export function webmotorsPageFromHtml(html, cidade) {
  const payload = readNextData(html);
  const pageProps = payload?.props?.pageProps;
  if (!pageProps?.catalogProps) return { parsed: false, cars: [], catalogAt: "", total: 0 };
  return {
    parsed: true,
    cars: listingsFromWebmotorsHtml(html, cidade),
    catalogAt: typeof pageProps.date === "string" ? pageProps.date : "",
    total: looseInt(pageProps.count),
  };
}

export function factsFromCarName(nome) {
  const text = String(nome || "").toUpperCase();
  let cambio = "";
  if (/\bCVT\b/.test(text)) cambio = "CVT";
  else if (/AUTOM[ÁA]TICO|\bAUTOMATICO\b|TIPTRONIC/.test(text)) cambio = "Automático";
  else if (/\bMANUAL\b|\bMEC\b/.test(text)) cambio = "Manual";
  let combustivel = "";
  if (/\bFLEX\b/.test(text)) combustivel = "Flex";
  else if (/\bDIESEL\b/.test(text)) combustivel = "Diesel";
  else if (/\bGASOLINA\b/.test(text)) combustivel = "Gasolina";
  else if (/EL[ÉE]TRICO/.test(text)) combustivel = "Elétrico";
  else if (/H[ÍI]BRIDO|\bHYBRID\b/.test(text)) combustivel = "Híbrido";
  const motor = (text.match(/\b(\d\.\d)\b/) || [])[1] || "";
  return { cambio, combustivel, motor };
}

export function webmotorsSlicePlan(bounds, page) {
  const count = page?.count || 0;
  const total = page?.total || 0;
  if (!count || count >= total) return [];
  const precoMin = bounds.precoMin || 0;
  const precoMax = bounds.precoMax || 400000;
  if (precoMax - precoMin > 2000) {
    const mid = Math.floor((precoMin + precoMax) / 2);
    return [
      { ...bounds, precoMin, precoMax: mid },
      { ...bounds, precoMin: mid + 1, precoMax },
    ];
  }
  if ((bounds.anoMax || 0) - (bounds.anoMin || 0) >= 1) {
    const mid = Math.floor((bounds.anoMin + bounds.anoMax) / 2);
    return [
      { ...bounds, anoMax: mid },
      { ...bounds, anoMin: mid + 1 },
    ];
  }
  return [];
}

export function formatKm(value) {
  const amount = looseInt(value);
  if (amount <= 0) return "";
  return `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} km`;
}

export function unidasCarsFromPayload(payload) {
  const rows = payload?.data?.data || payload?.data || [];
  if (!Array.isArray(rows)) return [];
  return rows
    .map((row) => {
      const slug = String(row?.slug || "").trim();
      const nome = String(row?.veiculo || "").replace(/\s+/g, " ").trim();
      if (!nome || !slug) return null;
      const photos = Array.isArray(row.fotos) ? row.fotos : [];
      return {
        "Nome do Carro": nome,
        Valor: formatBrl(row.valor),
        KM: formatKm(row.quilometragem),
        Localização: [row.cidadeLoja, row.ufEstadoLoja].filter(Boolean).join(" - "),
        Imagem: photos[0]?.uri || "",
        Link: `https://seminovos.unidas.com.br/veiculo/${slug}`,
        Portal: "Unidas",
        Ano: String(row.anoModelo || row.anoFabricacao || ""),
        ...(() => {
          const facts = factsFromCarName(nome);
          return { Câmbio: facts.cambio, Combustível: facts.combustivel, Motor: facts.motor };
        })(),
      };
    })
    .filter(Boolean);
}

export function unidasLocation(locations, filters) {
  const citySlug = slugify(filters.cidade || "");
  const fallbackUf = String(filters.cidadeUf || filters.cidade_uf || "mg").split("-")[0].toUpperCase();
  const match = (locations || []).find((item) => {
    const title = slugify(String(item.titulo || "").split("-")[0]);
    const key = slugify(String(item.chave || "").split("-")[0]);
    return citySlug && (title === citySlug || key === citySlug);
  });
  if (!match) return { city: "", uf: fallbackUf };
  const [city, state] = String(match.titulo || "").split(" - ");
  return { city: (city || "").trim(), uf: (state || fallbackUf).trim().toUpperCase() };
}

export function mercadoLivreCars(payload) {
  const results = payload?.results || [];
  return results
    .map((item) => {
      const attributes = Array.isArray(item.attributes) ? item.attributes : [];
      const valueOf = (id) => attributes.find((attribute) => attribute.id === id)?.value_name || "";
      const city = item.address?.city_name || item.seller_address?.city?.name || "";
      const state = item.address?.state_name || item.seller_address?.state?.name || "";
      const nome = String(item.title || "").trim();
      const link = item.permalink || "";
      if (!nome || !link) return null;
      return {
        "Nome do Carro": nome,
        Valor: formatBrl(item.price),
        KM: formatKm(valueOf("KILOMETERS")),
        Localização: [city, state].filter(Boolean).join(" - "),
        Imagem: item.thumbnail || "",
        Link: link,
        Portal: "Mercado Livre",
        Ano: String(valueOf("VEHICLE_YEAR") || "").slice(0, 4),
      };
    })
    .filter(Boolean);
}

export function combineSources(attempts, snapshot) {
  const sources = [];
  const cars = [];
  for (const attempt of attempts) {
    const found = attempt.cars || [];
    sources.push({
      portal: attempt.portal,
      live: attempt.live === undefined ? Boolean(attempt.ok) : Boolean(attempt.live),
      source: attempt.source,
      scrapedAt: attempt.scrapedAt,
      catalogAt: attempt.catalogAt || "",
      count: found.length,
      totalOnSource: attempt.total || found.length,
      note: attempt.note || "",
    });
    if (attempt.ok) cars.push(...found);
  }
  if (!cars.length && Array.isArray(snapshot) && snapshot.length) {
    const scrapedAt = new Date().toISOString();
    sources.push({
      portal: "Cópia salva",
      live: false,
      source: "snapshot",
      scrapedAt,
      catalogAt: "",
      count: snapshot.length,
      totalOnSource: snapshot.length,
      note: "Cópia salva do projeto. Não é uma busca ao vivo.",
    });
    return { cars: snapshot, sources, live: false, source: "snapshot" };
  }
  const live = sources.some((source) => source.live);
  return { cars, sources, live, source: live ? "live" : "empty" };
}

export function searchOutcome({ webmotors, snapshot }) {
  if (webmotors?.ok) {
    return {
      cars: webmotors.cars || [],
      live: true,
      source: "webmotors",
      catalogAt: webmotors.catalogAt || "",
      totalOnSource: webmotors.total || (webmotors.cars || []).length,
    };
  }
  const saved = Array.isArray(snapshot) ? snapshot : [];
  if (saved.length) {
    return { cars: saved, live: false, source: "snapshot", catalogAt: "", totalOnSource: saved.length };
  }
  return { cars: [], live: false, source: "empty", catalogAt: "", totalOnSource: 0 };
}

export function carMatches(car, filters) {
  const nome = String(car["Nome do Carro"] || "").toLowerCase();
  const marca = String(filters.marca || "").trim().toLowerCase();
  const modelo = String(filters.modelo || "").trim().toLowerCase();
  if (marca && !nome.includes(marca)) return false;
  if (modelo && !nome.includes(modelo)) return false;
  const year = looseInt(car.Ano);
  const anoMin = looseInt(filters.anoMin || filters.ano_min);
  const anoMax = looseInt(filters.anoMax || filters.ano_max);
  if (year && anoMin && year < anoMin) return false;
  if (year && anoMax && year > anoMax) return false;
  const price = looseInt(car.Valor);
  const precoMin = looseInt(filters.precoMin || filters.preco_min);
  const precoMax = looseInt(filters.precoMax || filters.preco_max);
  if (price && precoMin && price < precoMin) return false;
  if (price && precoMax && price > precoMax) return false;
  const forbidden = Array.isArray(filters.forbiddenWords) ? filters.forbiddenWords : [];
  if (forbidden.some((word) => word && nome.includes(String(word).toLowerCase()))) return false;
  return true;
}

function selectedPortals(filters) {
  return Array.isArray(filters.portals) ? filters.portals.filter(Boolean) : [];
}

function requestedPortals(filters) {
  const selected = selectedPortals(filters);
  return selected.length ? selected : ALL_PORTALS;
}

function wantsPortal(filters, portal) {
  return requestedPortals(filters).includes(portal);
}

function webmotorsBounds(filters) {
  const now = new Date().getFullYear();
  return {
    anoMin: looseInt(filters.anoMin || filters.ano_min) || 2014,
    anoMax: looseInt(filters.anoMax || filters.ano_max) || now,
    precoMin: looseInt(filters.precoMin || filters.preco_min) || 0,
    precoMax: looseInt(filters.precoMax || filters.preco_max) || 0,
  };
}

function filtersWithBounds(filters, bounds) {
  return {
    ...filters,
    anoMin: String(bounds.anoMin || ""),
    anoMax: String(bounds.anoMax || ""),
    precoMin: bounds.precoMin ? String(bounds.precoMin) : "",
    precoMax: bounds.precoMax ? String(bounds.precoMax) : "",
  };
}

async function fetchWebmotorsPage(filters) {
  const url = webmotorsSearchUrl(filters, 1);
  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
      Accept: "text/html",
      "Accept-Language": "pt-BR,pt;q=0.9",
      "Cache-Control": "no-cache",
    },
  });
  if (!response.ok) return { ok: false, status: response.status, cars: [], total: 0, catalogAt: "" };
  const page = webmotorsPageFromHtml(await response.text(), filters.cidade || "Belo Horizonte");
  if (!page.parsed) return { ok: false, status: response.status, cars: [], total: 0, catalogAt: "" };
  return { ok: true, status: response.status, cars: page.cars, total: page.total, catalogAt: page.catalogAt };
}

export async function fetchWebmotors(filters) {
  const logs = ["Webmotors: consultando o catálogo agora."];
  const seen = new Set();
  const cars = [];
  const queue = [webmotorsBounds(filters)];
  let fetches = 0;
  let rootTotal = 0;
  let catalogAt = "";
  const maxFetches = 12;
  while (queue.length && fetches < maxFetches) {
    const bounds = queue.shift();
    fetches += 1;
    let page;
    try {
      page = await fetchWebmotorsPage(filtersWithBounds(filters, bounds));
    } catch (error) {
      logs.push(`Webmotors falhou: ${error instanceof Error ? error.message : "erro de rede"}.`);
      if (fetches === 1) return { ok: false, cars: [], logs, catalogAt: "", total: 0 };
      continue;
    }
    if (!page.ok) {
      logs.push(`Webmotors respondeu ${page.status}.`);
      if (fetches === 1) return { ok: false, cars: [], logs, catalogAt: "", total: 0 };
      continue;
    }
    if (fetches === 1) {
      rootTotal = page.total;
      catalogAt = page.catalogAt;
    }
    for (const car of page.cars) {
      if (seen.has(car.Link) || !carMatches(car, filters)) continue;
      seen.add(car.Link);
      cars.push(car);
    }
    const slices = webmotorsSlicePlan(bounds, { total: page.total, count: page.cars.length });
    queue.push(...slices);
  }
  logs.push(
    catalogAt
      ? `Webmotors gerou este catálogo em ${catalogAt}. ${rootTotal} anúncios no filtro, ${cars.length} coletados em ${fetches} consultas.`
      : `Webmotors: ${cars.length} anúncios em ${fetches} consultas.`,
  );
  return { ok: true, cars, logs, catalogAt, total: rootTotal || cars.length };
}

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  "Accept-Language": "pt-BR,pt;q=0.9",
};

export async function fetchUnidas(filters) {
  const scrapedAt = new Date().toISOString();
  const search = String(filters.modelo || filters.marca || "").trim();
  const facetUrl = new URL("https://seminovos.unidas.com.br/api/v1/site/VeiculosFiltros/obter-filtros");
  if (search) facetUrl.searchParams.set("Search", search);
  const facetResponse = await fetch(facetUrl, { cache: "no-store", headers: { ...BROWSER_HEADERS, Accept: "application/json" } });
  if (!facetResponse.ok) {
    return { portal: "Unidas", ok: false, source: "blocked", scrapedAt, cars: [], total: 0, note: `Unidas respondeu ${facetResponse.status}.` };
  }
  const facets = (await facetResponse.json())?.data || {};
  const marca = (facets.marcas || []).find((item) => slugify(item.titulo) === slugify(filters.marca)) || (!filters.marca && filters.modelo ? facets.marcas?.[0] : null);
  const modelo = (facets.modelos || []).find((item) => slugify(item.titulo) === slugify(filters.modelo)) || null;
  if (filters.marca && !marca) {
    return { portal: "Unidas", ok: true, source: "unidas", scrapedAt, cars: [], total: 0, catalogAt: "", note: "Unidas não tem essa marca no estoque agora." };
  }
  if (filters.modelo && !modelo) {
    return { portal: "Unidas", ok: true, source: "unidas", scrapedAt, cars: [], total: 0, catalogAt: "", note: "Unidas não tem esse modelo no estoque agora." };
  }
  const place = unidasLocation(facets.localizacoes, filters);
  const listUrl = new URL("https://seminovos.unidas.com.br/api/v1/site/VeiculosFiltros/buscar");
  if (marca?.id) listUrl.searchParams.append("MarcaIds", marca.id);
  if (modelo?.id) listUrl.searchParams.append("ModeloIds", modelo.id);
  if (place.uf) listUrl.searchParams.set("Estado", place.uf);
  if (place.city) listUrl.searchParams.set("Cidade", place.city);
  const precoMin = looseInt(filters.precoMin || filters.preco_min);
  const precoMax = looseInt(filters.precoMax || filters.preco_max);
  const anoMin = looseInt(filters.anoMin || filters.ano_min);
  const anoMax = looseInt(filters.anoMax || filters.ano_max);
  const kmMin = looseInt(filters.kmMin || filters.km_min);
  const kmMax = looseInt(filters.kmMax || filters.km_max);
  if (precoMin) listUrl.searchParams.set("PrecoDe", String(precoMin));
  if (precoMax) listUrl.searchParams.set("PrecoAte", String(precoMax));
  if (anoMin) listUrl.searchParams.set("AnoDe", String(anoMin));
  if (anoMax) listUrl.searchParams.set("AnoAte", String(anoMax));
  if (kmMin) listUrl.searchParams.set("KmDe", String(kmMin));
  if (kmMax) listUrl.searchParams.set("KmAte", String(kmMax));
  listUrl.searchParams.set("Pagina", "1");
  listUrl.searchParams.set("ItensPorPagina", "24");
  const listResponse = await fetch(listUrl, { cache: "no-store", headers: { ...BROWSER_HEADERS, Accept: "application/json" } });
  if (!listResponse.ok) {
    return { portal: "Unidas", ok: false, source: "blocked", scrapedAt, cars: [], total: 0, note: `Unidas respondeu ${listResponse.status} na lista.` };
  }
  const payload = await listResponse.json();
  const cars = unidasCarsFromPayload(payload).filter((car) => carMatches(car, filters));
  const total = looseInt(payload?.data?.totalRegistros) || cars.length;
  return {
    portal: "Unidas",
    ok: true,
    source: "unidas",
    scrapedAt,
    catalogAt: payload?.at || "",
    cars,
    total,
    note: "",
  };
}

let mercadoLivreToken = { value: "", expiresAt: 0 };

export function mercadoLivreErrorNote(stage, status, body) {
  const text = String(body || "").replace(/\s+/g, " ").trim().slice(0, 500);
  return `Mercado Livre recusou ${stage} (HTTP ${status}): ${text || "sem corpo"}`;
}

async function mercadoLivreAccessToken(env) {
  const clientId = env?.MERCADOLIBRE_CLIENT_ID || "";
  const clientSecret = env?.MERCADOLIBRE_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) return { token: "", missing: true };
  if (mercadoLivreToken.value && mercadoLivreToken.expiresAt > Date.now() + 60_000) return { token: mercadoLivreToken.value };
  const body = new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret });
  const response = await fetch("https://api.mercadolibre.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  const text = await response.text();
  if (!response.ok) return { token: "", status: response.status, body: text };
  let payload = {};
  try {
    payload = JSON.parse(text);
  } catch {
    return { token: "", status: response.status, body: text };
  }
  if (!payload.access_token) return { token: "", status: response.status, body: text };
  mercadoLivreToken = { value: payload.access_token, expiresAt: Date.now() + Number(payload.expires_in || 0) * 1000 };
  return { token: payload.access_token };
}

async function fetchMercadoLivre(filters, env) {
  const scrapedAt = new Date().toISOString();
  const auth = await mercadoLivreAccessToken(env);
  if (auth.missing) {
    return {
      portal: "Mercado Livre",
      ok: false,
      live: false,
      source: "needs_token",
      scrapedAt,
      cars: [],
      total: 0,
      note: "Falta MERCADOLIBRE_CLIENT_ID ou MERCADOLIBRE_CLIENT_SECRET neste projeto.",
    };
  }
  if (!auth.token) {
    return {
      portal: "Mercado Livre",
      ok: false,
      live: false,
      source: "ml_error",
      scrapedAt,
      cars: [],
      total: 0,
      note: mercadoLivreErrorNote("o token client_credentials", auth.status, auth.body),
    };
  }
  const query = [filters.marca, filters.modelo, filters.cidade].filter(Boolean).join(" ") || "carros";
  const url = new URL("https://api.mercadolibre.com/sites/MLB/search");
  url.searchParams.set("category", "MLB1744");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "24");
  const response = await fetch(url, { cache: "no-store", headers: { Authorization: `Bearer ${auth.token}`, Accept: "application/json" } });
  if (!response.ok) {
    return {
      portal: "Mercado Livre",
      ok: false,
      live: false,
      source: "ml_error",
      scrapedAt,
      cars: [],
      total: 0,
      note: mercadoLivreErrorNote("a busca MLB1744", response.status, await response.text()),
    };
  }
  const payload = await response.json();
  const cars = mercadoLivreCars(payload).filter((car) => carMatches(car, filters));
  return {
    portal: "Mercado Livre",
    ok: true,
    live: true,
    source: "mercadolivre",
    scrapedAt,
    catalogAt: scrapedAt,
    cars,
    total: looseInt(payload?.paging?.total) || cars.length,
    note: "",
  };
}

export function olxCacheKey(filters) {
  let city = slugify(filters.cidade || "belo-horizonte");
  if (city === "bh") city = "belo-horizonte";
  const marca = slugify(filters.marca || "");
  const modelo = slugify(filters.modelo || "");
  const precoMin = looseInt(filters.precoMin || filters.preco_min) || "";
  const precoMax = looseInt(filters.precoMax || filters.preco_max) || "";
  const kmMax = looseInt(filters.kmMax || filters.km_max) || "";
  return ["olx", city, marca, modelo, precoMin, precoMax, kmMax].join(":");
}

function sameSecret(expected, got) {
  const left = String(expected || "");
  const right = String(got || "");
  if (!left || left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return diff === 0;
}

function ingestToken(request, body) {
  const header = request.headers.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return String(body?.token || "");
}

function sanitizeOlxCar(car) {
  const nome = String(car?.["Nome do Carro"] || car?.nome || "").trim();
  const link = String(car?.Link || car?.link || "").trim();
  if (!nome || !link.includes("olx.com.br")) return null;
  return {
    "Nome do Carro": nome.slice(0, 180),
    Valor: String(car.Valor || car.valor || "").slice(0, 40),
    KM: String(car.KM || car.km || "").slice(0, 40),
    Localização: String(car["Localização"] || car.localizacao || "").slice(0, 80),
    Imagem: String(car.Imagem || car.imagem || "").slice(0, 400),
    Link: link.split("?")[0].slice(0, 400),
    Portal: "OLX",
    Ano: String(car.Ano || car.ano || "").slice(0, 4),
    Câmbio: String(car["Câmbio"] || car.cambio || "").slice(0, 40),
    Combustível: String(car["Combustível"] || car.combustivel || "").slice(0, 40),
  };
}

async function readOlxCache(env, filters) {
  if (!env?.OLX_CACHE) return null;
  const exact = olxCacheKey(filters);
  const broad = olxCacheKey({ ...filters, precoMin: "", precoMax: "", preco_min: "", preco_max: "", kmMax: "", km_max: "" });
  const keys = exact === broad ? [exact] : [exact, broad];
  for (const key of keys) {
    const raw = await env.OLX_CACHE.get(key);
    if (!raw) continue;
    try {
      const saved = JSON.parse(raw);
      const cars = (saved.cars || []).filter((car) => carMatches(car, filters));
      if (!cars.length) continue;
      return { ...saved, cars, key };
    } catch {
      continue;
    }
  }
  return null;
}

async function registeredTunnel(env) {
  if (!env?.OLX_CACHE) return null;
  const raw = await env.OLX_CACHE.get("olx:tunnel");
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    const at = Date.parse(saved.registeredAt || "");
    if (!saved.url || !Number.isFinite(at) || Date.now() - at > 3 * 60 * 1000) return null;
    return saved;
  } catch {
    return null;
  }
}

async function fetchOlxTunnel(base, env, filters) {
  const response = await fetch(`${base}/olx`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.OLX_INGEST_TOKEN || ""}`,
    },
    body: JSON.stringify({
      cidade: filters.cidade,
      cidadeUf: filters.cidadeUf,
      marca: filters.marca,
      modelo: filters.modelo,
      precoMin: filters.precoMin,
      precoMax: filters.precoMax,
      kmMax: filters.kmMax,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const payload = await response.json();
  const cars = (payload.cars || []).map(sanitizeOlxCar).filter(Boolean).filter((car) => carMatches(car, filters));
  if (!cars.length) return null;
  return {
    portal: "OLX",
    ok: true,
    live: true,
    source: "olx",
    scrapedAt: payload.scrapedAt || new Date().toISOString(),
    catalogAt: payload.scrapedAt || "",
    cars,
    total: cars.length,
    note: "",
  };
}

async function fetchOlx(filters, env) {
  const scrapedAt = new Date().toISOString();
  let offline = "";
  if (filters.olxLive) {
    const tunnel = await registeredTunnel(env);
    const base = tunnel?.url || String(env?.OLX_TUNNEL_URL || "").trim().replace(/\/$/, "");
    if (!base) offline = "O PC da OLX está offline. ";
    else {
      try {
        const live = await fetchOlxTunnel(base, env, filters);
        if (live) return live;
        offline = "O PC da OLX não devolveu anúncios. ";
      } catch {
        offline = "O PC da OLX está offline. ";
      }
    }
  }
  const cached = await readOlxCache(env, filters);
  if (cached) {
    return {
      portal: "OLX",
      ok: true,
      live: false,
      source: "olx-cache",
      scrapedAt: cached.scrapedAt || scrapedAt,
      catalogAt: cached.scrapedAt || "",
      cars: cached.cars,
      total: cached.cars.length,
      note: `${offline}Coletado no seu PC. Não é uma busca ao vivo.`,
    };
  }
  return {
    portal: "OLX",
    ok: false,
    live: false,
    source: "blocked",
    scrapedAt,
    cars: [],
    total: 0,
    note: filters.olxLive
      ? `${offline}A OLX ao vivo precisa do coletor no PC, e o cache ainda não tem esta busca.`
      : "Cache da OLX ainda não tem esta busca. Ligue 'OLX ao vivo' com o PC ligado, ou rode o coletor.",
  };
}

async function handleOlxDetail(request, env) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const target = String(body.url || "");
  if (!target.includes("olx.com.br")) {
    return Response.json({ error: "url", message: "URL de anúncio OLX inválida." }, { status: 400 });
  }
  const tunnel = await registeredTunnel(env);
  if (!tunnel) {
    return Response.json(
      { error: "pc_offline", message: "Detalhes da OLX indisponíveis: o PC está offline." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  let response;
  try {
    response = await fetch(`${tunnel.url}/olx/detail`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.OLX_INGEST_TOKEN || ""}`,
      },
      body: JSON.stringify({ url: target }),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    return Response.json(
      { error: "pc_offline", message: "Detalhes da OLX indisponíveis: o PC não respondeu." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
  const text = await response.text();
  if (response.status === 404) {
    return Response.json(
      { error: "collector_old", message: "O coletor no PC ainda não busca detalhes. Copie os scripts novos e reinicie a tarefa." },
      { status: 409, headers: { "cache-control": "no-store" } },
    );
  }
  if (!response.ok) {
    return Response.json(
      { error: "detail_failed", message: `A OLX não devolveu os detalhes deste anúncio (HTTP ${response.status}).`, body: text.slice(0, 300) },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }
  return new Response(text, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

async function handleOlxStatus(env) {
  const tunnel = await registeredTunnel(env);
  if (!tunnel) return Response.json({ online: false }, { headers: { "cache-control": "no-store" } });
  try {
    const health = await fetch(`${tunnel.url}/health`, { signal: AbortSignal.timeout(4000) });
    return Response.json({ online: health.ok, registeredAt: tunnel.registeredAt }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ online: false, registeredAt: tunnel.registeredAt }, { headers: { "cache-control": "no-store" } });
  }
}

async function handleOlxIngest(request, env) {
  if (!env?.OLX_CACHE) {
    return Response.json({ error: "KV OLX_CACHE não está ligado a este projeto." }, { status: 500 });
  }
  const raw = await request.text();
  if (raw.length > 1_500_000) {
    return Response.json({ error: "Corpo grande demais." }, { status: 413 });
  }
  let body = {};
  try {
    body = raw ? JSON.parse(raw) : {};
  } catch {
    return Response.json({ error: "JSON inválido." }, { status: 400 });
  }
  if (!sameSecret(env.OLX_INGEST_TOKEN, ingestToken(request, body))) {
    return Response.json({ error: "Token inválido." }, { status: 401 });
  }
  if (body.tunnelUrl) {
    const url = String(body.tunnelUrl).trim().replace(/\/$/, "");
    if (!/^https:\/\/[^\s@]+$/i.test(url)) {
      return Response.json({ error: "URL do túnel inválida." }, { status: 400 });
    }
    const registeredAt = new Date().toISOString();
    await env.OLX_CACHE.put("olx:tunnel", JSON.stringify({ url, registeredAt }));
    return Response.json({ success: true, tunnel: true, registeredAt }, { headers: { "cache-control": "no-store" } });
  }
  const searches = Array.isArray(body.searches) ? body.searches.slice(0, 40) : body.query ? [body] : [];
  const saved = [];
  for (const search of searches) {
    const query = search.query || {};
    const cars = (search.cars || []).map(sanitizeOlxCar).filter(Boolean).slice(0, 80);
    if (!cars.length) continue;
    const key = olxCacheKey(query);
    const record = {
      scrapedAt: search.scrapedAt || new Date().toISOString(),
      query: {
        cidade: query.cidade || "",
        cidadeUf: query.cidadeUf || "",
        marca: query.marca || "",
        modelo: query.modelo || "",
        precoMin: query.precoMin || "",
        precoMax: query.precoMax || "",
        kmMax: query.kmMax || "",
      },
      url: String(search.url || "").slice(0, 400),
      cars,
    };
    await env.OLX_CACHE.put(key, JSON.stringify(record));
    saved.push({ key, count: cars.length, scrapedAt: record.scrapedAt });
  }
  if (saved.length) {
    const previous = JSON.parse((await env.OLX_CACHE.get("olx:index")) || "[]");
    const index = [...saved.map((item) => ({ ...item, at: item.scrapedAt })), ...previous.filter((item) => !saved.some((next) => next.key === item.key))].slice(0, 80);
    await env.OLX_CACHE.put("olx:index", JSON.stringify(index));
  }
  return Response.json({ success: true, saved }, { headers: { "cache-control": "no-store" } });
}

async function fetchBlockedPortal(portal) {
  const scrapedAt = new Date().toISOString();
  const url = BLOCKED_PROBES[portal];
  try {
    const response = await fetch(url, { cache: "no-store", redirect: "manual", headers: BROWSER_HEADERS });
    const blocked = response.status === 403 || response.status === 401 || response.status === 429 || response.status === 503;
    return {
      portal,
      ok: false,
      source: "blocked",
      scrapedAt,
      cars: [],
      total: 0,
      note: blocked
        ? `${portal} bloqueia este servidor gratuito (HTTP ${response.status}).`
        : `${portal} respondeu HTTP ${response.status} sem uma lista de anúncios utilizável.`,
    };
  } catch (error) {
    return {
      portal,
      ok: false,
      source: "blocked",
      scrapedAt,
      cars: [],
      total: 0,
      note: `${portal} não respondeu: ${error instanceof Error ? error.message : "erro de rede"}.`,
    };
  }
}

async function loadSnapshot(request) {
  const response = await fetch(new URL("/data/listings.json", request.url));
  if (!response.ok) return [];
  const payload = await response.json();
  return Array.isArray(payload?.cars) ? payload.cars : [];
}

function sseResponse(events) {
  const body = events
    .map((event) => {
      const data = typeof event.data === "string" ? event.data : JSON.stringify(event.data);
      return `event: ${event.event}\ndata: ${data}\n\n`;
    })
    .join("");
  return new Response(body, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
    },
  });
}

function searchReport(outcome, logs) {
  const liveSource = (outcome.sources || []).find((source) => source.live);
  return {
    success: true,
    data: outcome.cars,
    cars: outcome.cars,
    count: outcome.cars.length,
    message: logs.join(" "),
    live: outcome.live,
    source: outcome.source,
    sources: outcome.sources || [],
    scrapedAt: liveSource?.scrapedAt || outcome.sources?.[0]?.scrapedAt || new Date().toISOString(),
    catalogAt: liveSource?.catalogAt || "",
    totalOnSource: liveSource?.totalOnSource || outcome.cars.length,
  };
}

async function handleScraping(request, env) {
  let filters = {};
  try {
    filters = await request.json();
  } catch {
    filters = {};
  }
  const url = new URL(request.url);
  const stream = url.searchParams.get("stream") === "1" || (request.headers.get("accept") || "").includes("text/event-stream");
  const logs = [];
  const jobs = [];
  if (wantsPortal(filters, "Webmotors")) {
    jobs.push(fetchWebmotors(filters).then((result) => ({
      portal: "Webmotors",
      ok: result.ok,
      source: result.ok ? "webmotors" : "blocked",
      scrapedAt: new Date().toISOString(),
      catalogAt: result.catalogAt,
      cars: result.cars,
      total: result.total,
      note: result.ok ? "" : (result.logs || []).join(" "),
      logs: result.logs,
    })).catch((error) => ({
      portal: "Webmotors",
      ok: false,
      source: "blocked",
      scrapedAt: new Date().toISOString(),
      cars: [],
      total: 0,
      note: `Webmotors falhou: ${error instanceof Error ? error.message : "erro de rede"}.`,
    })));
  }
  if (wantsPortal(filters, "Unidas")) {
    jobs.push(fetchUnidas(filters).catch((error) => ({
      portal: "Unidas",
      ok: false,
      source: "blocked",
      scrapedAt: new Date().toISOString(),
      cars: [],
      total: 0,
      note: `Unidas falhou: ${error instanceof Error ? error.message : "erro de rede"}.`,
    })));
  }
  if (wantsPortal(filters, "Mercado Livre")) jobs.push(fetchMercadoLivre(filters, env));
  if (wantsPortal(filters, "OLX")) jobs.push(fetchOlx(filters, env));
  for (const portal of Object.keys(BLOCKED_PROBES)) {
    if (wantsPortal(filters, portal)) jobs.push(fetchBlockedPortal(portal));
  }
  const attempts = await Promise.all(jobs);
  for (const attempt of attempts) {
    if (attempt.logs) logs.push(...attempt.logs);
    else if (attempt.note) logs.push(attempt.note);
    else if (attempt.ok) logs.push(`${attempt.portal}: ${attempt.cars.length} anúncios ao vivo.`);
  }
  const anyLive = attempts.some((attempt) => attempt.ok);
  let snapshot = [];
  if (!anyLive) {
    snapshot = (await loadSnapshot(request)).filter((car) => carMatches(car, filters));
    if (snapshot.length) logs.push(`Nenhuma fonte respondeu ao vivo. A lista abaixo é a cópia salva de ${snapshot.length} anúncios.`);
  }
  const report = searchReport(combineSources(attempts, snapshot), logs);

  if (!stream) {
    return Response.json(report, { headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });
  }

  const events = logs.map((line) => ({ event: "log", data: line }));
  events.push({
    event: "meta",
    data: {
      live: report.live,
      source: report.source,
      sources: report.sources,
      scrapedAt: report.scrapedAt,
      catalogAt: report.catalogAt,
      totalOnSource: report.totalOnSource,
      count: report.count,
    },
  });
  for (const car of report.cars) events.push({ event: "item", data: car });
  events.push({ event: "done", data: report });
  events.push({ event: "process_exit", data: { code: 0 } });
  return sseResponse(events);
}

async function handleImageProxy(request) {
  const target = new URL(request.url).searchParams.get("url") || "";
  let imageUrl;
  try {
    imageUrl = new URL(target);
  } catch {
    return Response.json({ error: "URL de imagem inválida" }, { status: 400 });
  }
  if (imageUrl.protocol !== "https:" || !IMAGE_HOSTS.has(imageUrl.hostname)) {
    return Response.json({ error: "Domínio de imagem não permitido" }, { status: 403 });
  }
  const upstream = await fetch(imageUrl, { redirect: "manual" });
  if (upstream.status >= 300 && upstream.status < 400) {
    return new Response("Redirecionamento de imagem não permitido", { status: 502 });
  }
  if (!upstream.ok) return new Response(null, { status: upstream.status });
  const contentType = upstream.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("image/")) return new Response(null, { status: 415 });
  return new Response(upstream.body, {
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=86400",
      "access-control-allow-origin": "*",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "Content-Type,Accept",
        },
      });
    }
    if (url.pathname === "/api/ping") {
      return Response.json({
        message: "MelhorCarro na Cloudflare Pages",
        live_scraping: ["Webmotors", "Unidas"],
        cached_scraping: ["OLX"],
        needs_token: ["Mercado Livre"],
        blocked_here: Object.keys(BLOCKED_PROBES),
        timestamp: new Date().toISOString(),
      });
    }
    if (url.pathname === "/api/image-proxy") return handleImageProxy(request);
    if (url.pathname === "/api/scraping/stop" && request.method === "POST") {
      return Response.json({ success: true, message: "Nada em execução neste host." });
    }
    if (url.pathname === "/api/olx-status" && request.method === "GET") return handleOlxStatus(env);
    if (url.pathname === "/api/olx-detail" && request.method === "POST") return handleOlxDetail(request, env);
    if (url.pathname === "/api/olx-ingest" && request.method === "POST") return handleOlxIngest(request, env);
    if (url.pathname === "/api/scraping" && request.method === "POST") return handleScraping(request, env);
    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "API endpoint not found" }, { status: 404 });
    }
    return new Response("Not found", { status: 404 });
  },
};
