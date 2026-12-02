import { notFound } from "next/navigation";
import { getQuote } from "@/lib/quotes";
import { loadOrganization, loadPaymentMethods, loadProducts, loadServices } from "@/lib/catalog";
import { QuoteEditor } from "@/components/quotes/quote-editor";

export const dynamic = "force-dynamic";

export default async function OrcamentoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, org, payments, products, services] = await Promise.all([
    getQuote(id),
    loadOrganization(),
    loadPaymentMethods(),
    loadProducts(false),
    loadServices(false),
  ]);

  if (!detail) notFound();

  return (
    <QuoteEditor
      quote={detail.quote}
      items={detail.items}
      customer={detail.customer}
      org={org}
      payments={payments}
      products={products}
      services={services}
    />
  );
}
