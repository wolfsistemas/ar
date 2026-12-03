import { getOrganizationId } from "./auth";
import { getSupabase } from "./supabase/client";
import type { ServiceKind } from "./types";

async function countRows(table: string, build?: (query: any) => any): Promise<number> {
  let query = getSupabase().from(table).select("id", { count: "exact", head: true });
  if (build) query = build(query);
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function adminOverview() {
  const [products, productsNoPrice, services, servicesNoPrice, templates, questions, kits, quotes] =
    await Promise.all([
      countRows("products"),
      countRows("products", (q) => q.eq("price_cents", 0)),
      countRows("services"),
      countRows("services", (q) => q.eq("price_cents", 0)),
      countRows("quote_templates"),
      countRows("quote_questions"),
      countRows("pipe_kits"),
      countRows("quotes"),
    ]);

  return { products, productsNoPrice, services, servicesNoPrice, templates, questions, kits, quotes };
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
  const { data, error } = await getSupabase()
    .from("products")
    .select(
      "id, name, unit, category_id, cost_cents, price_cents, suggested_price_cents, description, active, category:product_categories(name, sort_order)",
    )
    .order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[])
    .sort(
      (a, b) =>
        Number(a.category?.sort_order ?? 0) - Number(b.category?.sort_order ?? 0) || a.name.localeCompare(b.name),
    )
    .map((row) => ({
      id: row.id,
      name: row.name,
      unit: row.unit,
      categoryId: row.category_id,
      categoryName: row.category?.name ?? null,
      costCents: Number(row.cost_cents ?? 0),
      priceCents: Number(row.price_cents ?? 0),
      suggestedPriceCents: Number(row.suggested_price_cents ?? 0),
      description: row.description,
      active: Boolean(row.active),
    }));
}

export async function listCategories(kind: "PRODUCT" | "SERVICE") {
  const table = kind === "PRODUCT" ? "product_categories" : "service_categories";
  const { data, error } = await getSupabase()
    .from(table)
    .select("id, name, sort_order")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as { id: string; name: string; sort_order: number }[];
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
  const { data, error } = await getSupabase()
    .from("services")
    .select(
      "id, name, unit, category_id, price_cents, estimated_minutes, description, active, category:service_categories(name, sort_order)",
    )
    .order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[])
    .sort(
      (a, b) =>
        Number(a.category?.sort_order ?? 0) - Number(b.category?.sort_order ?? 0) || a.name.localeCompare(b.name),
    )
    .map((row) => ({
      id: row.id,
      name: row.name,
      unit: row.unit,
      categoryId: row.category_id,
      categoryName: row.category?.name ?? null,
      priceCents: Number(row.price_cents ?? 0),
      estimatedMinutes:
        row.estimated_minutes === null || row.estimated_minutes === undefined
          ? null
          : Number(row.estimated_minutes),
      description: row.description,
      active: Boolean(row.active),
    }));
}

export async function listPaymentMethodsAdmin() {
  const { data, error } = await getSupabase()
    .from("payment_methods")
    .select("id, name, note, max_installments, active, sort_order")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as {
    id: string;
    name: string;
    note: string | null;
    max_installments: number | null;
    active: boolean;
    sort_order?: number;
  }[];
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
  const { data, error } = await getSupabase()
    .from("quote_templates")
    .select(
      "id, service_kind, equipment_type, capacity_btu, name, subtitle, description_template, base_service_id, pipe_kit_id, sort_order, active, base:services(name), kit:pipe_kits(name), questions:quote_questions(count)",
    )
    .order("service_kind")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    serviceKind: row.service_kind as ServiceKind,
    equipmentType: row.equipment_type,
    capacityBtu: row.capacity_btu === null || row.capacity_btu === undefined ? null : Number(row.capacity_btu),
    name: row.name,
    subtitle: row.subtitle,
    descriptionTemplate: row.description_template,
    baseServiceId: row.base_service_id,
    baseServiceName: row.base?.name ?? null,
    pipeKitId: row.pipe_kit_id,
    pipeKitName: row.kit?.name ?? null,
    sortOrder: Number(row.sort_order ?? 0),
    active: Boolean(row.active),
    questionsCount: Number(row.questions?.[0]?.count ?? 0),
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
  const supabase = getSupabase();
  const { data: questions, error } = await supabase
    .from("quote_questions")
    .select("*")
    .eq("template_id", templateId)
    .order("sort_order");
  if (error) throw new Error(error.message);

  const ids = (questions ?? []).map((question: any) => question.id);
  let options: any[] = [];
  if (ids.length) {
    const { data, error: optionsError } = await supabase
      .from("quote_question_options")
      .select("*")
      .in("question_id", ids)
      .order("sort_order");
    if (optionsError) throw new Error(optionsError.message);
    options = data ?? [];
  }

  return ((questions ?? []) as any[]).map((question) => ({
    id: question.id,
    key: question.key,
    text: question.text,
    helpText: question.help_text,
    type: question.type,
    unit: question.unit,
    unitOptions: question.unit_options ?? [],
    quickValues: (question.quick_values ?? []).map(String),
    required: Boolean(question.required),
    sortOrder: Number(question.sort_order ?? 0),
    active: Boolean(question.active),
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
        sortOrder: Number(option.sort_order ?? 0),
        active: Boolean(option.active),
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
  const { data, error } = await getSupabase()
    .from("quote_rules")
    .select("id, question_id, condition_question_id, operator, value, action, active")
    .eq("template_id", templateId);
  if (error) throw new Error(error.message);
  return (data ?? []) as {
    id: string;
    question_id: string;
    condition_question_id: string;
    operator: string;
    value: string | null;
    action: string;
    active: boolean;
  }[];
}

export async function listKitsAdmin() {
  const { data, error } = await getSupabase()
    .from("pipe_kits")
    .select(
      "id, name, description, active, items:pipe_kit_items(id, product_id, quantity_per_unit, sort_order, product:products(name, unit))",
    )
    .order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((kit) => ({
    id: kit.id,
    name: kit.name,
    description: kit.description,
    active: Boolean(kit.active),
    items: ((kit.items ?? []) as any[])
      .slice()
      .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
      .map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product?.name ?? "—",
        productUnit: item.product?.unit ?? "un",
        quantityPerUnit: Number(item.quantity_per_unit ?? 0),
      })),
  }));
}

export async function getDocumentTemplateAdmin() {
  const { data, error } = await getSupabase()
    .from("document_templates")
    .select("id, name, intro_text, terms_text, footer_text, show_logo")
    .order("is_default", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as {
    id: string;
    name: string;
    intro_text: string | null;
    terms_text: string | null;
    footer_text: string | null;
    show_logo: boolean;
  } | null;
}

/** Mantido para uso futuro (ex.: convites por organização). */
export async function currentOrgId(): Promise<string> {
  return getOrganizationId();
}
