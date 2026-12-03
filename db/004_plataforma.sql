-- =====================================================================
-- ClimaOrça — Plataforma (migração 004)
-- 1) public.profiles: espelho de auth.users (nome, e-mail, telefone)
--    mantido por trigger e com a flag is_super_admin.
-- 2) public.plans / public.subscriptions / public.billing_payments:
--    base para vender mensalidade e controlar pagamentos.
-- 3) Super admin: enxerga todas as empresas, assinaturas e pagamentos.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------- Perfis ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id        uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email          text,
  full_name      text,
  phone          text,
  is_super_admin boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- Trigger: todo usuário criado no Auth ganha um perfil.
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.profiles(user_id, email, full_name)
  VALUES (
    new.id,
    new.email,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'name'), ''),
             nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
             split_part(coalesce(new.email, ''), '@', 1))
  )
  ON CONFLICT (user_id) DO UPDATE
    SET email = excluded.email, updated_at = now();
  RETURN new;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Preenche os usuários que já existiam.
INSERT INTO public.profiles(user_id, email, full_name)
SELECT u.id,
       u.email,
       coalesce(nullif(btrim(u.raw_user_meta_data->>'name'), ''),
                nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
                split_part(coalesce(u.email, ''), '@', 1))
  FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

-- ---------- Quem é super admin ---------------------------------------
-- SECURITY DEFINER + row_security off: lê profiles sem reaplicar a
-- própria política (evita recursão) e devolve apenas um booleano.
CREATE OR REPLACE FUNCTION public.is_super_admin() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  SET row_security = off
AS $$
  SELECT coalesce((SELECT p.is_super_admin FROM public.profiles p WHERE p.user_id = auth.uid()), false)
$$;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM public;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

-- Impede que o próprio usuário se promova a super admin.
CREATE OR REPLACE FUNCTION public.profiles_guard() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  -- auth.uid() nulo = contexto administrativo (SQL/service_role), permitido.
  IF new.is_super_admin IS DISTINCT FROM old.is_super_admin
     AND auth.uid() IS NOT NULL
     AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Somente um super administrador pode alterar essa permissão.';
  END IF;
  new.updated_at := now();
  RETURN new;
END $$;

DROP TRIGGER IF EXISTS profiles_guard ON public.profiles;
CREATE TRIGGER profiles_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_guard();

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_self ON public.profiles;
CREATE POLICY profiles_self ON public.profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS profiles_self_update ON public.profiles;
CREATE POLICY profiles_self_update ON public.profiles FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin());

GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;

-- ---------- Planos ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.plans (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             text NOT NULL UNIQUE,
  name             text NOT NULL,
  price_cents      integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  billing_interval text NOT NULL DEFAULT 'month' CHECK (billing_interval IN ('month', 'year')),
  trial_days       integer NOT NULL DEFAULT 14 CHECK (trial_days >= 0),
  description      text,
  active           boolean NOT NULL DEFAULT true,
  sort_order       integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.plans (code, name, price_cents, billing_interval, trial_days, description, sort_order)
VALUES
  ('essencial',    'Essencial',    7900,  'month', 14, 'Uma empresa, orçamentos ilimitados e PDF com a sua marca.', 1),
  ('profissional', 'Profissional', 12900, 'month', 14, 'Mais usuários e suporte prioritário.', 2),
  ('avancado',     'Avançado',     19900, 'month', 14, 'Catálogo próprio, kits ilimitados e relatórios.', 3)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS plans_read ON public.plans;
CREATE POLICY plans_read ON public.plans FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS plans_admin ON public.plans;
CREATE POLICY plans_admin ON public.plans FOR ALL TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.plans TO authenticated;

-- ---------- Assinatura por empresa -----------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_id            uuid REFERENCES public.plans(id) ON DELETE SET NULL,
  status             text NOT NULL DEFAULT 'trial'
                     CHECK (status IN ('trial', 'active', 'past_due', 'blocked', 'canceled')),
  started_at         date NOT NULL DEFAULT current_date,
  current_period_end date,
  canceled_at        timestamptz,
  notes              text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- Cria a assinatura de teste assim que a empresa nasce (e só se faltar).
CREATE OR REPLACE FUNCTION public.ensure_subscription(p_org uuid, p_trial_days integer DEFAULT NULL)
  RETURNS uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_id   uuid;
  v_days integer;
BEGIN
  SELECT id INTO v_id FROM public.subscriptions WHERE org_id = p_org;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;

  SELECT trial_days INTO v_days FROM public.plans WHERE active ORDER BY sort_order LIMIT 1;
  v_days := coalesce(p_trial_days, v_days, 14);

  INSERT INTO public.subscriptions(org_id, status, current_period_end)
  VALUES (p_org, 'trial', current_date + v_days)
  RETURNING id INTO v_id;

  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.ensure_subscription(uuid, integer) FROM public;
GRANT EXECUTE ON FUNCTION public.ensure_subscription(uuid, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.on_org_created() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.ensure_subscription(new.id);
  RETURN new;
END $$;

DROP TRIGGER IF EXISTS org_created_subscription ON public.organizations;
CREATE TRIGGER org_created_subscription
  AFTER INSERT ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.on_org_created();

-- Empresas que já existiam.
SELECT public.ensure_subscription(id) FROM public.organizations;

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS subscriptions_own ON public.subscriptions;
CREATE POLICY subscriptions_own ON public.subscriptions FOR SELECT TO authenticated
  USING (org_id = public.app_org_id());

DROP POLICY IF EXISTS subscriptions_admin ON public.subscriptions;
CREATE POLICY subscriptions_admin ON public.subscriptions FOR ALL TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscriptions TO authenticated;

-- ---------- Pagamentos da mensalidade --------------------------------
CREATE TABLE IF NOT EXISTS public.billing_payments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  amount_cents    integer NOT NULL CHECK (amount_cents >= 0),
  status          text NOT NULL DEFAULT 'paid'
                  CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  method          text,
  paid_at         date NOT NULL DEFAULT current_date,
  period_start    date,
  period_end      date,
  reference       text,
  notes           text,
  created_by      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS billing_payments_org_idx
  ON public.billing_payments(org_id, paid_at DESC);

ALTER TABLE public.billing_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS billing_own ON public.billing_payments;
CREATE POLICY billing_own ON public.billing_payments FOR SELECT TO authenticated
  USING (org_id = public.app_org_id());

DROP POLICY IF EXISTS billing_admin ON public.billing_payments;
CREATE POLICY billing_admin ON public.billing_payments FOR ALL TO authenticated
  USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.billing_payments TO authenticated;

-- ---------- Super admin também enxerga empresas e vínculos -----------
DROP POLICY IF EXISTS organizations_admin ON public.organizations;
CREATE POLICY organizations_admin ON public.organizations FOR SELECT TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS org_members_admin ON public.org_members;
CREATE POLICY org_members_admin ON public.org_members FOR SELECT TO authenticated
  USING (public.is_super_admin());

-- ---------- O primeiro dono vira super admin -------------------------
UPDATE public.profiles p
   SET is_super_admin = true
 WHERE p.user_id = (SELECT m.user_id FROM public.org_members m ORDER BY m.created_at LIMIT 1)
   AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE is_super_admin);

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

INSERT INTO public._app_migrations (id) VALUES ('004_plataforma') ON CONFLICT DO NOTHING;
