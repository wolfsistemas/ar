-- =====================================================================
-- ClimaOrça — Endurecimento de permissões (migração 005)
-- As políticas RLS já estão corretas; aqui só reduzimos privilégios que
-- não são usados pelo app e que o Supabase concede por padrão.
-- =====================================================================

-- 1) TRUNCATE ignora RLS e não é usado pelo app: remove de anon/authenticated.
REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM anon, authenticated;

-- 2) profiles: inserção acontece só pelo trigger (SECURITY DEFINER).
REVOKE INSERT ON public.profiles FROM authenticated;

-- 3) Funções internas não devem ser chamáveis pelo navegador.
REVOKE EXECUTE ON FUNCTION public.ensure_subscription(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_subscription(uuid, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.bootstrap_org(text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.app_org_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.next_quote_number() FROM PUBLIC, anon;

-- 4) Função da migração 002 (login antigo), sem uso desde a 003.
DROP FUNCTION IF EXISTS public.current_org_id();

INSERT INTO public._app_migrations (id) VALUES ('005_security') ON CONFLICT DO NOTHING;
