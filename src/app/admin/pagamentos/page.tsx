import { listPaymentMethodsAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { PaymentManager } from "@/components/admin/payment-manager";

export const dynamic = "force-dynamic";

export default async function PagamentosPage() {
  const methods = await listPaymentMethodsAdmin();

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
