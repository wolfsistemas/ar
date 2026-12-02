-- =====================================================================
-- ClimaOrça — autenticação, sessão e multitenant (migração 002)
-- Compatível com PGlite (local) e Supabase (produção).
-- =====================================================================

-- ---------- Usuários -------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email         text NOT NULL UNIQUE,
  name          text,
  password_hash text NOT NULL,           -- "salt:hash" (scrypt)
  role          text NOT NULL DEFAULT 'admin', -- admin | member
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS users_org_idx ON users(org_id);
CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);

-- ---------- Sessões --------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at);

-- ---------- Controle de migração ------------------------------------
INSERT INTO _app_migrations (id) VALUES ('002_auth_multitenant') ON CONFLICT DO NOTHING;

-- =====================================================================
-- RLS (Row Level Security) — multitenant
-- A app define o tenant corrente via:
--   SELECT set_config('app.current_org_id', '<org_uuid>', true);
-- antes de cada transação/consulta. Políticas filtram por org_id.
-- =====================================================================

-- Helper: tenant corrente (NULL se não definido)
CREATE OR REPLACE FUNCTION current_org_id() RETURNS uuid
  LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.current_org_id', true), '')::uuid
  $$;

-- Habilita RLS em todas as tabelas com org_id
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname='public'
      AND tablename IN (
        'customers','product_categories','products','service_categories','services',
        'pipe_kits','quote_templates','quote_questions',
        'quote_question_options','quote_rules','payment_methods','quotes','quote_items',
        'settings','document_templates','users'
      )
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Políticas: leitura/escrita apenas do tenant corrente.
-- (Aplicadas de forma idempotente: drop + create)
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname='public'
      AND tablename IN (
        'customers','product_categories','products','service_categories','services',
        'pipe_kits','quote_templates','quote_questions',
        'quote_question_options','quote_rules','payment_methods','quotes','quote_items',
        'settings','document_templates','users'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I FOR ALL USING (org_id = current_org_id()) WITH CHECK (org_id = current_org_id())',
      t
    );
  END LOOP;
END $$;

-- organizations: tenant vê apenas a própria org
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_self ON organizations;
CREATE POLICY org_self ON organizations FOR ALL
  USING (id = current_org_id()) WITH CHECK (id = current_org_id());

-- sessions: usuário vê apenas as próprias sessões
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS session_self ON sessions;
CREATE POLICY session_self ON sessions FOR ALL
  USING (user_id IN (SELECT id FROM users WHERE org_id = current_org_id()))
  WITH CHECK (user_id IN (SELECT id FROM users WHERE org_id = current_org_id()));
