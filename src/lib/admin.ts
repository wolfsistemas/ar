import { getOrganizationId, query, queryOne } from "./db";
import type { ServiceKind } from "./types";

export async function adminOverview() {
  const orgId = await getOrganizationId();
  const row = await queryOne<{
    products: number;
    products_no_price: number;
    services: number;
    services_no_price: number;
    templates: number;
    questions: number;
    kits: number;
    quotes: number;
  }>(
    `SELECT
       (SELECT count(*)::int FROM products WHERE org_id = $1) AS products,
       (SELECT count(*)::int FROM products WHERE org_id = $1 AND price_cents = 0) AS products_no_price,
       (SELECT count(*)::int FROM services WHERE org_id = $1) AS services,
       (SELECT count(*)::int FROM services WHERE org_id = $1 AND price_cents = 0) AS services_no_price,
       (SELECT count(*)::int FROM quote_templates WHERE org_id = $1) AS templates,
       (SELECT count(*)::int FROM quote_questions WHERE org_id = $1) AS questions,
       (SELECT count(*)::int FROM pipe_kits WHERE org_id = $1) AS kits,
       (SELECT count(*)::int FROM quotes WHERE org_id = $1) AS quotes`,
    [orgId],
  );
  return {
    products: Number(row?.products ?? 0),
    productsNoPrice: Number(row?.products_no_price ?? 0),
    services: Number(row?.services ?? 0),
    servicesNoPrice: Number(row?.services_no_price ?? 0),
    templates: Number(row?.templates ?? 0),
    questions: Number(row?.questions ?? 0),
    kits: Number(row?.kits ?? 0),
    quotes: Number(row?.quotes ?? 0),
  };
}

export interface AdminProduct {
  id: string;
  name: string;
  unit: string;
  categoryId: string | null;
  categoryName: string | null;
  costCents: number;
  priceCents: number;
  suggestedPriceCents: number;
  description: string | null;
  active: boolean;
}

export async function listProductsAdmin(): Promise<AdminProduct[]> {
  const orgId = await getOrganizationId();
  const rows = await query<{
    id: string;
    name: string;
    unit: string;
    category_id: string | null;
    category_name: string | null;
    cost_cents: number;
    price_cents: number;
    suggested_price_cents: number;
    description: string | null;
    active: boolean;
  }>(
    `SELECT p.id, p.name, p.unit, p.category_id, c.name AS category_name,
            p.cost_cents, p.price_cents, p.suggested_price_cents, p.description, p.active
       FROM products p
       LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.org_id = $1
      ORDER BY c.sort_order NULLS LAST, p.name`,
    [orgId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    categoryId: row.category_id,
    categoryName: row.category_name,
    costCents: Number(row.cost_cents),
    priceCents: Number(row.price_cents),
    suggestedPriceCents: Number(row.suggested_price_cents),
    description: row.description,
    active: row.active,
  }));
}

export async function listCategories(kind: "PRODUCT" | "SERVICE") {
  const orgId = await getOrganizationId();
  const table = kind === "PRODUCT" ? "product_categories" : "service_categories";
  return query<{ id: string; name: string; sort_order: number }>(
    `SELECT id, name, sort_order FROM ${table} WHERE org_id = $1 ORDER BY sort_order, name`,
    [orgId],
  );
}

export interface AdminService {
  id: string;
  name: string;
  unit: string;
  categoryId: string | null;
  categoryName: string | null;
  priceCents: number;
  estimatedMinutes: number | null;
  description: string | null;
  active: boolean;
}

