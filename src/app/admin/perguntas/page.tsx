"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  listKitsAdmin,
  listProductsAdmin,
  listQuestionsAdmin,
  listRulesAdmin,
  listServicesAdmin,
  listTemplatesAdmin,
} from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { TemplateManager } from "@/components/admin/template-manager";
import { QuestionManager } from "@/components/admin/question-manager";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";
import { SERVICE_KIND_LABEL, EQUIPMENT_TYPE_LABEL } from "@/lib/types";
import { formatBtu } from "@/lib/money";
import { cn } from "@/lib/cn";

function QuestionsPageInner() {
  const router = useRouter();
  const selectedId = useSearchParams().get("template");

  const { data, error, loading } = useAsync(async () => {
    const [templates, services, kits, products] = await Promise.all([
      listTemplatesAdmin(),
      listServicesAdmin(),
      listKitsAdmin(),
      listProductsAdmin(),
    ]);
    const selected = templates.find((template) => template.id === selectedId) ?? templates[0] ?? null;
    const [questions, rules] = selected
      ? await Promise.all([listQuestionsAdmin(selected.id), listRulesAdmin(selected.id)])
      : [[], []];
    return { templates, services, kits, products, selected, questions, rules };
  });

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  const { templates, services, kits, products, selected, questions, rules } = data;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Perguntas & regras</h1>
        <p className="mt-1 text-sm text-slate-500">
          O assistente monta o orçamento a partir destas perguntas. Cada opção pode adicionar itens automaticamente.
        </p>
      </div>

      <AdminNav current="/admin/perguntas" />

      <section className="space-y-2">
        <h2 className="text-[13px] font-semibold text-ink-900">Modelos de orçamento</h2>
        <TemplateManager
          templates={templates}
          services={services.map((service) => ({ id: service.id, name: service.name }))}
          kits={kits.map((kit) => ({ id: kit.id, name: kit.name }))}
        />
      </section>

      {selected ? (
        <section className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-semibold text-ink-900">
              {SERVICE_KIND_LABEL[selected.serviceKind]} · {selected.name}
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              {EQUIPMENT_TYPE_LABEL[selected.equipmentType] ?? selected.equipmentType}
            </span>
            {selected.capacityBtu ? (
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-800">
                {formatBtu(selected.capacityBtu)}
              </span>
            ) : null}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {templates.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => router.push(`/admin/perguntas?template=${template.id}`)}
                className={cn(
                  "shrink-0 rounded-lg px-2.5 py-1.5 text-[11px]",
                  template.id === selected.id
                    ? "bg-ink-900 font-semibold text-white"
                    : "bg-slate-50 font-medium text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-100",
                )}
              >
                {template.name}
              </button>
            ))}
          </div>

          <QuestionManager
            templateId={selected.id}
            questions={questions}
            rules={rules}
            products={products.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }))}
            services={services.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }))}
            kits={kits.map((k) => ({ id: k.id, name: k.name }))}
          />
        </section>
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-4 py-8 text-center text-sm text-slate-500">
          Crie um modelo de orçamento para começar a configurar perguntas.
        </p>
      )}
    </div>
  );
}

export default function PerguntasPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <QuestionsPageInner />
    </Suspense>
  );
}
