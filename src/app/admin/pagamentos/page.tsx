"use client";

import { listPaymentMethodsAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { PaymentManager } from "@/components/admin/payment-manager";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function PagamentosPage() {
  const { data: methods, error, loading } = useAsync(listPaymentMethodsAdmin);

  if (loading && !methods) return <PageLoading />;
  if (error && !methods) return <PageError message={error} />;
  if (!methods) return null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Formas de pagamento</h1>
        <p className="mt-1 text-sm text-slate-500">
          Aparecem no orçamento e no PDF. O técnico escolhe a forma na hora de finalizar.
        </p>
      </div>

      <AdminNav current="/admin/pagamentos" />
      <PaymentManager methods={methods} />
    </div>
  );
}
