
import { PGlite } from "@electric-sql/pglite";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import path from "node:path";

const client = await PGlite.create(path.join(process.cwd(), ".data", "pgdata"), { relaxedDurability: true });
await client.waitReady;

const orgs = await client.query("SELECT id FROM organizations LIMIT 1");
const orgId = orgs.rows[0].id;

function hashPassword(pw) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pw, salt, 64).toString("hex");
  return salt + ":" + hash;
}
const pw = "admin123";
const hash = hashPassword(pw);

await client.query(
  "INSERT INTO users (org_id, email, name, password_hash, role) VALUES ($1,$2,$3,$4,'admin') ON CONFLICT (email) DO NOTHING",
  [orgId, "admin@climaorca.local", "Administrador", hash],
);
console.log("user inserted");

const u = await client.query("SELECT id, email, password_hash FROM users WHERE email=$1", ["admin@climaorca.local"]);
console.log("found user:", u.rows[0].email);

function verifyPassword(pw2, stored) {
  const parts = stored.split(":");
  const salt = parts[0];
  const hash = parts[1];
  const computed = scryptSync(pw2, salt, 64);
  const storedBuf = Buffer.from(hash, "hex");
  if (storedBuf.length !== computed.length) return false;
  return timingSafeEqual(storedBuf, computed);
}
console.log("verify correct:", verifyPassword(pw, u.rows[0].password_hash));
console.log("verify wrong:", verifyPassword("wrong", u.rows[0].password_hash));

await client.close();
