"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Download, Eye, MoreVertical, Trash2 } from "lucide-react";
import { deleteQuoteAction, duplicateQuoteAction } from "@/app/actions/quotes";

export function QuoteRowActions({ id, number }: { id: string; number: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Ações do orçamento"
        onClick={() => setOpen((value) => !value)}
        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        <MoreVertical size={16} />
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute right-0 z-30 mt-1 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-[13px] shadow-xl">
            <Link
              href={`/orcamentos/detalhe?id=${id}`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-ink-700 hover:bg-slate-50"
            >
              <Eye size={14} /> Abrir
            </Link>
            <Link
              href={`/orcamentos/pdf?id=${id}`}
              target="_blank"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-ink-700 hover:bg-slate-50"
            >
              <Eye size={14} /> Ver PDF
            </Link>
            <a
              href={`/orcamentos/pdf?id=${id}&download=1`}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-ink-700 hover:bg-slate-50"
            >
              <Download size={14} /> Baixar PDF
            </a>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                startTransition(async () => {
                  const result = await duplicateQuoteAction(id);
                  if (result.ok) router.push(`/orcamentos/detalhe?id=${result.id}`);
                });
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-ink-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Copy size={14} /> Duplicar
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!window.confirm(`Excluir o orçamento #${String(number).padStart(6, "0")}? Esta ação não pode ser desfeita.`)) {
                  return;
                }
                setOpen(false);
                startTransition(async () => {
                  await deleteQuoteAction(id);
                  router.refresh();
                });
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            >
              <Trash2 size={14} /> Excluir
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
