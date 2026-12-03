import { z } from "zod";
import { getOrganizationId } from "@/lib/auth";
import { bumpDataVersion } from "@/lib/refresh";
import { getSupabase } from "@/lib/supabase/client";

export type AdminResult = { ok: true; id?: string } | { ok: false; error: string };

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
    const supabase = getSupabase();
    const values = {
      service_kind: data.serviceKind,
      equipment_type: data.equipmentType,
      capacity_btu: data.capacityBtu ?? null,
      name: data.name,
      subtitle: data.subtitle || null,
      description_template: data.descriptionTemplate || null,
      base_service_id: data.baseServiceId || null,
      pipe_kit_id: data.pipeKitId || null,
      sort_order: data.sortOrder,
      active: data.active,
    };
    if (data.id) {
      const { error } = await supabase.from("quote_templates").update(values).eq("id", data.id);
      if (error) throw new Error(error.message);
      bumpDataVersion();
      return { ok: true, id: data.id };
    }
    const { data: created, error } = await supabase
      .from("quote_templates")
      .insert({ ...values, org_id: await getOrganizationId() })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true, id: (created as { id: string } | null)?.id };
  } catch (error) {
    return fail(error, "Não foi possível salvar o modelo.");
  }
}

export async function deleteTemplateAction(id: string): Promise<AdminResult> {
  try {
    if ((await countRows("quotes", "template_id", id)) > 0) {
      return { ok: false, error: "Este modelo já foi usado em orçamentos. Desative-o em vez de excluir." };
    }
    const { error } = await getSupabase().from("quote_templates").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o modelo.");
  }
}

