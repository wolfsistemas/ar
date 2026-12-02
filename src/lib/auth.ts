import { cookies } from "next/headers";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { query, queryOne, execute } from "./db";

export type AuthUser = {
  id: string;
  org_id: string;
  email: string;
  name: string | null;
  role: string;
  active: boolean;
};

const SESSION_COOKIE = "climaorca_session";
const SESSION_TTL_DAYS = 7;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const computed = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hash, "hex");
  if (storedBuf.length !== computed.length) return false;
  return timingSafeEqual(storedBuf, computed);
}

export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expires = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await execute(
    "INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [userId, tokenHash, expires.toISOString()],
  );
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function getCurrentSession(): Promise<{ user: AuthUser; sessionId: string } | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = await queryOne<{
    session_id: string;
    expires_at: string;
    id: string;
    org_id: string;
    email: string;
    name: string | null;
    role: string;
    active: boolean;
  }>(
    `SELECT s.id AS session_id, s.expires_at,
            u.id, u.org_id, u.email, u.name, u.role, u.active
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [tokenHash],
  );
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    await execute("DELETE FROM sessions WHERE id = $1", [row.session_id]);
    return null;
  }
  if (!row.active) return null;
  return {
    sessionId: row.session_id,
    user: {
      id: row.id,
      org_id: row.org_id,
      email: row.email,
      name: row.name,
      role: row.role,
      active: row.active,
    },
  };
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  const s = await getCurrentSession();
  return s ? s.user : null;
}

export async function getCurrentOrgId(): Promise<string | null> {
  const u = await getCurrentUser();
  return u ? u.org_id : null;
}

export async function login(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const row = await queryOne<{ id: string; password_hash: string; active: boolean }>(
    "SELECT id, password_hash, active FROM users WHERE email = $1",
    [email.toLowerCase().trim()],
  );
  if (!row) return { ok: false, error: "Credenciais inválidas" };
  if (!row.active) return { ok: false, error: "Usuário inativo" };
  if (!verifyPassword(password, row.password_hash)) return { ok: false, error: "Credenciais inválidas" };
  await createSession(row.id);
  return { ok: true };
}

export async function logout(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await execute("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)]);
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function registerFirstUser(
  email: string,
  password: string,
  name: string,
  orgName: string,
): Promise<{ ok: boolean; error?: string }> {
  const count = await queryOne<{ c: string }>("SELECT count(*)::text AS c FROM users");
  if (count && Number(count.c) > 0) {
    return { ok: false, error: "Já existe usuário cadastrado" };
  }
  // cria org + usuário admin
  const orgRows = await execute<{ id: string }>(
    "INSERT INTO organizations (name) VALUES ($1) RETURNING id",
    [orgName || "Minha empresa"],
  );
  const orgId = orgRows[0].id;
  const hash = hashPassword(password);
  const userRows = await execute<{ id: string }>(
    "INSERT INTO users (org_id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, 'admin') RETURNING id",
    [orgId, email.toLowerCase().trim(), name || "Administrador", hash],
  );
  await createSession(userRows[0].id);
  return { ok: true };
}

export async function hasAnyUser(): Promise<boolean> {
  const row = await queryOne<{ c: string }>("SELECT count(*)::text AS c FROM users");
  return !!row && Number(row.c) > 0;
}
