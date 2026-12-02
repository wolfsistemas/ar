"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { execute, getOrganizationId, queryOne } from "@/lib/db";

export type AdminResult = { ok: true } | { ok: false; error: string };

function fail(error: unknown, fallback: string): AdminResult {
  console.error(fallback, error);
  if (error instanceof Error && error.message) return { ok: false, error: error.message };
  return { ok: false, error: fallback };
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida. Use o formato #RRGGBB.");

const organizationSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da empresa."),
  legalName: z.string().trim().max(200).optional(),
  document: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
  whatsapp: z.string().trim().max(30).optional(),
  email: z.string().trim().email("E-mail inválido.").or(z.literal("")).optional(),
  address: z.string().trim().max(300).optional(),
  website: z.string().trim().max(200).optional(),
  instagram: z.string().trim().max(100).optional(),
  logoUrl: z.string().trim().max(2000).optional(),
  primaryColor: hex,
  secondaryColor: hex,
  footerNote: z.string().trim().max(500).optional(),
  quoteValidityDays: z.number().int().min(1, "Validade deve ser ao menos 1 dia.").max(365),
  executionDays: z.string().trim().max(80).optional(),
  warrantyText: z.string().trim().max(1000).optional(),
  termsText: z.string().trim().max(3000).optional(),
});

export async function saveOrganizationAction(
  input: z.input<typeof organizationSchema>,
): Promise<AdminResult> {
  const parsed = organizationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const orgId = await getOrganizationId();
    await execute(
      `UPDATE organizations SET
        name = $1, legal_name = $2, document = $3, phone = $4, whatsapp = $5, email = $6,
        address = $7, website = $8, instagram = $9, logo_url = $10, primary_color = $11,
        secondary_color = $12, footer_note = $13, quote_validity_days = $14, execution_days = $15,
        warranty_text = $16, terms_text = $17, updated_at = now()
       WHERE id = $18`,
      [
        data.name,
        data.legalName || null,
        data.document || null,
        data.phone || null,
        data.whatsapp || null,
        data.email || null,
        data.address || null,
        data.website || null,
        data.instagram || null,
        data.logoUrl || null,
        data.primaryColor,
        data.secondaryColor,
        data.footerNote || null,
        data.quoteValidityDays,
        data.executionDays || null,
        data.warrantyText || null,
        data.termsText || null,
        orgId,
      ],
    );
    revalidatePath("/admin/empresa");
    revalidatePath("/");
    revalidatePath("/orcamentos/novo");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar os dados da empresa.");
  }
}

const paymentSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Informe o nome da forma de pagamento."),
  note: z.string().trim().max(300).optional(),
  maxInstallments: z.number().int().min(0).max(48).nullable().optional(),
  active: z.boolean(),
  sortOrder: z.number().int().min(0).default(0),
});

export async function savePaymentMethodAction(
  input: z.input<typeof paymentSchema>,
): Promise<AdminResult> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const orgId = await getOrganizationId();
    if (data.id) {
      await execute(
        `UPDATE payment_methods SET name = $1, note = $2, max_installments = $3, active = $4, sort_order = $5
         WHERE id = $6 AND org_id = $7`,
        [data.name, data.note || null, data.maxInstallments ?? null, data.active, data.sortOrder, data.id, orgId],
      );
    } else {
      await execute(
        `INSERT INTO payment_methods (org_id, name, note, max_installments, active, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [orgId, data.name, data.note || null, data.maxInstallments ?? null, data.active, data.sortOrder],
      );
    }
    revalidatePath("/admin/pagamentos");
    revalidatePath("/orcamentos/novo");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar a forma de pagamento.");
  }
}

export async function deletePaymentMethodAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    await execute("UPDATE quotes SET payment_method_id = NULL WHERE payment_method_id = $1", [id]);
    await execute("DELETE FROM payment_methods WHERE id = $1 AND org_id = $2", [id, orgId]);
    revalidatePath("/admin/pagamentos");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir a forma de pagamento.");
  }
}

const documentSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Informe o nome do modelo."),
  introText: z.string().trim().max(3000).optional(),
  termsText: z.string().trim().max(3000).optional(),
  footerText: z.string().trim().max(1000).optional(),
  showLogo: z.boolean(),
});

export async function saveDocumentTemplateAction(
  input: z.input<typeof documentSchema>,
): Promise<AdminResult> {
  const parsed = documentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const orgId = await getOrganizationId();
    if (data.id) {
      await execute(
        `UPDATE document_templates SET name = $1, intro_text = $2, terms_text = $3, footer_text = $4, show_logo = $5
         WHERE id = $6 AND org_id = $7`,
        [
          data.name,
          data.introText || null,
          data.termsText || null,
          data.footerText || null,
          data.showLogo,
          data.id,
          orgId,
        ],
      );
    } else {
      const existing = await queryOne<{ count: number }>(
        "SELECT count(*)::int AS count FROM document_templates WHERE org_id = $1",
        [orgId],
      );
      await execute(
        `INSERT INTO document_templates (org_id, name, is_default, intro_text, terms_text, footer_text, show_logo)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          orgId,
          data.name,
          Number(existing?.count ?? 0) === 0,
          data.introText || null,
          data.termsText || null,
          data.footerText || null,
          data.showLogo,
        ],
      );
    }
    revalidatePath("/admin/template");
    revalidatePath("/orcamentos");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o modelo de documento.");
  }
}
