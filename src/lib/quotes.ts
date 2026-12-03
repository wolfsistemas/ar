import { getOrganizationId } from "./auth";
import { getSupabase } from "./supabase/client";
import { computeTotals } from "./engine";
import { discountCentsFor, itemTotalCents } from "./money";
import type { Answers, DraftItem, ItemKind, QuoteStatus, QuoteTotals, ServiceKind } from "./types";

export interface QuoteItemInput {
  kind: ItemKind;
  productId: string | null;
  serviceId: string | null;
  description: string;
  detail: string | null;
  unit: string;
  quantity: number;
  unitPriceCents: number;
  manualPrice: boolean;
  manualItem: boolean;
}

export interface CustomerInput {
  id?: string | null;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  document: string | null;
  address: string | null;
}

export interface QuoteInput {
  templateId: string;
  serviceKind: ServiceKind;
  title: string;
  description: string;
  answers: Answers;
  items: QuoteItemInput[];
  discountMode: "VALUE" | "PERCENT";
  discountValue: number;
  surchargeCents: number;
  paymentMethodId: string | null;
  paymentNotes: string | null;
  validityDays: number;
  executionDays: string | null;
  warrantyText: string | null;
  termsText: string | null;
  notes: string | null;
  customer: CustomerInput | null;
}

