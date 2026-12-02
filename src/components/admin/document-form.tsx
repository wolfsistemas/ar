"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { Field, Input, Textarea, Toggle } from "@/components/ui/field";
import { saveDocumentTemplateAction } from "@/server/actions/admin-settings";

interface Initial {
  id: string | null;
  name: string;
  introText: string;
  termsText: string;
  footerText: string;
  showLogo: boolean;
}

export function DocumentForm({ initial }: { initial: Initial }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setMessage(null);
    startTransition(async () => {
      const result = await saveDocumentTemplateAction({
        id: form.id,
        name: form.name,
        introText: form.introText,
        termsText: form.termsText,
        footerText: form.footerText,
        showLogo: form.showLogo,
      });
      setMessage(result.ok ? "Modelo do documento salvo." : result.error);
      if (result.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {message ? (
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-[12px] font-medium text-brand-800 ring-1 ring-inset ring-brand-100">
          {message}
        </p>
      ) : null}

      <Card>
        <SectionTitle
          title="Modelo do orçamento"
          description="Textos usados na geração do PDF. A descrição automática vem do modelo de serviço."
          action={<FileText size={16} className="text-slate-400" />}
        />
        <div className="grid gap-3">
          <Field label="Nome do modelo">
            <Input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} />
          </Field>
          <Field
            label="Texto de abertura"
            hint="Aparece logo abaixo do título do orçamento, antes dos itens."
          >
            <Textarea
              rows={3}
              value={form.introText}
              onChange={(e) => setForm((prev) => ({ ...prev, introText: e.target.value }))}
            />
          </Field>
          <Field label="Condições e observações" hint="Vale para o rodapé do documento e para o campo de observações.">
            <Textarea
              rows={4}
              value={form.termsText}
              onChange={(e) => setForm((prev) => ({ ...prev, termsText: e.target.value }))}
            />
          </Field>
          <Field label="Rodapé">
            <Textarea
              rows={2}
              value={form.footerText}
              onChange={(e) => setForm((prev) => ({ ...prev, footerText: e.target.value }))}
            />
          </Field>
          <Toggle
            checked={form.showLogo}
            onChange={(value) => setForm((prev) => ({ ...prev, showLogo: value }))}
            label="Exibir logo no PDF"
          />
        </div>
      </Card>

      <div className="flex justify-end">
        <Button size="lg" onClick={save} disabled={pending}>
          {pending ? "Salvando…" : "Salvar modelo"}
        </Button>
      </div>
    </div>
  );
}
