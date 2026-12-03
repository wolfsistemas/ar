"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Plus, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import {
  buildDescription,
  computeDraftItems,
  computeTotals,
  firstUnanswered,
  isQuestionAnswered,
  visibleQuestions,
} from "@/lib/engine";
import { formatBRL, parseMoneyToCents, parseQuantity } from "@/lib/money";
import type { Answers, AnswerValue, DraftItem, ServiceKind, Template } from "@/lib/types";
import { SERVICE_KIND_ICON, SERVICE_KIND_LABEL, EQUIPMENT_TYPE_LABEL, UNIT_LABEL } from "@/lib/types";
import { saveQuoteAction } from "@/app/actions/quotes";
import { QuestionInput } from "./question-input";
import { SummaryPanel } from "./summary-panel";
import { ItemsEditor } from "./items-editor";
import { STEP_LABELS, applyOverrides, type CustomerOption, type ItemOverride, type WizardCatalog } from "./types";
import type { QuoteInput } from "@/lib/quotes";

const KIND_ORDER: ServiceKind[] = ["INSTALLATION", "MAINTENANCE", "CLEANING"];

export function QuoteWizard({
  catalog,
  customers,
}: {
  catalog: WizardCatalog;
  customers: CustomerOption[];
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<ServiceKind | null>(null);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [qIndex, setQIndex] = useState(0);
  const [overrides, setOverrides] = useState<Record<string, ItemOverride>>({});
  const [extraItems, setExtraItems] = useState<DraftItem[]>([]);

  const [description, setDescription] = useState("");
  const [descriptionTouched, setDescriptionTouched] = useState(false);
  const [discountMode, setDiscountMode] = useState<"VALUE" | "PERCENT">("VALUE");
  const [discountText, setDiscountText] = useState("");
  const [surchargeText, setSurchargeText] = useState("");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [validityDays, setValidityDays] = useState(String(catalog.org.quoteValidityDays || 10));
  const [executionDays, setExecutionDays] = useState(catalog.org.executionDays ?? "");
  const [notes, setNotes] = useState("");

  const [customer, setCustomer] = useState({
    id: "" as string,
    name: "",
    phone: "",
    whatsapp: "",
    email: "",
    document: "",
    address: "",
  });

  const templatesForKind = useMemo(
    () => catalog.templates.filter((template) => template.serviceKind === kind),
    [catalog.templates, kind],
  );

  const template: Template | null = useMemo(
    () => templatesForKind.find((item) => item.id === templateId) ?? null,
    [templatesForKind, templateId],
  );

  const visible = useMemo(
    () => (template ? visibleQuestions(template, answers) : []),
    [template, answers],
  );

  const computed = useMemo(() => {
    if (!template) return { items: [] as DraftItem[], warnings: [] as string[] };
    return computeDraftItems(template, answers, {
      products: catalog.products,
      services: catalog.services,
      kits: catalog.kits,
    });
  }, [template, answers, catalog]);

  const items = useMemo(() => {
    const merged = applyOverrides(computed.items, overrides);
    const extras = applyOverrides(extraItems, overrides);
    return [...merged, ...extras];
  }, [computed.items, overrides, extraItems]);

  const autoDescription = useMemo(
    () => (template ? buildDescription(template, answers, items) : ""),
    [template, answers, items],
  );
  const descriptionValue = descriptionTouched ? description : autoDescription;

  const discountValue =
    discountMode === "PERCENT" ? parseQuantity(discountText) : parseMoneyToCents(discountText) / 100;
  const surchargeCents = parseMoneyToCents(surchargeText);

  const totals = useMemo(
    () => computeTotals(items, discountMode, discountValue, surchargeCents),
    [items, discountMode, discountValue, surchargeCents],
  );

  const title = template
    ? template.subtitle?.trim() || `${SERVICE_KIND_LABEL[template.serviceKind]} ${template.name}`
    : "Novo orçamento";

  const pending = visible.filter((question) => question.required && !isQuestionAnswered(question, answers));
  const currentQuestion = visible[Math.min(qIndex, Math.max(visible.length - 1, 0))] ?? null;

  const canGoToReview = !!template && items.length > 0 && pending.length === 0;

  function resetFlow() {
    setAnswers({});
    setQIndex(0);
    setOverrides({});
    setExtraItems([]);
    setDescriptionTouched(false);
  }

  function selectKind(next: ServiceKind) {
    setKind(next);
    setTemplateId(null);
    resetFlow();
    setStep(1);
  }

  function selectTemplate(id: string) {
    setTemplateId(id);
    resetFlow();
    setStep(2);
  }

  function setAnswer(questionId: string, value: AnswerValue) {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      if (value === null || value === undefined || (Array.isArray(value) && value.length === 0)) {
        delete next[questionId];
      }
      return next;
    });
  }

  function goToReview() {
    if (!canGoToReview) {
      const blocker = pending[0];
      if (blocker) {
        const index = visible.findIndex((question) => question.id === blocker.id);
        if (index >= 0) setQIndex(index);
      }
      return;
    }
    setStep(3);
  }

  function updateItem(key: string, patch: ItemOverride) {
    setOverrides((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }

  function removeItem(key: string) {
    const isExtra = extraItems.some((item) => item.key === key);
    if (isExtra) {
      setExtraItems((prev) => prev.filter((item) => item.key !== key));
      return;
    }
    setOverrides((prev) => ({ ...prev, [key]: { ...prev[key], removed: true } }));
  }

  function addProduct(id: string, quantity: number) {
    const product = catalog.products.find((item) => item.id === id);
    if (!product) return;
    const key = `MANUAL:${crypto.randomUUID()}`;
    setExtraItems((prev) => [
      ...prev,
      {
        key,
        kind: "PRODUCT",
        refId: product.id,
        productId: product.id,
        serviceId: null,
        description: product.name,
        detail: null,
        unit: product.unit,
        quantity,
        unitPriceCents: product.priceCents,
        manualPrice: false,
        manualItem: true,
      },
    ]);
    setOverrides((prev) => ({
      ...prev,
      [key]: {
        quantity,
        unitPriceCents: parseMoneyToCents(
          product.priceCents > 0 ? String(product.priceCents / 100).replace(".", ",") : "0",
        ),
      },
    }));
  }

  function addService(id: string, quantity: number) {
    const service = catalog.services.find((item) => item.id === id);
    if (!service) return;
    const key = `MANUAL:${crypto.randomUUID()}`;
    setExtraItems((prev) => [
      ...prev,
      {
        key,
        kind: "SERVICE",
        refId: service.id,
        productId: null,
        serviceId: service.id,
        description: service.name,
        detail: null,
        unit: service.unit,
        quantity,
        unitPriceCents: service.priceCents,
        manualPrice: false,
        manualItem: true,
      },
    ]);
    setOverrides((prev) => ({ ...prev, [key]: { quantity } }));
  }

  function save() {
    if (!template) return;
    setError(null);
    const payload: QuoteInput = {
      templateId: template.id,
      serviceKind: template.serviceKind,
      title,
      description: descriptionValue,
      answers,
      items: items.map((item) => ({
        kind: item.kind,
        productId: item.productId,
        serviceId: item.serviceId,
        description: item.description,
        detail: item.detail,
        unit: item.unit,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        manualPrice: item.manualPrice,
        manualItem: item.manualItem,
      })),
      discountMode,
      discountValue,
      surchargeCents,
      paymentMethodId: paymentMethodId || null,
      paymentNotes: paymentNotes || null,
      validityDays: Number(validityDays) || 10,
      executionDays: executionDays || null,
      warrantyText: catalog.org.warrantyText,
      termsText: catalog.org.termsText,
      notes: notes || null,
      customer: customer.name.trim()
        ? {
            id: customer.id || null,
            name: customer.name,
            phone: customer.phone || null,
            whatsapp: customer.whatsapp || null,
            email: customer.email || null,
            document: customer.document || null,
            address: customer.address || null,
          }
        : null,
    };

    startSaving(async () => {
      const result = await saveQuoteAction(payload);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.push(`/orcamentos/detalhe?id=${result.id}`);
    });
  }

  const stepHeader = (
    <div className="space-y-3">
      <ol className="flex items-center gap-1 overflow-x-auto pb-0.5">
        {STEP_LABELS.map((label, index) => {
          const active = index === step;
          const done = index < step;
          return (
            <li key={label} className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={index > 0 && !template}
                onClick={() => {
                  if (index === 0) {
                    setStep(0);
                    return;
                  }
                  if (!template && index > 1) return;
                  if (index === 1) {
                    setStep(1);
                    return;
                  }
                  if (index === 2) {
                    setStep(2);
                    return;
                  }
                  if (index === 3 && canGoToReview) setStep(3);
                  else if (index === 4 && canGoToReview) setStep(4);
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  active && "bg-brand-700 text-white",
                  done && !active && "bg-brand-50 text-brand-800",
                  !active && !done && "text-slate-400",
                  index > 1 && !template && "cursor-not-allowed opacity-60",
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold",
                    active ? "bg-white/20" : done ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {done ? "✓" : index + 1}
                </span>
                {label}
              </button>
              {index < STEP_LABELS.length - 1 ? (
                <ChevronRight size={12} className="shrink-0 text-slate-300" />
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="h-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-brand-600 transition-all"
          style={{ width: `${((step + 1) / STEP_LABELS.length) * 100}%` }}
        />
      </div>
    </div>
  );

  const summary = (
    <SummaryPanel
      title={title}
      items={items}
      totals={totals}
      className="hidden lg:block lg:sticky lg:top-20"
    />
  );

  return (
    <div className="space-y-4">
      {stepHeader}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* 0 — Serviço */}
          {step === 0 ? (
            <div className="space-y-3">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-ink-900">Qual o serviço?</h1>
                <p className="mt-1 text-sm text-slate-500">
                  O assistente faz só as perguntas necessárias e monta a composição do orçamento.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {KIND_ORDER.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => selectKind(option)}
                    className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-xl">
                      {SERVICE_KIND_ICON[option]}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink-900">
                        {SERVICE_KIND_LABEL[option]}
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {option === "INSTALLATION"
                          ? "Instalar equipamento novo"
                          : option === "MAINTENANCE"
                            ? "Corrigir um problema"
                            : "Limpeza e sanitização"}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              {catalog.missingPrices > 0 ? (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800 ring-1 ring-inset ring-amber-200">
                  {catalog.missingPrices} item(ns) do catálogo ainda estão sem preço. O orçamento será criado
                  com esses valores zerados até o cadastro ser concluído.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* 1 — Equipamento */}
          {step === 1 ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 className="text-xl font-semibold tracking-tight text-ink-900">
                    Qual o equipamento?
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    Selecione a capacidade do equipamento. Os detalhes vêm nas próximas perguntas.
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setStep(0)}>
                  <ArrowLeft size={15} /> Trocar
                </Button>
              </div>

              {templatesForKind.length === 0 ? (
                <Card className="text-sm text-slate-500">
                  Nenhum modelo cadastrado para este tipo de serviço. Configure no painel administrativo.
                </Card>
              ) : (
                Array.from(new Set(templatesForKind.map((item) => item.equipmentType))).map((equipmentType) => {
                  const group = templatesForKind.filter((item) => item.equipmentType === equipmentType);
                  return (
                    <div key={equipmentType} className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                        {EQUIPMENT_TYPE_LABEL[equipmentType] ?? equipmentType}
                      </p>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {group.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectTemplate(item.id)}
                            className="flex min-h-16 flex-col justify-center rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow"
                          >
                            <span className="text-sm font-semibold text-ink-900">
                              {item.capacityBtu
                                ? new Intl.NumberFormat("pt-BR").format(item.capacityBtu) + " BTU"
                                : item.name}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {item.capacityBtu ? item.name : "capacidade personalizada"}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}

          {/* 2 — Adicionais */}
          {step === 2 && template && currentQuestion ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-600">
                    {title}
                  </p>
                  <h1 className="mt-1 text-lg font-semibold leading-snug tracking-tight text-ink-900">
                    {currentQuestion.text}
                  </h1>
                  {currentQuestion.helpText ? (
                    <p className="mt-1 text-xs text-slate-500">{currentQuestion.helpText}</p>
                  ) : null}
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600">
                  {Math.min(qIndex + 1, visible.length)} / {visible.length}
                </span>
              </div>

              <QuestionInput
                key={currentQuestion.id}
                question={currentQuestion}
                answer={answers[currentQuestion.id] ?? null}
                products={catalog.products}
                services={catalog.services}
                onChange={(value) => {
                  setAnswer(currentQuestion.id, value);
                  const isChoice =
                    currentQuestion.type === "SINGLE" ||
                    currentQuestion.type === "BOOLEAN" ||
                    currentQuestion.type === "PRODUCT" ||
                    currentQuestion.type === "SERVICE";
                  if (isChoice) {
                    setTimeout(() => {
                      setQIndex((prev) =>
                        prev + 1 >= visible.length ? prev : Math.min(prev + 1, visible.length - 1),
                      );
                    }, 180);
                  }
                }}
              />

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button variant="ghost" size="sm" onClick={() => setQIndex(Math.max(0, qIndex - 1))} disabled={qIndex === 0}>
                  <ArrowLeft size={15} /> Voltar
                </Button>
                {qIndex + 1 < visible.length ? (
                  <Button size="md" onClick={() => setQIndex(qIndex + 1)}>
                    Continuar <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Button size="md" onClick={goToReview}>
                    Ver resumo <ArrowRight size={16} />
                  </Button>
                )}
              </div>

              {pending.length > 0 && qIndex + 1 >= visible.length ? (
                <p className="text-[12px] text-amber-700">
                  Responda: {pending[0].text.toLowerCase()}
                </p>
              ) : null}
              <button
                type="button"
                onClick={goToReview}
                className="w-full text-center text-[12px] font-medium text-slate-500 underline-offset-2 hover:underline"
              >
                Ir direto para o resumo ({pending.length === 0 ? "tudo respondido" : `${pending.length} pendente(s)`})
              </button>
            </div>
          ) : null}

          {/* 3 — Resumo */}
          {step === 3 ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-ink-900">Revise o orçamento</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Ajuste quantidades, preços, descrição e desconto antes de salvar.
                </p>
              </div>

              {computed.warnings.length > 0 ? (
                <div className="rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-800 ring-1 ring-inset ring-amber-200">
                  {computed.warnings.slice(0, 4).map((warning) => (
                    <p key={warning}>• {warning}</p>
                  ))}
                </div>
              ) : null}

              <ItemsEditor
                items={items}
                products={catalog.products}
                services={catalog.services}
                onUpdate={updateItem}
                onRemove={removeItem}
                onAddProduct={addProduct}
                onAddService={addService}
              />

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="descricao" className="text-[13px] font-medium text-ink-700">
                    Descrição do orçamento
                  </label>
                  {descriptionTouched ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDescriptionTouched(false);
                        setDescription("");
                      }}
                      className="text-[11px] font-semibold text-brand-700 hover:underline"
                    >
                      usar texto automático
                    </button>
                  ) : null}
                </div>
                <textarea
                  id="descricao"
                  rows={4}
                  value={descriptionValue}
                  onChange={(event) => {
                    setDescriptionTouched(true);
                    setDescription(event.target.value);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-relaxed focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-ink-700">Desconto</label>
                  <div className="flex gap-2">
                    <select
                      value={discountMode}
                      onChange={(event) => setDiscountMode(event.target.value as "VALUE" | "PERCENT")}
                      className="h-11 w-28 rounded-xl border border-slate-200 bg-white px-2 text-sm focus:border-brand-400 focus:outline-none"
                    >
                      <option value="VALUE">R$</option>
                      <option value="PERCENT">%</option>
                    </select>
                    <input
                      value={discountText}
                      onChange={(event) => setDiscountText(event.target.value)}
                      inputMode="decimal"
                      placeholder="0,00"
                      className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm tabular focus:border-brand-400 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-ink-700">Acréscimo</label>
                  <input
                    value={surchargeText}
                    onChange={(event) => setSurchargeText(event.target.value)}
                    inputMode="decimal"
                    placeholder="0,00"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular focus:border-brand-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(2)}>
                  <ArrowLeft size={15} /> Alterar respostas
                </Button>
                <Button size="md" onClick={() => setStep(4)}>
                  Continuar <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          ) : null}

          {/* 4 — Cliente */}
          {step === 4 ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-ink-900">Cliente e condições</h1>
                <p className="mt-1 text-sm text-slate-500">
                  Opcional para salvar como rascunho. Você pode preencher depois.
                </p>
              </div>

              <Card padded={false} className="p-4">
                <div className="mb-3 flex items-center gap-2">
                  <UserRound size={16} className="text-brand-700" />
                  <h2 className="text-sm font-semibold text-ink-900">Dados do cliente</h2>
                </div>

                {customers.length > 0 ? (
                  <div className="mb-3">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Reaproveitar cadastro
                    </label>
                    <select
                      value={customer.id}
                      onChange={(event) => {
                        const found = customers.find((item) => item.id === event.target.value);
                        if (!found) {
                          setCustomer({ id: "", name: "", phone: "", whatsapp: "", email: "", document: "", address: "" });
                          return;
                        }
                        setCustomer({
                          id: found.id,
                          name: found.name,
                          phone: found.phone ?? "",
                          whatsapp: found.whatsapp ?? "",
                          email: found.email ?? "",
                          document: found.document ?? "",
                          address: found.address ?? "",
                        });
                      }}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-brand-400 focus:outline-none"
                    >
                      <option value="">Novo cliente / orçamento rápido</option>
                      {customers.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name} {option.phone ? `· ${option.phone}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      { key: "name", label: "Nome", placeholder: "Nome do cliente" },
                      { key: "phone", label: "Telefone", placeholder: "(00) 00000-0000" },
                      { key: "whatsapp", label: "WhatsApp", placeholder: "(00) 00000-0000" },
                      { key: "email", label: "E-mail", placeholder: "cliente@email.com" },
                      { key: "document", label: "CPF / CNPJ", placeholder: "000.000.000-00" },
                      { key: "address", label: "Endereço", placeholder: "Rua, número, bairro, cidade" },
                    ] as const
                  ).map((field) => (
                    <div key={field.key} className={field.key === "address" ? "sm:col-span-2" : undefined}>
                      <label className="mb-1 block text-[11px] font-medium text-slate-500">{field.label}</label>
                      <input
                        value={customer[field.key]}
                        onChange={(event) => setCustomer((prev) => ({ ...prev, [field.key]: event.target.value }))}
                        placeholder={field.placeholder}
                        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                      />
                    </div>
                  ))}
                </div>
              </Card>

              <Card padded={false} className="p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">Forma de pagamento</label>
                    <select
                      value={paymentMethodId}
                      onChange={(event) => setPaymentMethodId(event.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-brand-400 focus:outline-none"
                    >
                      <option value="">Definir depois</option>
                      {catalog.payments.map((payment) => (
                        <option key={payment.id} value={payment.id}>
                          {payment.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Observação do pagamento
                    </label>
                    <input
                      value={paymentNotes}
                      onChange={(event) => setPaymentNotes(event.target.value)}
                      placeholder="Ex.: 1x no Pix"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-brand-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">Validade (dias)</label>
                    <input
                      value={validityDays}
                      onChange={(event) => setValidityDays(event.target.value)}
                      inputMode="numeric"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm tabular focus:border-brand-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">Prazo de execução</label>
                    <input
                      value={executionDays}
                      onChange={(event) => setExecutionDays(event.target.value)}
                      placeholder="Ex.: 2 dias úteis"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm focus:border-brand-400 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">Observações</label>
                    <textarea
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      rows={2}
                      placeholder="Observações internas ou para o cliente"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    />
                  </div>
                </div>
              </Card>

              <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" size="sm" onClick={() => setStep(3)}>
                  <ArrowLeft size={15} /> Resumo
                </Button>
                <Button size="md" onClick={() => setStep(5)}>
                  Continuar <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          ) : null}

          {/* 5 — Finalizar */}
          {step === 5 ? (
            <div className="space-y-4">
              <div>
                <h1 className="text-xl font-semibold tracking-tight text-ink-900">Finalizar orçamento</h1>
                <p className="mt-1 text-sm text-slate-500">
                  O número é gerado automaticamente. Depois você pode gerar o PDF e enviar ao cliente.
                </p>
              </div>

              <Card className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-600">Resumo final</p>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {items.length} item(ns)
                  </span>
                </div>
                <p className="text-sm font-semibold text-ink-900">{title}</p>
                <p className="text-xs leading-relaxed text-slate-500">{descriptionValue || "Sem descrição."}</p>

                <dl className="space-y-1 border-t border-slate-100 pt-3 text-[13px]">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Subtotal serviços</dt>
                    <dd className="tabular">{formatBRL(totals.subtotalServicesCents)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Subtotal materiais</dt>
                    <dd className="tabular">{formatBRL(totals.subtotalProductsCents)}</dd>
                  </div>
                  {totals.discountCents > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <dt>Desconto</dt>
                      <dd className="tabular">− {formatBRL(totals.discountCents)}</dd>
                    </div>
                  ) : null}
                  {totals.surchargeCents > 0 ? (
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Acréscimo</dt>
                      <dd className="tabular">{formatBRL(totals.surchargeCents)}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-ink-900">
                    <dt>Total</dt>
                    <dd className="tabular">{formatBRL(totals.totalCents)}</dd>
                  </div>
                </dl>

                <div className="rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-600">
                  <p>
                    {customer.name.trim() ? `Cliente: ${customer.name}` : "Orçamento rápido (sem cliente)"}
                    {paymentMethodId
                      ? ` · ${catalog.payments.find((payment) => payment.id === paymentMethodId)?.name ?? ""}`
                      : ""}
                    {` · Validade ${Number(validityDays) || 10} dias`}
                  </p>
                </div>

                {error ? (
                  <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                    {error}
                  </p>
                ) : null}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <Button variant="ghost" size="sm" onClick={() => setStep(4)} disabled={saving}>
                    <ArrowLeft size={15} /> Voltar
                  </Button>
                  <Button size="lg" onClick={save} disabled={saving || !template}>
                    {saving ? "Salvando…" : "Salvar orçamento"}
                    {saving ? null : <Check size={17} />}
                  </Button>
                </div>
              </Card>
            </div>
          ) : null}

          {/* Total mobile */}
          <div className="sticky bottom-16 z-10 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 shadow-lg backdrop-blur lg:hidden">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total</span>
            <span className="text-lg font-bold tabular text-ink-900">{formatBRL(totals.totalCents)}</span>
          </div>
        </div>

        {summary}
      </div>

      {step === 2 && template ? (
        <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles size={13} /> Perguntas condicionais: só aparecem as que fazem sentido com as respostas.
        </p>
      ) : null}
    </div>
  );
}
