import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCHEMA_SQL } from "./schema";

describe("schema", () => {
  it("é o mesmo SQL da migração do D1", () => {
    expect(readFileSync("migrations/0001_init.sql", "utf8")).toBe(SCHEMA_SQL);
  });
});
