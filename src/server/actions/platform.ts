import { z } from "zod";
import { bumpDataVersion } from "@/lib/refresh";
import { getSupabase } from "@/lib/supabase/client";

export type PlatformResult = { ok: true } | { ok: false; error: string };

function fail(error: unknown, fallback: string): PlatformResult {
  console.error(fallback, error);
  if (error instanceof Error && error.message) return { ok: false, error: error.message };
  return { ok: false, error: fallback };
}

/** Toda escrita da plataforma exige super admin (o RLS confirma de novo). */
async function requireSuperAdmin(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error("Sessão expirada. Entre novamente.");
  const { data: profile, error } = await getSupabase()
    .from("profiles")
    .select("is_super_admin")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!(profile as any)?.is_super_admin) throw new Error("Acesso restrito ao super administrador.");
  return userId;
}

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.");

const subscriptionSchema = z.object({
  orgId: z.string().uuid(),
  planId: z.string().uuid().nullable().optional(),
  status: z.enum(["trial", "active", "past_due", "blocked", "canceled"]),
  currentPeriodEnd: dateOnly.or(z.literal("")).nullable().optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function saveSubscriptionAction(
  input: z.input<typeof subscriptionSchema>,
): Promise<PlatformResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    await requireSuperAdmin();
    const supabase = getSupabase();
    const payload = {
      plan_id: data.planId || null,
      status: data.status,
      current_period_end: data.currentPeriodEnd || null,
      canceled_at: data.status === "canceled" ? new Date().toISOString() : null,
      notes: data.notes || null,
      updated_at: new Date().toISOString(),
    };
    const { data: updated, error } = await supabase
      .from("subscriptions")
      .update(payload)
      .eq("org_id", data.orgId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!updated || updated.length === 0) {
      const { error: insertError } = await supabase.from("subscriptions").insert({
        ...payload,
        org_id: data.orgId,
        started_at: new Date().toISOString().slice(0, 10),
      });
      if (insertError) throw new Error(insertError.message);
    }
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar a assinatura.");
  }
}

const paymentSchema = z.object({
  orgId: z.string().uuid(),
  amountCents: z.number().int().min(0, "Informe o valor."),
  status: z.enum(["pending", "paid", "failed", "refunded"]).default("paid"),
  method: z.string().trim().max(40).optional(),
  paidAt: dateOnly,
  periodStart: dateOnly.or(z.literal("")).nullable().optional(),
  periodEnd: dateOnly.or(z.literal("")).nullable().optional(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export async function recordPaymentAction(
  input: z.input<typeof paymentSchema>,
): Promise<PlatformResult> {
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const userId = await requireSuperAdmin();
    const supabase = getSupabase();
    const { data: sub, error: subError } = await supabase
      .from("subscriptions")
      .select("id")
      .eq("org_id", data.orgId)
      .maybeSingle();
    if (subError) throw new Error(subError.message);

    const { error } = await supabase.from("billing_payments").insert({
      org_id: data.orgId,
      subscription_id: (sub as any)?.id ?? null,
      amount_cents: data.amountCents,
      status: data.status,
      method: data.method || null,
      paid_at: data.paidAt,
      period_start: data.periodStart || null,
      period_end: data.periodEnd || null,
      reference: data.reference || null,
      notes: data.notes || null,
      created_by: userId,
    });
    if (error) throw new Error(error.message);

    // Pagamento confirmado com período definido renova a assinatura.
    if (data.status === "paid" && data.periodEnd) {
      const { error: renewError } = await supabase
        .from("subscriptions")
        .update({
          status: "active",
          current_period_end: data.periodEnd,
          canceled_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("org_id", data.orgId);
      if (renewError) throw new Error(renewError.message);
    }

    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível registrar o pagamento.");
  }
}

export async function deletePaymentAction(id: string): Promise<PlatformResult> {
  try {
    await requireSuperAdmin();
    const { error } = await getSupabase().from("billing_payments").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o pagamento.");
  }
}

const planSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2, "Informe o nome do plano."),
  priceCents: z.number().int().min(0),
  trialDays: z.number().int().min(0).max(365),
  active: z.boolean(),
});

export async function savePlanAction(input: z.input<typeof planSchema>): Promise<PlatformResult> {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    await requireSuperAdmin();
    const { error } = await getSupabase()
      .from("plans")
      .update({
        name: data.name,
        price_cents: data.priceCents,
        trial_days: data.trialDays,
        active: data.active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o plano.");
  }
}
