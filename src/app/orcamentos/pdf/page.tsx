"use client";

import { createElement, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { getQuote } from "@/lib/quotes";
import { loadOrganization, loadPaymentMethods } from "@/lib/catalog";
import { PageError, PageLoading } from "@/components/ui/page-state";

function PdfPreview() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const download = params.get("download") === "1";

  const [url, setUrl] = useState<string | null>(null);
  const [filename, setFilename] = useState("orcamento.pdf");
  const [error, setError] = useState<string | null>(null);
  const objectUrl = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!id) throw new Error("Orçamento não informado.");
        const [detail, org, payments] = await Promise.all([
          getQuote(id),
          loadOrganization(),
          loadPaymentMethods(),
        ]);
        if (!detail) throw new Error("Orçamento não encontrado.");

        const paymentName =
          payments.find((payment) => payment.id === detail.quote.payment_method_id)?.name ?? null;

        const [{ pdf }, { QuoteDocument }] = await Promise.all([
          import("@react-pdf/renderer"),
          import("@/lib/pdf/quote-document"),
        ]);

        const element = createElement(QuoteDocument as never, {
          quote: detail.quote,
          items: detail.items,
          customer: detail.customer,
          org,
          paymentName,
        }) as never;
        const blob = await pdf(element).toBlob();

        if (!alive) return;
        const objectPath = URL.createObjectURL(blob);
        objectUrl.current = objectPath;
        const name = `orcamento-${String(detail.quote.number).padStart(6, "0")}.pdf`;
        setFilename(name);
        setUrl(objectPath);

        if (download) {
          const anchor = document.createElement("a");
          anchor.href = objectPath;
          anchor.download = name;
          anchor.click();
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Não foi possível gerar o PDF.");
      }
    })();
    return () => {
      alive = false;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    };
  }, [id, download]);

  if (error) {
    return (
      <div className="space-y-3">
        <PageError message={error} />
        <Link href="/orcamentos" className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-700">
          <ArrowLeft size={13} /> Voltar para orçamentos
        </Link>
      </div>
    );
  }

  if (!url) return <PageLoading label="Gerando PDF…" />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={id ? `/orcamentos/detalhe?id=${id}` : "/orcamentos"}
          className="inline-flex items-center gap-1 text-[12px] font-semibold text-slate-500 hover:text-brand-700"
        >
          <ArrowLeft size={13} /> Voltar ao orçamento
        </Link>
        <a
          href={url}
          download={filename}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand-700 px-3 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-800"
        >
          <Download size={15} /> Baixar PDF
        </a>
      </div>
      <iframe src={url} title="Orçamento em PDF" className="h-[80vh] w-full rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function OrcamentoPdfPage() {
  return (
    <Suspense fallback={<PageLoading label="Gerando PDF…" />}>
      <PdfPreview />
    </Suspense>
  );
}
