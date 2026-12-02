"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, GitBranch, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import type { AdminQuestion } from "@/lib/admin";
import { deleteQuestionAction, deleteRuleAction, saveQuestionAction, saveRuleAction } from "@/server/actions/admin-questions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import type { RuleOperator } from "@/lib/types";

interface Ref {
  id: string;
  name: string;
}

interface Rule {
  id: string;
  question_id: string;
  condition_question_id: string;
  operator: string;
  value: string | null;
  action: string;
  active: boolean;
}

interface ActionForm {
  type: string;
  productId: string;
  serviceId: string;
  kitId: string;
  quantityMode: string;
  fixedQuantity: string;
  quantityQuestionId: string;
}

interface OptionForm {
  value: string;
  label: string;
  actionType: string;
  target: string;
  quantityMode: string;
  quantity: string;
}

interface QuestionForm {
  id: string | null;
  key: string;
  text: string;
  helpText: string;
  type: string;
  unit: string;
  required: boolean;
  sortOrder: string;
  active: boolean;
  action: ActionForm;
  options: OptionForm[];
}

const emptyAction: ActionForm = {
  type: "NONE",
  productId: "",
  serviceId: "",
  kitId: "",
  quantityMode: "FIXED",
  fixedQuantity: "1",
  quantityQuestionId: "",
};

const TYPE_LABEL: Record<string, string> = {
  BOOLEAN: "Sim / Não",
  SINGLE: "Escolha única",
  MULTIPLE: "Múltipla escolha",
  NUMBER: "Número",
  QUANTITY: "Quantidade + unidade",
  TEXT: "Texto",
  PRODUCT: "Produto do catálogo",
  SERVICE: "Serviço do catálogo",
};

const OPERATOR_LABEL: Record<string, string> = {
  EQUALS: "é igual a",
  NOT_EQUALS: "é diferente de",
  IS_TRUE: "é sim",
  IS_FALSE: "é não",
  ANSWERED: "foi respondida",
  NOT_ANSWERED: "não foi respondida",
  INCLUDES: "inclui",
  GT: "é maior que",
  LT: "é menor que",
};

const ACTION_LABEL: Record<string, string> = {
  NONE: "Nenhuma ação",
  ADD_PRODUCT: "Adicionar produto",
  ADD_SERVICE: "Adicionar serviço",
  ADD_KIT: "Adicionar kit de tubulação",
};