export async function listServicesAdmin(): Promise<AdminService[]> {
  const orgId = await getOrganizationId();
  const rows = await query<{
    id: string;
    name: string;
    unit: string;
    category_id: string | null;
    category_name: string | null;
    price_cents: number;
    estimated_minutes: number | null;
    description: string | null;
    active: boolean;
  }>(
    `SELECT s.id, s.name, s.unit, s.category_id, c.name AS category_name,
            s.price_cents, s.estimated_minutes, s.description, s.active
       FROM services s
       LEFT JOIN service_categories c ON c.id = s.category_id
      WHERE s.org_id = $1
      ORDER BY c.sort_order NULLS LAST, s.name`,
    [orgId],
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    unit: row.unit,
    categoryId: row.category_id,
    categoryName: row.category_name,
    priceCents: Number(row.price_cents),
    estimatedMinutes: row.estimated_minutes === null ? null : Number(row.estimated_minutes),
    description: row.description,
    active: row.active,
  }));
}

export async function listPaymentMethodsAdmin() {
  const orgId = await getOrganizationId();
  return query<{
    id: string;
    name: string;
    note: string | null;
    max_installments: number | null;
    active: boolean;
  }>(
    "SELECT id, name, note, max_installments, active FROM payment_methods WHERE org_id = $1 ORDER BY sort_order, name",
    [orgId],
  );
}

export interface AdminTemplate {
  id: string;
  serviceKind: ServiceKind;
  equipmentType: string;
  capacityBtu: number | null;
  name: string;
  subtitle: string | null;
  descriptionTemplate: string | null;
  baseServiceId: string | null;
  baseServiceName: string | null;
  pipeKitId: string | null;
  pipeKitName: string | null;
  sortOrder: number;
  active: boolean;
  questionsCount: number;
}

export async function listTemplatesAdmin(): Promise<AdminTemplate[]> {
  const orgId = await getOrganizationId();
  const rows = await query<{
    id: string;
    service_kind: string;
    equipment_type: string;
    capacity_btu: number | null;
    name: string;
    subtitle: string | null;
    description_template: string | null;
    base_service_id: string | null;
    base_service_name: string | null;
    pipe_kit_id: string | null;
    pipe_kit_name: string | null;
    sort_order: number;
    active: boolean;
    questions_count: number;
  }>(
    `SELECT t.id, t.service_kind, t.equipment_type, t.capacity_btu, t.name, t.subtitle,
            t.description_template, t.base_service_id, s.name AS base_service_name,
            t.pipe_kit_id, k.name AS pipe_kit_name, t.sort_order, t.active,
            (SELECT count(*)::int FROM quote_questions q WHERE q.template_id = t.id) AS questions_count
       FROM quote_templates t
       LEFT JOIN services s ON s.id = t.base_service_id
       LEFT JOIN pipe_kits k ON k.id = t.pipe_kit_id
      WHERE t.org_id = $1
      ORDER BY t.service_kind, t.sort_order, t.name`,
    [orgId],
  );
  return rows.map((row) => ({
    id: row.id,
    serviceKind: row.service_kind as ServiceKind,
    equipmentType: row.equipment_type,
    capacityBtu: row.capacity_btu === null ? null : Number(row.capacity_btu),
    name: row.name,
    subtitle: row.subtitle,
    descriptionTemplate: row.description_template,
    baseServiceId: row.base_service_id,
    baseServiceName: row.base_service_name,
    pipeKitId: row.pipe_kit_id,
    pipeKitName: row.pipe_kit_name,
    sortOrder: row.sort_order,
    active: row.active,
    questionsCount: Number(row.questions_count),
  }));
}

export interface AdminOption {
  id: string;
  value: string;
  label: string;
  description: string | null;
  sortOrder: number;
  active: boolean;
  action: {
    type: string;
    productId: string | null;
    serviceId: string | null;
    kitId: string | null;
    quantityMode: string;
    fixedQuantity: number;
    quantityQuestionId: string | null;
  };
}

export interface AdminQuestion {
  id: string;
  key: string;
  text: string;
  helpText: string | null;
  type: string;
  unit: string | null;
  unitOptions: string[];
  quickValues: string[];
  required: boolean;
  sortOrder: number;
  active: boolean;
  action: {
    type: string;
    productId: string | null;
    serviceId: string | null;
    kitId: string | null;
    quantityMode: string;
    fixedQuantity: number;
    quantityQuestionId: string | null;
  };
  options: AdminOption[];
}