export interface QuoteRow {
  id: string;
  number: number;
  status: QuoteStatus;
  service_kind: ServiceKind;
  template_id: string | null;
  title: string;
  description: string | null;
  customer_id: string | null;
  answers: Answers;
  subtotal_services_cents: number;
  subtotal_products_cents: number;
  subtotal_cents: number;
  discount_mode: "VALUE" | "PERCENT";
  discount_value: string;
  discount_cents: number;
  surcharge_cents: number;
  total_cents: number;
  payment_method_id: string | null;
  payment_notes: string | null;
  validity_days: number;
  execution_days: string | null;
  warranty_text: string | null;
  terms_text: string | null;
  notes: string | null;
  sent_at: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuoteItemRow {
  id: string;
  kind: ItemKind;
  product_id: string | null;
  service_id: string | null;
  description: string;
  detail: string | null;
  unit: string;
  quantity: string;
  unit_price_cents: number;
  total_cents: number;
  manual_price: boolean;
  manual_item: boolean;
  sort_order: number;
}

export interface QuoteCustomerRow {
  id: string;
  name: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  document: string | null;
  address: string | null;
}

function asDraftItem(item: QuoteItemInput): DraftItem {
  return {
    key: `${item.kind}:${item.productId ?? item.serviceId ?? item.description}`,
    kind: item.kind,
    refId: item.productId ?? item.serviceId,
    productId: item.productId,
    serviceId: item.serviceId,
    description: item.description,
    detail: item.detail,
    unit: item.unit,
    quantity: Number(item.quantity) || 0,
    unitPriceCents: Math.max(0, Math.round(Number(item.unitPriceCents) || 0)),
    manualPrice: !!item.manualPrice,
    manualItem: !!item.manualItem,
  };
}

/** Validação real dos dados antes de gravar. */
export function validateQuoteInput(input: QuoteInput): string[] {
  const errors: string[] = [];
  if (!input.title?.trim()) errors.push("O orçamento precisa de um título.");
  if (!input.templateId) errors.push("Selecione o modelo de serviço.");
  if (!Array.isArray(input.items) || input.items.length === 0)
    errors.push("Adicione ao menos um item ao orçamento.");
  for (const item of input.items ?? []) {
    if (!item.description?.trim()) errors.push("Todo item precisa de descrição.");
    if (!(Number(item.quantity) > 0)) errors.push(`Quantidade inválida em "${item.description}".`);
    if (!(Number(item.unitPriceCents) >= 0)) errors.push(`Preço inválido em "${item.description}".`);
  }
  if (input.discountMode === "PERCENT" && (input.discountValue < 0 || input.discountValue > 100))
    errors.push("Desconto percentual deve estar entre 0% e 100%.");
  if (input.discountMode === "VALUE" && input.discountValue < 0)
    errors.push("Desconto não pode ser negativo.");
  if ((input.validityDays ?? 0) <= 0) errors.push("Validade do orçamento deve ser maior que zero.");
  if (input.customer && !input.customer.name.trim())
    errors.push("Informe o nome do cliente ou deixe o orçamento sem cliente.");
  return errors;
}

async function nextNumber(): Promise<number> {
  const { data, error } = await getSupabase().rpc("next_quote_number");
  if (error) throw new Error(error.message);
  return Number(data ?? 1);
}

function customerValues(customer: CustomerInput) {
  return {
    name: customer.name.trim(),
    phone: customer.phone || null,
    whatsapp: customer.whatsapp || null,
    email: customer.email || null,
    document: customer.document || null,
    address: customer.address || null,
  };
}

async function upsertCustomer(orgId: string, customer: CustomerInput | null): Promise<string | null> {
  if (!customer || !customer.name.trim()) return null;
  const supabase = getSupabase();
  if (customer.id) {
    const { error } = await supabase.from("customers").update(customerValues(customer)).eq("id", customer.id);
    if (error) throw new Error(error.message);
    return customer.id;
  }
  const { data, error } = await supabase
    .from("customers")
    .insert({ org_id: orgId, ...customerValues(customer) })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return (data as { id: string }).id;
}

function quoteValues(orgId: string, input: QuoteInput, totals: ReturnType<typeof computeTotals>, customerId: string | null) {
  return {
    org_id: orgId,
    status: "DRAFT" as const,
    service_kind: input.serviceKind,
    template_id: input.templateId,
    title: input.title.trim(),
    description: input.description || null,
    customer_id: customerId,
    answers: input.answers ?? {},
    subtotal_services_cents: totals.subtotalServicesCents,
    subtotal_products_cents: totals.subtotalProductsCents,
    subtotal_cents: totals.subtotalCents,
    discount_mode: input.discountMode,
    discount_value: String(input.discountValue ?? 0),
    discount_cents: totals.discountCents,
    surcharge_cents: totals.surchargeCents,
    total_cents: totals.totalCents,
    payment_method_id: input.paymentMethodId || null,
    payment_notes: input.paymentNotes || null,
    validity_days: input.validityDays || 10,
    execution_days: input.executionDays || null,
    warranty_text: input.warrantyText || null,
    terms_text: input.termsText || null,
    notes: input.notes || null,
  };
}

function itemRows(orgId: string, quoteId: string, items: DraftItem[]) {
  return items.map((item, index) => ({
    org_id: orgId,
    quote_id: quoteId,
    kind: item.kind,
    product_id: item.productId,
    service_id: item.serviceId,
    description: item.description,
    detail: item.detail,
    unit: item.unit,
    quantity: item.quantity,
    unit_price_cents: item.unitPriceCents,
    total_cents: itemTotalCents(item.quantity, item.unitPriceCents),
    manual_price: item.manualPrice,
    manual_item: item.manualItem,
    sort_order: index,
  }));
}

async function replaceItems(orgId: string, quoteId: string, items: DraftItem[]) {
  const supabase = getSupabase();
  const { error: deleteError } = await supabase.from("quote_items").delete().eq("quote_id", quoteId);
  if (deleteError) throw new Error(deleteError.message);
  const { error } = await supabase.from("quote_items").insert(itemRows(orgId, quoteId, items));
  if (error) throw new Error(error.message);
}

export async function createQuote(input: QuoteInput): Promise<{ id: string; number: number }> {
  const errors = validateQuoteInput(input);
  if (errors.length) throw new Error(errors.join(" "));
  const supabase = getSupabase();
  const orgId = await getOrganizationId();
  const items = input.items.map(asDraftItem);
  const totals = computeTotals(items, input.discountMode, input.discountValue, input.surchargeCents);
  const number = await nextNumber();
  const customerId = await upsertCustomer(orgId, input.customer);

  const { data, error } = await supabase
    .from("quotes")
    .insert({ ...quoteValues(orgId, input, totals, customerId), number })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const id = (data as { id: string }).id;

  const { error: itemsError } = await supabase.from("quote_items").insert(itemRows(orgId, id, items));
  if (itemsError) {
    await supabase.from("quotes").delete().eq("id", id);
    throw new Error(itemsError.message);
  }
  return { id, number };
}

export async function updateQuote(id: string, input: QuoteInput): Promise<void> {
  const errors = validateQuoteInput(input);
  if (errors.length) throw new Error(errors.join(" "));
  const supabase = getSupabase();
  const orgId = await getOrganizationId();
  const items = input.items.map(asDraftItem);
  const totals = computeTotals(items, input.discountMode, input.discountValue, input.surchargeCents);
  const customerId = await upsertCustomer(orgId, input.customer);

  const { error } = await supabase
    .from("quotes")
    .update({ ...quoteValues(orgId, input, totals, customerId), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);

  await replaceItems(orgId, id, items);
}

export async function getQuote(id: string) {
  const supabase = getSupabase();
  const { data: quote, error } = await supabase.from("quotes").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!quote) return null;

  const [itemsRes, customerRes, templateRes] = await Promise.all([
    supabase.from("quote_items").select("*").eq("quote_id", id).order("sort_order"),
    (quote as any).customer_id
      ? supabase.from("customers").select("*").eq("id", (quote as any).customer_id).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    (quote as any).template_id
      ? supabase.from("quote_templates").select("*").eq("id", (quote as any).template_id).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
  ]);
  if (itemsRes.error) throw new Error(itemsRes.error.message);

  return {
    quote: quote as unknown as QuoteRow,
    items: (itemsRes.data ?? []) as QuoteItemRow[],
    customer: (customerRes.data ?? null) as QuoteCustomerRow | null,
    template: (templateRes.data ?? null) as any,
  };
}

export interface QuoteListRow {
  id: string;
  number: number;
  status: QuoteStatus;
  title: string;
  service_kind: ServiceKind;
  total_cents: number;
  created_at: string;
  customer_name: string | null;
  payment_name: string | null;
}

export async function listQuotes(options: { search?: string; status?: string; limit?: number } = {}) {
  const supabase = getSupabase();
  let request = supabase
    .from("quotes")
    .select(
      "id, number, status, title, service_kind, total_cents, created_at, customer:customers(name), payment:payment_methods(name)",
    )
    .order("created_at", { ascending: false })
    .limit(options.limit ?? 100);
  if (options.status && options.status !== "ALL") request = request.eq("status", options.status);

  const { data, error } = await request;
  if (error) throw new Error(error.message);

  let rows: QuoteListRow[] = ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    number: Number(row.number),
    status: row.status,
    title: row.title,
    service_kind: row.service_kind,
    total_cents: Number(row.total_cents),
    created_at: row.created_at,
    customer_name: row.customer?.name ?? null,
    payment_name: row.payment?.name ?? null,
  }));

  const search = options.search?.trim().toLowerCase();
  if (search) {
    rows = rows.filter(
      (row) =>
        row.customer_name?.toLowerCase().includes(search) ||
        row.title.toLowerCase().includes(search) ||
        String(row.number).includes(search),
    );
  }
  return rows;
}

