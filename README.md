# ClimaOrça

Aplicativo web (Next.js) para criação assistida de orçamentos de ar-condicionado
(instalação, manutenção e higienização), com assistente condicional, geração de
PDF e painel administrativo. Valores monetários em centavos inteiros.

## Stack

- Next.js 15 + React 19 + TypeScript 6 + Tailwind 4
- Banco: PGlite (PostgreSQL em WASM, local) — esquema compatível com Supabase
- PDF: `@react-pdf/renderer`
- Validação: Zod

## Como rodar

```bash
npm install
npm run dev        # http://localhost:3050
```

Outros comandos:

```bash
npm run build      # build de produção
npm run start      # servidor de produção na porta 3050
npm run lint       # tsc --noEmit
npm run db:reset   # apaga o banco local (.data/pgdata)
npm run db:prices  # reaplica db/prices.json ao banco existente
```

## Autenticação e multitenant

- Login via `/login` com verificação no banco (senha com scrypt).
- No primeiro acesso, o formulário cria a conta administradora e a organização.
- Sessão em cookie httpOnly (7 dias). Logout em `Sair`.
- Dados são isolados por `org_id` (multitenant). Políticas RLS no Supabase
  filtram por `app.current_org_id`.
- Middleware redireciona rotas protegidas para `/login`.

## Banco de dados

O esquema está em `db/001_schema.sql`. O seed inicial (configuração, produtos,
serviços, perguntas condicionais, kits, métodos de pagamento) roda
automaticamente na primeira execução, lendo os preços de `db/prices.json`.

Dados locais ficam em `.data/pgdata` (ignorado pelo git). Para migrar ao
Supabase, aplique `db/001_schema.sql` e o dump de configuração ao projeto
Supabase; a URL do projeto e as credenciais ficam fora do repositório
(arquivo `.env`/cofre de segredos).

## Estrutura

```
src/
  app/            # rotas (dashboard, orçamentos, admin, PDF)
  components/     # UI (admin, quotes, layout)
  lib/            # db, engine, catalog, quotes, admin, money, types
  server/actions/ # Server Actions (Zod)
db/
  001_schema.sql
  prices.json
scripts/
  reset-db.mjs
  apply-prices.mjs
```

## Observações

- Sem autenticação nesta versão (uso local). Não publicar como está.
- Preços em `db/prices.json` são médias de mercado (2026) e devem ser
  ajustados manualmente no painel administrativo.
