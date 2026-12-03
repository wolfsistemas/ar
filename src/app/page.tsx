"use client";

import Link from "next/link";
import { ArrowRight, FileText, ReceiptText, Settings2, Snowflake, TrendingUp, Wrench } from "lucide-react";
import { loadOrganization } from "@/lib/catalog";
import { dashboardStats, recentQuotes } from "@/lib/quotes";
import { formatBRL, formatDateBR, quoteNumberLabel } from "@/lib/money";
import { StatusBadge } from "@/components/ui/card";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";
import { SERVICE_KIND_ICON, SERVICE_KIND_LABEL } from "@/lib/types";

const actions = [
  {
    kind: "INSTALLATION",
    label: "Instalação",
    description: "Montar um orçamento de instalação novo",
    icon: Snowflake,
    tone: "from-brand-700 to-brand-500",
  },
  {
    kind: "MAINTENANCE",
    label: "Manutenção",
    description: "Diagnóstico, peças e mão de obra",
    icon: Wrench,
    tone: "from-slate-600 to-slate-400",
  },
  {
    kind: "CLEANING",
    label: "Higienização",
    description: "Limpeza, desmontagem e sanitização",
    icon: ReceiptText,
    tone: "from-ice-500 to-brand-400",
  },
];

export default function HomePage() {
  const { data, error, loading } = useAsync(async () => {
    const [org, stats, recent] = await Promise.all([loadOrganization(), dashboardStats(), recentQuotes(5)]);
    return { org, stats, recent };
  });

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  const { org, stats, recent } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Assistente de orçamento</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">
            Olá, {org.name.split(" ")[0]} 👋
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Clique no serviço, escolha o equipamento e deixe o assistente perguntar o resto.
          </p>
        </div>
        <Link
          href="/orcamentos/novo"
          className="inline-flex h-10 items-center gap-2 self-start rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-brand-800 sm:self-auto"
        >
          <FileText size={16} /> Novo orçamento
        </Link>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {actions.map((action) => (
          <Link
            key={action.kind}
            href="/orcamentos/novo"
            className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${action.tone} text-white shadow-sm`}>
                <action.icon size={20} strokeWidth={2.1} />
              </span>
              <ArrowRight size={16} className="text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-600" />
            </div>
            <p className="mt-3 text-sm font-semibold text-ink-900">{action.label}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{action.description}</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {[
          { label: "Orçamentos", value: String(stats.total) },
          { label: "Aprovados", value: String(stats.approved) },
          { label: "Este mês", value: String(stats.monthCount) },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{item.label}</p>
            <p className="mt-0.5 text-lg font-bold tabular text-ink-900">{item.value}</p>
          </div>
        ))}
      </div>

      {stats.approvedCents > 0 ? (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
          <TrendingUp size={15} />
          {formatBRL(stats.approvedCents)} em orçamentos aprovados
        </div>
      ) : null}

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Orçamentos recentes
          </h2>
          <Link href="/orcamentos" className="text-[12px] font-semibold text-brand-700 hover:underline">
            Ver todos
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white/70 px-4 py-10 text-center">
            <Snowflake className="mx-auto mb-2 text-slate-300" size={26} />
            <p className="text-sm font-medium text-ink-800">Nenhum orçamento ainda</p>
            <p className="mt-1 text-xs text-slate-500">
              Comece pelo tipo de serviço e o assistente monta o restante em poucos toques.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {recent.map((quote) => (
              <li key={quote.id}>
                <Link
                  href={`/orcamentos/detalhe?id=${quote.id}`}
                  className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm transition-colors hover:border-brand-300 hover:bg-brand-50/30"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-base">
                    {SERVICE_KIND_ICON[quote.service_kind]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="text-[12px] font-semibold tabular text-slate-500">
                        {quoteNumberLabel(quote.number)}
                      </span>
                      <StatusBadge status={quote.status} />
                    </span>
                    <span className="mt-0.5 block truncate text-[13px] font-medium text-ink-900">
                      {quote.customer_name ?? "Orçamento rápido"}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {SERVICE_KIND_LABEL[quote.service_kind]} · {quote.title}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[13px] font-bold tabular text-ink-900">
                      {formatBRL(quote.total_cents)}
                    </span>
                    <span className="block text-[10px] text-slate-400">{formatDateBR(quote.created_at)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Link
        href="/admin"
        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-sm text-ink-700 shadow-sm hover:border-brand-300"
      >
        <span className="flex items-center gap-2">
          <Settings2 size={16} className="text-brand-700" />
          <span>
            <span className="block font-semibold text-ink-900">Configurações e cadastros</span>
            <span className="block text-[11px] text-slate-500">
              Preços, produtos, serviços, perguntas e regras
            </span>
          </span>
        </span>
        <ArrowRight size={16} className="text-slate-300" />
      </Link>
    </div>
  );
}
