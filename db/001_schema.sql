-- =====================================================================
-- ClimaOrça — esquema inicial (PostgreSQL)
-- Compatível com PGlite (local) e Supabase (produção).
-- Valores monetários em CENTAVOS (inteiro) — nunca ponto flutuante.
-- =====================================================================

-- ---------- Núcleo ---------------------------------------------------
CREATE TABLE IF NOT EXISTS organizations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL,
  legal_name         text,
  document           text,
  phone              text,
  whatsapp           text,
  email              text,
  address            text,
  website            text,
  instagram          text,
  logo_url           text,
  primary_color      text NOT NULL DEFAULT '#0e4f7f',
  secondary_color    text NOT NULL DEFAULT '#22b8cf',
  footer_note        text,
  quote_validity_days integer NOT NULL DEFAULT 10,
  execution_days     text,
  warranty_text      text,
  terms_text         text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name       text NOT NULL,
  phone      text,
  whatsapp   text,
  email      text,
  document   text,
  address    text,
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customers_org_idx ON customers(org_id, name);

-- ---------- Catálogo -------------------------------------------------
CREATE TABLE IF NOT EXISTS product_categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name       text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id               uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category_id          uuid REFERENCES product_categories(id) ON DELETE SET NULL,
  name                 text NOT NULL,
  unit                 text NOT NULL DEFAULT 'un',   -- un | m | kg | g | l
  cost_cents           integer NOT NULL DEFAULT 0,
  price_cents          integer NOT NULL DEFAULT 0,
  suggested_price_cents integer NOT NULL DEFAULT 0,
  description          text,
  active               boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_org_idx ON products(org_id, name);

