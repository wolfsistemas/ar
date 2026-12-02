"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { execute, getOrganizationId, queryOne, transaction } from "@/lib/db";

export type AdminResult = { ok: true; id?: string } | { ok: false; error: string };

function fail(error: unknown, fallback: string): AdminResult {
  console.error(fallback, error);
  if (error instanceof Error && error.message) return { ok: false, error: error.message };
  return { ok: false, error: fallback };
}

function refreshWizard() {
  revalidatePath("/admin");
  revalidatePath("/admin/perguntas");
  revalidatePath("/admin/regras");
  revalidatePath("/admin/templates");
  revalidatePath("/orcamentos/novo");
}

const templateSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  serviceKind: z.enum(["INSTALLATION", "MAINTENANCE", "CLEANING"]),
  equipmentType: z.enum(["SPLIT", "CASSETE", "PISO_TETO", "DUTADO", "OUTRO"]),
  capacityBtu: z.number().int().min(0).max(200000).nullable().optional(),
  name: z.string().trim().min(2, "Informe o nome do modelo."),
  subtitle: z.string().trim().max(200).optional(),
  descriptionTemplate: z.string().trim().max(2000).optional(),
  baseServiceId: z.string().uuid().nullable().or(z.literal("")).optional(),
  pipeKitId: z.string().uuid().nullable().or(z.literal("")).optional(),
  sortOrder: z.number().int().min(0).default(0),
  active: z.boolean(),
});

