/**
 * Cloudflare Pages function for MelhorCarro.
 *
 * Live browser scraping (Playwright) cannot run on the Workers free plan, and
 * OLX, Mercado Livre, Localiza and Unidas block this host. Webmotors publishes
 * its first page of results in the HTML, so that search runs here on request.
 */

const BLOCKED_PORTALS = ["OLX", "Mercado Livre", "Localiza", "Unidas", "Seminovos"];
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

export function listingsFromWebmotorsHtml(html, cidade) {
  const start = String(html || "").indexOf('<script id="__NEXT_DATA__"');
  if (start < 0) return [];
  const open = html.indexOf(">", start);
  const end = html.indexOf("</script>", open);
  if (open < 0 || end < 0) return [];
  let payload;
  try {
    payload = JSON.parse(html.slice(open + 1, end));
  } catch {
    return [];
  }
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
    });
  }
  return cars;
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

function wantsWebmotors(filters) {
  const portals = selectedPortals(filters);
  return portals.length === 0 || portals.includes("Webmotors");
}

async function fetchWebmotors(filters) {
  const pages = [1, 2];
  const cars = [];
  const logs = [];
  for (const page of pages) {
    const url = webmotorsSearchUrl(filters, page);
    logs.push(`Webmotors: lendo a página ${page}.`);
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
        "Accept-Language": "pt-BR,pt;q=0.9",
      },
    });
    if (!response.ok) {
      logs.push(`Webmotors respondeu ${response.status} na página ${page}.`);
      break;
    }
    const found = listingsFromWebmotorsHtml(await response.text(), filters.cidade || "Belo Horizonte");
    if (!found.length) break;
    cars.push(...found);
  }
  const unique = [];
  const seen = new Set();
  for (const car of cars) {
    if (seen.has(car.Link) || !carMatches(car, filters)) continue;
    seen.add(car.Link);
    unique.push(car);
  }
  return { cars: unique, logs };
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
      "cache-control": "no-cache",
      "access-control-allow-origin": "*",
    },
  });
}

async function handleScraping(request) {
  let filters = {};
  try {
    filters = await request.json();
  } catch {
    filters = {};
  }
  const url = new URL(request.url);
  const stream = url.searchParams.get("stream") === "1" || (request.headers.get("accept") || "").includes("text/event-stream");
  const logs = [
    "Busca online no plano gratuito: só a Webmotors publica os anúncios no HTML.",
    "OLX, Mercado Livre, Localiza, Unidas e Seminovos bloqueiam este servidor ou exigem um navegador.",
  ];
  const skipped = selectedPortals(filters).filter((portal) => portal !== "Webmotors");
  if (skipped.length) {
    logs.push(`Sem navegador neste host: ${skipped.join(", ")}.`);
  } else if (!selectedPortals(filters).length) {
    logs.push(`Sem navegador neste host: ${BLOCKED_PORTALS.join(", ")}.`);
  }

  let cars = [];
  if (wantsWebmotors(filters)) {
    try {
      const result = await fetchWebmotors(filters);
      cars = result.cars;
      logs.push(...result.logs, `Webmotors: ${cars.length} anúncios após os filtros.`);
    } catch (error) {
      logs.push(`Webmotors falhou: ${error instanceof Error ? error.message : "erro de rede"}.`);
    }
  }
  if (!cars.length) {
    const snapshot = (await loadSnapshot(request)).filter((car) => carMatches(car, filters));
    if (snapshot.length) {
      cars = snapshot;
      logs.push(`Usando a cópia local de ${snapshot.length} anúncios salvos no projeto.`);
    }
  }

  if (!stream) {
    return Response.json(
      {
        success: true,
        data: cars,
        count: cars.length,
        message: logs.join(" "),
        live: wantsWebmotors(filters),
      },
      { headers: { "access-control-allow-origin": "*" } },
    );
  }

  const events = logs.map((line) => ({ event: "log", data: line }));
  for (const car of cars) events.push({ event: "item", data: car });
  events.push({ event: "done", data: cars });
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
  async fetch(request) {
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
        live_scraping: ["Webmotors"],
        needs_browser: BLOCKED_PORTALS,
        timestamp: new Date().toISOString(),
      });
    }
    if (url.pathname === "/api/image-proxy") return handleImageProxy(request);
    if (url.pathname === "/api/scraping/stop" && request.method === "POST") {
      return Response.json({ success: true, message: "Nada em execução neste host." });
    }
    if (url.pathname === "/api/scraping" && request.method === "POST") return handleScraping(request);
    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "API endpoint not found" }, { status: 404 });
    }
    return new Response("Not found", { status: 404 });
  },
};
