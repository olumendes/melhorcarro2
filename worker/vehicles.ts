import { extractYear, parseLocaleInteger } from "../shared/numbers";
import { formatCents, parseMoneyToCents } from "../shared/money";
import type { Vehicle, VehicleInput } from "../shared/types";
import type { SqlDb } from "./db";
import { HttpError } from "./db";

const EDITABLE = [
  "nome",
  "marca",
  "modelo",
  "versao",
  "ano",
  "valor",
  "km",
  "localizacao",
  "combustivel",
  "portas",
  "cambio",
  "cor",
  "motor",
  "potenciaMotor",
  "direcao",
  "tracao",
  "situacao",
  "descricao",
  "link",
  "imagem",
  "origem",
  "codigoFipe",
  "precoFipe",
  "fipeMesReferencia",
  "likes",
  "dislikes",
  "ignored",
  "tags",
  "notas",
] as const;

function text(value: unknown, max: number): string {
  return String(value ?? "").trim().slice(0, max);
}

function imageUrl(value: unknown): string {
  const raw = text(value, 2000);
  if (!raw) return "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, "A URL da foto precisa começar com http:// ou https://.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HttpError(400, "A URL da foto precisa começar com http:// ou https://.");
  }
  return url.toString();
}

function flag(value: unknown): number {
  return value === true || value === 1 || value === "1" ? 1 : 0;
}

function clampCount(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return 1;
}

