"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { getQuote } from "@/lib/quotes";
import { loadOrganization, loadPaymentMethods, loadProducts, loadServices } from "@/lib/catalog";
import { QuoteEditor } from "@/components/quotes/quote-editor";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

function QuoteDetail() {
  const id = useSearchParams().get("id") ?? "";

  const { data, error, loading } = useAsync(async () => {
    if (!id) throw new Error("Orçamento não informado.");
    const [detail, org, payments, products, services] = await Promise.all([
      getQuote(id),
      loadOrganization(),
      loadPaymentMethods(),
      loadProducts(false),
      loadServices(false),
    ]);
    if (!detail) throw new Error("Orçamento não encontrado.");
    return { detail, org, payments, products, services };
  });

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  return (
    <QuoteEditor
      quote={data.detail.quote}
      items={data.detail.items}
      customer={data.detail.customer}
      org={data.org}
      payments={data.payments}
      products={data.products}
      services={data.services}
    />
  );
}

export default function OrcamentoPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <QuoteDetail />
    </Suspense>
  );
}
