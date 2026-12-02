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
    const orgId = await getOrganizationId();
    const values = [
      orgId,
      data.categoryId || null,
      data.name,
      data.unit,
      data.costCents,
      data.priceCents,
      data.suggestedPriceCents,
      data.description || null,
      data.active,
    ] as const;

    if (data.id) {
      await execute(
        `UPDATE products SET category_id = $1, name = $2, unit = $3, cost_cents = $4, price_cents = $5,
           suggested_price_cents = $6, description = $7, active = $8, updated_at = now()
         WHERE id = $9 AND org_id = $10`,
        [...values.slice(1), data.id, orgId],
      );
    } else {
      await execute(
        `INSERT INTO products (org_id, category_id, name, unit, cost_cents, price_cents, suggested_price_cents, description, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [...values],
      );
    }
    revalidatePath("/admin/produtos");
    revalidatePath("/admin");
    revalidatePath("/orcamentos/novo");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o produto.");
  }
}

export async function deleteProductAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    const usage = await queryOne<{ count: number }>(
      "SELECT count(*)::int AS count FROM quote_items WHERE product_id = $1",
      [id],
    );
    if (Number(usage?.count ?? 0) > 0) {
      return {
        ok: false,
        error: "Este produto já foi usado em orçamentos. Desative-o em vez de excluir.",
      };
    }
    const orgCheck = await queryOne<{ id: string }>(
      "SELECT id FROM products WHERE id = $1 AND org_id = $2",
      [id, orgId],
    );
    if (!orgCheck) return { ok: false, error: "Produto não encontrado." };
    await execute("DELETE FROM products WHERE id = $1 AND org_id = $2", [id, orgId]);
    revalidatePath("/admin/produtos");
    revalidatePath("/admin");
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
    const orgId = await getOrganizationId();
    const table = data.kind === "PRODUCT" ? "product_categories" : "service_categories";
    if (data.id) {
      await execute(`UPDATE ${table} SET name = $1, sort_order = $2 WHERE id = $3 AND org_id = $4`, [
        data.name,
        data.sortOrder,
        data.id,
        orgId,
      ]);
    } else {
      await execute(`INSERT INTO ${table} (org_id, name, sort_order) VALUES ($1,$2,$3)`, [
        orgId,
        data.name,
        data.sortOrder,
      ]);
    }
    revalidatePath("/admin/categorias");
    revalidatePath("/admin/produtos");
    revalidatePath("/admin/servicos");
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
    const orgId = await getOrganizationId();
    const table = kind === "PRODUCT" ? "product_categories" : "service_categories";
    await execute(`DELETE FROM ${table} WHERE id = $1 AND org_id = $2`, [id, orgId]);
    revalidatePath("/admin/categorias");
    revalidatePath("/admin/produtos");
    revalidatePath("/admin/servicos");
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
    const orgId = await getOrganizationId();
    if (data.id) {
      await execute(
        `UPDATE services SET category_id = $1, name = $2, unit = $3, price_cents = $4,
           estimated_minutes = $5, description = $6, active = $7, updated_at = now()
         WHERE id = $8 AND org_id = $9`,
        [
          data.categoryId || null,
          data.name,
          data.unit,
          data.priceCents,
          data.estimatedMinutes ?? null,
          data.description || null,
          data.active,
          data.id,
          orgId,
        ],
      );
    } else {
      await execute(
        `INSERT INTO services (org_id, category_id, name, unit, price_cents, estimated_minutes, description, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          orgId,
          data.categoryId || null,
          data.name,
          data.unit,
          data.priceCents,
          data.estimatedMinutes ?? null,
          data.description || null,
          data.active,
        ],
      );
    }
    revalidatePath("/admin/servicos");
    revalidatePath("/admin");
    revalidatePath("/orcamentos/novo");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar o serviço.");
  }
}

export async function deleteServiceAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    const usage = await queryOne<{ count: number }>(
      "SELECT count(*)::int AS count FROM quote_items WHERE service_id = $1",
      [id],
    );
    if (Number(usage?.count ?? 0) > 0) {
      return {
        ok: false,
        error: "Este serviço já foi usado em orçamentos. Desative-o em vez de excluir.",
      };
    }
    const templates = await queryOne<{ count: number }>(
      "SELECT count(*)::int AS count FROM quote_templates WHERE base_service_id = $1",
      [id],
    );
    if (Number(templates?.count ?? 0) > 0) {
      return { ok: false, error: "Este serviço é mão de obra base de um modelo. Troque o modelo antes." };
    }
    await execute("DELETE FROM services WHERE id = $1 AND org_id = $2", [id, orgId]);
    revalidatePath("/admin/servicos");
    revalidatePath("/admin");
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o serviço.");
  }
}