export async function saveTemplateAction(input: z.input<typeof templateSchema>): Promise<AdminResult> {
  const parsed = templateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const orgId = await getOrganizationId();
    if (data.id) {
      await execute(
        `UPDATE quote_templates SET service_kind = $1, equipment_type = $2, capacity_btu = $3, name = $4,
           subtitle = $5, description_template = $6, base_service_id = $7, pipe_kit_id = $8,
           sort_order = $9, active = $10
         WHERE id = $11 AND org_id = $12`,
        [
          data.serviceKind,
          data.equipmentType,
          data.capacityBtu ?? null,
          data.name,
          data.subtitle || null,
          data.descriptionTemplate || null,
          data.baseServiceId || null,
          data.pipeKitId || null,
          data.sortOrder,
          data.active,
          data.id,
          orgId,
        ],
      );
      refreshWizard();
      return { ok: true, id: data.id };
    }
    const res = await execute<{ id: string }>(
      `INSERT INTO quote_templates (org_id, service_kind, equipment_type, capacity_btu, name, subtitle,
        description_template, base_service_id, pipe_kit_id, sort_order, active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        orgId,
        data.serviceKind,
        data.equipmentType,
        data.capacityBtu ?? null,
        data.name,
        data.subtitle || null,
        data.descriptionTemplate || null,
        data.baseServiceId || null,
        data.pipeKitId || null,
        data.sortOrder,
        data.active,
      ],
    );
    refreshWizard();
    return { ok: true, id: res[0]?.id };
  } catch (error) {
    return fail(error, "Não foi possível salvar o modelo.");
  }
}

export async function deleteTemplateAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    const usage = await queryOne<{ count: number }>(
      "SELECT count(*)::int AS count FROM quotes WHERE template_id = $1",
      [id],
    );
    if (Number(usage?.count ?? 0) > 0) {
      return { ok: false, error: "Este modelo já foi usado em orçamentos. Desative-o em vez de excluir." };
    }
    await execute("DELETE FROM quote_templates WHERE id = $1 AND org_id = $2", [id, orgId]);
    refreshWizard();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o modelo.");
  }
}

const actionSchema = z
  .object({
    type: z.enum(["NONE", "ADD_PRODUCT", "ADD_SERVICE", "ADD_KIT"]),
    productId: z.string().uuid().nullable().optional(),
    serviceId: z.string().uuid().nullable().optional(),
    kitId: z.string().uuid().nullable().optional(),
    quantityMode: z.enum(["ANSWER", "FIXED", "FROM_ANSWER"]).default("FIXED"),
    fixedQuantity: z.number().min(0).max(10000).default(1),
    quantityQuestionId: z.string().uuid().nullable().optional(),
  });

type NormalizedAction = {
  type: string;
  productId: string | null;
  serviceId: string | null;
  kitId: string | null;
  quantityMode: string;
  fixedQuantity: number;
  quantityQuestionId: string | null;
};

function normalizeAction(action: z.input<typeof actionSchema> | undefined): NormalizedAction {
  const parsed = actionSchema.parse(action ?? { type: "NONE" });
  if (parsed.type === "ADD_PRODUCT") {
    return {
      type: parsed.type,
      productId: parsed.productId ?? null,
      serviceId: null,
      kitId: null,
      quantityMode: parsed.quantityMode,
      fixedQuantity: parsed.fixedQuantity,
      quantityQuestionId: parsed.quantityQuestionId ?? null,
    };
  }
  if (parsed.type === "ADD_SERVICE") {
    return {
      type: parsed.type,
      productId: null,
      serviceId: parsed.serviceId ?? null,
      kitId: null,
      quantityMode: parsed.quantityMode,
      fixedQuantity: parsed.fixedQuantity,
      quantityQuestionId: null,
    };
  }
  if (parsed.type === "ADD_KIT") {
    return {
      type: parsed.type,
      productId: null,
      serviceId: null,
      kitId: parsed.kitId ?? null,
      quantityMode: parsed.quantityMode,
      fixedQuantity: parsed.fixedQuantity,
      quantityQuestionId: null,
    };
  }
  return {
    type: "NONE",
    productId: null,
    serviceId: null,
    kitId: null,
    quantityMode: "FIXED",
    fixedQuantity: 1,
    quantityQuestionId: null,
  };
}

const optionSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  value: z.string().trim().min(1, "Toda opção precisa de um valor."),
  label: z.string().trim().min(1, "Toda opção precisa de um rótulo."),
  description: z.string().trim().max(500).optional(),
  sortOrder: z.number().int().min(0).default(0),
  active: z.boolean().default(true),
  action: actionSchema.optional(),
});

const questionSchema = z
  .object({
    id: z.string().uuid().nullable().optional(),
    templateId: z.string().uuid(),
    key: z
      .string()
      .trim()
      .min(2, "Informe a chave da pergunta.")
      .regex(/^[a-z0-9_]+$/, "Use só letras minúsculas, números e _."),
    text: z.string().trim().min(3, "Informe o texto da pergunta."),
    helpText: z.string().trim().max(500).optional(),
    type: z.enum([
      "BOOLEAN",
      "SINGLE",
      "MULTIPLE",
      "NUMBER",
      "QUANTITY",
      "TEXT",
      "PRODUCT",
      "SERVICE",
    ]),
    unit: z.string().trim().max(10).optional(),
    unitOptions: z.string().trim().max(60).optional(),
    quickValues: z.string().trim().max(200).optional(),
    required: z.boolean(),
    sortOrder: z.number().int().min(0).default(0),
    active: z.boolean(),
    action: actionSchema.optional(),
    options: z.array(optionSchema).max(40).default([]),
  })
  .superRefine((value, ctx) => {
    if ((value.type === "SINGLE" || value.type === "MULTIPLE") && value.options.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Perguntas de escolha precisam de ao menos uma opção.",
      });
    }
    if (value.action?.type === "ADD_PRODUCT" && !value.action.productId) {
      ctx.addIssue({ code: "custom", path: ["action"], message: "Selecione o produto da ação." });
    }
    if (value.action?.type === "ADD_SERVICE" && !value.action.serviceId) {
      ctx.addIssue({ code: "custom", path: ["action"], message: "Selecione o serviço da ação." });
    }
    if (value.action?.type === "ADD_KIT" && !value.action.kitId) {
      ctx.addIssue({ code: "custom", path: ["action"], message: "Selecione o kit da ação." });
    }
  });

function toArray(input: string | undefined): string | null {
  const values = (input ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return values.length ? `{${values.join(",")}}` : null;
}

export async function saveQuestionAction(input: z.input<typeof questionSchema>): Promise<AdminResult> {
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  const action = normalizeAction(data.action);

  try {
    const orgId = await getOrganizationId();
    const template = await queryOne<{ id: string }>(
      "SELECT id FROM quote_templates WHERE id = $1 AND org_id = $2",
      [data.templateId, orgId],
    );
    if (!template) return { ok: false, error: "Modelo não encontrado." };

    const duplicate = await queryOne<{ id: string }>(
      "SELECT id FROM quote_questions WHERE template_id = $1 AND key = $2 AND id <> $3",
      [data.templateId, data.key, data.id ?? "00000000-0000-0000-0000-000000000000"],
    );
    if (duplicate) return { ok: false, error: "Já existe uma pergunta com essa chave neste modelo." };

    const questionId = await transaction(async (tx) => {
      const params = [
        orgId,
        data.templateId,
        data.key,
        data.text,
        data.helpText || null,
        data.type,
        data.unit || null,
        toArray(data.unitOptions),
        toArray(data.quickValues),
        data.required,
        data.sortOrder,
        data.active,
        action.type,
        action.productId,
        action.serviceId,
        action.kitId,
        action.quantityMode,
        action.fixedQuantity,
        action.quantityQuestionId,
      ];

      let id = data.id ?? null;
      if (id) {
        await tx.query(
          `UPDATE quote_questions SET org_id = $1, template_id = $2, key = $3, text = $4, help_text = $5,
             type = $6, unit = $7, unit_options = $8, quick_values = $9, required = $10, sort_order = $11,
             active = $12, action_type = $13, action_product_id = $14, action_service_id = $15,
             action_kit_id = $16, quantity_mode = $17, quantity_fixed = $18, quantity_question_id = $19
           WHERE id = $20`,
          [...params, id],
        );
      } else {
        const res = (await tx.query(
          `INSERT INTO quote_questions (org_id, template_id, key, text, help_text, type, unit, unit_options,
             quick_values, required, sort_order, active, action_type, action_product_id, action_service_id,
             action_kit_id, quantity_mode, quantity_fixed, quantity_question_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           RETURNING id`,
          params,
        )) as unknown as { rows: { id: string }[] };
        id = res.rows[0].id;
      }

      await tx.query("DELETE FROM quote_question_options WHERE question_id = $1", [id]);

      let order = 0;
      for (const option of data.options) {
        const optionAction = normalizeAction(option.action);
        await tx.query(
          `INSERT INTO quote_question_options (org_id, question_id, value, label, description, sort_order,
             active, action_type, action_product_id, action_service_id, action_kit_id, quantity_mode,
             quantity_fixed, quantity_question_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            orgId,
            id,
            option.value,
            option.label,
            option.description || null,
            option.sortOrder || order,
            option.active,
            optionAction.type,
            optionAction.productId,
            optionAction.serviceId,
            optionAction.kitId,
            optionAction.quantityMode,
            optionAction.fixedQuantity,
            optionAction.quantityQuestionId,
          ],
        );
        order += 1;
      }

      return id;
    });

    refreshWizard();
    return { ok: true, id: questionId ?? undefined };
  } catch (error) {
    return fail(error, "Não foi possível salvar a pergunta.");
  }
}