const actionSchema = z.object({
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
    type: z.enum(["BOOLEAN", "SINGLE", "MULTIPLE", "NUMBER", "QUANTITY", "TEXT", "PRODUCT", "SERVICE"]),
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

function toArray(input: string | undefined): string[] | null {
  const values = (input ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return values.length ? values : null;
}

function toNumberArray(input: string | undefined): number[] | null {
  const values = (input ?? "")
    .split(",")
    .map((item) => Number(item.trim()))
    .filter((value) => Number.isFinite(value));
  return values.length ? values : null;
}

export async function saveQuestionAction(input: z.input<typeof questionSchema>): Promise<AdminResult> {
  const parsed = questionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  const action = normalizeAction(data.action);

  try {
    const supabase = getSupabase();
    const orgId = await getOrganizationId();

    const { data: template } = await supabase
      .from("quote_templates")
      .select("id")
      .eq("id", data.templateId)
      .maybeSingle();
    if (!template) return { ok: false, error: "Modelo não encontrado." };

    let duplicateQuery = supabase
      .from("quote_questions")
      .select("id", { count: "exact", head: true })
      .eq("template_id", data.templateId)
      .eq("key", data.key);
    if (data.id) duplicateQuery = duplicateQuery.neq("id", data.id);
    const { count: duplicateCount } = await duplicateQuery;
    if ((duplicateCount ?? 0) > 0) {
      return { ok: false, error: "Já existe uma pergunta com essa chave neste modelo." };
    }

    const values = {
      org_id: orgId,
      template_id: data.templateId,
      key: data.key,
      text: data.text,
      help_text: data.helpText || null,
      type: data.type,
      unit: data.unit || null,
      unit_options: toArray(data.unitOptions),
      quick_values: toNumberArray(data.quickValues),
      required: data.required,
      sort_order: data.sortOrder,
      active: data.active,
      action_type: action.type,
      action_product_id: action.productId,
      action_service_id: action.serviceId,
      action_kit_id: action.kitId,
      quantity_mode: action.quantityMode,
      quantity_fixed: action.fixedQuantity,
      quantity_question_id: action.quantityQuestionId,
    };

    let questionId = data.id ?? null;
    if (questionId) {
      const { error } = await supabase.from("quote_questions").update(values).eq("id", questionId);
      if (error) throw new Error(error.message);
    } else {
      const { data: created, error } = await supabase.from("quote_questions").insert(values).select("id").single();
      if (error) throw new Error(error.message);
      questionId = (created as { id: string } | null)?.id ?? null;
    }
    if (!questionId) throw new Error("Não foi possível gravar a pergunta.");

    const { error: deleteError } = await supabase
      .from("quote_question_options")
      .delete()
      .eq("question_id", questionId);
    if (deleteError) throw new Error(deleteError.message);

    if (data.options.length) {
      const rows = data.options.map((option, index) => {
        const optionAction = normalizeAction(option.action);
        return {
          org_id: orgId,
          question_id: questionId as string,
          value: option.value,
          label: option.label,
          description: option.description || null,
          sort_order: option.sortOrder || index,
          active: option.active,
          action_type: optionAction.type,
          action_product_id: optionAction.productId,
          action_service_id: optionAction.serviceId,
          action_kit_id: optionAction.kitId,
          quantity_mode: optionAction.quantityMode,
          quantity_fixed: optionAction.fixedQuantity,
          quantity_question_id: optionAction.quantityQuestionId,
        };
      });
      const { error } = await supabase.from("quote_question_options").insert(rows);
      if (error) throw new Error(error.message);
    }

    bumpDataVersion();
    return { ok: true, id: questionId };
  } catch (error) {
    return fail(error, "Não foi possível salvar a pergunta.");
  }
}

export async function deleteQuestionAction(id: string): Promise<AdminResult> {
  try {
    if ((await countRows("quote_rules", "condition_question_id", id)) > 0) {
      return {
        ok: false,
        error: "Esta pergunta é usada em regras de outras perguntas. Ajuste-as antes de excluir.",
      };
    }
    if ((await countRows("quote_question_options", "quantity_question_id", id)) > 0) {
      return {
        ok: false,
        error: "Esta pergunta é usada como quantidade de alguma opção. Ajuste antes de excluir.",
      };
    }
    const { error } = await getSupabase().from("quote_questions").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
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
    if (
      (value.operator === "EQUALS" || value.operator === "NOT_EQUALS" || value.operator === "INCLUDES") &&
      !value.value
    ) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Informe o valor da condição." });
    }
  });

export async function saveRuleAction(input: z.input<typeof ruleSchema>): Promise<AdminResult> {
  const parsed = ruleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const data = parsed.data;
  try {
    const supabase = getSupabase();
    const values = {
      question_id: data.questionId,
      condition_question_id: data.conditionQuestionId,
      operator: data.operator,
      value: data.value || null,
      action: data.action,
    };
    const { error } = data.id
      ? await supabase.from("quote_rules").update(values).eq("id", data.id)
      : await supabase.from("quote_rules").insert({
          ...values,
          org_id: await getOrganizationId(),
          template_id: data.templateId,
          active: true,
        });
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível salvar a regra.");
  }
}

export async function deleteRuleAction(id: string): Promise<AdminResult> {
  try {
    const { error } = await getSupabase().from("quote_rules").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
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
    const supabase = getSupabase();
    let kitId = data.id ?? null;
    if (kitId) {
      const { error } = await supabase
        .from("pipe_kits")
        .update({ name: data.name, description: data.description || null, active: data.active })
        .eq("id", kitId);
      if (error) throw new Error(error.message);
    } else {
      const { data: created, error } = await supabase
        .from("pipe_kits")
        .insert({
          org_id: await getOrganizationId(),
          name: data.name,
          description: data.description || null,
          active: data.active,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      kitId = (created as { id: string } | null)?.id ?? null;
    }
    if (!kitId) throw new Error("Não foi possível gravar o kit.");

    const { error: deleteError } = await supabase.from("pipe_kit_items").delete().eq("kit_id", kitId);
    if (deleteError) throw new Error(deleteError.message);

    const seen = new Set<string>();
    const rows = data.items
      .filter((item) => {
        if (seen.has(item.productId)) return false;
        seen.add(item.productId);
        return true;
      })
      .map((item, index) => ({
        kit_id: kitId as string,
        product_id: item.productId,
        quantity_per_unit: item.quantityPerUnit,
        sort_order: index,
      }));
    const { error: insertError } = await supabase.from("pipe_kit_items").insert(rows);
    if (insertError) throw new Error(insertError.message);

    bumpDataVersion();
    return { ok: true, id: kitId };
  } catch (error) {
    return fail(error, "Não foi possível salvar o kit.");
  }
}

export async function deleteKitAction(id: string): Promise<AdminResult> {
  try {
    if ((await countRows("quote_templates", "pipe_kit_id", id)) > 0) {
      return { ok: false, error: "Este kit está vinculado a modelos. Remova o vínculo antes de excluir." };
    }
    const { error } = await getSupabase().from("pipe_kits").delete().eq("id", id);
    if (error) throw new Error(error.message);
    bumpDataVersion();
    return { ok: true };
  } catch (error) {
    return fail(error, "Não foi possível excluir o kit.");
  }
}
