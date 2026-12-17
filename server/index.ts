import express from "express";
import { createApp } from "../worker/app";
import type { Env } from "../worker/db";
import { getLocalDb } from "./local-db";
import { toNodeHandler } from "./node-adapter";

export function localEnv(): Env {
  const seeding =
    process.env.SEED_DEMO ??
    (process.env.NODE_ENV === "production" ? "false" : "true");
  return {
    DB: getLocalDb(),
    SEED_DEMO: seeding,
    HOTMART_HOTTOK: process.env.HOTMART_HOTTOK || "",
    HOTMART_CHECKOUT_URL: process.env.HOTMART_CHECKOUT_URL || "",
    CORS_ORIGIN: process.env.CORS_ORIGIN || "",
    ADMIN_EMAIL:
      process.env.ADMIN_EMAIL ||
      (seeding === "true" ? "demo@melhorcarro.local" : ""),
  };
}

export function createServer() {
  const app = express();
  const env = localEnv();
  if (env.SEED_DEMO === "true") {
    console.log("SEED_DEMO ativo: contas locais de demonstração serão criadas no primeiro acesso.");
  }
  app.use(toNodeHandler(createApp(env)));
  return app;
}
