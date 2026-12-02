import fs from "node:fs";
import path from "node:path";

/**
 * Apaga o diretório do banco local (PGlite) para recriar schema e seed no
 * próximo start do servidor. Pare o `npm run dev` antes de executar.
 */
const dataDir = process.env.PGLITE_DATA_DIR ?? path.join(process.cwd(), ".data", "pgdata");

if (!fs.existsSync(dataDir)) {
  console.log(`Nada para remover: ${dataDir} não existe.`);
  process.exit(0);
}

fs.rmSync(dataDir, { recursive: true, force: true });
console.log(`Banco removido: ${dataDir}`);
console.log("Suba o servidor novamente para recriar o schema e os dados iniciais.");
