"use client";

import Link from "next/link";
import {
  ArrowRight,
  CreditCard,
  FileCog,
  FileText,
  Layers,
  Package,
  StickyNote,
  Tags,
  Wrench,
} from "lucide-react";
import { adminOverview } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { Badge } from "@/components/ui/card";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function AdminPage() {
  const { data: stats, error, loading } = useAsync(adminOverview);

  if (loading && !stats) return <PageLoading />;
  if (error && !stats) return <PageError message={error} />;
  if (!stats) return null;

  const cards = [
    {
      href: "/admin/produtos",
      title: "Produtos",
      description: "Tubos, cabos, suportes, gases e peças",
      count: stats.products,
      missing: stats.productsNoPrice,
      icon: Package,
    },
    {
      href: "/admin/servicos",
      title: "Serviços",
      description: "Instalação, manutenção e higienização",
      count: stats.services,
      missing: stats.servicesNoPrice,
      icon: Wrench,
    },
    {
      href: "/admin/categorias",
      title: "Categorias",
      description: "Organização do catálogo",
      icon: Tags,
    },
    {
      href: "/admin/perguntas",
      title: "Perguntas & regras",
      description: "Modelos, perguntas condicionais e ações",
      count: stats.questions,
      icon: Layers,
    },
    {
      href: "/admin/kits",
      title: "Kits de tubulação",
      description: "Composição do kit por metro",
      count: stats.kits,
      icon: StickyNote,
    },
    {
      href: "/admin/pagamentos",
      title: "Formas de pagamento",
      description: "PIX, dinheiro, cartão e parcelado",
      icon: CreditCard,
    },
    {
      href: "/admin/empresa",
      title: "Empresa",
      description: "Identidade visual do PDF e condições",
      icon: FileCog,
    },
    {
      href: "/admin/template",
      title: "Modelo do PDF",
      description: "Textos e rodapé do documento",
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Configurações</h1>
        <p className="mt-1 text-sm text-slate-500">
          Tudo aqui é configurável no banco: perguntas, preços, ações e textos. Nada fica fixo no código.
        </p>
      </div>

      <AdminNav current="/admin" />

      {stats.productsNoPrice + stats.servicesNoPrice > 0 ? (
        <div className="rounded-2xl bg-amber-50 px-4 py-3 text-[12px] text-amber-900 ring-1 ring-inset ring-amber-200">
          <p className="font-semibold">
            {stats.productsNoPrice + stats.servicesNoPrice} item(ns) sem preço cadastrado.
          </p>
          <p className="mt-0.5">
            Orçamentos que usarem esses itens saem com valor zerado. Cadastre os preços para o cálculo ficar correto.
          </p>
        </div>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-2">
        {cards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <card.icon size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="text-sm font-semibold text-ink-900">{card.title}</span>
                {"count" in card && card.count !== undefined ? (
                  <Badge tone="neutral">{card.count}</Badge>
                ) : null}
                {"missing" in card && card.missing ? (
                  <Badge tone="warn">{card.missing} sem preço</Badge>
                ) : null}
              </span>
              <span className="mt-0.5 block text-[11px] text-slate-500">{card.description}</span>
            </span>
            <ArrowRight size={16} className="mt-1 shrink-0 text-slate-300 group-hover:text-brand-600" />
          </Link>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-[12px] text-slate-600">
        <p className="font-semibold text-ink-900">Resumo atual</p>
        <p className="mt-1">
          {stats.templates} modelo(s) de orçamento · {stats.questions} pergunta(s) ·{" "}
          {stats.products} produto(s) · {stats.services} serviço(s) · {stats.quotes} orçamento(s).
        </p>
      </div>
    </div>
  );
}
