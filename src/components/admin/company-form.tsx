"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Palette, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { saveOrganizationAction } from "@/server/actions/admin-settings";

interface Initial {
  name: string;
  legalName: string;
  document: string;
  phone: string;
  whatsapp: string;
  email: string;
  address: string;
  website: string;
  instagram: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  footerNote: string;
  quoteValidityDays: number;
  executionDays: string;
  warrantyText: string;
  termsText: string;
}

export function CompanyForm({ initial }: { initial: Initial }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const set = (key: keyof Initial) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({
      ...prev,
      [key]: key === "quoteValidityDays" ? Number(event.target.value.replace(/\D/g, "")) || 1 : event.target.value,
    }));

  const save = () => {
    setMessage(null);
    startTransition(async () => {
      const result = await saveOrganizationAction(form);
      setMessage(
        result.ok
          ? { tone: "ok", text: "Dados da empresa salvos." }
          : { tone: "error", text: result.error },
      );
      if (result.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {message ? (
        <p
          className={
            message.tone === "ok"
              ? "rounded-xl bg-emerald-50 px-3 py-2 text-[12px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200"
              : "rounded-xl bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-inset ring-rose-200"
          }
        >
          {message.text}
        </p>
      ) : null}

      <Card>
        <SectionTitle title="Identidade" description="Aparece no cabeçalho e no rodapé do PDF." />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome fantasia">
            <Input value={form.name} onChange={set("name")} required />
          </Field>
          <Field label="Razão social">
            <Input value={form.legalName} onChange={set("legalName")} />
          </Field>
          <Field label="CNPJ / CPF">
            <Input value={form.document} onChange={set("document")} inputMode="numeric" />
          </Field>
          <Field label="Telefone">
            <Input value={form.phone} onChange={set("phone")} />
          </Field>
          <Field label="WhatsApp">
            <Input value={form.whatsapp} onChange={set("whatsapp")} />
          </Field>
          <Field label="E-mail">
            <Input value={form.email} onChange={set("email")} type="email" />
          </Field>
          <Field label="Endereço" className="sm:col-span-2">
            <Input value={form.address} onChange={set("address")} />
          </Field>
          <Field label="Site">
            <Input value={form.website} onChange={set("website")} />
          </Field>
          <Field label="Instagram">
            <Input value={form.instagram} onChange={set("instagram")} />
          </Field>
          <Field label="URL do logo" hint="Use um endereço público (https) ou data URL." className="sm:col-span-2">
            <Input value={form.logoUrl} onChange={set("logoUrl")} />
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle
          title="Cores do documento"
          description="Aplicadas no PDF e nos destaques."
          action={<Palette size={16} className="text-slate-400" />}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Cor principal">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.primaryColor}
                onChange={set("primaryColor")}
                className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                aria-label="Cor principal"
              />
              <Input value={form.primaryColor} onChange={set("primaryColor")} />
            </div>
          </Field>
          <Field label="Cor secundária">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.secondaryColor}
                onChange={set("secondaryColor")}
                className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 bg-white p-1"
                aria-label="Cor secundária"
              />
              <Input value={form.secondaryColor} onChange={set("secondaryColor")} />
            </div>
          </Field>
        </div>
      </Card>

      <Card>
        <SectionTitle title="Condições padrão" description="Pré-preenchem cada novo orçamento." />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Validade padrão (dias)">
            <Input value={String(form.quoteValidityDays)} onChange={set("quoteValidityDays")} inputMode="numeric" />
          </Field>
          <Field label="Prazo de execução">
            <Input value={form.executionDays} onChange={set("executionDays")} placeholder="Ex.: 2 dias úteis" />
          </Field>
          <Field label="Garantia" className="sm:col-span-2">
            <Input value={form.warrantyText} onChange={set("warrantyText")} />
          </Field>
          <Field label="Condições (termos do orçamento)" className="sm:col-span-2">
            <Textarea value={form.termsText} onChange={set("termsText")} rows={3} />
          </Field>
          <Field label="Rodapé do orçamento" className="sm:col-span-2">
            <Textarea value={form.footerNote} onChange={set("footerNote")} rows={2} />
          </Field>
        </div>
      </Card>

      <div className="sticky bottom-16 flex justify-end md:bottom-4">
        <Button size="lg" onClick={save} disabled={pending}>
          {pending ? "Salvando…" : "Salvar"} {pending ? null : <Check size={16} />}
        </Button>
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
        <Save size={12} /> Alterações afetam apenas novos orçamentos; os já salvos mantêm seus textos.
      </p>
    </div>
  );
}
