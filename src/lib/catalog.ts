import { query, queryOne, getOrganizationId } from "./db";
import type {
  CatalogKit,
  CatalogProduct,
  CatalogService,
  Question,
  Rule,
  ServiceKind,
  Template,
} from "./types";

/** Carrega todo o catálogo necessário para o assistente de orçamento. */

interface ProductRow {
  id: string;
  name: string;
  unit: string;
  price_cents: number;
  category_id: string | null;
  category_name: string | null;
  active: boolean;
  description: string | null;
}

interface ServiceRow extends ProductRow {}

interface QuestionRow {
  id: string;
  key: string;
  text: string;
  help_text: string | null;
  type: string;
  unit: string | null;
  unit_options: string[] | null;
  min_value: string | null;
  max_value: string | null;
  step: string;
  quick_values: string[] | null;
  required: boolean;
  sort_order: number;
  active: boolean;
  action_type: string;
  action_product_id: string | null;
  action_service_id: string | null;
  action_kit_id: string | null;
  quantity_mode: string;
  quantity_fixed: string;
  quantity_question_id: string | null;
}

interface OptionRow {
  id: string;
  question_id: string;
  value: string;
  label: string;
  description: string | null;
  sort_order: number;
  active: boolean;
  action_type: string;
  action_product_id: string | null;
  action_service_id: string | null;
  action_kit_id: string | null;
  quantity_mode: string;
  quantity_fixed: string;
  quantity_question_id: string | null;
}

interface TemplateRow {
  id: string;
  service_kind: string;
  equipment_type: string;
  capacity_btu: number | null;
  name: string;
  subtitle: string | null;
  description_template: string | null;
  base_service_id: string | null;
  pipe_kit_id: string | null;
  sort_order: number;
  active: boolean;
}

export async function loadProducts(onlyActive = true): Promise<CatalogProduct[]> {
  const orgId = await getOrganizationId();
  const rows = await query<ProductRow>(
    `SELECT p.id, p.name, p.unit, p.price_cents, p.category_id, c.name AS category_name,
            p.active, p.description
       FROM products p
       LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.org_id = $1 ${onlyActive ? "AND p.active = true" : ""}
      ORDER BY c.sort_order NULLS LAST, p.name`,
    [orgId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    priceCents: Number(r.price_cents),
    categoryId: r.category_id,
    categoryName: r.category_name,
    active: r.active,
    description: r.description,
  }));
}

export async function loadServices(onlyActive = true): Promise<CatalogService[]> {
  const orgId = await getOrganizationId();
  const rows = await query<ServiceRow>(
    `SELECT s.id, s.name, s.unit, s.price_cents, s.category_id, c.name AS category_name,
            s.active, s.description
       FROM services s
       LEFT JOIN service_categories c ON c.id = s.category_id
      WHERE s.org_id = $1 ${onlyActive ? "AND s.active = true" : ""}
      ORDER BY c.sort_order NULLS LAST, s.name`,
    [orgId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    priceCents: Number(r.price_cents),
    categoryId: r.category_id,
    categoryName: r.category_name,
    active: r.active,
    description: r.description,
  }));
}

export async function loadKits(): Promise<CatalogKit[]> {
  const orgId = await getOrganizationId();
  const kits = await query<{ id: string; name: string }>(
    "SELECT id, name FROM pipe_kits WHERE org_id = $1 AND active = true ORDER BY name",
    [orgId],
  );
  const items = await query<{ kit_id: string; product_id: string; quantity_per_unit: string }>(
    `SELECT i.kit_id, i.product_id, i.quantity_per_unit
       FROM pipe_kit_items i
       JOIN pipe_kits k ON k.id = i.kit_id
      WHERE k.org_id = $1
      ORDER BY i.sort_order`,
    [orgId],
  );
  return kits.map((k) => ({
    id: k.id,
    name: k.name,
    items: items
      .filter((i) => i.kit_id === k.id)
      .map((i) => ({ productId: i.product_id, quantityPerUnit: Number(i.quantity_per_unit) })),
  }));
}

