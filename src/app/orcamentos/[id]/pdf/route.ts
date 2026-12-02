import { createElement, type ComponentType } from "react";
import { renderToBuffer } from "@react-pdf/renderer";
import { loadOrganization, loadPaymentMethods } from "@/lib/catalog";
import { getQuote } from "@/lib/quotes";
import { QuoteDocument } from "@/lib/pdf/quote-document";
import { quoteNumberLabel } from "@/lib/money";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, org, payments] = await Promise.all([
    getQuote(id),
    loadOrganization(),
    loadPaymentMethods(),
  ]);

  if (!detail) {
    return new Response("Orçamento não encontrado.", { status: 404 });
  }

  const paymentName =
    payments.find((payment) => payment.id === detail.quote.payment_method_id)?.name ?? null;

  try {
    const buffer = await renderToBuffer(
      createElement(QuoteDocument as ComponentType<Record<string, unknown>>, {
        quote: detail.quote,
        items: detail.items,
        customer: detail.customer,
        org,
        paymentName,
      }),
    );

    const download = new URL(request.url).searchParams.get("download") === "1";
    const filename = `orcamento-${String(detail.quote.number).padStart(6, "0")}.pdf`;

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Quote-Number": quoteNumberLabel(detail.quote.number),
      },
    });
  } catch (error) {
    console.error("PDF generation failed", error);
    return new Response("Não foi possível gerar o PDF deste orçamento.", { status: 500 });
  }
}
