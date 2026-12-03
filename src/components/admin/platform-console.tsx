"use client";

import { useState, useTransition } from "react";
import { Building2, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import {
  PAYMENT_METHODS,
  PAYMENT_STATUS_LABEL,
  SUBSCRIPTION_STATUS_LABEL,
  type PaymentStatus,
  type PlatformOverview,
  type PlatformPlan,
  type SubscriptionStatus,
} from "@/lib/platform";
import {
  deletePaymentAction,
  recordPaymentAction,
  savePlanAction,
  saveSubscriptionAction,
} from "@/server/actions/platform";
import { Badge, Card, EmptyState, SectionTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { centsToInput, formatBRL, parseMoneyToCents } from "@/lib/money";

const statusTone: Record<SubscriptionStatus, "neutral" | "brand" | "warn" | "success"> = {
  trial: "brand",
  active: "success",
  past_due: "warn",
  blocked: "warn",
  canceled: "neutral",
};

const today = () => new Date().toISOString().slice(0, 10);

/** Datas "YYYY-MM-DD" sem passar por fuso (evita mostrar um dia antes). */
function formatDay(value: string | null | undefined): string {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-");
  if (!year || !month || !day) return "—";
  return `${day}/${month}/${year}`;
}

interface SubForm {
  orgId: string;
  orgName: string;
  planId: string;
  status: SubscriptionStatus;
  periodEnd: string;
  notes: string;
}

interface PayForm {
  orgId: string;
  orgName: string;
  amount: string;
  status: PaymentStatus;
  method: string;
  paidAt: string;
  periodStart: string;
  periodEnd: string;
  reference: string;
  notes: string;
}

interface PlanForm {
  id: string;
  name: string;
  price: string;
  trialDays: string;
  active: boolean;
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink-900">{value}</p>
    </div>
  );
}

export function PlatformConsole({ data }: { data: PlatformOverview }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [subForm, setSubForm] = useState<SubForm | null>(null);
  const [payForm, setPayForm] = useState<PayForm | null>(null);
  const [planForm, setPlanForm] = useState<PlanForm | null>(null);

  const lifetimeCents = data.payments
    .filter((payment) => payment.status === "paid")
    .reduce((sum, payment) => sum + payment.amountCents, 0);

  const openSub = (orgId: string, orgName: string) => {
    const org = data.orgs.find((item) => item.orgId === orgId);
    setError(null);
    setSubForm({
      orgId,
      orgName,
      planId: org?.planId ?? "",
      status: org?.status ?? "trial",
      periodEnd: org?.periodEnd ? org.periodEnd.slice(0, 10) : "",
      notes: org?.notes ?? "",
    });
  };

  const openPay = (orgId: string, orgName: string) => {
    setError(null);
    setPayForm({
      orgId,
      orgName,
      amount: "",
      status: "paid",
      method: PAYMENT_METHODS[0],
      paidAt: today(),
      periodStart: today(),
      periodEnd: "",
      reference: "",
      notes: "",
    });
  };

  const openPlan = (plan: PlatformPlan) => {
    setError(null);
    setPlanForm({
      id: plan.id,
      name: plan.name,
      price: centsToInput(plan.priceCents),
      trialDays: String(plan.trialDays),
      active: plan.active,
    });
  };

  const saveSub = () => {
    if (!subForm) return;
    setError(null);
    startTransition(async () => {
      const result = await saveSubscriptionAction({
        orgId: subForm.orgId,
        planId: subForm.planId || null,
        status: subForm.status,
        currentPeriodEnd: subForm.periodEnd || null,
        notes: subForm.notes,
      });
      if (result.ok) setSubForm(null);
      else setError(result.error);
    });
  };

  const savePayment = () => {
    if (!payForm) return;
    const amountCents = parseMoneyToCents(payForm.amount);
    if (amountCents <= 0) {
      setError("Informe o valor recebido.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await recordPaymentAction({
        orgId: payForm.orgId,
        amountCents,
        status: payForm.status,
        method: payForm.method,
        paidAt: payForm.paidAt,
        periodStart: payForm.periodStart || null,
        periodEnd: payForm.periodEnd || null,
        reference: payForm.reference,
        notes: payForm.notes,
      });
      if (result.ok) setPayForm(null);
      else setError(result.error);
    });
  };

  const savePlan = () => {
    if (!planForm) return;
    setError(null);
    startTransition(async () => {
      const result = await savePlanAction({
        id: planForm.id,
        name: planForm.name,
        priceCents: parseMoneyToCents(planForm.price),
        trialDays: Number(planForm.trialDays.replace(/\D/g, "")) || 0,
        active: planForm.active,
      });
      if (result.ok) setPlanForm(null);
      else setError(result.error);
    });
  };

  const removePayment = (id: string, label: string) => {
    if (!window.confirm(`Excluir o pagamento de ${label}?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deletePaymentAction(id);
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <Stat label="Empresas" value={data.totals.orgs} />
        <Stat label="Ativas" value={data.totals.active} />
        <Stat label="Em teste" value={data.totals.trial} />
        <Stat label="Vencidas" value={data.totals.overdue} />
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Wallet size={18} />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Recebido no mês</p>
            <p className="text-lg font-semibold text-ink-900">{formatBRL(data.totals.monthRevenueCents)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total registrado</p>
          <p className="text-lg font-semibold text-ink-900">{formatBRL(lifetimeCents)}</p>
        </div>
      </Card>

      {error && !subForm && !payForm && !planForm ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {data.orgs.length === 0 ? (
        <EmptyState
          icon={<Building2 size={22} />}
          title="Nenhuma empresa cadastrada"
          description="Cada conta criada no app gera uma empresa com assinatura em teste."
        />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          {data.orgs.map((org) => (
            <li key={org.orgId} className="px-3 py-3 sm:px-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink-900">{org.name}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {org.ownerEmail ?? "sem responsável"}
                    {org.ownerName ? ` · ${org.ownerName}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={statusTone[org.status]}>{SUBSCRIPTION_STATUS_LABEL[org.status]}</Badge>
                  <Badge tone="neutral">{org.planName ?? "sem plano"}</Badge>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>
                  Vence em <strong className="font-semibold text-ink-800">{formatDay(org.periodEnd)}</strong>
                </span>
                <span>Último pgto: {formatDay(org.lastPaymentAt)}</span>
                <span>Total pago: {formatBRL(org.paidTotalCents)}</span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => openSub(org.orgId, org.name)}>
                  <Pencil size={14} /> Gerenciar
                </Button>
                <Button size="sm" variant="outline" onClick={() => openPay(org.orgId, org.name)}>
                  <Plus size={14} /> Registrar pagamento
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Card>
        <SectionTitle title="Pagamentos" description="Últimos 100 lançamentos de todas as empresas." />
        {data.payments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-[12px] text-slate-500">
            Nenhum pagamento registrado ainda.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.payments.map((payment) => (
              <li key={payment.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold text-ink-900">
                    {payment.orgName} · {formatBRL(payment.amountCents)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatDay(payment.paidAt)}
                    {payment.method ? ` · ${payment.method}` : ""}
                    {payment.periodEnd ? ` · até ${formatDay(payment.periodEnd)}` : ""}
                    {payment.reference ? ` · ${payment.reference}` : ""}
                  </p>
                </div>
                <Badge tone={payment.status === "paid" ? "success" : payment.status === "pending" ? "warn" : "neutral"}>
                  {PAYMENT_STATUS_LABEL[payment.status]}
                </Badge>
                <button
                  type="button"
                  onClick={() => removePayment(payment.id, payment.orgName)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Excluir pagamento"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle
          title="Planos"
          description="Valores sugeridos — ajuste para o preço que você vai cobrar."
        />
        <ul className="divide-y divide-slate-100">
          {data.plans.map((plan) => (
            <li key={plan.id} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-ink-900">
                  {plan.name}
                  {!plan.active ? <span className="ml-2 text-[11px] font-medium text-slate-400">inativo</span> : null}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {formatBRL(plan.priceCents)} / {plan.billingInterval === "year" ? "ano" : "mês"} ·{" "}
                  {plan.trialDays} dia(s) de teste
                </p>
              </div>
              <button
                type="button"
                onClick={() => openPlan(plan)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                aria-label={`Editar ${plan.name}`}
              >
                <Pencil size={15} />
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Modal
        open={subForm !== null}
        onClose={() => setSubForm(null)}
        title="Assinatura"
        description={subForm?.orgName}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSubForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={saveSub} disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        }
      >
        {subForm ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Plano">
              <Select
                value={subForm.planId}
                onChange={(e) => setSubForm({ ...subForm, planId: e.target.value })}
              >
                <option value="">Sem plano</option>
                {data.plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} — {formatBRL(plan.priceCents)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Situação">
              <Select
                value={subForm.status}
                onChange={(e) => setSubForm({ ...subForm, status: e.target.value as SubscriptionStatus })}
              >
                {(Object.keys(SUBSCRIPTION_STATUS_LABEL) as SubscriptionStatus[]).map((status) => (
                  <option key={status} value={status}>
                    {SUBSCRIPTION_STATUS_LABEL[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Vence em">
              <Input
                type="date"
                value={subForm.periodEnd}
                onChange={(e) => setSubForm({ ...subForm, periodEnd: e.target.value })}
              />
            </Field>
            <Field label="Observações" className="sm:col-span-2">
              <Textarea
                value={subForm.notes}
                onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })}
                placeholder="Ex.: cliente pediu desconto até dezembro."
              />
            </Field>
            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 sm:col-span-2">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={payForm !== null}
        onClose={() => setPayForm(null)}
        title="Registrar pagamento"
        description={payForm?.orgName}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPayForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={savePayment} disabled={pending}>
              {pending ? "Salvando…" : "Registrar"}
            </Button>
          </div>
        }
      >
        {payForm ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Valor recebido">
              <Input
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                inputMode="decimal"
                placeholder="0,00"
              />
            </Field>
            <Field label="Situação">
              <Select
                value={payForm.status}
                onChange={(e) => setPayForm({ ...payForm, status: e.target.value as PaymentStatus })}
              >
                {(Object.keys(PAYMENT_STATUS_LABEL) as PaymentStatus[]).map((status) => (
                  <option key={status} value={status}>
                    {PAYMENT_STATUS_LABEL[status]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Data do pagamento">
              <Input
                type="date"
                value={payForm.paidAt}
                onChange={(e) => setPayForm({ ...payForm, paidAt: e.target.value })}
              />
            </Field>
            <Field label="Forma">
              <Select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Período de" hint="Opcional.">
              <Input
                type="date"
                value={payForm.periodStart}
                onChange={(e) => setPayForm({ ...payForm, periodStart: e.target.value })}
              />
            </Field>
            <Field label="Período até" hint="Preenche o vencimento da assinatura.">
              <Input
                type="date"
                value={payForm.periodEnd}
                onChange={(e) => setPayForm({ ...payForm, periodEnd: e.target.value })}
              />
            </Field>
            <Field label="Referência" className="sm:col-span-2" hint="Ex.: PIX 12345 ou nf 88.">
              <Input
                value={payForm.reference}
                onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
              />
            </Field>
            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 sm:col-span-2">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={planForm !== null}
        onClose={() => setPlanForm(null)}
        title="Editar plano"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPlanForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={savePlan} disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        }
      >
        {planForm ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome" className="sm:col-span-2">
              <Input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
            </Field>
            <Field label="Valor mensal">
              <Input
                value={planForm.price}
                onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })}
                inputMode="decimal"
                placeholder="0,00"
              />
            </Field>
            <Field label="Dias de teste">
              <Input
                value={planForm.trialDays}
                onChange={(e) => setPlanForm({ ...planForm, trialDays: e.target.value })}
                inputMode="numeric"
              />
            </Field>
            <div className="sm:col-span-2">
              <Toggle
                checked={planForm.active}
                onChange={(value) => setPlanForm({ ...planForm, active: value })}
                label="Disponível para venda"
              />
            </div>
            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 sm:col-span-2">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
