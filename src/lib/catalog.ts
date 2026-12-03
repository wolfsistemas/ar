import { getSupabase } from "./supabase/client";
import type {
  CatalogKit,
  CatalogProduct,
  CatalogService,
  Question,
  Rule,
  ServiceKind,
  Template,
} from "./types";

/** Carrega todo o catálogo necessário para o assistente (via Supabase/PostgREST). */

type CategoryEmbed = { category: { name: string | null; sort_order: number | null } | null };

function mapProductRow(r: any): CatalogProduct {
  return {
    id: r.id,
    name: r.name,
    unit: r.unit,
    priceCents: Number(r.price_cents ?? 0),
    categoryId: r.category_id ?? null,
    categoryName: r.category?.name ?? null,
    active: Boolean(r.active),
    description: r.description ?? null,
  };
}

function byCategoryThenName(a: CatalogProduct, b: CatalogProduct) {
  const sortA = (a as any).__sort ?? 0;
  const sortB = (b as any).__sort ?? 0;
  if (sortA !== sortB) return sortA - sortB;
  return a.name.localeCompare(b.name);
}

export async function loadProducts(onlyActive = true): Promise<CatalogProduct[]> {
  const supabase = getSupabase();
  let request = supabase
    .from("products")
    .select("id, name, unit, price_cents, category_id, active, description, category:product_categories(name, sort_order)")
    .order("name");
  if (onlyActive) request = request.eq("active", true);
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return ((data ?? []) as (CategoryEmbed & any)[]).map((row) => {
    const product = mapProductRow(row);
    (product as any).__sort = row.category?.sort_order ?? 0;
    return product;
  }).sort(byCategoryThenName);
}

export async function loadServices(onlyActive = true): Promise<CatalogService[]> {
  const supabase = getSupabase();
  let request = supabase
    .from("services")
    .select("id, name, unit, price_cents, category_id, active, description, category:service_categories(name, sort_order)")
    .order("name");
  if (onlyActive) request = request.eq("active", true);
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return ((data ?? []) as (CategoryEmbed & any)[]).map((row) => {
    const service = mapProductRow(row);
    (service as any).__sort = row.category?.sort_order ?? 0;
    return service;
  }).sort(byCategoryThenName);
}

export async function loadKits(): Promise<CatalogKit[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("pipe_kits")
    .select("id, name, active, items:pipe_kit_items(product_id, quantity_per_unit, sort_order)")
    .eq("active", true)
    .order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((kit) => ({
    id: kit.id,
    name: kit.name,
    items: ((kit.items ?? []) as any[])
      .slice()
      .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))
      .map((item) => ({
        productId: item.product_id,
        quantityPerUnit: Number(item.quantity_per_unit ?? 0),
      })),
  }));
}

function mapAction(row: any) {
  return {
    type: (row.action_type || "NONE") as "NONE" | "ADD_PRODUCT" | "ADD_SERVICE" | "ADD_KIT",
    productId: row.action_product_id ?? null,
    serviceId: row.action_service_id ?? null,
    kitId: row.action_kit_id ?? null,
    quantityMode: (row.quantity_mode || "FIXED") as "ANSWER" | "FIXED" | "FROM_ANSWER",
    fixedQuantity: Number(row.quantity_fixed ?? 1),
    quantityQuestionId: row.quantity_question_id ?? null,
  };
}

