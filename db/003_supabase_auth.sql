-- =====================================================================
-- ClimaOrça — Supabase Auth + RLS por usuário (migração 003)
-- Substitui o login antigo (tabelas users/sessions) pelo Supabase Auth.
-- Cada usuário pertence a uma organização (org_members) e todas as
-- políticas liberam apenas linhas da organização do usuário logado.
-- =====================================================================

-- ---------- Vínculo usuário <-> organização --------------------------
CREATE TABLE IF NOT EXISTS public.org_members (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id     uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email      text,
  name       text,
  role       text NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_members_org_idx ON public.org_members(org_id);

-- ---------- Remove a autenticação antiga (DB-based) ------------------
DROP TABLE IF EXISTS public.sessions CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

-- ---------- Organização do usuário logado ---------------------------
CREATE OR REPLACE FUNCTION public.app_org_id() RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
  SELECT org_id FROM public.org_members WHERE user_id = auth.uid() LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.app_org_id() FROM public;
GRANT EXECUTE ON FUNCTION public.app_org_id() TO authenticated;

-- ---------- RLS: tabelas com org_id ---------------------------------
DO $$
DECLARE t text;
BEGIN
  FOR t IN
    SELECT unnest(ARRAY[
      'customers','product_categories','products','service_categories','services',
      'pipe_kits','quote_templates','quote_questions','quote_question_options',
      'quote_rules','payment_methods','quotes','quote_items','settings','document_templates'
    ])
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS org_tenant ON public.%I', t);
    EXECUTE format(
      'CREATE POLICY org_tenant ON public.%I FOR ALL TO authenticated USING (org_id = public.app_org_id()) WITH CHECK (org_id = public.app_org_id())',
      t
    );
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;

-- pipe_kit_items não tem org_id: herda a organização do kit.
ALTER TABLE public.pipe_kit_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS kit_items_tenant ON public.pipe_kit_items;
CREATE POLICY kit_items_tenant ON public.pipe_kit_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.pipe_kits k WHERE k.id = kit_id AND k.org_id = public.app_org_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.pipe_kits k WHERE k.id = kit_id AND k.org_id = public.app_org_id()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pipe_kit_items TO authenticated;

-- organizations: só a própria empresa
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_self ON public.organizations;
DROP POLICY IF EXISTS org_tenant ON public.organizations;
CREATE POLICY org_tenant ON public.organizations FOR ALL TO authenticated
  USING (id = public.app_org_id()) WITH CHECK (id = public.app_org_id());
GRANT SELECT, UPDATE ON public.organizations TO authenticated;

-- org_members: cada usuário enxerga o próprio vínculo
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS org_members_self ON public.org_members;
CREATE POLICY org_members_self ON public.org_members FOR SELECT TO authenticated
  USING (user_id = auth.uid());
GRANT SELECT ON public.org_members TO authenticated;

-- Nada é exposto para o papel anônimo.
REVOKE ALL ON public.org_members FROM anon;

-- O papel de serviço (scripts/administração) precisa de acesso total às tabelas.
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- ---------- Numeração de orçamentos --------------------------------
CREATE OR REPLACE FUNCTION public.next_quote_number() RETURNS bigint
  LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp
AS $$ SELECT nextval('public.quote_number_seq') $$;
REVOKE ALL ON FUNCTION public.next_quote_number() FROM public;
GRANT EXECUTE ON FUNCTION public.next_quote_number() TO authenticated;

-- ---------- Clona o catálogo padrão para uma nova organização ------
CREATE OR REPLACE FUNCTION public.clone_catalog(p_from uuid, p_to uuid) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  r record;
  nid uuid;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _idmap (
    kind text NOT NULL, old_id uuid NOT NULL, new_id uuid NOT NULL,
    PRIMARY KEY (kind, old_id)
  ) ON COMMIT DROP;

  FOR r IN SELECT * FROM product_categories WHERE org_id = p_from LOOP
    INSERT INTO product_categories(org_id, name, sort_order)
    VALUES (p_to, r.name, r.sort_order) RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('pcat', r.id, nid);
  END LOOP;

  FOR r IN SELECT * FROM products WHERE org_id = p_from LOOP
    INSERT INTO products(org_id, category_id, name, unit, cost_cents, price_cents,
                         suggested_price_cents, description, active)
    VALUES (p_to,
            (SELECT new_id FROM _idmap WHERE kind = 'pcat' AND old_id = r.category_id),
            r.name, r.unit, r.cost_cents, r.price_cents, r.suggested_price_cents,
            r.description, r.active)
    RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('product', r.id, nid);
  END LOOP;

  FOR r IN SELECT * FROM service_categories WHERE org_id = p_from LOOP
    INSERT INTO service_categories(org_id, name, sort_order)
    VALUES (p_to, r.name, r.sort_order) RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('scat', r.id, nid);
  END LOOP;

  FOR r IN SELECT * FROM services WHERE org_id = p_from LOOP
    INSERT INTO services(org_id, category_id, name, unit, price_cents,
                         estimated_minutes, description, active)
    VALUES (p_to,
            (SELECT new_id FROM _idmap WHERE kind = 'scat' AND old_id = r.category_id),
            r.name, r.unit, r.price_cents, r.estimated_minutes, r.description, r.active)
    RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('service', r.id, nid);
  END LOOP;

  FOR r IN SELECT * FROM pipe_kits WHERE org_id = p_from LOOP
    INSERT INTO pipe_kits(org_id, name, description, active)
    VALUES (p_to, r.name, r.description, r.active) RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('kit', r.id, nid);
  END LOOP;

  FOR r IN
    SELECT i.* FROM pipe_kit_items i
      JOIN pipe_kits k ON k.id = i.kit_id
     WHERE k.org_id = p_from
  LOOP
    INSERT INTO pipe_kit_items(kit_id, product_id, quantity_per_unit, sort_order)
    VALUES ((SELECT new_id FROM _idmap WHERE kind = 'kit' AND old_id = r.kit_id),
            (SELECT new_id FROM _idmap WHERE kind = 'product' AND old_id = r.product_id),
            r.quantity_per_unit, r.sort_order);
  END LOOP;

  FOR r IN SELECT * FROM quote_templates WHERE org_id = p_from LOOP
    INSERT INTO quote_templates(org_id, service_kind, equipment_type, capacity_btu, name,
                                subtitle, description_template, base_service_id, pipe_kit_id,
                                sort_order, active)
    VALUES (p_to, r.service_kind, r.equipment_type, r.capacity_btu, r.name,
            r.subtitle, r.description_template,
            (SELECT new_id FROM _idmap WHERE kind = 'service' AND old_id = r.base_service_id),
            (SELECT new_id FROM _idmap WHERE kind = 'kit' AND old_id = r.pipe_kit_id),
            r.sort_order, r.active)
    RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('template', r.id, nid);
  END LOOP;

  FOR r IN SELECT * FROM quote_questions WHERE org_id = p_from LOOP
    INSERT INTO quote_questions(org_id, template_id, key, text, help_text, type, unit,
                                unit_options, min_value, max_value, step, quick_values,
                                required, sort_order, active, action_type, action_product_id,
                                action_service_id, action_kit_id, quantity_mode, quantity_fixed)
    VALUES (p_to,
            (SELECT new_id FROM _idmap WHERE kind = 'template' AND old_id = r.template_id),
            r.key, r.text, r.help_text, r.type, r.unit, r.unit_options, r.min_value,
            r.max_value, r.step, r.quick_values, r.required, r.sort_order, r.active,
            r.action_type,
            (SELECT new_id FROM _idmap WHERE kind = 'product' AND old_id = r.action_product_id),
            (SELECT new_id FROM _idmap WHERE kind = 'service' AND old_id = r.action_service_id),
            (SELECT new_id FROM _idmap WHERE kind = 'kit' AND old_id = r.action_kit_id),
            r.quantity_mode, r.quantity_fixed)
    RETURNING id INTO nid;
    INSERT INTO _idmap VALUES ('question', r.id, nid);
  END LOOP;

  -- segunda passada: perguntas que usam a quantidade de outra pergunta
  FOR r IN SELECT * FROM quote_questions WHERE org_id = p_from AND quantity_question_id IS NOT NULL LOOP
    UPDATE quote_questions
       SET quantity_question_id = (SELECT new_id FROM _idmap WHERE kind = 'question' AND old_id = r.quantity_question_id)
     WHERE id = (SELECT new_id FROM _idmap WHERE kind = 'question' AND old_id = r.id);
  END LOOP;

  FOR r IN SELECT * FROM quote_question_options WHERE org_id = p_from LOOP
    INSERT INTO quote_question_options(org_id, question_id, value, label, description,
                                       sort_order, active, action_type, action_product_id,
                                       action_service_id, action_kit_id, quantity_mode,
                                       quantity_fixed, quantity_question_id)
    VALUES (p_to,
            (SELECT new_id FROM _idmap WHERE kind = 'question' AND old_id = r.question_id),
            r.value, r.label, r.description, r.sort_order, r.active, r.action_type,
            (SELECT new_id FROM _idmap WHERE kind = 'product' AND old_id = r.action_product_id),
            (SELECT new_id FROM _idmap WHERE kind = 'service' AND old_id = r.action_service_id),
            (SELECT new_id FROM _idmap WHERE kind = 'kit' AND old_id = r.action_kit_id),
            r.quantity_mode, r.quantity_fixed,
            (SELECT new_id FROM _idmap WHERE kind = 'question' AND old_id = r.quantity_question_id));
  END LOOP;

  FOR r IN SELECT * FROM quote_rules WHERE org_id = p_from LOOP
    INSERT INTO quote_rules(org_id, template_id, question_id, condition_question_id,
                            operator, value, action, active)
    VALUES (p_to,
            (SELECT new_id FROM _idmap WHERE kind = 'template' AND old_id = r.template_id),
            (SELECT new_id FROM _idmap WHERE kind = 'question' AND old_id = r.question_id),
            (SELECT new_id FROM _idmap WHERE kind = 'question' AND old_id = r.condition_question_id),
            r.operator, r.value, r.action, r.active);
  END LOOP;

  FOR r IN SELECT * FROM payment_methods WHERE org_id = p_from LOOP
    INSERT INTO payment_methods(org_id, name, note, max_installments, sort_order, active)
    VALUES (p_to, r.name, r.note, r.max_installments, r.sort_order, r.active);
  END LOOP;

  FOR r IN SELECT * FROM document_templates WHERE org_id = p_from LOOP
    INSERT INTO document_templates(org_id, name, is_default, intro_text, terms_text,
                                   footer_text, show_logo)
    VALUES (p_to, r.name, r.is_default, r.intro_text, r.terms_text, r.footer_text, r.show_logo);
  END LOOP;

  FOR r IN SELECT * FROM settings WHERE org_id = p_from LOOP
    INSERT INTO settings(org_id, key, value) VALUES (p_to, r.key, r.value)
    ON CONFLICT (org_id, key) DO NOTHING;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.clone_catalog(uuid, uuid) FROM public;

-- ---------- Onboarding ---------------------------------------------
-- 1) Primeiro usuário assume a organização já existente (catálogo pronto).
-- 2) Novos usuários ganham a própria organização com o catálogo clonado.
CREATE OR REPLACE FUNCTION public.bootstrap_org(p_org_name text DEFAULT NULL, p_name text DEFAULT NULL)
  RETURNS uuid
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_org  uuid;
  v_src  uuid;
  v_new  uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sessão inválida.';
  END IF;

  SELECT org_id INTO v_org FROM org_members WHERE user_id = v_user;
  IF v_org IS NOT NULL THEN
    RETURN v_org;
  END IF;

  SELECT id INTO v_src FROM organizations ORDER BY created_at LIMIT 1;

  IF NOT EXISTS (SELECT 1 FROM org_members) THEN
    IF v_src IS NULL THEN
      INSERT INTO organizations(name)
      VALUES (coalesce(nullif(btrim(p_org_name), ''), 'Minha empresa'))
      RETURNING id INTO v_src;
    ELSIF nullif(btrim(p_org_name), '') IS NOT NULL THEN
      UPDATE organizations SET name = btrim(p_org_name) WHERE id = v_src;
    END IF;
    v_org := v_src;
  ELSE
    INSERT INTO organizations(name)
    VALUES (coalesce(nullif(btrim(p_org_name), ''), 'Minha empresa'))
    RETURNING id INTO v_new;
    IF v_src IS NOT NULL THEN
      PERFORM clone_catalog(v_src, v_new);
    END IF;
    v_org := v_new;
  END IF;

  INSERT INTO org_members(user_id, org_id, email, name, role)
  VALUES (v_user, v_org, (SELECT email FROM auth.users WHERE id = v_user),
          nullif(btrim(p_name), ''), 'owner')
  ON CONFLICT (user_id) DO UPDATE SET org_id = excluded.org_id;

  RETURN v_org;
END $$;
REVOKE ALL ON FUNCTION public.bootstrap_org(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.bootstrap_org(text, text) TO authenticated;

INSERT INTO public._app_migrations (id) VALUES ('003_supabase_auth') ON CONFLICT DO NOTHING;
