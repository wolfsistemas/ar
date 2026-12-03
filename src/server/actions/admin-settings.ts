import { z } from "zod";
import { getOrganizationId } from "@/lib/auth";
import { bumpDataVersion } from "@/lib/refresh";
import { getSupabase } from "@/lib/supabase/client";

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
    const { error } = await getSupabase()
      .from("organizations")
      .update({
        name: data.name,
        legal_name: data.legalName || null,
        document: data.document || null,
        phone: data.phone || null,
        whatsapp: data.whatsapp || null,
        email: data.email || null,
        address: data.address || null,
        website: data.website || null,
        instagram: data.instagram || null,
        logo_url: data.logoUrl || null,
        primary_color: data.primaryColor,
        secondary_color: data.secondaryColor,
        footer_note: data.footerNote || null,
        quote_validity_days: data.quoteValidityDays,
        execution_days: data.executionDays || null,
        warranty_text: data.warrantyText || null,
        terms_text: data.termsText || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", orgId);
    if (error) throw new Error(error.message);
    bumpDataVersion();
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
    const supabase = getSupabase();
    const values = {
      name: data.name,
      note: data.note || null,
      max_installments: data.maxInstallments ?? null,
      active: data.active,
      sort_order: data.sortOrder,
    };
    const { error } = data.id
      ? await supabase.from("payment_methods").update(values).eq("id", data.id)
      : await supabase.from("payment_methods").insert({ ...values, org_id: await getOrganizationId() });
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar a forma de pagamento.");
  }
}

export async function deletePaymentMethodAction(id: string): Promise<AdminResult> {
  try {
    const supabase = getSupabase();
    const { error: clearError } = await supabase
      .from("quotes")
      .update({ payment_method_id: null })
      .eq("payment_method_id", id);
    if (clearError) throw new Error(clearError.message);
    const { error } = await supabase.from("payment_methods").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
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
    const supabase = getSupabase();
    const values = {
      name: data.name,
      intro_text: data.introText || null,
      terms_text: data.termsText || null,
      footer_text: data.footerText || null,
      show_logo: data.showLogo,
    };
    if (data.id) {
      const { error } = await supabase.from("document_templates").update(values).eq("id", data.id);
      if (error) throw new Error(error.message);
    } else {
      const orgId = await getOrganizationId();
      const { count } = await supabase
        .from("document_templates")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId);
      const { error } = await supabase
        .from("document_templates")
        .insert({ ...values, org_id: orgId, is_default: (count ?? 0) === 0 });
      if (error) throw new Error(error.message);
    }
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o modelo de documento.");
  }
}
