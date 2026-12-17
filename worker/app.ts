import { Hono, type Context } from "hono";
import { CENTRO_SAMPLE } from "../shared/samples";
import {
  FEATURES,
  PLAN,
  hasAccess,
  trialEndsAtFromNow,
} from "../shared/subscription";
import type { PreferenceWeights } from "../shared/types";
import { hashPassword, randomToken, safeEqual, sha256Hex, verifyPassword } from "./auth";
import { applySchema, ensureColumn, ensureReady, HttpError, type Env } from "./db";
import { fipeBrands, fipeFamilies, fipeVersions, fipeYears } from "./fipe";
import { notifyDemoRequest } from "./mail";
import { deleteVehiclePhoto, photoContentType, readVehiclePhoto, saveVehiclePhoto } from "./photos";
import { parseHotmartBody } from "./hotmart";
import { SCHEMA_SQL } from "./schema";
import { seedDemo } from "./seed";
import {
  countVehicles,
  deleteVehicle,
  getVehicle,
  insertVehicle,
  listVehicles,
  pickEditable,
  setRanking,
  setReaction,
  updateVehicle,
} from "./vehicles";

const SESSION_COOKIE = "mc_session";
const SESSION_SECONDS = 60 * 60 * 24 * 14;

function text(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function emailOf(value: unknown): string | null {
  const email = text(value, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function sessionCookie(token: string, requestUrl: string, env: Env, clear = false): string {
  const secure = new URL(requestUrl).protocol === "https:" || Boolean(env.CORS_ORIGIN);
  const parts = [
    `${SESSION_COOKIE}=${clear ? "" : encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${clear ? 0 : SESSION_SECONDS}`,
    env.CORS_ORIGIN ? "SameSite=None" : "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function applyCors(c: { req: { header: (name: string) => string | undefined }; header: (name: string, value: string) => void }, env: Env) {
  const allowed = (env.CORS_ORIGIN || "").split(",").map((item) => item.trim()).filter(Boolean);
  const origin = c.req.header("origin");
  if (!origin || !allowed.includes(origin)) return;
  c.header("Access-Control-Allow-Origin", origin);
  c.header("Access-Control-Allow-Credentials", "true");
  c.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  c.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  c.header("Vary", "Origin");
}

type SessionRow = {
  user_id: string;
  email: string;
  user_name: string;
  role: string;
  tenant_id: string;
  tenant_name: string;
  plan: string;
  subscription_status: string;
  trial_ends_at: string | null;
  expires_at: string;
};

async function readSession(env: Env, cookieHeader: string | undefined) {
  const token = readCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.id AS user_id, u.email, u.name AS user_name, u.role, u.tenant_id,
            t.name AS tenant_name, t.plan, t.subscription_status, t.trial_ends_at,
            s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN tenants t ON t.id = u.tenant_id
     WHERE s.token_hash = ?`,
  )
    .bind(tokenHash)
    .first<SessionRow>();
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  const access = hasAccess(row.subscription_status, row.trial_ends_at);
  const admin = (env.ADMIN_EMAIL || "").trim().toLowerCase();
  return {
    access,
    user: {
      id: row.user_id,
      name: row.user_name,
      email: row.email,
      role: row.role,
      isAdmin: Boolean(admin) && admin === row.email.toLowerCase(),
    },
    tenant: {
      id: row.tenant_id,
      name: row.tenant_name,
      plan: row.plan,
      subscriptionStatus: row.subscription_status,
      trialEndsAt: row.trial_ends_at,
    },
  };
}

async function openSession(env: Env, userId: string) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(tokenHash, userId, new Date(now.getTime() + SESSION_SECONDS * 1000).toISOString(), now.toISOString())
    .run();
  return token;
}

export function createApp(env: Env) {
  const app = new Hono();

  app.use("*", async (c, next) => {
    if (c.req.method === "OPTIONS") {
      applyCors(c, env);
      return c.body(null, 204);
    }
    await ensureReady(env, async (readyEnv) => {
      await applySchema(readyEnv.DB, SCHEMA_SQL);
      await ensureColumn(
        readyEnv.DB,
        "demo_requests",
        "email_status",
        "ALTER TABLE demo_requests ADD COLUMN email_status TEXT NOT NULL DEFAULT '';",
      );
      if (readyEnv.SEED_DEMO === "true") await seedDemo(readyEnv.DB);
    });
    await next();
    applyCors(c, env);
  });

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json(
        {
          error: error.message,
          code: error.status === 402 ? "subscription_inactive" : undefined,
        },
        error.status as 400,
      );
    }
    console.error(error);
    return c.json({ error: "Erro interno." }, 500);
  });

  app.notFound((c) => c.json({ error: "Endpoint não encontrado." }, 404));

  app.get("/api/ping", async (c) => {
    await env.DB.prepare("SELECT 1 AS ok").bind().first();
    return c.json({ ok: true, service: "melhorcarro" });
  });

  app.get("/api/public/config", (c) =>
    c.json({
      plan: PLAN,
      features: FEATURES,
      checkoutUrl: env.HOTMART_CHECKOUT_URL || null,
    }),
  );

  app.post("/api/demo-requests", async (c) => {
    const body = await readJson(c);
    const name = text(body.name, 120);
    const email = emailOf(body.email);
    const storeName = text(body.storeName, 120);
    const phone = text(body.phone, 40);
    const city = text(body.city, 80);
    const message = text(body.message, 2000);
    if (name.length < 2) throw new HttpError(400, "Informe seu nome.");
    if (!email) throw new HttpError(400, "Informe um e-mail válido.");
    if (storeName.length < 2) throw new HttpError(400, "Informe o nome da loja.");
    const emailStatus = await notifyDemoRequest(env, {
      name,
      email,
      phone,
      storeName,
      city,
      message,
    });
    await env.DB.prepare(
      `INSERT INTO demo_requests (id, name, email, phone, store_name, city, message, email_status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        name,
        email,
        phone,
        storeName,
        city,
        message,
        emailStatus,
        new Date().toISOString(),
      )
      .run();
    return c.json({ ok: true, emailSent: emailStatus === "enviado" }, 201);
  });

  app.post("/api/auth/register", async (c) => {
    const body = await readJson(c);
    const name = text(body.name, 120);
    const storeName = text(body.storeName, 120);
    const email = emailOf(body.email);
    const password = String(body.password ?? "");
    if (name.length < 2) throw new HttpError(400, "Informe seu nome.");
    if (storeName.length < 2) throw new HttpError(400, "Informe o nome da loja.");
    if (!email) throw new HttpError(400, "Informe um e-mail válido.");
    if (password.length < 8 || password.length > 200) {
      throw new HttpError(400, "A senha precisa ter entre 8 e 200 caracteres.");
    }
    const taken = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (taken) throw new HttpError(409, "Já existe uma conta com esse e-mail.");

    const now = new Date().toISOString();
    const tenantId = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);
    await env.DB.prepare(
      `INSERT INTO tenants (id, name, plan, subscription_status, trial_ends_at, created_at)
       VALUES (?, ?, 'revenda', 'trial', ?, ?)`,
    )
      .bind(tenantId, storeName, trialEndsAtFromNow(), now)
      .run();
    try {
      await env.DB.prepare(
        `INSERT INTO users (id, tenant_id, email, name, password_hash, role, created_at)
         VALUES (?, ?, ?, ?, ?, 'owner', ?)`,
      )
        .bind(userId, tenantId, email, name, passwordHash, now)
        .run();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (/unique/i.test(message)) throw new HttpError(409, "Já existe uma conta com esse e-mail.");
      throw error;
    }
    await env.DB.prepare(
      "INSERT INTO preferences (tenant_id, quilometragem, potencia_motor, portas, ano) VALUES (?, 4, 3, 2, 1)",
    )
      .bind(tenantId)
      .run();
    const token = await openSession(env, userId);
    c.header("Set-Cookie", sessionCookie(token, c.req.url, env));
    const session = await readSession(env, `${SESSION_COOKIE}=${encodeURIComponent(token)}`);
    return c.json(session, 201);
  });

  app.post("/api/auth/login", async (c) => {
    const body = await readJson(c);
    const email = emailOf(body.email);
    const password = String(body.password ?? "");
    const invalid = new HttpError(401, "E-mail ou senha inválidos.");
    if (!email || !password) throw invalid;
    const user = await env.DB.prepare(
      "SELECT id, password_hash FROM users WHERE email = ?",
    )
      .bind(email)
      .first<{ id: string; password_hash: string }>();
    const matches = user ? await verifyPassword(password, user.password_hash) : false;
    if (!user || !matches) throw invalid;
    const token = await openSession(env, user.id);
    c.header("Set-Cookie", sessionCookie(token, c.req.url, env));
    const session = await readSession(env, `${SESSION_COOKIE}=${encodeURIComponent(token)}`);
    return c.json(session);
  });

  app.post("/api/auth/logout", async (c) => {
    const token = readCookie(c.req.header("cookie"), SESSION_COOKIE);
    if (token) {
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
        .bind(await sha256Hex(token))
        .run();
    }
    c.header("Set-Cookie", sessionCookie("", c.req.url, env, true));
    return c.json({ ok: true });
  });

  app.get("/api/auth/me", async (c) => {
    const session = await readSession(env, c.req.header("cookie"));
    if (!session) return c.json({ user: null });
    return c.json(session);
  });

  app.get("/api/billing", async (c) => {
    const session = await requireUser(c, env);
    return c.json({
      plan: PLAN,
      features: FEATURES,
      status: session.tenant.subscriptionStatus,
      trialEndsAt: session.tenant.trialEndsAt,
      access: session.access,
      checkoutUrl: env.HOTMART_CHECKOUT_URL || null,
    });
  });

  app.get("/api/admin/demo-requests", async (c) => {
    const session = await requireUser(c, env);
    if (!session.user.isAdmin) throw new HttpError(403, "Acesso restrito.");
    const rows = await env.DB.prepare(
      "SELECT * FROM demo_requests ORDER BY created_at DESC LIMIT 200",
    )
      .bind()
      .all();
    return c.json({ requests: rows.results });
  });

  app.post("/api/webhooks/hotmart", async (c) => {
    if (!env.HOTMART_HOTTOK) {
      return c.json({ error: "Webhook da Hotmart não configurado." }, 503);
    }
    const body = await readBody(c);
    const provided = text(c.req.header("x-hotmart-hottok") || body.hottok, 200);
    if (!provided || !safeEqual(provided, env.HOTMART_HOTTOK)) {
      return c.json({ error: "Token do webhook inválido." }, 401);
    }
    const notice = parseHotmartBody(body);
    const existing = await env.DB.prepare("SELECT id FROM subscription_events WHERE id = ?")
      .bind(notice.eventId)
      .first();
    if (existing) return c.json({ ok: true, duplicate: true });

    let tenantId: string | null = null;
    if (notice.email && notice.nextStatus) {
      const user = await env.DB.prepare("SELECT tenant_id FROM users WHERE email = ?")
        .bind(notice.email)
        .first<{ tenant_id: string }>();
      if (user) {
        tenantId = user.tenant_id;
        await env.DB.prepare(
          `UPDATE tenants
           SET subscription_status = ?, hotmart_subscriber_code = COALESCE(?, hotmart_subscriber_code),
               trial_ends_at = CASE WHEN ? = 'active' THEN NULL ELSE trial_ends_at END
           WHERE id = ?`,
        )
          .bind(notice.nextStatus, notice.subscriberCode || null, notice.nextStatus, tenantId)
          .run();
      }
    }

    await env.DB.prepare(
      `INSERT INTO subscription_events (id, tenant_id, email, event, status_applied, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        notice.eventId,
        tenantId,
        notice.email,
        notice.event.slice(0, 80),
        notice.nextStatus,
        new Date().toISOString(),
      )
      .run();

    return c.json({ ok: true, matched: Boolean(tenantId), status: notice.nextStatus });
  });

  app.get("/api/preferences", async (c) => {
    const session = await requireAccess(c, env);
    return c.json(await loadPreferences(env, session.tenant.id));
  });

  app.put("/api/preferences", async (c) => {
    const session = await requireAccess(c, env);
    const body = await readJson(c);
    const weights = {
      quilometragem: weight(body.quilometragem),
      potenciaMotor: weight(body.potenciaMotor),
      portas: weight(body.portas),
      ano: weight(body.ano),
    };
    await env.DB.prepare(
      `INSERT INTO preferences (tenant_id, quilometragem, potencia_motor, portas, ano)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(tenant_id) DO UPDATE SET
         quilometragem = excluded.quilometragem,
         potencia_motor = excluded.potencia_motor,
         portas = excluded.portas,
         ano = excluded.ano`,
    )
      .bind(session.tenant.id, weights.quilometragem, weights.potenciaMotor, weights.portas, weights.ano)
      .run();
    return c.json(weights);
  });

  app.get("/api/vehicles", async (c) => {
    const session = await requireAccess(c, env);
    const vehicles = await listVehicles(env.DB, session.tenant.id);
    return c.json({ vehicles, limit: PLAN.vehicleLimit });
  });

  app.post("/api/vehicles", async (c) => {
    const session = await requireAccess(c, env);
    await assertCapacity(env, session.tenant.id, 1);
    const created = await insertVehicle(env.DB, session.tenant.id, pickEditable(await readJson(c)));
    return c.json(created, 201);
  });

  app.post("/api/vehicles/import", async (c) => {
    const session = await requireAccess(c, env);
    const body = await readJson(c);
    const items = Array.isArray(body.vehicles) ? body.vehicles : null;
    if (!items || items.length === 0) throw new HttpError(400, "A planilha não tem veículos.");
    if (items.length > 1000) throw new HttpError(400, "Importe no máximo 1.000 veículos por vez.");
    await assertCapacity(env, session.tenant.id, items.length);
    const created = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      created.push(
        await insertVehicle(env.DB, session.tenant.id, {
          ...pickEditable(item as Record<string, unknown>),
          origem: "Planilha",
        }),
      );
    }
    return c.json({ imported: created.length, vehicles: created }, 201);
  });

  app.post("/api/vehicles/sample", async (c) => {
    const session = await requireAccess(c, env);
    const total = await countVehicles(env.DB, session.tenant.id);
    if (total > 0) {
      throw new HttpError(409, "O estoque de exemplo só entra quando a loja ainda não tem veículos.");
    }
    for (const car of CENTRO_SAMPLE) {
      await insertVehicle(env.DB, session.tenant.id, car);
    }
    return c.json({ imported: CENTRO_SAMPLE.length }, 201);
  });

  app.put("/api/vehicles/ranking", async (c) => {
    const session = await requireAccess(c, env);
    const body = await readJson(c);
    const ids = Array.isArray(body.ids) ? body.ids.map((id) => text(id, 80)).filter(Boolean) : [];
    await setRanking(env.DB, session.tenant.id, ids.slice(0, PLAN.vehicleLimit));
    return c.json({ ok: true });
  });

  app.patch("/api/vehicles/:id", async (c) => {
    const session = await requireAccess(c, env);
    const updated = await updateVehicle(
      env.DB,
      session.tenant.id,
      c.req.param("id"),
      pickEditable(await readJson(c)),
    );
    return c.json(updated);
  });

  app.delete("/api/vehicles/:id", async (c) => {
    const session = await requireAccess(c, env);
    await deleteVehicle(env.DB, session.tenant.id, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/vehicles/:id/foto", async (c) => {
    const session = await requireAccess(c, env);
    const photo = await readVehiclePhoto(env.DB, session.tenant.id, c.req.param("id"));
    return new Response(new Uint8Array(photo.bytes), {
      headers: {
        "content-type": photo.type,
        "cache-control": "private, max-age=3600",
      },
    });
  });

  app.post("/api/vehicles/:id/foto", async (c) => {
    const session = await requireAccess(c, env);
    const type = photoContentType(c.req.header("content-type"));
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const saved = await saveVehiclePhoto(env.DB, session.tenant.id, c.req.param("id"), type, bytes);
    return c.json(saved);
  });

  app.delete("/api/vehicles/:id/foto", async (c) => {
    const session = await requireAccess(c, env);
    return c.json(await deleteVehiclePhoto(env.DB, session.tenant.id, c.req.param("id")));
  });

  app.post("/api/vehicles/:id/reaction", async (c) => {
    const session = await requireAccess(c, env);
    const body = await readJson(c);
    const updated = await setReaction(
      env.DB,
      session.tenant.id,
      c.req.param("id"),
      text(body.action, 20),
    );
    return c.json(updated);
  });

  const serveFipe = async (c: Context, load: () => Promise<unknown>) => {
    await requireAccess(c, env);
    try {
      return c.json(await load());
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha ao consultar a FIPE.";
      throw new HttpError(502, message);
    }
  };

  app.get("/api/fipe/carros/marcas", (c) => serveFipe(c, () => fipeBrands(env.DB)));
  app.get("/api/fipe/carros/marcas/:marca/familias", (c) =>
    serveFipe(c, () => fipeFamilies(env.DB, c.req.param("marca"))),
  );
  app.get("/api/fipe/carros/marcas/:marca/familias/:familia/versoes", (c) =>
    serveFipe(c, () => fipeVersions(env.DB, c.req.param("marca"), c.req.param("familia"))),
  );
  app.get("/api/fipe/carros/marcas/:marca/versoes/:versao/anos", (c) =>
    serveFipe(c, () => fipeYears(env.DB, c.req.param("marca"), c.req.param("versao"))),
  );

  return app;
}

async function readJson(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new HttpError(400, "Envie um JSON com os campos do formulário.");
    }
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Não consegui ler o JSON enviado.");
  }
}

async function readBody(c: { req: { header: (name: string) => string | undefined; text: () => Promise<string>; json: () => Promise<unknown> } }) {
  const type = c.req.header("content-type") || "";
  if (type.includes("application/json")) return readJson(c);
  const raw = await c.req.text();
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // formulário antigo da Hotmart
  }
  return Object.fromEntries(new URLSearchParams(raw)) as Record<string, unknown>;
}

async function requireUser(c: { req: { header: (name: string) => string | undefined } }, env: Env) {
  const session = await readSession(env, c.req.header("cookie"));
  if (!session) throw new HttpError(401, "Faça login para continuar.");
  return session;
}

async function requireAccess(c: { req: { header: (name: string) => string | undefined } }, env: Env) {
  const session = await requireUser(c, env);
  if (!session.access) {
    throw new HttpError(402, "A assinatura desta loja não está ativa.");
  }
  return session;
}

async function assertCapacity(env: Env, tenantId: string, incoming: number) {
  const total = await countVehicles(env.DB, tenantId);
  if (total + incoming > PLAN.vehicleLimit) {
    throw new HttpError(403, `O plano Revenda comporta até ${PLAN.vehicleLimit} veículos.`);
  }
}

function weight(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(5, Math.round(number)));
}

async function loadPreferences(env: Env, tenantId: string): Promise<PreferenceWeights> {
  const row = await env.DB.prepare("SELECT * FROM preferences WHERE tenant_id = ?")
    .bind(tenantId)
    .first<{ quilometragem: number; potencia_motor: number; portas: number; ano: number }>();
  return {
    quilometragem: Number(row?.quilometragem ?? 4),
    potenciaMotor: Number(row?.potencia_motor ?? 3),
    portas: Number(row?.portas ?? 2),
    ano: Number(row?.ano ?? 1),
  };
}

