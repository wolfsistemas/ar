"use client";

import { formatBRL } from "@/lib/money";
import type { DraftItem, QuoteTotals } from "@/lib/types";
import { cn } from "@/lib/cn";

export function SummaryPanel({
  title,
  items,
  totals,
  className,
}: {
  title: string;
  items: DraftItem[];
  totals: QuoteTotals;
  className?: string;
}) {
  const services = items.filter((item) => item.kind === "SERVICE");
  const products = items.filter((item) => item.kind === "PRODUCT");

  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,33,53,0.04),0_12px_28px_-20px_rgba(15,33,53,0.25)]",
        className,
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-600">Resumo do orçamento</p>
      <p className="mt-1 text-sm font-semibold leading-snug text-ink-900">{title || "Novo orçamento"}</p>

      <dl className="mt-3 space-y-1.5 text-[13px]">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate-500">Mão de obra</dt>
          <dd className="tabular font-medium text-ink-800">
            {services.length ? formatBRL(totals.subtotalServicesCents) : "—"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-slate-500">Materiais</dt>
          <dd className="tabular font-medium text-ink-800">
            {products.length ? formatBRL(totals.subtotalProductsCents) : "—"}
          </dd>
        </div>
        {totals.discountCents > 0 ? (
          <div className="flex items-center justify-between gap-2 text-emerald-700">
            <dt>Desconto</dt>
            <dd className="tabular font-medium">− {formatBRL(totals.discountCents)}</dd>
          </div>
        ) : null}
        {totals.surchargeCents > 0 ? (
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Acréscimo</dt>
            <dd className="tabular font-medium text-ink-800">{formatBRL(totals.surchargeCents)}</dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-3 flex items-end justify-between border-t border-slate-100 pt-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total</span>
        <span className="text-xl font-bold tabular tracking-tight text-ink-900">{formatBRL(totals.totalCents)}</span>
      </div>

      {items.length > 0 ? (
        <ul className="mt-3 max-h-52 space-y-1 overflow-y-auto border-t border-slate-100 pt-2 text-[12px]">
          {items.slice(0, 24).map((item) => (
            <li key={item.key} className="flex items-start justify-between gap-2 text-slate-600">
              <span className="min-w-0 truncate">{item.description}</span>
              <span className="shrink-0 tabular text-slate-500">
                {item.quantity}× {formatBRL(item.unitPriceCents)}
              </span>
            </li>
          ))}
          {items.length > 24 ? (
            <li className="pt-1 text-[11px] font-medium text-slate-400">+ {items.length - 24} itens</li>
          ) : null}
        </ul>
      ) : (
        <p className="mt-3 border-t border-slate-100 pt-2 text-[12px] text-slate-400">
          Os itens aparecem aqui conforme você responde.
        </p>
      )}
    </div>
  );
}
