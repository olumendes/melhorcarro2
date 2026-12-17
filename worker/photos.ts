import type { SqlDb } from "./db";
import { HttpError } from "./db";
import { getVehicle } from "./vehicles";

export const MAX_PHOTO_BYTES = 300 * 1024;

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function photoContentType(header: string | undefined): string {
  const type = (header || "").split(";")[0].trim().toLowerCase();
  if (!TYPES.has(type)) {
    throw new HttpError(400, "Envie uma foto JPG, PNG ou WebP.");
  }
  return type;
}

export function assertPhotoBytes(bytes: Uint8Array, type: string) {
  if (bytes.byteLength === 0) throw new HttpError(400, "A foto chegou vazia.");
  if (bytes.byteLength > MAX_PHOTO_BYTES) {
    throw new HttpError(400, "A foto precisa ter no máximo 300 KB.");
  }
  const ok =
    (type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
    (type === "image/png" &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47) ||
    (type === "image/webp" &&
      bytes.byteLength > 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP");
  if (!ok) throw new HttpError(400, "O arquivo não parece ser uma foto JPG, PNG ou WebP.");
}

export function asPhotoBytes(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  throw new HttpError(404, "Foto não encontrada.");
}

export async function saveVehiclePhoto(
  db: SqlDb,
  tenantId: string,
  vehicleId: string,
  type: string,
  bytes: Uint8Array,
) {
  const vehicle = await getVehicle(db, tenantId, vehicleId);
  if (!vehicle) throw new HttpError(404, "Veículo não encontrado.");
  assertPhotoBytes(bytes, type);
  await db
    .prepare(
      `INSERT INTO vehicle_photos (vehicle_id, tenant_id, content_type, bytes, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(vehicle_id) DO UPDATE SET
         tenant_id = excluded.tenant_id,
         content_type = excluded.content_type,
         bytes = excluded.bytes,
         updated_at = excluded.updated_at`,
    )
    .bind(vehicleId, tenantId, type, bytes, new Date().toISOString())
    .run();
  return getVehicle(db, tenantId, vehicleId);
}

export async function readVehiclePhoto(db: SqlDb, tenantId: string, vehicleId: string) {
  const row = await db
    .prepare(
      "SELECT content_type, bytes FROM vehicle_photos WHERE vehicle_id = ? AND tenant_id = ?",
    )
    .bind(vehicleId, tenantId)
    .first<{ content_type: string; bytes: unknown }>();
  if (!row) throw new HttpError(404, "Foto não encontrada.");
  return { type: row.content_type, bytes: asPhotoBytes(row.bytes) };
}

export async function deleteVehiclePhoto(db: SqlDb, tenantId: string, vehicleId: string) {
  const vehicle = await getVehicle(db, tenantId, vehicleId);
  if (!vehicle) throw new HttpError(404, "Veículo não encontrado.");
  await db
    .prepare("DELETE FROM vehicle_photos WHERE vehicle_id = ? AND tenant_id = ?")
    .bind(vehicleId, tenantId)
    .run();
  return getVehicle(db, tenantId, vehicleId);
}
