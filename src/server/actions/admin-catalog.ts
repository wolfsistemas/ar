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

async function countRows(table: string, column: string, value: string): Promise<number> {
  const { count, error } = await getSupabase()
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(column, value);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

const productSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Informe o nome do produto."),
  categoryId: z.string().uuid().nullable().or(z.literal("")).optional(),
  unit: z.enum(["un", "m", "kg", "g", "l"]),
  costCents: z.number().int().min(0),
  priceCents: z.number().int().min(0),
  suggestedPriceCents: z.number().int().min(0),
  description: z.string().trim().max(2000).nullable().optional(),
  active: z.boolean(),
});

export async function saveProductAction(input: z.input<typeof productSchema>): Promise<AdminResult> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const supabase = getSupabase();
    const values = {
      category_id: data.categoryId || null,
      name: data.name,
      unit: data.unit,
      cost_cents: data.costCents,
      price_cents: data.priceCents,
      suggested_price_cents: data.suggestedPriceCents,
      description: data.description || null,
      active: data.active,
    };
    const { error } = data.id
      ? await supabase.from("products").update({ ...values, updated_at: new Date().toISOString() }).eq("id", data.id)
      : await supabase.from("products").insert({ ...values, org_id: await getOrganizationId() });
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o produto.");
  }
}

export async function deleteProductAction(id: string): Promise<AdminResult> {
  try {
    if ((await countRows("quote_items", "product_id", id)) > 0) {
      return {
        ok: false,
        error: "Este produto já foi usado em orçamentos. Desative-o em vez de excluir.",
      };
    }
    const { error } = await getSupabase().from("products").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o produto.");
  }
}

const categorySchema = z.object({
  id: z.string().uuid().nullable().optional(),
  kind: z.enum(["PRODUCT", "SERVICE"]),
  name: z.string().trim().min(2, "Informe o nome da categoria."),
  sortOrder: z.number().int().min(0).default(0),
});

export async function saveCategoryAction(input: z.input<typeof categorySchema>): Promise<AdminResult> {
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const supabase = getSupabase();
    const table = data.kind === "PRODUCT" ? "product_categories" : "service_categories";
    const { error } = data.id
      ? await supabase.from(table).update({ name: data.name, sort_order: data.sortOrder }).eq("id", data.id)
      : await supabase
          .from(table)
          .insert({ org_id: await getOrganizationId(), name: data.name, sort_order: data.sortOrder });
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar a categoria.");
  }
}

export async function deleteCategoryAction(
  id: string,
  kind: "PRODUCT" | "SERVICE",
): Promise<AdminResult> {
  try {
    const table = kind === "PRODUCT" ? "product_categories" : "service_categories";
    const { error } = await getSupabase().from(table).delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir a categoria.");
  }
}

const serviceSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Informe o nome do serviço."),
  categoryId: z.string().uuid().nullable().or(z.literal("")).optional(),
  unit: z.enum(["un", "m", "kg", "g", "l"]),
  priceCents: z.number().int().min(0),
  estimatedMinutes: z.number().int().min(0).nullable().optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  active: z.boolean(),
});

export async function saveServiceAction(input: z.input<typeof serviceSchema>): Promise<AdminResult> {
  const parsed = serviceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const supabase = getSupabase();
    const values = {
      category_id: data.categoryId || null,
      name: data.name,
      unit: data.unit,
      price_cents: data.priceCents,
      estimated_minutes: data.estimatedMinutes ?? null,
      description: data.description || null,
      active: data.active,
    };
    const { error } = data.id
      ? await supabase.from("services").update({ ...values, updated_at: new Date().toISOString() }).eq("id", data.id)
      : await supabase.from("services").insert({ ...values, org_id: await getOrganizationId() });
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o serviço.");
  }
}

export async function deleteServiceAction(id: string): Promise<AdminResult> {
  try {
    if ((await countRows("quote_items", "service_id", id)) > 0) {
      return {
        ok: false,
        error: "Este serviço já foi usado em orçamentos. Desative-o em vez de excluir.",
      };
    }
    if ((await countRows("quote_templates", "base_service_id", id)) > 0) {
      return { ok: false, error: "Este serviço é mão de obra base de um modelo. Troque o modelo antes." };
    }
    const { error } = await getSupabase().from("services").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o serviço.");
  }
}
