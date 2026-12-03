"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Save,
  Trash2,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/cn";
import {
  centsToInput,
  formatBRL,
  formatDateBR,
  formatQuantity,
  itemTotalCents,
  parseMoneyToCents,
  parseQuantity,
  quantityToInput,
  quoteNumberLabel,
} from "@/lib/money";
import { computeTotals } from "@/lib/engine";
import type {
  CatalogProduct,
  CatalogService,
  DraftItem,
  QuoteStatus,
  ServiceKind,
} from "@/lib/types";
import { SERVICE_KIND_LABEL, STATUS_LABEL } from "@/lib/types";
import type { QuoteCustomerRow, QuoteInput, QuoteItemRow, QuoteRow } from "@/lib/quotes";
import type { Organization } from "@/lib/catalog";
import {
  deleteQuoteAction,
  duplicateQuoteAction,
  setQuoteStatusAction,
  updateQuoteAction,
} from "@/app/actions/quotes";

interface EditItem {
  key: string;
  kind: "PRODUCT" | "SERVICE";
  productId: string | null;
  serviceId: string | null;
  description: string;
  detail: string | null;
  unit: string;
  quantity: string;
  price: string;
  manualPrice: boolean;
  manualItem: boolean;
}

interface Payment {
  id: string;
  name: string;
}

const STATUS_ORDER: QuoteStatus[] = ["DRAFT", "SENT", "VIEWED", "APPROVED", "REJECTED", "EXPIRED", "CANCELED"];

function toEditItem(item: QuoteItemRow): EditItem {
  return {
    key: item.id,
    kind: item.kind,
    productId: item.product_id,
    serviceId: item.service_id,
    description: item.description,
    detail: item.detail,
    unit: item.unit,
    quantity: quantityToInput(item.quantity),
    price: centsToInput(Number(item.unit_price_cents)),
    manualPrice: item.manual_price,
    manualItem: item.manual_item,
  };
}

