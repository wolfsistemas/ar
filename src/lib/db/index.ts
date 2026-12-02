import fs from "fs";
import path from "path";
import { seed } from "./seed";

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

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
  await client.exec(
    "CREATE TABLE IF NOT EXISTS _app_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  await applyMigration(client, "001_schema", "001_schema.sql");
  await applyMigration(client, "002_auth_multitenant", "002_auth_multitenant.sql");
}

async function openPgLite(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const client = await PGlite.create(dataDir(), { relaxedDurability: true });
  await client.waitReady;
  const db: Db = {
    async query<T>(sql: string, params?: unknown[]) {
      const r = await client.query<T>(sql, (params ?? []) as never[]);
      return { rows: r.rows };
    },
    async exec(sql: string) {
      await client.exec(sql);
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>) {
      return client.transaction(async (tx: any) => {
        const wrapped: Db = {
          async query<T2>(s: string, p?: unknown[]) {
            const r = await tx.query(s, (p ?? []) as never[]);
            return { rows: r.rows };
          },
          async exec(s) {
            await tx.exec(s);
          },
          async transaction<T2>(fn2: (tx: Db) => Promise<T2>) {
            return tx.transaction(async (tx2: any) => fn2(wrapped));
          },
        };
        return fn(wrapped);
      });
    },
  };
  await applySchema(db);
  await seed(db);
  return db;
}

async function openPostgres(): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL?.includes("supabase.co")
      ? { rejectUnauthorized: false }
      : undefined,
  });
  const db: Db = {
    async query<T>(sql: string, params?: unknown[]) {
      const r = await pool.query(sql, (params ?? []) as any[]);
      return { rows: r.rows as T[] };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction<T>(fn: (tx: Db) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const tx: Db = {
          async query<T2>(s: string, p?: unknown[]) {
            const r = await client.query(s, (p ?? []) as any[]);
            return { rows: r.rows as T2[] };
          },
          async exec(s) {
            await client.query(s);
          },
          async transaction<T2>(fn2: (tx: Db) => Promise<T2>) {
            // nested transactions not needed
            return fn2(tx);
          },
        };
        const res = await fn(tx);
        await client.query("COMMIT");
        return res;
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      } finally {
        client.release();
      }
    },
  };
  // Schema is already applied on Supabase; skip fs reads (not available on Workers).
  return db;
}

async function openDatabase(): Promise<Db> {
  if (process.env.DATABASE_URL) return openPostgres();
  return openPgLite();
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

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  const result = await db.query<T>(sql, params);
  return result.rows;
}

export async function queryOne<T>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  const result = await db.query<T>(sql, params);
  return result.rows;
}

export async function transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => fn(tx));
}

export async function setOrgContext(orgId: string): Promise<void> {
  const db = await getDb();
  await db.query("SELECT set_config('app.current_org_id', $1, true)", [orgId]);
}

export async function getOrganizationId(): Promise<string> {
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
