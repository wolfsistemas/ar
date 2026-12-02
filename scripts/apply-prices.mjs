import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";

/**
 * Aplica a tabela de referência (db/prices.json) no banco local já criado,
 * sem apagar orçamentos. Pare o servidor antes de rodar.
 */
const root = process.cwd();
const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(root, ".data", "pgdata");
const prices = JSON.parse(fs.readFileSync(path.join(root, "db", "prices.json"), "utf8"));

if (!fs.existsSync(dataDir)) {
  console.error(`Banco não encontrado em ${dataDir}. Suba o app uma vez para criar.`);
  process.exit(1);
}

const db = await PGlite.create(dataDir, { relaxedDurability: true });
await db.waitReady;

let products = 0;
for (const [name, price] of Object.entries(prices.products)) {
  const res = await db.query(
    `UPDATE products
        SET price_cents = $1,
            suggested_price_cents = $1,
            cost_cents = $2,
            updated_at = now()
      WHERE name = $3`,
    [price, Math.round(price * 0.65), name],
  );
  products += res.affectedRows ?? 0;
}

let services = 0;
for (const [name, price] of Object.entries(prices.services)) {
  const res = await db.query(
    `UPDATE services SET price_cents = $1, updated_at = now() WHERE name = $2`,
    [price, name],
  );
  services += res.affectedRows ?? 0;
}

const missing = await db.query(
  `SELECT 'produto' AS tipo, name FROM products WHERE price_cents = 0
   UNION ALL
   SELECT 'serviço' AS tipo, name FROM services WHERE price_cents = 0`,
);

console.log(`Produtos atualizados: ${products}`);
console.log(`Serviços atualizados: ${services}`);
if (missing.rows.length === 0) {
  console.log("Nenhum item sem preço.");
} else {
  console.log("Ainda sem preço (fora da tabela de referência):");
  for (const row of missing.rows) console.log(` - ${row.tipo}: ${row.name}`);
}

await db.close();
