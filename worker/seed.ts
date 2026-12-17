import { CENTRO_SAMPLE, NORTE_SAMPLE } from "../shared/samples";
import { trialEndsAtFromNow } from "../shared/subscription";
import type { VehicleInput } from "../shared/types";
import { hashPassword } from "./auth";
import type { SqlDb } from "./db";
import { insertVehicle } from "./vehicles";

export const DEMO_PASSWORD = "Demonstracao149";

async function createStore(
  db: SqlDb,
  passwordHash: string,
  store: { email: string; name: string; storeName: string; status: string; cars: VehicleInput[] },
) {
  const existing = await db
    .prepare("SELECT id FROM users WHERE email = ?")
    .bind(store.email)
    .first();
  if (existing) return;

  const now = new Date().toISOString();
  const tenantId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO tenants (id, name, plan, subscription_status, trial_ends_at, created_at)
       VALUES (?, ?, 'revenda', ?, ?, ?)`,
    )
    .bind(
      tenantId,
      store.storeName,
      store.status,
      store.status === "trial" ? trialEndsAtFromNow() : null,
      now,
    )
    .run();
  await db
    .prepare(
      `INSERT INTO users (id, tenant_id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, ?, 'owner', ?)`,
    )
    .bind(userId, tenantId, store.email, store.name, passwordHash, now)
    .run();
  await db
    .prepare(
      `INSERT INTO preferences (tenant_id, quilometragem, potencia_motor, portas, ano)
       VALUES (?, 4, 3, 2, 1)`,
    )
    .bind(tenantId)
    .run();
  for (const car of store.cars) {
    await insertVehicle(db, tenantId, car);
  }
}

export async function seedDemo(db: SqlDb) {
  const existing = await db
    .prepare("SELECT COUNT(*) AS total FROM users WHERE email IN (?, ?, ?)")
    .bind("demo@melhorcarro.local", "norte@melhorcarro.local", "inativa@melhorcarro.local")
    .first<{ total: number }>();
  if (Number(existing?.total || 0) >= 3) return;

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  await createStore(db, passwordHash, {
    email: "demo@melhorcarro.local",
    name: "Ana Demo",
    storeName: "Revenda Centro BH",
    status: "active",
    cars: CENTRO_SAMPLE,
  });
  await createStore(db, passwordHash, {
    email: "norte@melhorcarro.local",
    name: "Carlos Norte",
    storeName: "Auto Norte Contagem",
    status: "active",
    cars: NORTE_SAMPLE,
  });
  await createStore(db, passwordHash, {
    email: "inativa@melhorcarro.local",
    name: "Loja Inativa",
    storeName: "Revenda Sem Plano",
    status: "canceled",
    cars: [],
  });
}