CREATE TABLE IF NOT EXISTS service_categories (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name       text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category_id       uuid REFERENCES service_categories(id) ON DELETE SET NULL,
  name              text NOT NULL,
  unit              text NOT NULL DEFAULT 'un',
  price_cents       integer NOT NULL DEFAULT 0,
  estimated_minutes integer,
  description       text,
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS services_org_idx ON services(org_id, name);

-- Kits de tubulação (composição por metro configurável)
CREATE TABLE IF NOT EXISTS pipe_kits (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        text NOT NULL,
  description text,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS pipe_kit_items (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kit_id         uuid NOT NULL REFERENCES pipe_kits(id) ON DELETE CASCADE,
  product_id     uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity_per_unit numeric(12,4) NOT NULL DEFAULT 1,
  sort_order     integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS pipe_kit_items_kit_idx ON pipe_kit_items(kit_id);

-- ---------- Motor de perguntas ---------------------------------------
CREATE TABLE IF NOT EXISTS quote_templates (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  service_kind       text NOT NULL,          -- INSTALLATION | MAINTENANCE | CLEANING
  equipment_type     text NOT NULL DEFAULT 'SPLIT', -- SPLIT | CASSETE | PISO_TETO | DUTADO | OUTRO
  capacity_btu       integer,
  name               text NOT NULL,
  subtitle           text,
  description_template text,
  base_service_id    uuid REFERENCES services(id) ON DELETE SET NULL,
  pipe_kit_id        uuid REFERENCES pipe_kits(id) ON DELETE SET NULL,
  sort_order         integer NOT NULL DEFAULT 0,
  active             boolean NOT NULL DEFAULT true,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quote_templates_kind_idx ON quote_templates(org_id, service_kind, sort_order);

CREATE TABLE IF NOT EXISTS quote_questions (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id               uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_id          uuid NOT NULL REFERENCES quote_templates(id) ON DELETE CASCADE,
  key                  text NOT NULL,
  text                 text NOT NULL,
  help_text            text,
  type                 text NOT NULL,   -- BOOLEAN | SINGLE | MULTIPLE | NUMBER | QUANTITY | TEXT | PRODUCT | SERVICE
  unit                 text,
  unit_options         text[],
  min_value            numeric(12,3),
  max_value            numeric(12,3),
  step                 numeric(12,3) NOT NULL DEFAULT 1,
  quick_values         numeric(12,3)[],
  required             boolean NOT NULL DEFAULT false,
  sort_order           integer NOT NULL DEFAULT 0,
  active               boolean NOT NULL DEFAULT true,
  -- Ação disparada pela própria resposta (NUMBER/QUANTITY/PRODUCT/SERVICE)
  action_type          text NOT NULL DEFAULT 'NONE', -- NONE | ADD_PRODUCT | ADD_SERVICE | ADD_KIT
  action_product_id    uuid REFERENCES products(id) ON DELETE SET NULL,
  action_service_id    uuid REFERENCES services(id) ON DELETE SET NULL,
  action_kit_id        uuid REFERENCES pipe_kits(id) ON DELETE SET NULL,
  quantity_mode        text NOT NULL DEFAULT 'ANSWER', -- ANSWER | FIXED | FROM_ANSWER
  quantity_fixed       numeric(12,3) NOT NULL DEFAULT 1,
  quantity_question_id uuid REFERENCES quote_questions(id) ON DELETE SET NULL,
  UNIQUE (template_id, key)
);
CREATE INDEX IF NOT EXISTS quote_questions_template_idx ON quote_questions(template_id, sort_order);

CREATE TABLE IF NOT EXISTS quote_question_options (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id               uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  question_id          uuid NOT NULL REFERENCES quote_questions(id) ON DELETE CASCADE,
  value                text NOT NULL,
  label                text NOT NULL,
  description          text,
  sort_order           integer NOT NULL DEFAULT 0,
  active               boolean NOT NULL DEFAULT true,
  action_type          text NOT NULL DEFAULT 'NONE',
  action_product_id    uuid REFERENCES products(id) ON DELETE SET NULL,
  action_service_id    uuid REFERENCES services(id) ON DELETE SET NULL,
  action_kit_id        uuid REFERENCES pipe_kits(id) ON DELETE SET NULL,
  quantity_mode        text NOT NULL DEFAULT 'FIXED',
  quantity_fixed       numeric(12,3) NOT NULL DEFAULT 1,
  quantity_question_id uuid REFERENCES quote_questions(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS quote_options_question_idx ON quote_question_options(question_id, sort_order);

CREATE TABLE IF NOT EXISTS quote_rules (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_id           uuid NOT NULL REFERENCES quote_templates(id) ON DELETE CASCADE,
  question_id           uuid NOT NULL REFERENCES quote_questions(id) ON DELETE CASCADE,
  condition_question_id uuid NOT NULL REFERENCES quote_questions(id) ON DELETE CASCADE,
  operator              text NOT NULL DEFAULT 'EQUALS', -- EQUALS|NOT_EQUALS|IS_TRUE|IS_FALSE|ANSWERED|NOT_ANSWERED|INCLUDES|GT|LT
  value                 text,
  action                text NOT NULL DEFAULT 'SHOW',   -- SHOW | HIDE
  active                boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS quote_rules_template_idx ON quote_rules(template_id);

-- ---------- Orçamentos ----------------------------------------------
CREATE SEQUENCE IF NOT EXISTS quote_number_seq START WITH 1;

CREATE TABLE IF NOT EXISTS payment_methods (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name         text NOT NULL,
  note         text,
  max_installments integer,
  sort_order   integer NOT NULL DEFAULT 0,
  active       boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS quotes (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                  uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  number                  integer NOT NULL UNIQUE,
  status                  text NOT NULL DEFAULT 'DRAFT', -- DRAFT|SENT|VIEWED|APPROVED|REJECTED|EXPIRED|CANCELED
  service_kind            text NOT NULL,
  template_id             uuid REFERENCES quote_templates(id) ON DELETE SET NULL,
  title                   text NOT NULL,
  description             text,
  customer_id             uuid REFERENCES customers(id) ON DELETE SET NULL,
  answers                 jsonb NOT NULL DEFAULT '{}'::jsonb,
  subtotal_services_cents integer NOT NULL DEFAULT 0,
  subtotal_products_cents integer NOT NULL DEFAULT 0,
  subtotal_cents          integer NOT NULL DEFAULT 0,
  discount_mode           text NOT NULL DEFAULT 'VALUE', -- VALUE | PERCENT
  discount_value          numeric(12,2) NOT NULL DEFAULT 0,
  discount_cents          integer NOT NULL DEFAULT 0,
  surcharge_cents         integer NOT NULL DEFAULT 0,
  total_cents             integer NOT NULL DEFAULT 0,
  payment_method_id       uuid REFERENCES payment_methods(id) ON DELETE SET NULL,
  payment_notes           text,
  validity_days           integer NOT NULL DEFAULT 10,
  execution_days          text,
  warranty_text           text,
  terms_text              text,
  notes                   text,
  sent_at                 timestamptz,
  approved_at             timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quotes_org_idx ON quotes(org_id, created_at DESC);

CREATE TABLE IF NOT EXISTS quote_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  quote_id         uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  kind             text NOT NULL, -- SERVICE | PRODUCT
  product_id       uuid REFERENCES products(id) ON DELETE SET NULL,
  service_id       uuid REFERENCES services(id) ON DELETE SET NULL,
  description      text NOT NULL,
  detail           text,
  unit             text NOT NULL DEFAULT 'un',
  quantity         numeric(12,3) NOT NULL DEFAULT 1,
  unit_price_cents integer NOT NULL DEFAULT 0,
  total_cents      integer NOT NULL DEFAULT 0,
  manual_price     boolean NOT NULL DEFAULT false,
  manual_item      boolean NOT NULL DEFAULT false,
  sort_order       integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS quote_items_quote_idx ON quote_items(quote_id, sort_order);

-- ---------- Configurações / documento -------------------------------
CREATE TABLE IF NOT EXISTS settings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key        text NOT NULL,
  value      jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, key)
);

CREATE TABLE IF NOT EXISTS document_templates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id         uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name           text NOT NULL,
  is_default     boolean NOT NULL DEFAULT true,
  intro_text     text,
  terms_text     text,
  footer_text    text,
  show_logo      boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Controle de migrações aplicadas
CREATE TABLE IF NOT EXISTS _app_migrations (
  id         text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