export async function recentQuotes(limit = 4): Promise<QuoteListRow[]> {
  return listQuotes({ limit });
}

export async function updateQuoteStatus(id: string, status: QuoteStatus): Promise<void> {
  const supabase = getSupabase();
  const { data: current } = await supabase
    .from("quotes")
    .select("sent_at, approved_at")
    .eq("id", id)
    .maybeSingle();

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status, updated_at: now };
  if (status === "SENT" && !(current as any)?.sent_at) patch.sent_at = now;
  if (status === "APPROVED") patch.approved_at = now;

  const { error } = await supabase.from("quotes").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteQuote(id: string): Promise<void> {
  const { error } = await getSupabase().from("quotes").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function duplicateQuote(id: string): Promise<{ id: string; number: number }> {
  const detail = await getQuote(id);
  if (!detail) throw new Error("Orçamento não encontrado");
  const supabase = getSupabase();
  const orgId = await getOrganizationId();
  const { quote, items, customer } = detail;
  const number = await nextNumber();

  const { data, error } = await supabase
    .from("quotes")
    .insert({
      org_id: orgId,
      number,
      status: "DRAFT",
      service_kind: quote.service_kind,
      template_id: quote.template_id,
      title: `${quote.title} (cópia)`,
      description: quote.description,
      customer_id: customer?.id ?? null,
      answers: quote.answers ?? {},
      subtotal_services_cents: quote.subtotal_services_cents,
      subtotal_products_cents: quote.subtotal_products_cents,
      subtotal_cents: quote.subtotal_cents,
      discount_mode: quote.discount_mode,
      discount_value: quote.discount_value,
      discount_cents: quote.discount_cents,
      surcharge_cents: quote.surcharge_cents,
      total_cents: quote.total_cents,
      payment_method_id: quote.payment_method_id,
      payment_notes: quote.payment_notes,
      validity_days: quote.validity_days,
      execution_days: quote.execution_days,
      warranty_text: quote.warranty_text,
      terms_text: quote.terms_text,
      notes: quote.notes,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  const newId = (data as { id: string }).id;

  if (items.length) {
    const { error: itemsError } = await supabase.from("quote_items").insert(
      items.map((item, index) => ({
        org_id: orgId,
        quote_id: newId,
        kind: item.kind,
        product_id: item.product_id,
        service_id: item.service_id,
        description: item.description,
        detail: item.detail,
        unit: item.unit,
        quantity: item.quantity,
        unit_price_cents: item.unit_price_cents,
        total_cents: item.total_cents,
        manual_price: item.manual_price,
        manual_item: item.manual_item,
        sort_order: index,
      })),
    );
    if (itemsError) {
      await supabase.from("quotes").delete().eq("id", newId);
      throw new Error(itemsError.message);
    }
  }
  return { id: newId, number };
}

export async function dashboardStats() {
  const supabase = getSupabase();
  const { data, error } = await supabase.from("quotes").select("status, total_cents, created_at");
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as { status: string; total_cents: number; created_at: string }[];
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  return {
    total: rows.length,
    approved: rows.filter((row) => row.status === "APPROVED").length,
    draft: rows.filter((row) => row.status === "DRAFT").length,
    approvedCents: rows
      .filter((row) => row.status === "APPROVED")
      .reduce((sum, row) => sum + Number(row.total_cents ?? 0), 0),
    monthCount: rows.filter((row) => new Date(row.created_at) >= monthStart).length,
  };
}

/** Recalcula totais de um orçamento existente (usado pelo PDF). */
export function totalsFromItems(quote: QuoteRow, items: QuoteItemRow[]): QuoteTotals {
  const services = items.filter((i) => i.kind === "SERVICE").reduce((acc, i) => acc + Number(i.total_cents), 0);
  const products = items.filter((i) => i.kind === "PRODUCT").reduce((acc, i) => acc + Number(i.total_cents), 0);
  const subtotal = services + products;
  const discount =
    Number(quote.discount_cents) ||
    discountCentsFor(subtotal, quote.discount_mode, Number(quote.discount_value ?? 0));
  return {
    subtotalServicesCents: services,
    subtotalProductsCents: products,
    subtotalCents: subtotal,
    discountCents: discount,
    surchargeCents: Number(quote.surcharge_cents),
    totalCents: Math.max(0, subtotal - discount + Number(quote.surcharge_cents)),
  };
}

/** Utilizado ao reconstruir o resumo a partir de um orçamento salvo. */
export function rebuildItemsFromRow(items: QuoteItemRow[]): DraftItem[] {
  return items.map((i) => ({
    key: i.id,
    kind: i.kind,
    refId: i.product_id ?? i.service_id,
    productId: i.product_id,
    serviceId: i.service_id,
    description: i.description,
    detail: i.detail,
    unit: i.unit,
    quantity: Number(i.quantity),
    unitPriceCents: Number(i.unit_price_cents),
    manualPrice: i.manual_price,
    manualItem: i.manual_item,
  }));
}
