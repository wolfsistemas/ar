"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Layers, Pencil, Plus, Trash2, X } from "lucide-react";
import { deleteKitAction, saveKitAction } from "@/server/actions/admin-questions";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";

interface KitItem {
  productId: string;
  productName: string;
  productUnit: string;
  quantityPerUnit: number;
}

interface Kit {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  items: KitItem[];
}

interface Product {
  id: string;
  name: string;
  unit: string;
}

interface FormItem {
  productId: string;
  quantity: string;
}

interface FormState {
  id: string | null;
  name: string;
  description: string;
  active: boolean;
  items: FormItem[];
}

export function KitManager({ kits, products }: { kits: Kit[]; products: Product[] }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const openNew = () => {
    setError(null);
    setForm({ id: null, name: "", description: "", active: true, items: [{ productId: "", quantity: "1" }] });
  };

  const openEdit = (kit: Kit) => {
    setError(null);
    setForm({
      id: kit.id,
      name: kit.name,
      description: kit.description ?? "",
      active: kit.active,
      items: kit.items.length
        ? kit.items.map((item) => ({ productId: item.productId, quantity: String(item.quantityPerUnit) }))
        : [{ productId: "", quantity: "1" }],
    });
  };

  const patchItem = (index: number, patch: Partial<FormItem>) =>
    setForm((prev) =>
      prev ? { ...prev, items: prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) } : prev,
    );

  const save = () => {
    if (!form) return;
    setError(null);
    const items = form.items
      .filter((item) => item.productId)
      .map((item) => ({ productId: item.productId, quantityPerUnit: Number(item.quantity.replace(",", ".")) || 0 }));

    if (items.length === 0) {
      setError("Adicione ao menos um produto ao kit.");
      return;
    }

    startTransition(async () => {
      const result = await saveKitAction({
        id: form.id,
        name: form.name,
        description: form.description,
        active: form.active,
        items,
      });
      if (result.ok) {
        setForm(null);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const remove = (kit: Kit) => {
    if (!window.confirm(`Excluir o kit "${kit.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteKitAction(kit.id);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button onClick={openNew}>
          <Plus size={16} /> Novo kit
        </Button>
      </div>

      {error && !form ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {kits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-10 text-center">
          <Layers size={22} className="mx-auto text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-ink-800">Nenhum kit cadastrado</p>
          <p className="mt-1 text-xs text-slate-500">
            Um kit é a composição da linha frigorígena por metro (tubo líquido, tubo gás e isolamentos).
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {kits.map((kit) => (
            <li key={kit.id} className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-ink-900">
                    {kit.name}
                    {!kit.active ? <span className="ml-2 text-[11px] font-medium text-slate-400">inativo</span> : null}
                  </p>
                  {kit.description ? <p className="mt-0.5 text-[11px] text-slate-500">{kit.description}</p> : null}
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {kit.items.map((item) => (
                      <li
                        key={item.productId}
                        className="rounded-lg bg-slate-50 px-2 py-1 text-[11px] text-slate-600 ring-1 ring-inset ring-slate-200"
                      >
                        {item.quantityPerUnit} × {item.productName}
                        {item.productUnit === "m" ? "/m" : ""}
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(kit)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                  aria-label={`Editar ${kit.name}`}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(kit)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Excluir ${kit.name}`}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Editar kit" : "Novo kit"}
        description="A quantidade é multiplicada pelos metros informados no orçamento."
        wide
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={pending}>
              {pending ? "Salvando…" : "Salvar kit"}
            </Button>
          </div>
        }
      >
        {form ? (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nome do kit">
                <Input
                  value={form.name}
                  onChange={(e) => setForm((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                  placeholder="Ex.: Kit linha 12.000 BTU"
                />
              </Field>
              <div className="flex items-end pb-2">
                <Toggle
                  checked={form.active}
                  onChange={(value) => setForm((prev) => (prev ? { ...prev, active: value } : prev))}
                  label="Kit ativo"
                />
              </div>
            </div>
            <Field label="Descrição">
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, description: e.target.value } : prev))}
              />
            </Field>

            <div>
              <p className="mb-1.5 text-[13px] font-medium text-ink-700">Produtos do kit (por metro)</p>
              <div className="space-y-2">
                {form.items.map((item, index) => (
                  <div key={index} className="flex items-end gap-2">
                    <Field className="flex-1">
                      <Select value={item.productId} onChange={(e) => patchItem(index, { productId: e.target.value })}>
                        <option value="">Selecione o produto</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} ({product.unit})
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="" className="w-24">
                      <Input
                        value={item.quantity}
                        onChange={(e) => patchItem(index, { quantity: e.target.value })}
                        inputMode="decimal"
                        aria-label="Quantidade por metro"
                      />
                    </Field>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) =>
                          prev
                            ? { ...prev, items: prev.items.filter((_, i) => i !== index) }
                            : prev,
                        )
                      }
                      className="mb-0.5 rounded-lg p-2.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Remover produto do kit"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() =>
                  setForm((prev) =>
                    prev ? { ...prev, items: [...prev.items, { productId: "", quantity: "1" }] } : prev,
                  )
                }
              >
                <Plus size={14} /> Adicionar produto
              </Button>
            </div>

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
