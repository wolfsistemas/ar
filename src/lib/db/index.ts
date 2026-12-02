import { PGlite } from "@electric-sql/pglite";
// Importados sem o prefixo "node:" para que o webpack do Next não tente
// resolver o esquema ao compilar o instrumentation (que também é compilado
// para o runtime edge, embora só execute no Node).
import fs from "fs";
import path from "path";
import { seed } from "./seed";

/**
 * Camada de acesso ao banco.
 *
 * O app roda hoje em PGlite: PostgreSQL real compilado para WASM, persistido em
 * disco. Todo o SQL é PostgreSQL padrão, então o mesmo esquema e as mesmas
 * consultas funcionam no Supabase sem reescrita — basta trocar o driver.
 */

type Db = PGlite;

const globalForDb = globalThis as unknown as {
  __climaorcaDb?: Db;
  __climaorcaInit?: Promise<Db>;
};

function dataDir() {
  const dir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pgdata");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function migrationsDir() {
  return path.join(process.cwd(), "db");
}

async function applyMigration(client: Db, id: string, file: string) {
  const applied = await client.query<{ id: string }>(
    "SELECT id FROM _app_migrations WHERE id = $1",
    [id],
  );
  if (applied.rows.length > 0) return;
  const sql = fs.readFileSync(path.join(migrationsDir(), file), "utf8");
  await client.exec(sql);
  await client.query("INSERT INTO _app_migrations (id) VALUES ($1) ON CONFLICT DO NOTHING", [id]);
}

async function applySchema(client: Db) {
  // _app_migrations deve existir antes das migrações.
  await client.exec(
    "CREATE TABLE IF NOT EXISTS _app_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  await applyMigration(client, "001_schema", "001_schema.sql");
  await applyMigration(client, "002_auth_multitenant", "002_auth_multitenant.sql");
}

async function openDatabase(): Promise<Db> {
  const client = await PGlite.create(dataDir(), { relaxedDurability: true });
  await client.waitReady;
  await applySchema(client);
  await seed(client);
  return client;
}

export async function getDb(): Promise<Db> {
  if (globalForDb.__climaorcaDb) return globalForDb.__climaorcaDb;
  if (!globalForDb.__climaorcaInit) {
    globalForDb.__climaorcaInit = openDatabase().then((client) => {
      globalForDb.__climaorcaDb = client;
      return client;
    });
  }
  return globalForDb.__climaorcaInit;
}

/** Executa um SELECT e devolve as linhas tipadas. */
export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  const result = await db.query<T>(sql, params as never[]);
  return result.rows;
}

/** Executa um SELECT que deve devolver no máximo uma linha. */
export async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Executa comandos (INSERT/UPDATE/DELETE) e devolve as linhas afetadas. */
export async function execute<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  const result = await db.query<T>(sql, params as never[]);
  return result.rows;
}

/** Transação atômica. */
export async function transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => fn(tx as unknown as Db));
}

/**
 * Define o tenant corrente na conexão (para RLS no Supabase).
 * No PGlite local é no-op seguro (set_config existe).
 */
export async function setOrgContext(orgId: string): Promise<void> {
  const db = await getDb();
  await db.query("SELECT set_config('app.current_org_id', $1, true)", [orgId]);
}

/** Organização padrão (instalação single-tenant) — fallback sem sessão. */
export async function getOrganizationId(): Promise<string> {
  // Tenta obter da sessão corrente (multitenant). Fallback: primeira org.
  try {
    const { getCurrentOrgId } = await import("@/lib/auth");
    const orgId = await getCurrentOrgId();
    if (orgId) return orgId;
  } catch {
    // auth module may not be available during seed
  }
  const row = await queryOne<{ id: string }>("SELECT id FROM organizations ORDER BY created_at LIMIT 1");
  if (!row) throw new Error("Organização não inicializada");
  return row.id;
}
