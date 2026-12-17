import { createApp } from "./app";
import type { Env, SqlDb, SqlStatement } from "./db";

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T>(): Promise<{ results?: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

interface D1Database {
  prepare(sql: string): D1Statement;
  exec(sql: string): Promise<unknown>;
}

interface AssetBinding {
  fetch(request: Request): Promise<Response>;
}

interface EmailBinding {
  send(message: { to: string; from: string; subject: string; text: string }): Promise<{ messageId?: string }>;
}

interface CloudflareEnv {
  DB: D1Database;
  ASSETS?: AssetBinding;
  EMAIL?: EmailBinding;
  SEED_DEMO?: string;
  HOTMART_HOTTOK?: string;
  HOTMART_CHECKOUT_URL?: string;
  CORS_ORIGIN?: string;
  ADMIN_EMAIL?: string;
  NOTIFY_EMAIL?: string;
  EMAIL_FROM?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
}

function adaptD1(database: D1Database): SqlDb {
  return {
    prepare(sql: string) {
      const statement = database.prepare(sql);
      return {
        bind(...values: unknown[]): SqlStatement {
          const bound = values.length > 0 ? statement.bind(...values) : statement;
          return {
            bind() {
              throw new Error("bind já foi chamado");
            },
            async all<T>() {
              const result = await bound.all<T>();
              return { results: (result.results ?? []) as T[] };
            },
            async first<T>() {
              return ((await bound.first<T>()) ?? null) as T | null;
            },
            async run() {
              const result = await bound.run();
              return {
                success: result.success !== false,
                meta: { changes: result.meta?.changes ?? 0 },
              };
            },
          };
        },
      };
    },
    async exec(sql: string) {
      await database.exec(sql);
    },
  };
}

function toEnv(env: CloudflareEnv): Env {
  return {
    DB: adaptD1(env.DB),
    SEED_DEMO: env.SEED_DEMO,
    HOTMART_HOTTOK: env.HOTMART_HOTTOK,
    HOTMART_CHECKOUT_URL: env.HOTMART_CHECKOUT_URL,
    CORS_ORIGIN: env.CORS_ORIGIN,
    ADMIN_EMAIL: env.ADMIN_EMAIL,
    NOTIFY_EMAIL: env.NOTIFY_EMAIL,
    EMAIL_FROM: env.EMAIL_FROM,
    RESEND_API_KEY: env.RESEND_API_KEY,
    RESEND_FROM: env.RESEND_FROM,
    EMAIL: env.EMAIL,
  };
}

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return createApp(toEnv(env)).fetch(request);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Não encontrado", { status: 404 });
  },
};
