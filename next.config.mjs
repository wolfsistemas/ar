// PGlite (WASM Postgres) e react-pdf dependem de recursos nativos do Node.
// Mantendo-os fora do bundle do servidor evitamos problemas de resolução.
/** @type {import("next").NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "@react-pdf/renderer"],
};

export default nextConfig;
