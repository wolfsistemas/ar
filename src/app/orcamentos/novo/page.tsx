"use client";

import { loadCustomers, loadWizardData } from "@/lib/catalog";
import { QuoteWizard } from "@/components/quote-wizard/quote-wizard";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function NovoOrcamentoPage() {
  const { data, error, loading } = useAsync(async () => {
    const [catalog, customers] = await Promise.all([loadWizardData(), loadCustomers()]);
    return { catalog, customers };
  });

  if (loading && !data) return <PageLoading label="Preparando o assistente…" />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  return <QuoteWizard catalog={data.catalog} customers={data.customers} />;
}
