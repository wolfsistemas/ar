"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { deleteCategoryAction, saveCategoryAction } from "@/server/actions/admin-catalog";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

interface Category {
  id: string;
  name: string;
  sort_order: number;
}

interface FormState {
  id: string | null;
  name: string;
  sortOrder: string;
}

export function CategoryManager({
  kind,
  title,
  description,
  categories,
}: {
  kind: "PRODUCT" | "SERVICE";
  title: string;
  description: string;
  categories: Category[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>({ id: null, name: "", sortOrder: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setError(null);
    startTransition(async () => {
      const result = await saveCategoryAction({
        id: form.id,
        kind,
        name: form.name,
        sortOrder: form.sortOrder ? Number(form.sortOrder.replace(/\D/g, "")) : 0,
      });
      if (result.ok) {
        setForm({ id: null, name: "", sortOrder: "" });
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  };

  const remove = (category: Category) => {
    if (!window.confirm(`Excluir a categoria "${category.name}"? Os itens ficam sem categoria.`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(category.id, kind);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <header className="mb-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-900">
          <Tags size={16} className="text-brand-600" /> {title}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">{description}</p>
      </header>

      <ul className="mb-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80">
        {categories.length === 0 ? (
          <li className="px-3 py-4 text-center text-xs text-slate-500">Nenhuma categoria ainda.</li>
        ) : (
          categories.map((category) => (
            <li key={category.id} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink-800">{category.name}</span>
              <span className="text-[11px] text-slate-400">ordem {category.sort_order}</span>
              <button
                type="button"
                onClick={() => setForm({ id: category.id, name: category.name, sortOrder: String(category.sort_order) })}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                aria-label={`Editar ${category.name}`}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() => remove(category)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Excluir ${category.name}`}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))
        )}
      </ul>

      <div className="grid gap-2 sm:grid-cols-[1fr_90px_auto]">
        <Field label={form.id ? "Editar categoria" : "Nova categoria"}>
          <Input
            value={form.name}
            onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Ex.: Tubulação"
          />
        </Field>
        <Field label="Ordem">
          <Input
            value={form.sortOrder}
            onChange={(event) => setForm((prev) => ({ ...prev, sortOrder: event.target.value }))}
            inputMode="numeric"
            placeholder="0"
          />
        </Field>
        <div className="flex items-end gap-2 pb-0.5">
          <Button onClick={save} disabled={pending || form.name.trim().length < 2} className="h-10">
            <Plus size={15} /> {form.id ? "Salvar" : "Adicionar"}
          </Button>
          {form.id ? (
            <Button variant="ghost" className="h-10" onClick={() => setForm({ id: null, name: "", sortOrder: "" })}>
              Cancelar
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700">{error}</p>
      ) : null}
    </section>
  );
}