export async function deleteQuestionAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    const referenced = await queryOne<{ count: number }>(
      `SELECT count(*)::int AS count FROM quote_questions q
        WHERE q.org_id = $2 AND q.id <> $1
          AND (EXISTS (SELECT 1 FROM quote_rules r WHERE r.condition_question_id = q.id AND r.question_id <> $1)
               OR EXISTS (SELECT 1 FROM quote_rules r WHERE r.question_id = q.id AND r.condition_question_id <> $1)
               OR EXISTS (SELECT 1 FROM quote_question_options o WHERE o.quantity_question_id = q.id))`,
      [id, orgId],
    );
    if (Number(referenced?.count ?? 0) > 0) {
      return {
        ok: false,
        error: "Esta pergunta é usada em regras/opções de outras perguntas. Ajuste-as antes de excluir.",
      };
    }
    await execute("DELETE FROM quote_questions WHERE id = $1 AND org_id = $2", [id, orgId]);
    refreshWizard();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir a pergunta.");
  }
}

const ruleSchema = z
  .object({
    id: z.string().uuid().nullable().optional(),
    templateId: z.string().uuid(),
    questionId: z.string().uuid(),
    conditionQuestionId: z.string().uuid(),
    operator: z.enum([
      "EQUALS",
      "NOT_EQUALS",
      "IS_TRUE",
      "IS_FALSE",
      "ANSWERED",
      "NOT_ANSWERED",
      "INCLUDES",
      "GT",
      "LT",
    ]),
    value: z.string().trim().max(120).optional(),
    action: z.enum(["SHOW", "HIDE"]),
  })
  .superRefine((value, ctx) => {
    if (value.questionId === value.conditionQuestionId) {
      ctx.addIssue({ code: "custom", path: ["conditionQuestionId"], message: "A condição deve ser outra pergunta." });
    }
    if ((value.operator === "EQUALS" || value.operator === "NOT_EQUALS" || value.operator === "INCLUDES") && !value.value) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Informe o valor da condição." });
    }
  });