function slugify(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

export function QuestionManager({
  templateId,
  questions,
  rules,
  products,
  services,
  kits,
}: {
  templateId: string;
  questions: AdminQuestion[];
  rules: Rule[];
  products: Ref[];
  services: Ref[];
  kits: Ref[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"questions" | "rules">("questions");
  const [form, setForm] = useState<QuestionForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const questionById = useMemo(
    () => new Map(questions.map((question) => [question.id, question])),
    [questions],
  );

  const openNew = () => {
    setError(null);
    setForm({
      id: null,
      key: "",
      text: "",
      helpText: "",
      type: "SINGLE",
      unit: "",
      required: true,
      sortOrder: String(questions.length),
      active: true,
      action: { ...emptyAction },
      options: [],
    });
  };

  const openEdit = (question: AdminQuestion) => {
    setError(null);
    setForm({
      id: question.id,
      key: question.key,
      text: question.text,
      helpText: question.helpText ?? "",
      type: question.type,
      unit: question.unit ?? "",
      required: question.required,
      sortOrder: String(question.sortOrder),
      active: question.active,
      action: {
        type: question.action.type,
        productId: question.action.productId ?? "",
        serviceId: question.action.serviceId ?? "",
        kitId: question.action.kitId ?? "",
        quantityMode: question.action.quantityMode,
        fixedQuantity: String(question.action.fixedQuantity),
        quantityQuestionId: question.action.quantityQuestionId ?? "",
      },
      options: question.options.map((option) => ({
        value: option.value,
        label: option.label,
        actionType: option.action.type,
        target:
          option.action.type === "ADD_PRODUCT"
            ? option.action.productId ?? ""
            : option.action.type === "ADD_SERVICE"
              ? option.action.serviceId ?? ""
              : option.action.type === "ADD_KIT"
                ? option.action.kitId ?? ""
                : "",
        quantityMode: option.action.quantityMode,
        quantity: String(option.action.fixedQuantity),
      })),
    });
  };

  const patch = (patchValue: Partial<QuestionForm>) =>
    setForm((prev) => (prev ? { ...prev, ...patchValue } : prev));

  const patchAction = (patchValue: Partial<ActionForm>) =>
    setForm((prev) => (prev ? { ...prev, action: { ...prev.action, ...patchValue } } : prev));

  const patchOption = (index: number, patchValue: Partial<OptionForm>) =>
    setForm((prev) =>
      prev
        ? { ...prev, options: prev.options.map((option, i) => (i === index ? { ...option, ...patchValue } : option)) }
        : prev,
    );

  const save = () => {
    if (!form) return;
    setError(null);

    const actionPayload =
      form.action.type === "NONE"
        ? { type: "NONE" as const }
        : {
            type: form.action.type as "ADD_PRODUCT" | "ADD_SERVICE" | "ADD_KIT",
            productId: form.action.type === "ADD_PRODUCT" ? form.action.productId || null : null,
            serviceId: form.action.type === "ADD_SERVICE" ? form.action.serviceId || null : null,
            kitId: form.action.type === "ADD_KIT" ? form.action.kitId || null : null,
            quantityMode: form.action.quantityMode as "ANSWER" | "FIXED" | "FROM_ANSWER",
            fixedQuantity: Number(form.action.fixedQuantity.replace(",", ".")) || 0,
            quantityQuestionId: form.action.quantityQuestionId || null,
          };

    startTransition(async () => {
      const result = await saveQuestionAction({
        id: form.id,
        templateId,
        key: form.key || slugify(form.text),
        text: form.text,
        helpText: form.helpText,
        type: form.type as
          | "BOOLEAN"
          | "SINGLE"
          | "MULTIPLE"
          | "NUMBER"
          | "QUANTITY"
          | "TEXT"
          | "PRODUCT"
          | "SERVICE",
        unit: form.unit,
        required: form.required,
        sortOrder: form.sortOrder ? Number(form.sortOrder.replace(/\D/g, "")) : 0,
        active: form.active,
        action: actionPayload,
        options: form.options.map((option) => {
          const target =
            option.actionType === "ADD_PRODUCT"
              ? { productId: option.target || null, serviceId: null, kitId: null }
              : option.actionType === "ADD_SERVICE"
                ? { productId: null, serviceId: option.target || null, kitId: null }
                : option.actionType === "ADD_KIT"
                  ? { productId: null, serviceId: null, kitId: option.target || null }
                  : { productId: null, serviceId: null, kitId: null };
          return {
            value: option.value || slugify(option.label),
            label: option.label,
            active: true,
            action:
              option.actionType === "NONE"
                ? ({ type: "NONE" } as const)
                : {
                    type: option.actionType as "ADD_PRODUCT" | "ADD_SERVICE" | "ADD_KIT",
                    ...target,
                    quantityMode: option.quantityMode as "ANSWER" | "FIXED" | "FROM_ANSWER",
                    fixedQuantity: Number(option.quantity.replace(",", ".")) || 0,
                  },
          };
        }),
      });
      if (result.ok) {
        setForm(null);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const removeQuestion = (question: AdminQuestion) => {
    if (!window.confirm(`Excluir a pergunta "${question.text}"?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteQuestionAction(question.id);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  const quantityQuestions = questions.filter((question) => question.type === "QUANTITY" || question.type === "NUMBER");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab("questions")}
            className={
              tab === "questions"
                ? "rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-ink-900 shadow-sm"
                : "rounded-lg px-3 py-1.5 text-[12px] font-medium text-slate-500"
            }
          >
            Perguntas ({questions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("rules")}
            className={
              tab === "rules"
                ? "rounded-lg bg-white px-3 py-1.5 text-[12px] font-semibold text-ink-900 shadow-sm"
                : "rounded-lg px-3 py-1.5 text-[12px] font-medium text-slate-500"
            }
          >
            Regras ({rules.length})
          </button>
        </div>
        {tab === "questions" ? (
          <Button className="ml-auto" onClick={openNew}>
            <Plus size={16} /> Nova pergunta
          </Button>
        ) : null}
      </div>

      {error && !form ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {tab === "questions" ? (
        questions.length === 0 ? (
          <EmptyQuestions onCreate={openNew} />
        ) : (
          <ol className="space-y-2">
            {questions.map((question, index) => (
              <li key={question.id} className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink-900">{question.text}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500">
                      <span>{TYPE_LABEL[question.type] ?? question.type}</span>
                      <span className="text-slate-300">•</span>
                      <span>chave {question.key}</span>
                      {question.required ? <Badge tone="brand">obrigatória</Badge> : null}
                      {!question.active ? <Badge tone="neutral">inativa</Badge> : null}
                    </p>
                    {question.options.length > 0 ? (
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {question.options.map((option) => (
                          <li
                            key={option.id}
                            className="rounded-lg bg-slate-50 px-2 py-1 text-[11px] text-slate-600 ring-1 ring-inset ring-slate-200"
                          >
                            {option.label}
                            {option.action.type !== "NONE" ? (
                              <span className="ml-1 font-semibold text-brand-700">
                                +{ACTION_LABEL[option.action.type].replace("Adicionar ", "")}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => openEdit(question)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                    aria-label={`Editar ${question.text}`}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeQuestion(question)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Excluir ${question.text}`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )
      ) : (
        <RulePanel
          templateId={templateId}
          questions={questions}
          rules={rules}
          questionById={questionById}
        />
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Editar pergunta" : "Nova pergunta"}
        description="As opções podem adicionar produtos, serviços ou kits automaticamente."
        wide
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={pending}>
              {pending ? "Salvando…" : "Salvar pergunta"}
            </Button>
          </div>
        }
      >
        {form ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Pergunta" className="sm:col-span-2">
                <Input
                  value={form.text}
                  onChange={(e) => {
                    const text = e.target.value;
                    setForm((prev) =>
                      prev
                        ? { ...prev, text, key: prev.id ? prev.key : slugify(text) }
                        : prev,
                    );
                  }}
                  placeholder="Ex.: Será necessário fornecer suporte?"
                />
              </Field>
              <Field label="Chave" hint="Identificador único no modelo.">
                <Input value={form.key} onChange={(e) => patch({ key: slugify(e.target.value) })} />
              </Field>
              <Field label="Tipo">
                <Select
                  value={form.type}
                  onChange={(e) => patch({ type: e.target.value })}
                >
                  {Object.entries(TYPE_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Ordem">
                <Input value={form.sortOrder} onChange={(e) => patch({ sortOrder: e.target.value })} inputMode="numeric" />
              </Field>
              <Field label="Unidade (para quantidade)" hint="Ex.: m, kg, un.">
                <Input value={form.unit} onChange={(e) => patch({ unit: e.target.value })} />
              </Field>
              <Field label="Texto de ajuda" className="sm:col-span-2">
                <Input value={form.helpText} onChange={(e) => patch({ helpText: e.target.value })} />
              </Field>
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 px-3 py-2.5">
              <Toggle checked={form.required} onChange={(value) => patch({ required: value })} label="Obrigatória" />
              <Toggle checked={form.active} onChange={(value) => patch({ active: value })} label="Ativa" />
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <p className="mb-2 text-[13px] font-semibold text-ink-800">Ação quando a pergunta é respondida</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Ação">
                  <Select value={form.action.type} onChange={(e) => patchAction({ type: e.target.value })}>
                    {Object.entries(ACTION_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                {form.action.type === "ADD_PRODUCT" ? (
                  <Field label="Produto">
                    <Select value={form.action.productId} onChange={(e) => patchAction({ productId: e.target.value })}>
                      <option value="">Selecione</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                {form.action.type === "ADD_SERVICE" ? (
                  <Field label="Serviço">
                    <Select value={form.action.serviceId} onChange={(e) => patchAction({ serviceId: e.target.value })}>
                      <option value="">Selecione</option>
                      {services.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                {form.action.type === "ADD_KIT" ? (
                  <Field label="Kit">
                    <Select value={form.action.kitId} onChange={(e) => patchAction({ kitId: e.target.value })}>
                      <option value="">Selecione</option>
                      {kits.map((kit) => (
                        <option key={kit.id} value={kit.id}>
                          {kit.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ) : null}
                {form.action.type !== "NONE" ? (
                  <>
                    <Field label="Quantidade">
                      <Select
                        value={form.action.quantityMode}
                        onChange={(e) => patchAction({ quantityMode: e.target.value })}
                      >
                        <option value="FIXED">Fixa</option>
                        <option value="ANSWER">Usar a resposta desta pergunta</option>
                        <option value="FROM_ANSWER">Usar a resposta de outra pergunta</option>
                      </Select>
                    </Field>
                    {form.action.quantityMode === "FIXED" ? (
                      <Field label="Quantidade fixa">
                        <Input
                          value={form.action.fixedQuantity}
                          onChange={(e) => patchAction({ fixedQuantity: e.target.value })}
                          inputMode="decimal"
                        />
                      </Field>
                    ) : null}
                    {form.action.quantityMode === "FROM_ANSWER" ? (
                      <Field label="Pergunta de quantidade">
                        <Select
                          value={form.action.quantityQuestionId}
                          onChange={(e) => patchAction({ quantityQuestionId: e.target.value })}
                        >
                          <option value="">Selecione</option>
                          {quantityQuestions.map((question) => (
                            <option key={question.id} value={question.id}>
                              {question.text}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>

            {form.type === "SINGLE" || form.type === "MULTIPLE" || form.type === "BOOLEAN" ? (
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-ink-800">Opções</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              options: [
                                ...prev.options,
                                {
                                  value: "",
                                  label: "",
                                  actionType: "NONE",
                                  target: "",
                                  quantityMode: "FIXED",
                                  quantity: "1",
                                },
                              ],
                            }
                          : prev,
                      )
                    }
                  >
                    <Plus size={14} /> Opção
                  </Button>
                </div>
                {form.options.length === 0 ? (
                  <p className="text-[11px] text-slate-500">Adicione as opções que o técnico poderá escolher.</p>
                ) : (
                  <div className="space-y-2">
                    {form.options.map((option, index) => (
                      <div key={index} className="rounded-lg bg-slate-50 p-2.5">
                        <div className="flex items-center gap-2">
                          <Input
                            value={option.label}
                            onChange={(e) => {
                              const label = e.target.value;
                              patchOption(index, {
                                label,
                                value: option.value || slugify(label),
                              });
                            }}
                            placeholder="Rótulo da opção"
                            className="h-9 flex-1"
                          />
                          <input
                            value={option.value}
                            onChange={(e) => patchOption(index, { value: slugify(e.target.value) })}
                            placeholder="valor"
                            className="h-9 w-28 rounded-lg border border-slate-200 bg-white px-2 text-[12px] text-slate-600"
                            aria-label="Valor da opção"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) =>
                                prev ? { ...prev, options: prev.options.filter((_, i) => i !== index) } : prev,
                              )
                            }
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Remover opção"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-3">
                          <Select
                            value={option.actionType}
                            onChange={(e) => patchOption(index, { actionType: e.target.value, target: "" })}
                            className="h-9 py-1.5"
                          >
                            {Object.entries(ACTION_LABEL).map(([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            ))}
                          </Select>
                          {option.actionType !== "NONE" ? (
                            <Select
                              value={option.target}
                              onChange={(e) => patchOption(index, { target: e.target.value })}
                              className="h-9 py-1.5"
                            >
                              <option value="">Selecione o item</option>
                              {(option.actionType === "ADD_PRODUCT"
                                ? products
                                : option.actionType === "ADD_SERVICE"
                                  ? services
                                  : kits
                              ).map((ref) => (
                                <option key={ref.id} value={ref.id}>
                                  {ref.name}
                                </option>
                              ))}
                            </Select>
                          ) : null}
                          {option.actionType !== "NONE" ? (
                            <div className="flex gap-2">
                              <Select
                                value={option.quantityMode}
                                onChange={(e) => patchOption(index, { quantityMode: e.target.value })}
                                className="h-9 py-1.5"
                              >
                                <option value="FIXED">Qtd fixa</option>
                                <option value="ANSWER">Qtd desta pergunta</option>
                              </Select>
                              {option.quantityMode === "FIXED" ? (
                                <Input
                                  value={option.quantity}
                                  onChange={(e) => patchOption(index, { quantity: e.target.value })}
                                  inputMode="decimal"
                                  className="h-9 w-20"
                                  aria-label="Quantidade"
                                />
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function EmptyQuestions({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-10 text-center">
      <Sparkles size={22} className="mx-auto text-slate-300" />
      <p className="mt-2 text-sm font-semibold text-ink-800">Nenhuma pergunta neste modelo</p>
      <p className="mt-1 text-xs text-slate-500">Adicione as perguntas que o assistente deve fazer.</p>
      <Button className="mt-3" size="sm" onClick={onCreate}>
        <Plus size={14} /> Criar primeira pergunta
      </Button>
    </div>
  );
}

function RulePanel({
  templateId,
  questions,
  rules,
  questionById,
}: {
  templateId: string;
  questions: AdminQuestion[];
  rules: Rule[];
  questionById: Map<string, AdminQuestion>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState({
    questionId: "",
    conditionQuestionId: "",
    operator: "EQUALS",
    value: "",
    action: "SHOW",
  });

  const needsValue = ["EQUALS", "NOT_EQUALS", "INCLUDES", "GT", "LT"].includes(draft.operator);

  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await saveRuleAction({
        templateId,
        questionId: draft.questionId,
        conditionQuestionId: draft.conditionQuestionId,
        operator: draft.operator as RuleOperator,
        value: needsValue ? draft.value : undefined,
        action: draft.action as "SHOW" | "HIDE",
      });
      if (result.ok) {
        setShowForm(false);
        setDraft({ questionId: "", conditionQuestionId: "", operator: "EQUALS", value: "", action: "SHOW" });
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const remove = (rule: Rule) => {
    if (!window.confirm("Excluir esta regra?")) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteRuleAction(rule.id);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-slate-500">
          Mostre ou oculte perguntas conforme respostas anteriores. A ordem das perguntas continua valendo.
        </p>
        <Button size="sm" onClick={() => setShowForm((prev) => !prev)}>
          <Plus size={14} /> Regra
        </Button>
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {showForm ? (
        <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Pergunta afetada">
              <Select value={draft.questionId} onChange={(e) => setDraft((prev) => ({ ...prev, questionId: e.target.value }))}>
                <option value="">Selecione</option>
                {questions.map((question) => (
                  <option key={question.id} value={question.id}>
                    {question.text}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ação">
              <Select value={draft.action} onChange={(e) => setDraft((prev) => ({ ...prev, action: e.target.value }))}>
                <option value="SHOW">Mostrar</option>
                <option value="HIDE">Ocultar</option>
              </Select>
            </Field>
            <Field label="Quando a pergunta">
              <Select
                value={draft.conditionQuestionId}
                onChange={(e) => setDraft((prev) => ({ ...prev, conditionQuestionId: e.target.value }))}
              >
                <option value="">Selecione</option>
                {questions.map((question) => (
                  <option key={question.id} value={question.id}>
                    {question.text}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Condição">
              <Select value={draft.operator} onChange={(e) => setDraft((prev) => ({ ...prev, operator: e.target.value }))}>
                {Object.entries(OPERATOR_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            {needsValue ? (
              <Field label="Valor" className="sm:col-span-2">
                <Input
                  value={draft.value}
                  onChange={(e) => setDraft((prev) => ({ ...prev, value: e.target.value }))}
                  placeholder="Valor da resposta (ex.: sim)"
                />
              </Field>
            ) : null}
          </div>
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShowForm(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button size="sm" onClick={save} disabled={pending || !draft.questionId || !draft.conditionQuestionId}>
              {pending ? "Salvando…" : "Salvar regra"}
            </Button>
          </div>
        </div>
      ) : null}

      {rules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-8 text-center">
          <GitBranch size={22} className="mx-auto text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-ink-800">Nenhuma regra condicional</p>
          <p className="mt-1 text-xs text-slate-500">Sem regras, todas as perguntas ativas deste modelo aparecem.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {rules.map((rule) => {
            const target = questionById.get(rule.question_id);
            const condition = questionById.get(rule.condition_question_id);
            return (
              <li
                key={rule.id}
                className="flex items-start gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 text-[12px]"
              >
                <GitBranch size={14} className="mt-0.5 shrink-0 text-brand-600" />
                <p className="min-w-0 flex-1 text-slate-600">
                  <span className="font-semibold text-ink-900">
                    {rule.action === "SHOW" ? "Mostrar" : "Ocultar"} “{target?.text ?? "pergunta removida"}”
                  </span>
                  <span className="mx-1">quando</span>
                  “{condition?.text ?? "pergunta removida"}” {OPERATOR_LABEL[rule.operator] ?? rule.operator}
                  {rule.value ? (
                    <>
                      {" "}
                      <span className="font-medium text-brand-800">{rule.value}</span>
                    </>
                  ) : null}
                </p>
                <button
                  type="button"
                  onClick={() => remove(rule)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Excluir regra"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <ChevronUp size={12} /> Dica: use “é sim” para esconder perguntas dependentes.{" "}
        <ChevronDown size={12} /> As ações das opções já adicionam itens sem precisar de regra.
      </p>
    </div>
  );
}
