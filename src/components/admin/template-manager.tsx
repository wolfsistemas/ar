"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import type { AdminQuestion, AdminTemplate } from "@/lib/admin";
import { saveTemplateAction, deleteTemplateAction } from "@/server/actions/admin-questions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { SERVICE_KIND_LABEL, EQUIPMENT_TYPE_LABEL } from "@/lib/types";

interface Service {
  id: string;
  name: string;
}

interface Kit {
  id: string;
  name: string;
}

interface FormState {
  id: string | null;
  serviceKind: string;
  equipmentType: string;
  capacity: string;
  name: string;
  subtitle: string;
  description: string;
  baseServiceId: string;
  pipeKitId: string;
  sortOrder: string;
  active: boolean;
}

export function TemplateManager({
  templates,
  services,
  kits,
}: {
  templates: AdminTemplate[];
  services: Service[];
  kits: Kit[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const grouped = useMemo(() => {
    const map = new Map<string, AdminTemplate[]>();
    for (const template of templates) {
      const list = map.get(template.serviceKind) ?? [];
      list.push(template);
      map.set(template.serviceKind, list);
    }
    return Array.from(map.entries());
  }, [templates]);

  const openNew = (serviceKind: string) =>
    setForm({
      id: null,
      serviceKind,
      equipmentType: "SPLIT",
      capacity: "",
      name: "",
      subtitle: "",
      description: "",
      baseServiceId: "",
      pipeKitId: "",
      sortOrder: String(templates.length),
      active: true,
    });

  const openEdit = (template: AdminTemplate) =>
    setForm({
      id: template.id,
      serviceKind: template.serviceKind,
      equipmentType: template.equipmentType,
      capacity: template.capacityBtu === null ? "" : String(template.capacityBtu),
      name: template.name,
      subtitle: template.subtitle ?? "",
      description: template.descriptionTemplate ?? "",
      baseServiceId: template.baseServiceId ?? "",
      pipeKitId: template.pipeKitId ?? "",
      sortOrder: String(template.sortOrder),
      active: template.active,
    });

  const save = () => {
    if (!form) return;
    setError(null);
    startTransition(async () => {
      const result = await saveTemplateAction({
        id: form.id,
        serviceKind: form.serviceKind as "INSTALLATION" | "MAINTENANCE" | "CLEANING",
        equipmentType: form.equipmentType as "SPLIT" | "CASSETE" | "PISO_TETO" | "DUTADO" | "OUTRO",
        capacityBtu: form.capacity ? Number(form.capacity.replace(/\D/g, "")) : null,
        name: form.name,
        subtitle: form.subtitle,
        descriptionTemplate: form.description,
        baseServiceId: form.baseServiceId || null,
        pipeKitId: form.pipeKitId || null,
        sortOrder: form.sortOrder ? Number(form.sortOrder.replace(/\D/g, "")) : 0,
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

  const remove = (template: AdminTemplate) => {
    if (!window.confirm(`Excluir o modelo "${template.name}"?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteTemplateAction(template.id);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  };

  return (
    <div className="space-y-3">
      {error && !form ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
          {error}
        </p>
      ) : null}

      {templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-8 text-center">
          <Layers size={22} className="mx-auto text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-ink-800">Nenhum modelo de orçamento</p>
          <p className="mt-1 text-xs text-slate-500">Crie um modelo por tipo de serviço e capacidade.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {grouped.map(([kind, list]) => (
            <div key={kind} className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-ink-900">
                  {SERVICE_KIND_LABEL[kind as keyof typeof SERVICE_KIND_LABEL]} · {list.length}
                </h3>
                <Button variant="ghost" size="sm" onClick={() => openNew(kind)}>
                  <Plus size={14} /> Modelo
                </Button>
              </div>
              <ul className="divide-y divide-slate-100">
                {list.map((template) => (
                  <li key={template.id} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {template.name}
                        {!template.active ? <span className="ml-2 text-[11px] text-slate-400">inativo</span> : null}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                        <span>{EQUIPMENT_TYPE_LABEL[template.equipmentType] ?? template.equipmentType}</span>
                        <span className="text-slate-300">•</span>
                        <span>{template.questionsCount} pergunta(s)</span>
                        <span className="text-slate-300">•</span>
                        <span>{template.baseServiceName ?? "sem mão de obra"}</span>
                        {template.pipeKitName ? (
                          <>
                            <span className="text-slate-300">•</span>
                            <span>{template.pipeKitName}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    {template.capacityBtu ? <Badge tone="brand">{template.capacityBtu} BTU</Badge> : null}
                    <button
                      type="button"
                      onClick={() => openEdit(template)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                      aria-label={`Editar ${template.name}`}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(template)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label={`Excluir ${template.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Editar modelo" : "Novo modelo"}
        description="O modelo define o serviço base, o kit de tubulação e as perguntas do assistente."
        wide
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setForm(null)} disabled={pending}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={pending}>
              {pending ? "Salvando…" : "Salvar modelo"}
            </Button>
          </div>
        }
      >
        {form ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tipo de serviço">
              <Select
                value={form.serviceKind}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, serviceKind: e.target.value } : prev))}
              >
                <option value="INSTALLATION">Instalação</option>
                <option value="CLEANING">Higienização</option>
                <option value="MAINTENANCE">Manutenção</option>
              </Select>
            </Field>
            <Field label="Tipo de equipamento">
              <Select
                value={form.equipmentType}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, equipmentType: e.target.value } : prev))}
              >
                <option value="SPLIT">Split</option>
                <option value="CASSETE">Cassete</option>
                <option value="PISO_TETO">Piso-teto</option>
                <option value="DUTADO">Dutado</option>
                <option value="OUTRO">Outro</option>
              </Select>
            </Field>
            <Field label="Nome exibido">
              <Input
                value={form.name}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, name: e.target.value } : prev))}
                placeholder="Ex.: Split 12.000 BTU"
              />
            </Field>
            <Field label="Capacidade (BTU)" hint="Deixe vazio para modelo genérico.">
              <Input
                value={form.capacity}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, capacity: e.target.value } : prev))}
                inputMode="numeric"
                placeholder="12000"
              />
            </Field>
            <Field label="Subtítulo">
              <Input
                value={form.subtitle}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, subtitle: e.target.value } : prev))}
              />
            </Field>
            <Field label="Ordem">
              <Input
                value={form.sortOrder}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, sortOrder: e.target.value } : prev))}
                inputMode="numeric"
              />
            </Field>
            <Field label="Serviço base (mão de obra)">
              <Select
                value={form.baseServiceId}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, baseServiceId: e.target.value } : prev))}
              >
                <option value="">Sem serviço base</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kit de tubulação">
              <Select
                value={form.pipeKitId}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, pipeKitId: e.target.value } : prev))}
              >
                <option value="">Sem kit</option>
                {kits.map((kit) => (
                  <option key={kit.id} value={kit.id}>
                    {kit.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Descrição automática do PDF"
              className="sm:col-span-2"
              hint="Use {capacidade}, {metros} e {refrigerante} como marcadores."
            >
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm((prev) => (prev ? { ...prev, description: e.target.value } : prev))}
                placeholder="Instalação de aparelho de ar-condicionado Split de {capacidade}, com {metros} metros de linha frigorígena."
              />
            </Field>
            <div className="sm:col-span-2">
              <Toggle
                checked={form.active}
                onChange={(value) => setForm((prev) => (prev ? { ...prev, active: value } : prev))}
                label="Modelo disponível no assistente"
              />
            </div>
            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 sm:col-span-2">
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <ChevronUp size={12} /> Modelos inativos continuam no histórico.{" "}
        <ChevronDown size={12} /> Perguntas pertencem ao modelo selecionado abaixo.
      </p>
    </div>
  );
}
