"use client";

import { loadOrganization } from "@/lib/catalog";
import { AdminNav } from "@/components/admin/admin-nav";
import { CompanyForm } from "@/components/admin/company-form";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function EmpresaPage() {
  const { data: org, error, loading } = useAsync(loadOrganization);

  if (loading && !org) return <PageLoading />;
  if (error && !org) return <PageError message={error} />;
  if (!org) return null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Empresa</h1>
        <p className="mt-1 text-sm text-slate-500">
          Dados que aparecem no cabeçalho do PDF, cores e condições do orçamento.
        </p>
      </div>

      <AdminNav current="/admin/empresa" />

      <CompanyForm
        initial={{
          name: org.name,
          legalName: org.legalName ?? "",
          document: org.document ?? "",
          phone: org.phone ?? "",
          whatsapp: org.whatsapp ?? "",
          email: org.email ?? "",
          address: org.address ?? "",
          website: org.website ?? "",
          instagram: org.instagram ?? "",
          logoUrl: org.logoUrl ?? "",
          primaryColor: org.primaryColor,
          secondaryColor: org.secondaryColor,
          footerNote: org.footerNote ?? "",
          quoteValidityDays: org.quoteValidityDays,
          executionDays: org.executionDays ?? "",
          warrantyText: org.warrantyText ?? "",
          termsText: org.termsText ?? "",
        }}
      />
    </div>
  );
}