export function rowToVehicle(row: Record<string, unknown>): Vehicle {
  const valorCentavos = row.valor_centavos == null ? null : Number(row.valor_centavos);
  const precoFipeCentavos = row.preco_fipe_centavos == null ? null : Number(row.preco_fipe_centavos);
  let tags: string[] = [];
  try {
    const parsed = JSON.parse(String(row.tags || "[]"));
    if (Array.isArray(parsed)) tags = parsed.map((tag) => String(tag)).slice(0, 12);
  } catch {
    tags = [];
  }
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    marca: String(row.marca ?? ""),
    modelo: String(row.modelo ?? ""),
    versao: String(row.versao ?? ""),
    ano: String(row.ano ?? ""),
    valor: String(row.valor ?? ""),
    valorCentavos: Number.isFinite(valorCentavos) ? valorCentavos : null,
    km: String(row.km ?? ""),
    kmNum: row.km_num == null ? null : Number(row.km_num),
    localizacao: String(row.localizacao ?? ""),
    combustivel: String(row.combustivel ?? ""),
    portas: String(row.portas ?? ""),
    cambio: String(row.cambio ?? ""),
    cor: String(row.cor ?? ""),
    motor: String(row.motor ?? ""),
    potenciaMotor: String(row.potencia_motor ?? ""),
    direcao: String(row.direcao ?? ""),
    tracao: String(row.tracao ?? ""),
    situacao: String(row.situacao ?? ""),
    descricao: String(row.descricao ?? ""),
    link: String(row.link ?? ""),
    imagem: String(row.imagem ?? ""),
    temFoto: Number(row.tem_foto) === 1,
    origem: String(row.origem ?? ""),
    codigoFipe: String(row.codigo_fipe ?? ""),
    precoFipe: String(row.preco_fipe ?? ""),
    precoFipeCentavos: Number.isFinite(precoFipeCentavos) ? precoFipeCentavos : null,
    fipeMesReferencia: String(row.fipe_mes_referencia ?? ""),
    likes: Number(row.likes) || 0,
    dislikes: Number(row.dislikes) || 0,
    ignored: Number(row.ignored) === 1,
    tags,
    notas: String(row.notas ?? ""),
    rankingPos: row.ranking_pos == null ? null : Number(row.ranking_pos),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export function vehicleToInput(vehicle: Vehicle): VehicleInput {
  return {
    nome: vehicle.nome,
    marca: vehicle.marca,
    modelo: vehicle.modelo,
    versao: vehicle.versao,
    ano: vehicle.ano,
    valor: vehicle.valor,
    km: vehicle.km,
    localizacao: vehicle.localizacao,
    combustivel: vehicle.combustivel,
    portas: vehicle.portas,
    cambio: vehicle.cambio,
    cor: vehicle.cor,
    motor: vehicle.motor,
    potenciaMotor: vehicle.potenciaMotor,
    direcao: vehicle.direcao,
    tracao: vehicle.tracao,
    situacao: vehicle.situacao,
    descricao: vehicle.descricao,
    link: vehicle.link,
    imagem: vehicle.imagem,
    origem: vehicle.origem,
    codigoFipe: vehicle.codigoFipe,
    precoFipe: vehicle.precoFipe,
    fipeMesReferencia: vehicle.fipeMesReferencia,
    likes: vehicle.likes,
    dislikes: vehicle.dislikes,
    ignored: vehicle.ignored,
    tags: vehicle.tags,
    notas: vehicle.notas,
  };
}

export function pickEditable(body: Record<string, unknown>): VehicleInput {
  const picked: VehicleInput = {};
  for (const key of EDITABLE) {
    if (key in body) (picked as Record<string, unknown>)[key] = body[key];
  }
  return picked;
}

export function normalizeVehicle(input: VehicleInput, requireIdentity: boolean) {
  const nome = text(input.nome, 180);
  const marca = text(input.marca, 80);
  const modelo = text(input.modelo, 80);
  if (requireIdentity && nome.length < 2 && `${marca} ${modelo}`.trim().length < 2) {
    throw new HttpError(400, "Informe o nome do veículo.");
  }
  const displayName = nome || `${marca} ${modelo}`.trim();
  const valorInformado = input.valor != null && String(input.valor).trim() !== "";
  const valorCentavos = valorInformado ? parseMoneyToCents(input.valor) : null;
  if (requireIdentity && valorCentavos == null) {
    throw new HttpError(400, "Informe o preço do veículo. Exemplo: R$ 98.900.");
  }
  if (valorInformado && valorCentavos == null) {
    throw new HttpError(400, "Não consegui ler o preço. Use um valor como R$ 98.900.");
  }
  const precoInformado = input.precoFipe != null && String(input.precoFipe).trim() !== "";
  const precoFipeCentavos = precoInformado ? parseMoneyToCents(input.precoFipe) : null;
  if (precoInformado && precoFipeCentavos == null) {
    throw new HttpError(400, "Não consegui ler o preço FIPE.");
  }
  const km = text(input.km, 40);
  const ano = text(input.ano, 12);
  let likes = clampCount(input.likes);
  let dislikes = clampCount(input.dislikes);
  if (likes && dislikes) dislikes = 0;
  const tags = Array.isArray(input.tags)
    ? input.tags.map((tag) => text(tag, 30)).filter(Boolean).slice(0, 12)
    : [];

  return {
    nome: displayName,
    marca,
    modelo,
    versao: text(input.versao, 80),
    ano,
    ano_num: extractYear(ano) || extractYear(displayName),
    valor: valorCentavos != null ? formatCents(valorCentavos) : "",
    valor_centavos: valorCentavos,
    km,
    km_num: km ? parseLocaleInteger(km) : null,
    localizacao: text(input.localizacao, 120),
    combustivel: text(input.combustivel, 40),
    portas: text(input.portas, 8),
    cambio: text(input.cambio, 40),
    cor: text(input.cor, 40),
    motor: text(input.motor, 40),
    potencia_motor: text(input.potenciaMotor, 40),
    direcao: text(input.direcao, 40),
    tracao: text(input.tracao, 40),
    situacao: text(input.situacao, 40),
    descricao: text(input.descricao, 4000),
    link: text(input.link, 500),
    imagem: imageUrl(input.imagem),
    origem: text(input.origem, 40) || "Cadastro",
    codigo_fipe: text(input.codigoFipe, 20),
    preco_fipe: precoFipeCentavos != null ? formatCents(precoFipeCentavos) : "",
    preco_fipe_centavos: precoFipeCentavos,
    fipe_mes_referencia: text(input.fipeMesReferencia, 80),
    likes,
    dislikes,
    ignored: flag(input.ignored),
    tags: JSON.stringify(tags),
    notas: text(input.notas, 4000),
  };
}

async function writeVehicle(
  db: SqlDb,
  mode: "insert" | "update",
  record: Record<string, unknown>,
  tenantId: string,
  id: string,
) {
  if (mode === "insert") {
    const columns = Object.keys(record);
    await db
      .prepare(
        `INSERT INTO vehicles (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
      )
      .bind(...columns.map((column) => record[column]))
      .run();
    return;
  }
  const columns = Object.keys(record).filter(
    (column) => !["id", "tenant_id", "created_at"].includes(column),
  );
  await db
    .prepare(
      `UPDATE vehicles SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE id = ? AND tenant_id = ?`,
    )
    .bind(...columns.map((column) => record[column]), id, tenantId)
    .run();
}

export async function insertVehicle(db: SqlDb, tenantId: string, input: VehicleInput) {
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const normalized = normalizeVehicle(input, true);
  await writeVehicle(
    db,
    "insert",
    {
      id,
      tenant_id: tenantId,
      ...normalized,
      ranking_pos: null,
      created_at: now,
      updated_at: now,
    },
    tenantId,
    id,
  );
  return getVehicle(db, tenantId, id);
}

export async function updateVehicle(
  db: SqlDb,
  tenantId: string,
  id: string,
  patch: VehicleInput,
) {
  const current = await getVehicle(db, tenantId, id);
  if (!current) throw new HttpError(404, "Veículo não encontrado.");
  const normalized = normalizeVehicle({ ...vehicleToInput(current), ...patch }, true);
  await writeVehicle(
    db,
    "update",
    { ...normalized, updated_at: new Date().toISOString() },
    tenantId,
    id,
  );
  return getVehicle(db, tenantId, id);
}

const VEHICLE_FROM = `
  SELECT v.*, CASE WHEN p.vehicle_id IS NULL THEN 0 ELSE 1 END AS tem_foto
  FROM vehicles v
  LEFT JOIN vehicle_photos p ON p.vehicle_id = v.id AND p.tenant_id = v.tenant_id
`;

export async function getVehicle(db: SqlDb, tenantId: string, id: string) {
  const row = await db
    .prepare(`${VEHICLE_FROM} WHERE v.id = ? AND v.tenant_id = ?`)
    .bind(id, tenantId)
    .first<Record<string, unknown>>();
  return row ? rowToVehicle(row) : null;
}

export async function listVehicles(db: SqlDb, tenantId: string) {
  const rows = await db
    .prepare(
      `${VEHICLE_FROM}
       WHERE v.tenant_id = ?
       ORDER BY v.ranking_pos IS NULL, v.ranking_pos ASC, v.created_at DESC`,
    )
    .bind(tenantId)
    .all<Record<string, unknown>>();
  return rows.results.map(rowToVehicle);
}

export async function deleteVehicle(db: SqlDb, tenantId: string, id: string) {
  await db
    .prepare("DELETE FROM vehicle_photos WHERE vehicle_id = ? AND tenant_id = ?")
    .bind(id, tenantId)
    .run();
  const result = await db
    .prepare("DELETE FROM vehicles WHERE id = ? AND tenant_id = ?")
    .bind(id, tenantId)
    .run();
  if (!result.meta.changes) throw new HttpError(404, "Veículo não encontrado.");
}

export async function countVehicles(db: SqlDb, tenantId: string) {
  const row = await db
    .prepare("SELECT COUNT(*) AS total FROM vehicles WHERE tenant_id = ?")
    .bind(tenantId)
    .first<{ total: number }>();
  return Number(row?.total || 0);
}

export async function setReaction(
  db: SqlDb,
  tenantId: string,
  id: string,
  action: string,
) {
  const current = await getVehicle(db, tenantId, id);
  if (!current) throw new HttpError(404, "Veículo não encontrado.");
  let likes = current.likes > 0 ? 1 : 0;
  let dislikes = current.dislikes > 0 ? 1 : 0;
  let ignored = current.ignored;
  if (action === "like") {
    likes = likes ? 0 : 1;
    if (likes) dislikes = 0;
  } else if (action === "dislike") {
    dislikes = dislikes ? 0 : 1;
    if (dislikes) likes = 0;
  } else if (action === "discard") {
    ignored = true;
  } else if (action === "restore") {
    ignored = false;
  } else {
    throw new HttpError(400, "Ação inválida.");
  }
  return updateVehicle(db, tenantId, id, { likes, dislikes, ignored });
}

export async function setRanking(db: SqlDb, tenantId: string, ids: string[]) {
  for (let index = 0; index < ids.length; index++) {
    await db
      .prepare(
        "UPDATE vehicles SET ranking_pos = ?, updated_at = ? WHERE id = ? AND tenant_id = ?",
      )
      .bind(index, new Date().toISOString(), ids[index], tenantId)
      .run();
  }
}
