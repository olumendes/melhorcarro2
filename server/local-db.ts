import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SqlDb, SqlStatement } from "../worker/db";

type SyncStatement = {
  all(...params: unknown[]): Record<string, unknown>[];
  get(...params: unknown[]): Record<string, unknown> | undefined;
  run(...params: unknown[]): { changes?: number | bigint };
};

type SyncDatabase = {
  exec(sql: string): void;
  prepare(sql: string): SyncStatement;
};

class Statement implements SqlStatement {
  constructor(
    private database: SyncDatabase,
    private sql: string,
    private params: unknown[] = [],
  ) {}

  bind(...values: unknown[]) {
    return new Statement(this.database, this.sql, values);
  }

  async all<T>() {
    return { results: this.database.prepare(this.sql).all(...this.params) as T[] };
  }

  async first<T>() {
    return (this.database.prepare(this.sql).get(...this.params) as T | undefined) ?? null;
  }

  async run() {
    const result = this.database.prepare(this.sql).run(...this.params);
    return { success: true, meta: { changes: Number(result.changes ?? 0) } };
  }
}

export function createSqlDb(database: SyncDatabase): SqlDb {
  return {
    prepare(sql: string) {
      return new Statement(database, sql);
    },
    async exec(sql: string) {
      database.exec(sql);
    },
  };
}

let singleton: SqlDb | null = null;

export function getLocalDb(): SqlDb {
  if (singleton) return singleton;
  const file = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "melhorcarro.sqlite");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const database = new DatabaseSync(file) as unknown as SyncDatabase;
  database.exec("PRAGMA journal_mode = WAL;");
  database.exec("PRAGMA foreign_keys = ON;");
  singleton = createSqlDb(database);
  return singleton;
}

export function openMemoryDb(): SqlDb {
  return createSqlDb(new DatabaseSync(":memory:") as unknown as SyncDatabase);
}
