import { execute, getOrganizationId, query, queryOne, transaction } from "./db";
import { computeTotals, indexCatalog } from "./engine";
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
  const row = await queryOne<{ n: string }>("SELECT nextval('quote_number_seq') AS n");
  return Number(row?.n ?? 1);
}

async function upsertCustomer(
  tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> },
  orgId: string,
  customer: CustomerInput | null,
): Promise<string | null> {
  if (!customer || !customer.name.trim()) return null;
  if (customer.id) {
    await tx.query(
      `UPDATE customers SET name = $1, phone = $2, whatsapp = $3, email = $4, document = $5, address = $6
        WHERE id = $7 AND org_id = $8`,
      [
        customer.name.trim(),
        customer.phone || null,
        customer.whatsapp || null,
        customer.email || null,
        customer.document || null,
        customer.address || null,
        customer.id,
        orgId,
      ],
    );
    return customer.id;
  }
  const res = (await tx.query(
    `INSERT INTO customers (org_id, name, phone, whatsapp, email, document, address)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [
      orgId,
      customer.name.trim(),
      customer.phone || null,
      customer.whatsapp || null,
      customer.email || null,
      customer.document || null,
      customer.address || null,
    ],
  )) as { rows: { id: string }[] };
  return res.rows[0]?.id ?? null;
}

export async function createQuote(input: QuoteInput): Promise<{ id: string; number: number }> {
  const errors = validateQuoteInput(input);
  if (errors.length) throw new Error(errors.join(" "));
  const orgId = await getOrganizationId();
  const items = input.items.map(asDraftItem);
  const totals = computeTotals(items, input.discountMode, input.discountValue, input.surchargeCents);
  const number = await nextNumber();

  return transaction(async (tx) => {
    const customerId = await upsertCustomer(tx as never, orgId, input.customer);
    const res = (await tx.query(
      `INSERT INTO quotes (
        org_id, number, status, service_kind, template_id, title, description, customer_id, answers,
        subtotal_services_cents, subtotal_products_cents, subtotal_cents,
        discount_mode, discount_value, discount_cents, surcharge_cents, total_cents,
        payment_method_id, payment_notes, validity_days, execution_days, warranty_text, terms_text, notes
      ) VALUES ($1,$2,'DRAFT',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
      RETURNING id`,
      [
        orgId,
        number,
        input.serviceKind,
        input.templateId,
        input.title.trim(),
        input.description || null,
        customerId,
        JSON.stringify(input.answers ?? {}),
        totals.subtotalServicesCents,
        totals.subtotalProductsCents,
        totals.subtotalCents,
        input.discountMode,
        String(input.discountValue ?? 0),
        totals.discountCents,
        totals.surchargeCents,
        totals.totalCents,
        input.paymentMethodId || null,
        input.paymentNotes || null,
        input.validityDays || 10,
        input.executionDays || null,
        input.warrantyText || null,
        input.termsText || null,
        input.notes || null,
      ],
    )) as unknown as { rows: { id: string }[] };
    const id = res.rows[0].id;
    await insertItems(tx as never, orgId, id, items);
    return { id, number };
  });
}

async function insertItems(
  tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> },
  orgId: string,
  quoteId: string,
  items: DraftItem[],
) {
  let order = 0;
  for (const item of items) {
    const total = itemTotalCents(item.quantity, item.unitPriceCents);
    await tx.query(
      `INSERT INTO quote_items (org_id, quote_id, kind, product_id, service_id, description, detail, unit,
        quantity, unit_price_cents, total_cents, manual_price, manual_item, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        orgId,
        quoteId,
        item.kind,
        item.productId,
        item.serviceId,
        item.description,
        item.detail,
        item.unit,
        String(item.quantity),
        item.unitPriceCents,
        total,
        item.manualPrice,
        item.manualItem,
        order++,
      ],
    );
  }
}

export async function updateQuote(id: string, input: QuoteInput): Promise<void> {
  const errors = validateQuoteInput(input);
  if (errors.length) throw new Error(errors.join(" "));
  const orgId = await getOrganizationId();
  const items = input.items.map(asDraftItem);
  const totals = computeTotals(items, input.discountMode, input.discountValue, input.surchargeCents);

  await transaction(async (tx) => {
    const customerId = await upsertCustomer(tx as never, orgId, input.customer);
    await tx.query(
      `UPDATE quotes SET
        service_kind = $1, template_id = $2, title = $3, description = $4, customer_id = $5, answers = $6,
        subtotal_services_cents = $7, subtotal_products_cents = $8, subtotal_cents = $9,
        discount_mode = $10, discount_value = $11, discount_cents = $12, surcharge_cents = $13, total_cents = $14,
        payment_method_id = $15, payment_notes = $16, validity_days = $17, execution_days = $18,
        warranty_text = $19, terms_text = $20, notes = $21, updated_at = now()
       WHERE id = $22 AND org_id = $23`,
      [
        input.serviceKind,
        input.templateId,
        input.title.trim(),
        input.description || null,
        customerId,
        JSON.stringify(input.answers ?? {}),
        totals.subtotalServicesCents,
        totals.subtotalProductsCents,
        totals.subtotalCents,
        input.discountMode,
        String(input.discountValue ?? 0),
        totals.discountCents,
        totals.surchargeCents,
        totals.totalCents,
        input.paymentMethodId || null,
        input.paymentNotes || null,
        input.validityDays || 10,
        input.executionDays || null,
        input.warrantyText || null,
        input.termsText || null,
        input.notes || null,
        id,
        orgId,
      ],
    );
    await tx.query("DELETE FROM quote_items WHERE quote_id = $1", [id]);
    await insertItems(tx as never, orgId, id, items);
  });
}

export async function getQuote(id: string) {
  const orgId = await getOrganizationId();
  const quote = await queryOne<QuoteRow>("SELECT * FROM quotes WHERE id = $1 AND org_id = $2", [id, orgId]);
  if (!quote) return null;
  const items = await query<QuoteItemRow>(
    "SELECT * FROM quote_items WHERE quote_id = $1 ORDER BY sort_order",
    [id],
  );
  const customer = quote.customer_id
    ? await queryOne<QuoteCustomerRow>("SELECT * FROM customers WHERE id = $1", [quote.customer_id])
    : null;
  const template = quote.template_id
    ? await queryOne<{
        id: string;
        service_kind: string;
        equipment_type: string;
        capacity_btu: number | null;
        name: string;
        subtitle: string | null;
        description_template: string | null;
        base_service_id: string | null;
        pipe_kit_id: string | null;
      }>("SELECT * FROM quote_templates WHERE id = $1", [quote.template_id])
    : null;
  return { quote, items, customer, template };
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
  const orgId = await getOrganizationId();
  const params: unknown[] = [orgId];
  let where = "WHERE q.org_id = $1";
  if (options.status && options.status !== "ALL") {
    params.push(options.status);
    where += ` AND q.status = $${params.length}`;
  }
  if (options.search?.trim()) {
    params.push(`%${options.search.trim()}%`);
    where += ` AND (c.name ILIKE $${params.length} OR q.title ILIKE $${params.length} OR CAST(q.number AS text) ILIKE $${params.length})`;
  }
  const limit = options.limit ?? 100;
  params.push(limit);
  return query<QuoteListRow>(
    `SELECT q.id, q.number, q.status, q.title, q.service_kind, q.total_cents, q.created_at,
            c.name AS customer_name, p.name AS payment_name
       FROM quotes q
       LEFT JOIN customers c ON c.id = q.customer_id
       LEFT JOIN payment_methods p ON p.id = q.payment_method_id
       ${where}
      ORDER BY q.created_at DESC
      LIMIT $${params.length}`,
    params,
  );
}

export async function recentQuotes(limit = 4): Promise<QuoteListRow[]> {
  return listQuotes({ limit });
}

export async function updateQuoteStatus(id: string, status: QuoteStatus): Promise<void> {
  const orgId = await getOrganizationId();
  await execute(
    `UPDATE quotes SET status = $1, updated_at = now(),
       sent_at = CASE WHEN $1 = 'SENT' AND sent_at IS NULL THEN now() ELSE sent_at END,
       approved_at = CASE WHEN $1 = 'APPROVED' THEN now() ELSE approved_at END
     WHERE id = $2 AND org_id = $3`,
    [status, id, orgId],
  );
}

export async function deleteQuote(id: string): Promise<void> {
  const orgId = await getOrganizationId();
  await execute("DELETE FROM quotes WHERE id = $1 AND org_id = $2", [id, orgId]);
}

export async function duplicateQuote(id: string): Promise<{ id: string; number: number }> {
  const detail = await getQuote(id);
  if (!detail) throw new Error("Orçamento não encontrado");
  const orgId = await getOrganizationId();
  const { quote, items, customer } = detail;
  const number = await nextNumber();
  return transaction(async (tx) => {
    const res = (await tx.query(
      `INSERT INTO quotes (
        org_id, number, status, service_kind, template_id, title, description, customer_id, answers,
        subtotal_services_cents, subtotal_products_cents, subtotal_cents,
        discount_mode, discount_value, discount_cents, surcharge_cents, total_cents,
        payment_method_id, payment_notes, validity_days, execution_days, warranty_text, terms_text, notes
      ) VALUES ($1,$2,'DRAFT',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
      RETURNING id`,
      [
        orgId,
        number,
        quote.service_kind,
        quote.template_id,
        `${quote.title} (cópia)`,
        quote.description,
        customer?.id ?? null,
        JSON.stringify(quote.answers ?? {}),
        quote.subtotal_services_cents,
        quote.subtotal_products_cents,
        quote.subtotal_cents,
        quote.discount_mode,
        quote.discount_value,
        quote.discount_cents,
        quote.surcharge_cents,
        quote.total_cents,
        quote.payment_method_id,
        quote.payment_notes,
        quote.validity_days,
        quote.execution_days,
        quote.warranty_text,
        quote.terms_text,
        quote.notes,
      ],
    )) as unknown as { rows: { id: string }[] };
    const newId = res.rows[0].id;
    let order = 0;
    for (const item of items) {
      await tx.query(
        `INSERT INTO quote_items (org_id, quote_id, kind, product_id, service_id, description, detail, unit,
          quantity, unit_price_cents, total_cents, manual_price, manual_item, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          orgId,
          newId,
          item.kind,
          item.product_id,
          item.service_id,
          item.description,
          item.detail,
          item.unit,
          item.quantity,
          item.unit_price_cents,
          item.total_cents,
          item.manual_price,
          item.manual_item,
          order++,
        ],
      );
    }
    return { id: newId, number };
  });
}

export async function dashboardStats() {
  const orgId = await getOrganizationId();
  const row = await queryOne<{
    total: number;
    approved: number;
    draft: number;
    approved_cents: string;
    month_count: number;
  }>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE status = 'APPROVED')::int AS approved,
            count(*) FILTER (WHERE status = 'DRAFT')::int AS draft,
            coalesce(sum(total_cents) FILTER (WHERE status = 'APPROVED'), 0) AS approved_cents,
            count(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS month_count
       FROM quotes WHERE org_id = $1`,
    [orgId],
  );
  return {
    total: Number(row?.total ?? 0),
    approved: Number(row?.approved ?? 0),
    draft: Number(row?.draft ?? 0),
    approvedCents: Number(row?.approved_cents ?? 0),
    monthCount: Number(row?.month_count ?? 0),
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

// Mantém o catálogo indexado tipado (evita import circular em consumidores).
export type CatalogIndex = ReturnType<typeof indexCatalog>;
