"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Search } from "lucide-react";
import { listQuotes } from "@/lib/quotes";
import { formatBRL, formatDateBR, quoteNumberLabel } from "@/lib/money";
import { StatusBadge } from "@/components/ui/card";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { QuoteRowActions } from "@/components/quotes/quote-row-actions";
import { SERVICE_KIND_ICON } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/cn";

const statusFilters = [
  { value: "ALL", label: "Todos" },
  { value: "DRAFT", label: "Rascunho" },
  { value: "SENT", label: "Enviado" },
  { value: "VIEWED", label: "Visualizado" },
  { value: "APPROVED", label: "Aprovado" },
  { value: "REJECTED", label: "Recusado" },
  { value: "EXPIRED", label: "Expirado" },
  { value: "CANCELED", label: "Cancelado" },
];

function SERVICE_KIND_LABEL_FALLBACK(kind: "INSTALLATION" | "MAINTENANCE" | "CLEANING") {
  return kind === "INSTALLATION" ? "Instalação" : kind === "MAINTENANCE" ? "Manutenção" : "Higienização";
}

function QuotesList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const status = searchParams.get("status") ?? "ALL";
  const search = searchParams.get("q") ?? "";
  const [term, setTerm] = useState(search);

  const { data: quotes, error, loading, reload } = useAsync(() => listQuotes({ search, status }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    params.set("status", status);
    if (term.trim()) params.set("q", term.trim());
    router.push(`/orcamentos?${params.toString()}`);
  }

  if (!quotes && loading) return <PageLoading />;
  if (error && !quotes) return <PageError message={error} />;

  const rows = quotes ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Histórico</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Meus orçamentos</h1>
          <p className="mt-1 text-sm text-slate-500">
            {rows.length} orçamento(s) {search ? `para “${search}”` : "no total"}.
          </p>
        </div>
        <Link
          href="/orcamentos/novo"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-800"
        >
          <FileText size={16} /> Novo
        </Link>
      </div>

      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={submit}>
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Buscar por número, cliente ou título…"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>
        <button
          type="submit"
          className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-ink-800 hover:bg-slate-50"
        >
          Buscar
        </button>
        <button
          type="button"
          onClick={reload}
          className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-500 hover:bg-slate-50"
          aria-label="Atualizar lista"
        >
          ⟳
        </button>
      </form>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {statusFilters.map((filter) => {
          const active = status === filter.value;
          const params = new URLSearchParams();
          params.set("status", filter.value);
          if (search) params.set("q", search);
          return (
            <Link
              key={filter.value}
              href={`/orcamentos?${params.toString()}`}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
                active ? "bg-brand-700 text-white" : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50",
              )}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-12 text-center">
          <FileText className="mx-auto mb-2 text-slate-300" size={26} />
          <p className="text-sm font-semibold text-ink-800">Nenhum orçamento encontrado</p>
          <p className="mt-1 text-xs text-slate-500">
            Ajuste os filtros ou crie um novo orçamento em poucos minutos.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Nº</th>
                  <th className="px-4 py-2.5 font-semibold">Cliente</th>
                  <th className="px-4 py-2.5 font-semibold">Serviço</th>
                  <th className="px-4 py-2.5 font-semibold">Data</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Valor</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((quote) => (
                  <tr key={quote.id} className="hover:bg-brand-50/30">
                    <td className="px-4 py-3 font-semibold tabular text-slate-600">
                      <Link href={`/orcamentos/detalhe?id=${quote.id}`} className="hover:text-brand-700">
                        {quoteNumberLabel(quote.number)}
                      </Link>
                    </td>
                    <td className="max-w-48 truncate px-4 py-3 font-medium text-ink-900">
                      {quote.customer_name ?? "—"}
                    </td>
                    <td className="max-w-72 truncate px-4 py-3 text-slate-600">
                      <span className="mr-1">{SERVICE_KIND_ICON[quote.service_kind]}</span>
                      {quote.title}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[12px] text-slate-500">
                      {formatDateBR(quote.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={quote.status} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular text-ink-900">
                      {formatBRL(quote.total_cents)}
                    </td>
                    <td className="px-2 py-2">
                      <QuoteRowActions id={quote.id} number={quote.number} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile */}
          <ul className="space-y-2 md:hidden">
            {rows.map((quote) => (
              <li key={quote.id} className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/orcamentos/detalhe?id=${quote.id}`} className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-[12px] font-semibold tabular text-slate-500">
                        {quoteNumberLabel(quote.number)}
                      </span>
                      <StatusBadge status={quote.status} />
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] font-semibold text-ink-900">
                      {quote.customer_name ?? "Orçamento rápido"}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {SERVICE_KIND_LABEL_FALLBACK(quote.service_kind)} · {quote.title}
                    </span>
                  </Link>
                  <QuoteRowActions id={quote.id} number={quote.number} />
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-[12px]">
                  <span className="text-slate-400">{formatDateBR(quote.created_at)}</span>
                  <span className="font-bold tabular text-ink-900">{formatBRL(quote.total_cents)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default function OrcamentosPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <QuotesList />
    </Suspense>
  );
}