export async function listQuestionsAdmin(templateId: string): Promise<AdminQuestion[]> {
  const orgId = await getOrganizationId();
  const questions = await query<{
    id: string;
    key: string;
    text: string;
    help_text: string | null;
    type: string;
    unit: string | null;
    unit_options: string[] | null;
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
  }>(
    `SELECT * FROM quote_questions WHERE template_id = $1 AND org_id = $2 ORDER BY sort_order`,
    [templateId, orgId],
  );
  const options = await query<{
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
  }>(
    `SELECT o.* FROM quote_question_options o
       JOIN quote_questions q ON q.id = o.question_id
      WHERE q.template_id = $1
      ORDER BY o.sort_order`,
    [templateId],
  );

  return questions.map((question) => ({
    id: question.id,
    key: question.key,
    text: question.text,
    helpText: question.help_text,
    type: question.type,
    unit: question.unit,
    unitOptions: question.unit_options ?? [],
    quickValues: (question.quick_values ?? []).map(String),
    required: question.required,
    sortOrder: question.sort_order,
    active: question.active,
    action: {
      type: question.action_type,
      productId: question.action_product_id,
      serviceId: question.action_service_id,
      kitId: question.action_kit_id,
      quantityMode: question.quantity_mode,
      fixedQuantity: Number(question.quantity_fixed),
      quantityQuestionId: question.quantity_question_id,
    },
    options: options
      .filter((option) => option.question_id === question.id)
      .map((option) => ({
        id: option.id,
        value: option.value,
        label: option.label,
        description: option.description,
        sortOrder: option.sort_order,
        active: option.active,
        action: {
          type: option.action_type,
          productId: option.action_product_id,
          serviceId: option.action_service_id,
          kitId: option.action_kit_id,
          quantityMode: option.quantity_mode,
          fixedQuantity: Number(option.quantity_fixed),
          quantityQuestionId: option.quantity_question_id,
        },
      })),
  }));
}

export async function listRulesAdmin(templateId: string) {
  const orgId = await getOrganizationId();
  return query<{
    id: string;
    question_id: string;
    condition_question_id: string;
    operator: string;
    value: string | null;
    action: string;
    active: boolean;
  }>(
    `SELECT id, question_id, condition_question_id, operator, value, action, active
       FROM quote_rules WHERE template_id = $1 AND org_id = $2`,
    [templateId, orgId],
  );
}

export async function listKitsAdmin() {
  const orgId = await getOrganizationId();
  const kits = await query<{ id: string; name: string; description: string | null; active: boolean }>(
    "SELECT id, name, description, active FROM pipe_kits WHERE org_id = $1 ORDER BY name",
    [orgId],
  );
  const items = await query<{
    id: string;
    kit_id: string;
    product_id: string;
    product_name: string;
    product_unit: string;
    quantity_per_unit: string;
  }>(
    `SELECT i.id, i.kit_id, i.product_id, p.name AS product_name, p.unit AS product_unit, i.quantity_per_unit
       FROM pipe_kit_items i
       JOIN pipe_kits k ON k.id = i.kit_id
       JOIN products p ON p.id = i.product_id
      WHERE k.org_id = $1
      ORDER BY i.sort_order`,
    [orgId],
  );
  return kits.map((kit) => ({
    id: kit.id,
    name: kit.name,
    description: kit.description,
    active: kit.active,
    items: items
      .filter((item) => item.kit_id === kit.id)
      .map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        productUnit: item.product_unit,
        quantityPerUnit: Number(item.quantity_per_unit),
      })),
  }));
}

export async function getDocumentTemplateAdmin() {
  const orgId = await getOrganizationId();
  return queryOne<{
    id: string;
    name: string;
    intro_text: string | null;
    terms_text: string | null;
    footer_text: string | null;
    show_logo: boolean;
  }>(
    "SELECT id, name, intro_text, terms_text, footer_text, show_logo FROM document_templates WHERE org_id = $1 ORDER BY is_default DESC LIMIT 1",
    [orgId],
  );
}
