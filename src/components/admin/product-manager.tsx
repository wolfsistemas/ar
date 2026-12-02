"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { AdminProduct } from "@/lib/admin";
import { deleteProductAction, saveProductAction } from "@/server/actions/admin-catalog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { centsToInput, formatBRL, parseMoneyToCents } from "@/lib/money";

interface Category {
  id: string;
  name: string;
}

interface FormState {
  id: string | null;
  name: string;
  categoryId: string;
  unit: string;
  cost: string;
  price: string;
  suggested: string;
  description: string;
  active: boolean;
}

const emptyForm: FormState = {
  id: null,
  name: "",
  categoryId: "",
  unit: "un",
  cost: "",
  price: "",
  suggested: "",
  description: "",
  active: true,
};

export function ProductManager({ products, categories }: { products: AdminProduct[]; categories: Category[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter(
      (product) =>
        product.name.toLowerCase().includes(term) ||
        (product.categoryName ?? "").toLowerCase().includes(term),
    );
  }, [products, query]);

  const openNew = () => {
    setError(null);
    setForm({ ...emptyForm });
  };

  const openEdit = (product: AdminProduct) => {
    setError(null);
    setForm({
      id: product.id,
      name: product.name,
      categoryId: product.categoryId ?? "",
      unit: product.unit,
      cost: centsToInput(product.costCents),
      price: centsToInput(product.priceCents),
      suggested: centsToInput(product.suggestedPriceCents),
      description: product.description ?? "",
      active: product.active,
    });
  };

  const patch = (key: keyof FormState, value: string | boolean) =>
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));

  const save = () => {
    if (!form) return;
    setError(null);
    startTransition(async () => {
      const result = await saveProductAction({
        id: form.id,
        name: form.name,
        categoryId: form.categoryId || null,
        unit: form.unit as "un" | "m" | "kg" | "g" | "l",
        costCents: parseMoneyToCents(form.cost),
        priceCents: parseMoneyToCents(form.price),
        suggestedPriceCents: parseMoneyToCents(form.suggested),
        description: form.description,
        active: form.active,
      });
      if (result.ok) {
        setForm(null);
        setNotice("Produto salvo.");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const remove = (product: AdminProduct) => {
    if (!window.confirm(`Excluir "${product.name}"? Produtos usados em orçamentos não podem ser excluídos.`)) return;
    setNotice(null);
    startTransition(async () => {
      const result = await deleteProductAction(product.id);
      if (result.ok) {
        setNotice("Produto excluído.");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar produto ou categoria"
            className="pl-9"
          />
        </div>
        <Button onClick={openNew}>
          <Plus size={16} /> Novo produto
        </Button>
      </div>

      {notice ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
          {notice}
        </p>
      ) : null}
      {error && !form ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-10 text-center">
          <Package size={22} className="mx-auto text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-ink-800">
            {products.length === 0 ? "Nenhum produto cadastrado" : "Nenhum produto encontrado"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {products.length === 0
              ? "Cadastre tubos, cabos, suportes e peças com seus preços."
              : "Tente outro termo de busca."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          {filtered.map((product) => (
            <li key={product.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:px-4">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink-900">
                  {product.name}
                  {!product.active ? <span className="ml-2 text-[11px] font-medium text-slate-400">inativo</span> : null}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span>{product.categoryName ?? "Sem categoria"}</span>
                  <span className="text-slate-300">•</span>
                  <span>por {product.unit}</span>
                  {product.costCents > 0 ? (
                    <>
                      <span className="text-slate-300">•</span>
                      <span>custo {formatBRL(product.costCents)}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <div className="text-right">
                {product.priceCents > 0 ? (
                  <p className="text-[13px] font-semibold text-ink-900">{formatBRL(product.priceCents)}</p>
                ) : (
                  <Badge tone="warn">sem preço</Badge>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(product)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                  aria-label={`Editar ${product.name}`}
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => remove(product)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  aria-label={`Excluir ${product.name}`}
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
        title={form?.id ? "Editar produto" : "Novo produto"}
        description="O preço de venda é o valor usado nos orçamentos."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={pending}>
              {pending ? "Salvando…" : "Salvar produto"}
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
                placeholder="Ex.: Tubo de cobre 1/4"
              />
            </Field>
            <Field label="Categoria">
              <Select value={form.categoryId} onChange={(e) => patch("categoryId", e.target.value)}>
                <option value="">Sem categoria</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Unidade">
              <Select value={form.unit} onChange={(e) => patch("unit", e.target.value)}>
                <option value="un">unidade</option>
                <option value="m">metro</option>
                <option value="kg">quilo</option>
                <option value="g">grama</option>
                <option value="l">litro</option>
              </Select>
            </Field>
            <Field label="Preço de venda (R$)">
              <Input
                value={form.price}
                onChange={(e) => patch("price", e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
            </Field>
            <Field label="Custo (R$)">
              <Input
                value={form.cost}
                onChange={(e) => patch("cost", e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
            </Field>
            <Field label="Preço sugerido (R$)" hint="Referência para o técnico.">
              <Input
                value={form.suggested}
                onChange={(e) => patch("suggested", e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
            </Field>
            <div className="flex items-end pb-2">
              <Toggle checked={form.active} onChange={(value) => patch("active", value)} label="Produto ativo" />
            </div>
            <Field label="Descrição" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) => patch("description", e.target.value)}
                placeholder="Detalhe opcional que aparece no orçamento."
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
    </div>
  );
}
