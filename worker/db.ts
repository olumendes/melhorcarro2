export interface SqlRunResult {
  success: boolean;
  meta: { changes: number };
}

export interface SqlStatement {
  bind(...values: unknown[]): SqlStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<SqlRunResult>;
}

export interface SqlDb {
  prepare(sql: string): { bind(...values: unknown[]): SqlStatement };
  exec(sql: string): Promise<void>;
}

export interface Env {
  DB: SqlDb;
  SEED_DEMO?: string;
  HOTMART_HOTTOK?: string;
  HOTMART_CHECKOUT_URL?: string;
  CORS_ORIGIN?: string;
  ADMIN_EMAIL?: string;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function applySchema(db: SqlDb, sql: string) {
  const statements = sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith("--"));
  for (const statement of statements) {
    await db.exec(statement.endsWith(";") ? statement : `${statement};`);
  }
}

const ready = new WeakMap<SqlDb, Promise<void>>();

export function ensureReady(env: Env, prepare: (env: Env) => Promise<void>) {
  let pending = ready.get(env.DB);
  if (!pending) {
    pending = prepare(env);
    ready.set(env.DB, pending);
  }
  return pending;
}