export async function loadTemplates(options: { includeInactive?: boolean } = {}): Promise<Template[]> {
  const supabase = getSupabase();
  let templateQuery = supabase.from("quote_templates").select("*");
  if (!options.includeInactive) templateQuery = templateQuery.eq("active", true);
  const [templatesRes, questionsRes, optionsRes, rulesRes] = await Promise.all([
    templateQuery.order("service_kind").order("sort_order").order("name"),
    supabase.from("quote_questions").select("*").order("sort_order"),
    supabase.from("quote_question_options").select("*").eq("active", true).order("sort_order"),
    supabase.from("quote_rules").select("*").eq("active", true),
  ]);

  for (const res of [templatesRes, questionsRes, optionsRes, rulesRes]) {
    if (res.error) throw new Error(res.error.message);
  }

  const templates = (templatesRes.data ?? []) as any[];
  const questions = (questionsRes.data ?? []) as any[];
  const optionRows = (optionsRes.data ?? []) as any[];
  const rules = (rulesRes.data ?? []) as any[];

  const optionsByQuestion = new Map<string, any[]>();
  for (const option of optionRows) {
    const list = optionsByQuestion.get(option.question_id) ?? [];
    list.push(option);
    optionsByQuestion.set(option.question_id, list);
  }

  const questionsByTemplate = new Map<string, Question[]>();
  for (const q of questions) {
    const list = questionsByTemplate.get(q.template_id) ?? [];
    list.push({
      id: q.id,
      key: q.key,
      text: q.text,
      helpText: q.help_text ?? null,
      type: q.type as Question["type"],
      unit: q.unit ?? null,
      unitOptions: q.unit_options ?? null,
      minValue: q.min_value === null || q.min_value === undefined ? null : Number(q.min_value),
      maxValue: q.max_value === null || q.max_value === undefined ? null : Number(q.max_value),
      step: Number(q.step ?? 1),
      quickValues: (q.quick_values ?? []).map(Number),
      required: Boolean(q.required),
      sortOrder: Number(q.sort_order ?? 0),
      active: Boolean(q.active),
      action: mapAction(q),
      options: (optionsByQuestion.get(q.id) ?? []).map((o) => ({
        id: o.id,
        value: o.value,
        label: o.label,
        description: o.description ?? null,
        sortOrder: Number(o.sort_order ?? 0),
        active: Boolean(o.active),
        action: mapAction(o),
      })),
    });
    questionsByTemplate.set(q.template_id, list);
  }

  const rulesByTemplate = new Map<string, Rule[]>();
  for (const r of rules) {
    const list = rulesByTemplate.get(r.template_id) ?? [];
    list.push({
      id: r.id,
      questionId: r.question_id,
      conditionQuestionId: r.condition_question_id,
      operator: r.operator as Rule["operator"],
      value: r.value ?? null,
      action: (r.action as "SHOW" | "HIDE") ?? "SHOW",
      active: Boolean(r.active),
    });
    rulesByTemplate.set(r.template_id, list);
  }

  return templates.map((t) => ({
    id: t.id,
    serviceKind: t.service_kind as ServiceKind,
    equipmentType: t.equipment_type,
    capacityBtu: t.capacity_btu === null || t.capacity_btu === undefined ? null : Number(t.capacity_btu),
    name: t.name,
    subtitle: t.subtitle ?? null,
    descriptionTemplate: t.description_template ?? null,
    baseServiceId: t.base_service_id ?? null,
    pipeKitId: t.pipe_kit_id ?? null,
    sortOrder: Number(t.sort_order ?? 0),
    active: Boolean(t.active),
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
  const supabase = getSupabase();
  const { data, error } = await supabase.from("organizations").select("*").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Organização não encontrada");
  const row = data as any;
  return {
    id: row.id,
    name: row.name,
    legalName: row.legal_name ?? null,
    document: row.document ?? null,
    phone: row.phone ?? null,
    whatsapp: row.whatsapp ?? null,
    email: row.email ?? null,
    address: row.address ?? null,
    website: row.website ?? null,
    instagram: row.instagram ?? null,
    logoUrl: row.logo_url ?? null,
    primaryColor: row.primary_color || "#0e4f7f",
    secondaryColor: row.secondary_color || "#22b8cf",
    footerNote: row.footer_note ?? null,
    quoteValidityDays: Number(row.quote_validity_days ?? 10),
    executionDays: row.execution_days ?? null,
    warrantyText: row.warranty_text ?? null,
    termsText: row.terms_text ?? null,
  };
}

export async function loadPaymentMethods(): Promise<
  { id: string; name: string; note: string | null; maxInstallments: number | null; active: boolean }[]
> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("payment_methods")
    .select("id, name, note, max_installments, active")
    .eq("active", true)
    .order("sort_order")
    .order("name");
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    name: row.name,
    note: row.note ?? null,
    maxInstallments: row.max_installments === null || row.max_installments === undefined ? null : Number(row.max_installments),
    active: Boolean(row.active),
  }));
}

export async function loadDocumentTemplate() {
  const supabase = getSupabase();
  const { data, error } = await supabase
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

export interface CustomerOption {
  id: string;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  document: string | null;
  address: string | null;
}

export async function loadCustomers(): Promise<CustomerOption[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, phone, whatsapp, email, document, address")
    .order("name")
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as CustomerOption[];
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
    products.filter((product) => product.priceCents === 0).length +
    services.filter((service) => service.priceCents === 0).length;

  return { templates, products, services, kits, org, payments, doc, missingPrices };
}
