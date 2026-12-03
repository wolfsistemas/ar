# ClimaOrça

Aplicativo web para criação assistida de orçamentos de ar-condicionado
(instalação, manutenção e higienização), com assistente condicional, geração de
PDF no navegador e painel administrativo. Valores monetários em centavos inteiros.

**Rodando 100% online com GitHub + Supabase:**

- App (GitHub Pages): <https://wolfsistemas.github.io/ar/>
- Banco, autenticação e API: Supabase (Postgres + Auth + PostgREST + RLS)

## Stack

- Next.js 16 (export estático) + React 19 + TypeScript + Tailwind 4
- `@supabase/supabase-js` para Auth e dados (PostgREST)
- Segurança dos dados: Row Level Security por organização (`org_members`)
- PDF: `@react-pdf/renderer` gerado no navegador
- Validação: Zod

## Como rodar

```bash
npm install
cp .env.example .env.local   # preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3050
```

```bash
npm run build   # gera ./out (site estático)
npm run lint    # tsc --noEmit
```

## Autenticação e multitenant

- Login/cadastro em `/login` usando **Supabase Auth** (e-mail + senha).
  A confirmação de e-mail está desativada no projeto para entrar direto.
- `bootstrap_org()` vincula o usuário a uma organização:
  - o **primeiro** usuário assume a empresa já cadastrada (catálogo pronto);
  - cada novo usuário recebe uma organização própria com o **catálogo padrão clonado**.
- Todas as tabelas têm `org_id`; as políticas RLS liberam apenas linhas da
  organização do usuário logado (`app_org_id()` → `auth.uid()`).
  O `org_id` de escrita também é validado pelo `WITH CHECK` — não dá para gravar
  em outra empresa nem lendo o `anon key` (o papel `anon` não tem acesso).
- O app é estático: a checagem de sessão acontece no navegador (AppShell) e a
  autorização real é feita pelo Supabase em cada requisição.

## Banco de dados

1. `db/001_schema.sql` — esquema base (catálogo, perguntas, orçamentos).
2. `db/002_auth_multitenant.sql` — versão antiga de login/sessão (mantida só como histórico).
3. `db/003_supabase_auth.sql` — **obrigatória**: `org_members`, RLS por usuário,
   `bootstrap_org`, `clone_catalog`, `next_quote_number` e grants.
4. `db/prices.json` — tabela de referência de preços de mercado.

Para um projeto Supabase novo, rode `001` e depois `003` no SQL Editor e habilite
`Authentication → Providers → Email` (com confirmação automática).

## Deploy (GitHub Pages)

O workflow `.github/workflows/deploy.yml` publica o export estático a cada push
na `main`. Ele usa as variáveis de repositório `SUPABASE_URL` e
`SUPABASE_ANON_KEY` (Settings → Secrets and variables → Actions → Variables).

Configuração do Pages: Settings → Pages → Source = **GitHub Actions**.
O build usa `NEXT_PUBLIC_BASE_PATH=/ar` porque o site fica em
`https://wolfsistemas.github.io/ar/`.

## Estrutura

```
src/
  app/            # rotas (dashboard, orçamentos, admin, login, PDF)
  components/     # UI (admin, quotes, wizard, layout)
  lib/            # supabase/client, auth, catalog, quotes, admin, engine, money, types
  server/actions/ # ações do cliente (Zod) chamadas pela UI
db/
  001_schema.sql
  003_supabase_auth.sql
```

## Observações

- Rotas de orçamento são estáticas com query string:
  `/orcamentos/detalhe?id=...` e `/orcamentos/pdf?id=...`.
- Preços em `db/prices.json` são médias de mercado (2026) e devem ser
  ajustados no painel administrativo.
- A `service_role key` nunca vai para o site; só a `anon key` (pública) é usada.
