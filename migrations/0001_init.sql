CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'revenda',
  subscription_status TEXT NOT NULL DEFAULT 'trial',
  trial_ends_at TEXT,
  hotmart_subscriber_code TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  nome TEXT NOT NULL,
  marca TEXT NOT NULL DEFAULT '',
  modelo TEXT NOT NULL DEFAULT '',
  versao TEXT NOT NULL DEFAULT '',
  ano TEXT NOT NULL DEFAULT '',
  ano_num INTEGER,
  valor TEXT NOT NULL DEFAULT '',
  valor_centavos INTEGER,
  km TEXT NOT NULL DEFAULT '',
  km_num INTEGER,
  localizacao TEXT NOT NULL DEFAULT '',
  combustivel TEXT NOT NULL DEFAULT '',
  portas TEXT NOT NULL DEFAULT '',
  cambio TEXT NOT NULL DEFAULT '',
  cor TEXT NOT NULL DEFAULT '',
  motor TEXT NOT NULL DEFAULT '',
  potencia_motor TEXT NOT NULL DEFAULT '',
  direcao TEXT NOT NULL DEFAULT '',
  tracao TEXT NOT NULL DEFAULT '',
  situacao TEXT NOT NULL DEFAULT '',
  descricao TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  imagem TEXT NOT NULL DEFAULT '',
  origem TEXT NOT NULL DEFAULT 'Cadastro',
  codigo_fipe TEXT NOT NULL DEFAULT '',
  preco_fipe TEXT NOT NULL DEFAULT '',
  preco_fipe_centavos INTEGER,
  fipe_mes_referencia TEXT NOT NULL DEFAULT '',
  likes INTEGER NOT NULL DEFAULT 0,
  dislikes INTEGER NOT NULL DEFAULT 0,
  ignored INTEGER NOT NULL DEFAULT 0,
  tags TEXT NOT NULL DEFAULT '[]',
  notas TEXT NOT NULL DEFAULT '',
  ranking_pos INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vehicles_tenant ON vehicles (tenant_id);

CREATE TABLE IF NOT EXISTS preferences (
  tenant_id TEXT PRIMARY KEY,
  quilometragem INTEGER NOT NULL DEFAULT 4,
  potencia_motor INTEGER NOT NULL DEFAULT 3,
  portas INTEGER NOT NULL DEFAULT 2,
  ano INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS demo_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  store_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS fipe_cache (
  cache_key TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicle_photos (
  vehicle_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  bytes BLOB NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vehicle_photos_tenant ON vehicle_photos (tenant_id);

CREATE TABLE IF NOT EXISTS subscription_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  email TEXT NOT NULL DEFAULT '',
  event TEXT NOT NULL,
  status_applied TEXT,
  created_at TEXT NOT NULL
);
