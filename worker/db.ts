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

export interface OutboundEmail {
  to: string;
  from: string;
  subject: string;
  text: string;
}

export interface EmailBinding {
  send(message: OutboundEmail): Promise<{ messageId?: string }>;
}

export interface Env {
  DB: SqlDb;
  SEED_DEMO?: string;
  HOTMART_HOTTOK?: string;
  HOTMART_CHECKOUT_URL?: string;
  CORS_ORIGIN?: string;
  ADMIN_EMAIL?: string;
  NOTIFY_EMAIL?: string;
  EMAIL_FROM?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  EMAIL?: EmailBinding;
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

/**
 * Cada requisição prepara o próprio banco. O binding do D1 ou do Durable
 * Object pode ser outro objeto a cada chamada, então nada fica guardado nele.
 */
export async function ensureReady(env: Env, prepare: (env: Env) => Promise<void>) {
  await prepare(env);
}

export async function ensureColumn(db: SqlDb, table: string, column: string, statement: string) {
  const info = await db.prepare(`PRAGMA table_info(${table})`).bind().all<{ name: string }>();
  if (info.results.some((row) => row.name === column)) return;
  await db.exec(statement);
}