export function QuoteEditor({
  quote,
  items,
  customer,
  org,
  payments,
  products,
  services,
}: {
  quote: QuoteRow;
  items: QuoteItemRow[];
  customer: QuoteCustomerRow | null;
  org: Organization;
  payments: Payment[];
  products: CatalogProduct[];
  services: CatalogService[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState(quote.title);
  const [description, setDescription] = useState(quote.description ?? "");
  const [notes, setNotes] = useState(quote.notes ?? "");
  const [executionDays, setExecutionDays] = useState(quote.execution_days ?? "");
  const [validityDays, setValidityDays] = useState(String(quote.validity_days ?? 10));
  const [paymentMethodId, setPaymentMethodId] = useState(quote.payment_method_id ?? "");
  const [paymentNotes, setPaymentNotes] = useState(quote.payment_notes ?? "");
  const [discountMode, setDiscountMode] = useState<"VALUE" | "PERCENT">(quote.discount_mode ?? "VALUE");
  const [discountText, setDiscountText] = useState(
    quote.discount_mode === "PERCENT"
      ? String(Number(quote.discount_value) || 0)
      : centsToInput(quote.discount_cents),
  );
  const [surchargeText, setSurchargeText] = useState(centsToInput(quote.surcharge_cents));
  const [status, setStatus] = useState<QuoteStatus>(quote.status);
  const [list, setList] = useState<EditItem[]>(items.map(toEditItem));

  const [addOpen, setAddOpen] = useState(false);
  const [addKind, setAddKind] = useState<"PRODUCT" | "SERVICE">("PRODUCT");
  const [addRef, setAddRef] = useState("");
  const [addQuantity, setAddQuantity] = useState("1");

  const discountValue =
    discountMode === "PERCENT" ? parseQuantity(discountText) : parseMoneyToCents(discountText) / 100;

  const draftItems: DraftItem[] = useMemo(
    () =>
      list.map((item) => ({
        key: item.key,
        kind: item.kind,
        refId: item.productId ?? item.serviceId,
        productId: item.productId,
        serviceId: item.serviceId,
        description: item.description,
        detail: item.detail,
        unit: item.unit,
        quantity: parseQuantity(item.quantity),
        unitPriceCents: parseMoneyToCents(item.price),
        manualPrice: item.manualPrice,
        manualItem: item.manualItem,
      })),
    [list],
  );

  const totals = useMemo(
    () => computeTotals(draftItems, discountMode, discountValue, parseMoneyToCents(surchargeText)),
    [draftItems, discountMode, discountValue, surchargeText],
  );

  const grouped = useMemo(
    () => ({
      services: draftItems.filter((item) => item.kind === "SERVICE"),
      products: draftItems.filter((item) => item.kind === "PRODUCT"),
    }),
    [draftItems],
  );

  const patchItem = (key: string, patch: Partial<EditItem>) =>
    setList((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const removeItem = (key: string) => setList((prev) => prev.filter((item) => item.key !== key));

  const addItem = () => {
    const catalogItem =
      addKind === "PRODUCT"
        ? products.find((product) => product.id === addRef)
        : services.find((service) => service.id === addRef);
    if (!catalogItem) {
      setError("Selecione um item do catálogo.");
      return;
    }
    setList((prev) => [
      ...prev,
      {
        key: `MANUAL:${crypto.randomUUID()}`,
        kind: addKind,
        productId: addKind === "PRODUCT" ? catalogItem.id : null,
        serviceId: addKind === "SERVICE" ? catalogItem.id : null,
        description: catalogItem.name,
        detail: null,
        unit: catalogItem.unit,
        quantity: addQuantity || "1",
        price: centsToInput(catalogItem.priceCents),
        manualPrice: false,
        manualItem: true,
      },
    ]);
    setAddOpen(false);
    setAddRef("");
    setAddQuantity("1");
    setError(null);
  };

  const save = () => {
    setError(null);
    setNotice(null);
    const payload: QuoteInput = {
      templateId: quote.template_id ?? "",
      serviceKind: quote.service_kind as ServiceKind,
      title,
      description,
      answers: (quote.answers ?? {}) as QuoteInput["answers"],
      items: draftItems.map((item) => ({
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
      surchargeCents: parseMoneyToCents(surchargeText),
      paymentMethodId: paymentMethodId || null,
      paymentNotes: paymentNotes || null,
      validityDays: Number(validityDays.replace(/\D/g, "")) || 10,
      executionDays: executionDays || null,
      warrantyText: quote.warranty_text,
      termsText: quote.terms_text,
      notes: notes || null,
      customer: customer
        ? {
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            whatsapp: customer.whatsapp,
            email: customer.email,
            document: customer.document,
            address: customer.address,
          }
        : null,
    };

    startTransition(async () => {
      const result = await updateQuoteAction(quote.id, payload);
      if (result.ok) {
        setNotice("Orçamento atualizado.");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const changeStatus = (next: QuoteStatus) => {
    setStatus(next);
    setError(null);
    startTransition(async () => {
      const result = await setQuoteStatusAction(quote.id, next);
      if (result.ok) {
        setNotice(`Status alterado para ${STATUS_LABEL[next]}.`);
        router.refresh();
      } else {
        setError(result.error);
        setStatus(quote.status);
      }
    });
  };

  const duplicate = () => {
    startTransition(async () => {
      const result = await duplicateQuoteAction(quote.id);
      if (result.ok) router.push(`/orcamentos/detalhe?id=${result.id}`);
      else setError(result.error);
    });
  };

  const remove = () => {
    if (!window.confirm(`Excluir o orçamento ${quoteNumberLabel(quote.number)}?`)) return;
    startTransition(async () => {
      const result = await deleteQuoteAction(quote.id);
      if (result.ok) router.push("/orcamentos");
      else setError(result.error);
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href="/orcamentos"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-brand-700"
          >
            <ArrowLeft size={13} /> Meus orçamentos
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-900">
              {quoteNumberLabel(quote.number)}
            </h1>
            <StatusBadge status={status} />
          </div>
          <p className="mt-0.5 text-[12px] text-slate-500">
            {SERVICE_KIND_LABEL[quote.service_kind]} · criado em {formatDateBR(quote.created_at)}
            {customer ? ` · ${customer.name}` : " · orçamento rápido"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={`/orcamentos/pdf?id=${quote.id}`} target="_blank" variant="secondary">
            <ExternalLink size={15} /> Ver PDF
          </ButtonLink>
          <ButtonLink href={`/orcamentos/pdf?id=${quote.id}&download=1`} variant="secondary">
            <Download size={15} /> Baixar
          </ButtonLink>
          <Button variant="secondary" onClick={duplicate} disabled={pending}>
            <Copy size={15} /> Duplicar
          </Button>
          <Button variant="ghost" onClick={remove} disabled={pending} aria-label="Excluir orçamento">
            <Trash2 size={15} />
          </Button>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <h2 className="text-[15px] font-semibold text-ink-900">Dados do orçamento</h2>
            <div className="mt-3 grid gap-3">
              <Field label="Título">
                <Input value={title} onChange={(event) => setTitle(event.target.value)} />
              </Field>
              <Field label="Descrição">
                <Textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
              </Field>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink-900">Itens</h2>
              <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
                <Plus size={14} /> Adicionar item
              </Button>
            </div>

            {(["services", "products"] as const).map((group) =>
              grouped[group].length === 0 ? null : (
                <div key={group} className="mt-3">
                  <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                    {group === "services" ? "Serviços" : "Materiais"}
                  </p>
                  <ul className="divide-y divide-slate-100">
                    {grouped[group].map((item) => {
                      const edit = list.find((entry) => entry.key === item.key);
                      const quantity = parseQuantity(edit?.quantity ?? "");
                      const unitPrice = parseMoneyToCents(edit?.price ?? "");
                      return (
                        <li key={item.key} className="py-2.5">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-medium text-ink-900">{item.description}</p>
                              {item.detail ? (
                                <p className="text-[11px] text-slate-500">{item.detail}</p>
                              ) : null}
                              {item.manualPrice ? (
                                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                                  <TriangleAlert size={10} /> preço alterado
                                </span>
                              ) : null}
                            </div>
                            <p className="shrink-0 text-[13px] font-semibold tabular text-ink-900">
                              {formatBRL(itemTotalCents(quantity, unitPrice))}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeItem(item.key)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Remover ${item.description}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <div className="mt-2 flex items-end gap-2">
                            <Field label="Qtd" className="w-20">
                              <Input
                                value={edit?.quantity ?? ""}
                                onChange={(event) =>
                                  patchItem(item.key, {
                                    quantity: event.target.value,
                                    manualPrice: edit?.manualPrice ?? false,
                                  })
                                }
                                inputMode="decimal"
                                className="h-9"
                              />
                            </Field>
                            <Field label={`Preço por ${item.unit}`} className="w-32">
                              <Input
                                value={edit?.price ?? ""}
                                onChange={(event) =>
                                  patchItem(item.key, {
                                    price: event.target.value,
                                    manualPrice: true,
                                  })
                                }
                                inputMode="decimal"
                                className="h-9"
                              />
                            </Field>
                            <span className="pb-2 text-[11px] text-slate-400">
                              {formatQuantity(quantity)} {item.unit}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ),
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <h2 className="text-[15px] font-semibold text-ink-900">Condições</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Status">
                <Select value={status} onChange={(event) => changeStatus(event.target.value as QuoteStatus)}>
                  {STATUS_ORDER.map((option) => (
                    <option key={option} value={option}>
                      {STATUS_LABEL[option]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Forma de pagamento">
                <Select value={paymentMethodId} onChange={(event) => setPaymentMethodId(event.target.value)}>
                  <option value="">Definir depois</option>
                  {payments.map((payment) => (
                    <option key={payment.id} value={payment.id}>
                      {payment.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Observação do pagamento">
                <Input value={paymentNotes} onChange={(event) => setPaymentNotes(event.target.value)} />
              </Field>
              <Field label="Validade (dias)">
                <Input value={validityDays} onChange={(event) => setValidityDays(event.target.value)} inputMode="numeric" />
              </Field>
              <Field label="Prazo de execução">
                <Input value={executionDays} onChange={(event) => setExecutionDays(event.target.value)} />
              </Field>
              <Field label="Observações" className="sm:col-span-2">
                <Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </Field>
            </div>
          </section>
        </div>

        <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <h2 className="text-[15px] font-semibold text-ink-900">Resumo</h2>
            <dl className="mt-2 space-y-1 text-[13px]">
              <div className="flex justify-between">
                <dt className="text-slate-500">Serviços</dt>
                <dd className="tabular">{formatBRL(totals.subtotalServicesCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Materiais</dt>
                <dd className="tabular">{formatBRL(totals.subtotalProductsCents)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Subtotal</dt>
                <dd className="tabular">{formatBRL(totals.subtotalCents)}</dd>
              </div>
            </dl>

            <div className="mt-3 grid gap-2">
              <Field label="Desconto">
                <div className="flex gap-2">
                  <Select
                    value={discountMode}
                    onChange={(event) => setDiscountMode(event.target.value as "VALUE" | "PERCENT")}
                    className="w-20"
                  >
                    <option value="VALUE">R$</option>
                    <option value="PERCENT">%</option>
                  </Select>
                  <Input value={discountText} onChange={(event) => setDiscountText(event.target.value)} inputMode="decimal" />
                </div>
              </Field>
              <Field label="Acréscimo (R$)">
                <Input value={surchargeText} onChange={(event) => setSurchargeText(event.target.value)} inputMode="decimal" />
              </Field>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-slate-500">Total</span>
              <span className="text-xl font-bold tabular text-ink-900">{formatBRL(totals.totalCents)}</span>
            </div>
            {totals.discountCents > 0 ? (
              <p className="mt-1 text-right text-[11px] text-emerald-700">− {formatBRL(totals.discountCents)} de desconto</p>
            ) : null}

            <Button className="mt-3 w-full" onClick={save} disabled={pending}>
              {pending ? "Salvando…" : "Salvar alterações"} {pending ? null : <Save size={16} />}
            </Button>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-[12px] text-slate-600 shadow-sm">
            <p className="flex items-center gap-1.5 font-semibold text-ink-900">
              <UserRound size={14} className="text-brand-700" /> Cliente
            </p>
            {customer ? (
              <div className="mt-1 space-y-0.5">
                <p className="font-medium text-ink-800">{customer.name}</p>
                {customer.phone ? <p>{customer.phone}</p> : null}
                {customer.email ? <p>{customer.email}</p> : null}
                {customer.document ? <p>{customer.document}</p> : null}
                {customer.address ? <p className="text-slate-500">{customer.address}</p> : null}
              </div>
            ) : (
              <p className="mt-1 text-slate-500">
                Orçamento sem cliente. Para incluir, duplique e preencha no assistente.
              </p>
            )}
            <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-slate-400">
              Empresa: {org.name}
            </p>
          </div>
        </aside>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Adicionar item"
        description="Escolha um item do catálogo. O preço vem do cadastro e pode ser ajustado depois."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={addItem}>
              <Plus size={15} /> Adicionar
            </Button>
          </div>
        }
      >
        <div className="grid gap-3">
          <Field label="Tipo">
            <Select
              value={addKind}
              onChange={(event) => {
                setAddKind(event.target.value as "PRODUCT" | "SERVICE");
                setAddRef("");
              }}
            >
              <option value="PRODUCT">Produto</option>
              <option value="SERVICE">Serviço</option>
            </Select>
          </Field>
          <Field label="Item">
            <Select value={addRef} onChange={(event) => setAddRef(event.target.value)}>
              <option value="">Selecione</option>
              {(addKind === "PRODUCT" ? products : services).map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name} — {formatBRL(option.priceCents)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quantidade">
            <Input value={addQuantity} onChange={(event) => setAddQuantity(event.target.value)} inputMode="decimal" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function ButtonLink({
  href,
  children,
  variant = "secondary",
  target,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "secondary";
  target?: string;
}) {
  return (
    <Link
      href={href}
      target={target}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors",
        variant === "secondary" && "border border-slate-200 bg-white text-ink-800 shadow-sm hover:bg-slate-50",
      )}
    >
      {children}
    </Link>
  );
}
