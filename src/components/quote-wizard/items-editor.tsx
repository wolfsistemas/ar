"use client";

import { useEffect, useMemo, useState } from "react";
import { PackagePlus, Plus, Search, Trash2, Wrench } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { centsToInput, formatBRL, formatQuantity, itemTotalCents, parseMoneyToCents, parseQuantity, quantityToInput } from "@/lib/money";
import type { CatalogProduct, CatalogService, DraftItem } from "@/lib/types";
import { UNIT_LABEL } from "@/lib/types";
import type { ItemOverride } from "./types";

function QuantityControl({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  const [text, setText] = useState(formatQuantity(value).replace(/\u00a0/g, " "));

  // Mantém o campo em sincronia com os botões +/− sem atrapalhar a digitação.
  useEffect(() => {
    setText((current) => (parseQuantity(current) === value ? current : quantityToInput(value)));
  }, [value]);

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, Number((value - 1).toFixed(3))))}
        className="h-8 w-8 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
        aria-label="Diminuir quantidade"
      >
        −
      </button>
      <input
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          onChange(parseQuantity(event.target.value));
        }}
        inputMode="decimal"
        className="h-8 w-14 rounded-lg border border-slate-200 px-1 text-center text-[13px] tabular focus:border-brand-400 focus:outline-none"
      />
      <button
        type="button"
        onClick={() => onChange(Number((value + 1).toFixed(3)))}
        className="h-8 w-8 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
        aria-label="Aumentar quantidade"
      >
        +
      </button>
    </div>
  );
}

function ItemRow({
  item,
  onUpdate,
  onRemove,
}: {
  item: DraftItem;
  onUpdate: (patch: ItemOverride) => void;
  onRemove: () => void;
}) {
  const [priceText, setPriceText] = useState(centsToInput(item.unitPriceCents));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-[13px] font-semibold text-ink-900">{item.description}</p>
            {item.manualItem ? (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                manual
              </span>
            ) : null}
            {item.manualPrice ? (
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 ring-1 ring-inset ring-amber-200">
                preço alterado
              </span>
            ) : null}
          </div>
          {item.detail ? <p className="mt-0.5 text-[11px] text-slate-500">{item.detail}</p> : null}
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          aria-label={`Remover ${item.description}`}
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <QuantityControl value={item.quantity} onChange={(quantity) => onUpdate({ quantity })} />
          <span className="text-[11px] font-medium uppercase text-slate-400">{UNIT_LABEL[item.unit] ?? item.unit}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-400">R$</span>
          <input
            value={priceText}
            onChange={(event) => {
              setPriceText(event.target.value);
              onUpdate({ unitPriceCents: parseMoneyToCents(event.target.value) });
            }}
            inputMode="decimal"
            className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-right text-[13px] tabular focus:border-brand-400 focus:outline-none"
            aria-label="Preço unitário"
          />
          <span className="min-w-24 text-right text-[13px] font-semibold tabular text-ink-900">
            {formatBRL(itemTotalCents(item.quantity, item.unitPriceCents))}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ItemsEditor({
  items,
  products,
  services,
  onUpdate,
  onRemove,
  onAddProduct,
  onAddService,
}: {
  items: DraftItem[];
  products: CatalogProduct[];
  services: CatalogService[];
  onUpdate: (key: string, patch: ItemOverride) => void;
  onRemove: (key: string) => void;
  onAddProduct: (id: string, quantity: number) => void;
  onAddService: (id: string, quantity: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"PRODUCT" | "SERVICE">("PRODUCT");
  const [term, setTerm] = useState("");
  const [quantity, setQuantity] = useState("1");

  const grouped = useMemo(
    () => ({
      SERVICE: items.filter((item) => item.kind === "SERVICE"),
      PRODUCT: items.filter((item) => item.kind === "PRODUCT"),
    }),
    [items],
  );

  const list = tab === "PRODUCT" ? products : services;
  const filtered = useMemo(() => {
    const normalized = term.trim().toLowerCase();
    if (!normalized) return list.slice(0, 40);
    return list
      .filter(
        (item) =>
          item.name.toLowerCase().includes(normalized) ||
          (item.categoryName ?? "").toLowerCase().includes(normalized),
      )
      .slice(0, 40);
  }, [list, term]);

  const totalItems = items.length;

  const renderGroup = (kind: "SERVICE" | "PRODUCT", label: string) => {
    const group = grouped[kind];
    if (group.length === 0) return null;
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</h4>
          <span className="text-[11px] text-slate-400">{group.length}</span>
          <div className="h-px flex-1 bg-slate-100" />
        </div>
        {group.map((item) => (
          <ItemRow
            key={item.key}
            item={item}
            onUpdate={(patch) => onUpdate(item.key, patch)}
            onRemove={() => onRemove(item.key)}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {totalItems === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <PackagePlus className="mx-auto mb-2 text-slate-400" size={22} />
          <p className="text-sm font-medium text-ink-800">Nenhum item ainda</p>
          <p className="mt-1 text-xs text-slate-500">
            Responda as perguntas para o sistema montar o orçamento ou adicione um item manualmente.
          </p>
        </div>
      ) : (
        <>
          {renderGroup("SERVICE", "Serviços")}
          {renderGroup("PRODUCT", "Materiais")}
        </>
      )}

      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} className="w-full">
        <Plus size={15} /> Adicionar item
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Adicionar item ao orçamento"
        description="Pesquise no cadastro de produtos e serviços."
        wide
        footer={
          <p className="text-[11px] text-slate-500">
            O preço vem do cadastro. Você pode ajustá-lo depois na lista.
          </p>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { key: "PRODUCT", label: "Produto", icon: PackagePlus },
                { key: "SERVICE", label: "Serviço", icon: Wrench },
              ] as const
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setTab(option.key)}
                className={cn(
                  "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold",
                  tab === option.key ? "bg-white text-brand-800 shadow-sm" : "text-slate-500",
                )}
              >
                <option.icon size={14} /> {option.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Buscar…"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-brand-400 focus:outline-none"
              />
            </div>
            <input
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              inputMode="decimal"
              className="h-11 w-24 rounded-xl border border-slate-200 bg-white px-3 text-center text-sm tabular focus:border-brand-400 focus:outline-none"
              aria-label="Quantidade"
            />
          </div>

          <div className="max-h-80 space-y-1.5 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-500">
                Nada encontrado. Cadastre o item no painel administrativo.
              </p>
            ) : (
              filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const qty = Math.max(parseQuantity(quantity), 0.001);
                    if (tab === "PRODUCT") onAddProduct(item.id, qty);
                    else onAddService(item.id, qty);
                    setOpen(false);
                    setTerm("");
                    setQuantity("1");
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-brand-300 hover:bg-brand-50/40"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink-900">{item.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {item.categoryName ?? "Sem categoria"} · {UNIT_LABEL[item.unit] ?? item.unit}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular text-slate-600">
                    {item.priceCents > 0 ? formatBRL(item.priceCents) : "sem preço"}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
