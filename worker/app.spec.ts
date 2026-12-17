import { afterEach, describe, expect, it } from "vitest";
import { openMemoryDb } from "../server/local-db";
import { createApp } from "./app";
import type { Env } from "./db";
import { clearFipeCache } from "./fipe";
import { DEMO_PASSWORD } from "./seed";

function testEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: openMemoryDb(),
    SEED_DEMO: "true",
    HOTMART_HOTTOK: "hottok-teste",
    HOTMART_CHECKOUT_URL: "https://pay.hotmart.com/exemplo",
    ADMIN_EMAIL: "demo@melhorcarro.local",
    ...overrides,
  };
}

async function asJson(response: Response) {
  return response.json() as Promise<Record<string, any>>;
}

async function login(app: ReturnType<typeof createApp>, email: string, password = DEMO_PASSWORD) {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await asJson(response);
  const token = /mc_session=([^;]+)/.exec(response.headers.get("set-cookie") || "")?.[1];
  return { response, body, cookie: `mc_session=${token}` };
}

describe("api multi-loja", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearFipeCache();
  });

  it("separa o estoque, compara e não deixa a loja cancelada entrar", async () => {
    const app = createApp(testEnv());
    const centro = await login(app, "demo@melhorcarro.local");
    const norte = await login(app, "norte@melhorcarro.local");
    expect(centro.response.status).toBe(200);
    expect(centro.body.tenant.name).toBe("Revenda Centro BH");

    const centroCars = await asJson(
      await app.request("/api/vehicles", { headers: { cookie: centro.cookie } }),
    );
    const norteCars = await asJson(
      await app.request("/api/vehicles", { headers: { cookie: norte.cookie } }),
    );
    expect(centroCars.vehicles.some((car: { nome: string }) => car.nome.includes("Civic"))).toBe(true);
    expect(norteCars.vehicles.some((car: { nome: string }) => car.nome.includes("Civic"))).toBe(false);
    expect(norteCars.vehicles.some((car: { nome: string }) => car.nome.includes("Toro"))).toBe(true);

    const created = await app.request("/api/vehicles", {
      method: "POST",
      headers: { cookie: norte.cookie, "content-type": "application/json" },
      body: JSON.stringify({
        nome: "Carro só da Auto Norte",
        valor: "R$ 30.000",
        km: "10.000 km",
        ano: "2019",
      }),
    });
    expect(created.status).toBe(201);

    const centroAgain = await asJson(
      await app.request("/api/vehicles", { headers: { cookie: centro.cookie } }),
    );
    expect(
      centroAgain.vehicles.some((car: { nome: string }) => car.nome.includes("Auto Norte")),
    ).toBe(false);

    const inactive = await login(app, "inativa@melhorcarro.local");
    const blocked = await app.request("/api/vehicles", { headers: { cookie: inactive.cookie } });
    expect(blocked.status).toBe(402);
  });

  it("importa planilha, aplica webhook e consulta a FIPE pela conta com acesso", async () => {
    const app = createApp(testEnv({ SEED_DEMO: "false" }));
    const registered = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Marina",
        storeName: "Marina Seminovos",
        email: "marina@loja.test",
        password: "senha-segura",
      }),
    });
    expect(registered.status).toBe(201);
    const token = /mc_session=([^;]+)/.exec(registered.headers.get("set-cookie") || "")?.[1];
    const cookie = `mc_session=${token}`;
    const session = await asJson(registered);
    expect(session.access).toBe(true);
    expect(session.tenant.subscriptionStatus).toBe("trial");

    const imported = await app.request("/api/vehicles/import", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({
        vehicles: [
          { nome: "Onix importado", valor: "R$ 48.900", ano: "2018", km: "40.000 km" },
        ],
      }),
    });
    expect(imported.status).toBe(201);

    const denied = await app.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "errado" },
      body: JSON.stringify({ id: "evt-1", event: "PURCHASE_APPROVED", data: { buyer: { email: "marina@loja.test" } } }),
    });
    expect(denied.status).toBe(401);

    const approved = await app.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "hottok-teste" },
      body: JSON.stringify({
        id: "evt-1",
        event: "PURCHASE_APPROVED",
        data: { buyer: { email: "marina@loja.test" }, subscription: { subscriber: { code: "SUB9" } } },
      }),
    });
    expect((await asJson(approved)).matched).toBe(true);

    const canceled = await app.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hotmart-hottok": "hottok-teste" },
      body: JSON.stringify({
        id: "evt-2",
        event: "SUBSCRIPTION_CANCELLATION",
        data: { buyer: { email: "marina@loja.test" } },
      }),
    });
    expect(canceled.status).toBe(200);
    const afterCancel = await app.request("/api/vehicles", { headers: { cookie } });
    expect(afterCancel.status).toBe(402);

    const unconfigured = createApp(testEnv({ SEED_DEMO: "false", HOTMART_HOTTOK: "" }));
    const missing = await unconfigured.request("/api/webhooks/hotmart", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: "PURCHASE_APPROVED" }),
    });
    expect(missing.status).toBe(503);
  });

  it("guarda pedido de demonstração e a consulta FIPE atrás do login", async () => {
    const app = createApp(testEnv());
    const demo = await app.request("/api/demo-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "João",
        email: "joao@revenda.test",
        storeName: "Revenda do João",
        city: "Belo Horizonte",
      }),
    });
    expect(demo.status).toBe(201);
    expect((await asJson(demo.clone())).emailSent).toBe(false);

    const centro = await login(app, "demo@melhorcarro.local");
    const list = await asJson(
      await app.request("/api/admin/demo-requests", { headers: { cookie: centro.cookie } }),
    );
    expect(list.requests[0].email).toBe("joao@revenda.test");
    expect(list.requests[0].email_status).toBe("nao_configurado");

    const anon = await app.request("/api/fipe/carros/marcas");
    expect(anon.status).toBe(401);

    let upstreamCalls = 0;
    globalThis.fetch = async (input) => {
      upstreamCalls += 1;
      expect(String(input)).toContain("tabelafipe.info");
      return new Response(JSON.stringify({ brands: [{ name: "Fiat", slug: "fiat" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    const fipe = await asJson(
      await app.request("/api/fipe/carros/marcas", { headers: { cookie: centro.cookie } }),
    );
    expect(fipe[0]).toEqual({ nome: "Fiat", codigo: "fiat" });
    await app.request("/api/fipe/carros/marcas", { headers: { cookie: centro.cookie } });
    expect(upstreamCalls).toBe(1);
  });

  it("avisa o administrador por e-mail e ainda salva se o envio falhar", async () => {
    const sent: Array<{ to: string; from: string; subject: string }> = [];
    const app = createApp(
      testEnv({
        NOTIFY_EMAIL: "oluanmendes@gmail.com",
        EMAIL_FROM: "aviso@example.com",
        EMAIL: {
          async send(message) {
            sent.push(message);
            return { messageId: "local" };
          },
        },
      }),
    );
    const demo = await app.request("/api/demo-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Luan",
        email: "loja@exemplo.com",
        storeName: "Loja do Luan",
        city: "Belo Horizonte",
      }),
    });
    expect(demo.status).toBe(201);
    expect((await asJson(demo)).emailSent).toBe(true);
    expect(sent[0].to).toBe("oluanmendes@gmail.com");
    expect(sent[0].subject).toContain("Loja do Luan");

    const broken = createApp(
      testEnv({
        NOTIFY_EMAIL: "oluanmendes@gmail.com",
        EMAIL_FROM: "aviso@example.com",
        EMAIL: {
          async send() {
            throw new Error("domínio não verificado");
          },
        },
      }),
    );
    const stillSaved = await broken.request("/api/demo-requests", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Luan",
        email: "loja@exemplo.com",
        storeName: "Loja do Luan",
      }),
    });
    expect(stillSaved.status).toBe(201);
    expect((await asJson(stillSaved)).emailSent).toBe(false);
  });

  it("guarda a foto no banco da loja e não entrega para outra conta", async () => {
    const app = createApp(testEnv());
    const centro = await login(app, "demo@melhorcarro.local");
    const norte = await login(app, "norte@melhorcarro.local");
    const created = await asJson(
      await app.request("/api/vehicles", {
        method: "POST",
        headers: { cookie: centro.cookie, "content-type": "application/json" },
        body: JSON.stringify({
          nome: "Carro com link",
          valor: "R$ 40.000",
          imagem: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Fiat_Mobi_1.0_Like_2021.jpg/960px-Fiat_Mobi_1.0_Like_2021.jpg",
        }),
      }),
    );
    expect(created.imagem).toContain("https://upload.wikimedia.org/");
    expect(created.temFoto).toBe(false);

    const rejected = await app.request("/api/vehicles", {
      method: "POST",
      headers: { cookie: centro.cookie, "content-type": "application/json" },
      body: JSON.stringify({ nome: "Link inválido", valor: "R$ 10.000", imagem: "javascript:alert(1)" }),
    });
    expect(rejected.status).toBe(400);

    const png = Uint8Array.from(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    );
    const uploaded = await asJson(
      await app.request(`/api/vehicles/${created.id}/foto`, {
        method: "POST",
        headers: { cookie: centro.cookie, "content-type": "image/png" },
        body: png,
      }),
    );
    expect(uploaded.temFoto).toBe(true);

    const photo = await app.request(`/api/vehicles/${created.id}/foto`, {
      headers: { cookie: centro.cookie },
    });
    expect(photo.status).toBe(200);
    expect(photo.headers.get("content-type")).toBe("image/png");

    const hidden = await app.request(`/api/vehicles/${created.id}/foto`, {
      headers: { cookie: norte.cookie },
    });
    expect(hidden.status).toBe(404);
  });
});