export async function saveRuleAction(input: z.input<typeof ruleSchema>): Promise<AdminResult> {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const orgId = await getOrganizationId();
    if (data.id) {
      await execute(
        `UPDATE quote_rules SET question_id = $1, condition_question_id = $2, operator = $3, value = $4, action = $5
         WHERE id = $6 AND org_id = $7`,
        [data.questionId, data.conditionQuestionId, data.operator, data.value || null, data.action, data.id, orgId],
      );
    } else {
      await execute(
        `INSERT INTO quote_rules (org_id, template_id, question_id, condition_question_id, operator, value, action, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,true)`,
        [
          orgId,
          data.templateId,
          data.questionId,
          data.conditionQuestionId,
          data.operator,
          data.value || null,
          data.action,
        ],
      );
    }
    refreshWizard();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar a regra.");
  }
}

export async function deleteRuleAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    await execute("DELETE FROM quote_rules WHERE id = $1 AND org_id = $2", [id, orgId]);
    refreshWizard();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir a regra.");
  }
}

const kitSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2, "Informe o nome do kit."),
  description: z.string().trim().max(600).optional(),
  active: z.boolean().default(true),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantityPerUnit: z.number().min(0).max(1000),
      }),
    )
    .min(1, "Adicione ao menos um produto ao kit."),
});

export async function saveKitAction(input: z.input<typeof kitSchema>): Promise<AdminResult> {
  const parsed = kitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const orgId = await getOrganizationId();
    const kitId = await transaction(async (tx) => {
      let id = data.id ?? null;
      if (id) {
        await tx.query(
          "UPDATE pipe_kits SET name = $1, description = $2, active = $3 WHERE id = $4 AND org_id = $5",
          [data.name, data.description || null, data.active, id, orgId],
        );
      } else {
        const res = (await tx.query(
          "INSERT INTO pipe_kits (org_id, name, description, active) VALUES ($1,$2,$3,$4) RETURNING id",
          [orgId, data.name, data.description || null, data.active],
        )) as unknown as { rows: { id: string }[] };
        id = res.rows[0].id;
      }

      const seen = new Set<string>();
      await tx.query("DELETE FROM pipe_kit_items WHERE kit_id = $1", [id]);
      let order = 0;
      for (const item of data.items) {
        if (seen.has(item.productId)) continue;
        seen.add(item.productId);
        await tx.query(
          `INSERT INTO pipe_kit_items (kit_id, product_id, quantity_per_unit, sort_order)
           VALUES ($1,$2,$3,$4)`,
          [id, item.productId, String(item.quantityPerUnit), order++],
        );
      }
      return id;
    });
    refreshWizard();
    return { ok: true, id: kitId ?? undefined };
  } catch (error) {
    return fail(error, "Não foi possível salvar o kit.");
  }
}

export async function deleteKitAction(id: string): Promise<AdminResult> {
  try {
    const orgId = await getOrganizationId();
    const used = await queryOne<{ count: number }>(
      "SELECT count(*)::int AS count FROM quote_templates WHERE pipe_kit_id = $1",
      [id],
    );
    if (Number(used?.count ?? 0) > 0) {
      return { ok: false, error: "Este kit está vinculado a modelos. Remova o vínculo antes de excluir." };
    }
    await execute("DELETE FROM pipe_kits WHERE id = $1 AND org_id = $2", [id, orgId]);
    refreshWizard();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o kit.");
  }
}
