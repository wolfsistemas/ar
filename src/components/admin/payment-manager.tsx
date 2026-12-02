"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Pencil, Plus, Trash2 } from "lucide-react";
import { deletePaymentMethodAction, savePaymentMethodAction } from "@/server/actions/admin-settings";
import { Button } from "@/components/ui/button";
import { Field, Input, Toggle } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";

interface Method {
  id: string;
  name: string;
  note: string | null;
  max_installments: number | null;
  active: boolean;
}

interface FormState {
  id: string | null;
  name: string;
  note: string;
  maxInstallments: string;
  sortOrder: string;
  active: boolean;
}

const emptyForm: FormState = {
  id: null,
  name: "",
  note: "",
  maxInstallments: "",
  sortOrder: "",
  active: true,
};

export function PaymentManager({ methods }: { methods: Method[] }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const openEdit = (method: Method) =>
    setForm({
      id: method.id,
      name: method.name,
      note: method.note ?? "",
      maxInstallments: method.max_installments === null ? "" : String(method.max_installments),
      sortOrder: "",
      active: method.active,
    });

  const patch = (key: keyof FormState, value: string | boolean) =>
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const save = () => {
    if (!form) return;
    setError(null);
    startTransition(async () => {
      const result = await savePaymentMethodAction({
        id: form.id,
        name: form.name,
        note: form.note,
        maxInstallments: form.maxInstallments ? Number(form.maxInstallments.replace(/\D/g, "")) : null,
        sortOrder: form.sortOrder ? Number(form.sortOrder.replace(/\D/g, "")) : methods.length,
        active: form.active,
      });
      if (result.ok) {
        setForm(null);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const remove = (method: Method) => {
    if (!window.confirm(`Excluir a forma de pagamento "${method.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deletePaymentMethodAction(method.id);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button onClick={() => setForm({ ...emptyForm })}>
          <Plus size={16} /> Nova forma
        </Button>
      </div>

      {error && !form ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {methods.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-10 text-center">
          <CreditCard size={22} className="mx-auto text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-ink-800">Nenhuma forma de pagamento</p>
          <p className="mt-1 text-xs text-slate-500">Cadastre PIX, dinheiro, cartão e parcelamento.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          {methods.map((method) => (
            <li key={method.id} className="flex items-center gap-2 px-3 py-2.5 sm:px-4">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-ink-900">
                  {method.name}
                  {!method.active ? <span className="ml-2 text-[11px] font-medium text-slate-400">inativa</span> : null}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {method.note || "Sem observação"}
                  {method.max_installments ? ` · até ${method.max_installments}x` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openEdit(method)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                aria-label={`Editar ${method.name}`}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                onClick={() => remove(method)}
                className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Excluir ${method.name}`}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Editar forma de pagamento" : "Nova forma de pagamento"}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        }
      >
        {form ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nome" className="sm:col-span-2">
              <Input
                value={form.name}
                onChange={(e) => patch("name", e.target.value)}
                placeholder="Ex.: Cartão de crédito"
              />
            </Field>
            <Field label="Observação" className="sm:col-span-2" hint="Ex.: acréscimo de 5% para 3x.">
              <Input value={form.note} onChange={(e) => patch("note", e.target.value)} />
            </Field>
            <Field label="Parcelas máximas">
              <Input
                value={form.maxInstallments}
                onChange={(e) => patch("maxInstallments", e.target.value)}
                inputMode="numeric"
                placeholder="Ex.: 12"
              />
            </Field>
            <Field label="Ordem">
              <Input
                value={form.sortOrder}
                onChange={(e) => patch("sortOrder", e.target.value)}
                inputMode="numeric"
                placeholder="0"
              />
            </Field>
            <div className="sm:col-span-2">
              <Toggle checked={form.active} onChange={(value) => patch("active", value)} label="Disponível no orçamento" />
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
