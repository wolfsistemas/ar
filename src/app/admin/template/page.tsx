import { getDocumentTemplateAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { DocumentForm } from "@/components/admin/document-form";

export const dynamic = "force-dynamic";

export default async function TemplatePage() {
  const template = await getDocumentTemplateAdmin();

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Modelo do PDF</h1>
        <p className="mt-1 text-sm text-slate-500">Ajuste os textos institucionais que acompanham cada orçamento.</p>
      </div>

      <AdminNav current="/admin/template" />

      {template ? (
        <DocumentForm
          initial={{
            id: template.id,
            name: template.name,
            introText: template.intro_text ?? "",
            termsText: template.terms_text ?? "",
            footerText: template.footer_text ?? "",
            showLogo: template.show_logo,
          }}
        />
      ) : (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white/60 px-4 py-8 text-center text-sm text-slate-500">
          Nenhum modelo de documento encontrado. Reexecute a configuração inicial do banco.
        </p>
      )}
    </div>
  );
}