function mapAction(row: {
  action_type: string;
  action_product_id: string | null;
  action_service_id: string | null;
  action_kit_id: string | null;
  quantity_mode: string;
  quantity_fixed: string;
  quantity_question_id: string | null;
}) {
  return {
    type: (row.action_type || "NONE") as "NONE" | "ADD_PRODUCT" | "ADD_SERVICE" | "ADD_KIT",
    productId: row.action_product_id,
    serviceId: row.action_service_id,
    kitId: row.action_kit_id,
    quantityMode: (row.quantity_mode || "FIXED") as "ANSWER" | "FIXED" | "FROM_ANSWER",
    fixedQuantity: Number(row.quantity_fixed ?? 1),
    quantityQuestionId: row.quantity_question_id,
  };
}

export async function loadTemplates(options: { includeInactive?: boolean } = {}): Promise<Template[]> {
  const orgId = await getOrganizationId();
  const templates = await query<TemplateRow>(
    `SELECT id, service_kind, equipment_type, capacity_btu, name, subtitle, description_template,
            base_service_id, pipe_kit_id, sort_order, active
       FROM quote_templates
      WHERE org_id = $1 ${options.includeInactive ? "" : "AND active = true"}
      ORDER BY service_kind, sort_order, name`,
    [orgId],
  );
  if (templates.length === 0) return [];

  const questions = await query<QuestionRow>(
    `SELECT q.* FROM quote_questions q
       JOIN quote_templates t ON t.id = q.template_id
      WHERE t.org_id = $1 ${options.includeInactive ? "" : "AND q.active = true"}
      ORDER BY q.sort_order`,
    [orgId],
  );
  const options_ = await query<OptionRow>(
    `SELECT o.* FROM quote_question_options o
       JOIN quote_questions q ON q.id = o.question_id
       JOIN quote_templates t ON t.id = q.template_id
      WHERE t.org_id = $1 AND o.active = true
      ORDER BY o.sort_order`,
    [orgId],
  );
  const rules = await query<{
    id: string;
    question_id: string;
    condition_question_id: string;
    operator: string;
    value: string | null;
    action: string;
    active: boolean;
  }>("SELECT id, question_id, condition_question_id, operator, value, action, active FROM quote_rules WHERE org_id = $1 AND active = true", [
    orgId,
  ]);

  const optionsByQuestion = new Map<string, OptionRow[]>();
  for (const o of options_) {
    const list = optionsByQuestion.get(o.question_id) ?? [];
    list.push(o);
    optionsByQuestion.set(o.question_id, list);
  }

  const questionsByTemplate = new Map<string, Question[]>();
  const templateIdByQuestion = new Map<string, string>();
  for (const t of templates) templateIdByQuestion.set(t.id, t.id);
  const questionTemplateMap = new Map<string, string>();
  const rawQuestionTemplates = await query<{ id: string; template_id: string }>(
    "SELECT id, template_id FROM quote_questions",
  );
  for (const r of rawQuestionTemplates) questionTemplateMap.set(r.id, r.template_id);

  for (const q of questions) {
    const templateId = questionTemplateMap.get(q.id);
    if (!templateId) continue;
    const list = questionsByTemplate.get(templateId) ?? [];
    list.push({
      id: q.id,
      key: q.key,
      text: q.text,
      helpText: q.help_text,
      type: q.type as Question["type"],
      unit: q.unit,
      unitOptions: q.unit_options ?? null,
      minValue: q.min_value ? Number(q.min_value) : null,
      maxValue: q.max_value ? Number(q.max_value) : null,
      step: Number(q.step ?? 1),
      quickValues: (q.quick_values ?? []).map(Number),
      required: q.required,
      sortOrder: q.sort_order,
      active: q.active,
      action: mapAction(q),
      options: (optionsByQuestion.get(q.id) ?? []).map((o) => ({
        id: o.id,
        value: o.value,
        label: o.label,
        description: o.description,
        sortOrder: o.sort_order,
        active: o.active,
        action: mapAction(o),
      })),
    });
    questionsByTemplate.set(templateId, list);
  }

  const rulesByTemplate = new Map<string, Rule[]>();
  for (const r of rules) {
    const templateId = questionTemplateMap.get(r.question_id);
    if (!templateId) continue;
    const list = rulesByTemplate.get(templateId) ?? [];
    list.push({
      id: r.id,
      questionId: r.question_id,
      conditionQuestionId: r.condition_question_id,
      operator: r.operator as Rule["operator"],
      value: r.value,
      action: (r.action as "SHOW" | "HIDE") ?? "SHOW",
      active: r.active,
    });
    rulesByTemplate.set(templateId, list);
  }

  return templates.map((t) => ({
    id: t.id,
    serviceKind: t.service_kind as ServiceKind,
    equipmentType: t.equipment_type,
    capacityBtu: t.capacity_btu === null ? null : Number(t.capacity_btu),
    name: t.name,
    subtitle: t.subtitle,
    descriptionTemplate: t.description_template,
    baseServiceId: t.base_service_id,
    pipeKitId: t.pipe_kit_id,
    sortOrder: t.sort_order,
    active: t.active,
    questions: (questionsByTemplate.get(t.id) ?? []).sort((a, b) => a.sortOrder - b.sortOrder),
    rules: rulesByTemplate.get(t.id) ?? [],
  }));
}

export interface Organization {
  id: string;
  name: string;
  legalName: string | null;
  document: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  instagram: string | null;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  footerNote: string | null;
  quoteValidityDays: number;
  executionDays: string | null;
  warrantyText: string | null;
  termsText: string | null;
}

export async function loadOrganization(): Promise<Organization> {
  const orgId = await getOrganizationId();
  const row = await queryOne<{
    id: string;
    name: string;
    legal_name: string | null;
    document: string | null;
    phone: string | null;
    whatsapp: string | null;
    email: string | null;
    address: string | null;
    website: string | null;
    instagram: string | null;
    logo_url: string | null;
    primary_color: string;
    secondary_color: string;
    footer_note: string | null;
    quote_validity_days: number;
    execution_days: string | null;
    warranty_text: string | null;
    terms_text: string | null;
  }>("SELECT * FROM organizations WHERE id = $1", [orgId]);
  if (!row) throw new Error("Organização não encontrada");
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name,
    document: row.document,
    phone: row.phone,
    whatsapp: row.whatsapp,
    email: row.email,
    address: row.address,
    website: row.website,
    instagram: row.instagram,
    logoUrl: row.logo_url,
    primaryColor: row.primary_color || "#0e4f7f",
    secondaryColor: row.secondary_color || "#22b8cf",
    footerNote: row.footer_note,
    quoteValidityDays: Number(row.quote_validity_days ?? 10),
    executionDays: row.execution_days,
    warrantyText: row.warranty_text,
    termsText: row.terms_text,
  };
}

export async function loadPaymentMethods(): Promise<
  { id: string; name: string; note: string | null; maxInstallments: number | null; active: boolean }[]
> {
  const orgId = await getOrganizationId();
  const rows = await query<{
    id: string;
    name: string;
    note: string | null;
    max_installments: number | null;
    active: boolean;
  }>(
    "SELECT id, name, note, max_installments, active FROM payment_methods WHERE org_id = $1 AND active = true ORDER BY sort_order, name",
    [orgId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    note: r.note,
    maxInstallments: r.max_installments === null ? null : Number(r.max_installments),
    active: r.active,
  }));
}

export async function loadDocumentTemplate() {
  const orgId = await getOrganizationId();
  return queryOne<{
    id: string;
    name: string;
    intro_text: string | null;
    terms_text: string | null;
    footer_text: string | null;
    show_logo: boolean;
  }>("SELECT id, name, intro_text, terms_text, footer_text, show_logo FROM document_templates WHERE org_id = $1 ORDER BY is_default DESC LIMIT 1", [
    orgId,
  ]);
}

/** Catálogo completo usado pelo assistente (payload único para o cliente). */
export async function loadWizardData() {
  const [templates, products, services, kits, org, payments, doc] = await Promise.all([
    loadTemplates(),
    loadProducts(),
    loadServices(),
    loadKits(),
    loadOrganization(),
    loadPaymentMethods(),
    loadDocumentTemplate(),
  ]);

  const missingPrices =
    products.filter((p) => p.priceCents === 0).length +
    services.filter((s) => s.priceCents === 0).length;

  return {
    templates,
    products,
    services,
    kits,
    org,
    payments,
    doc,
    missingPrices,
  };
}
