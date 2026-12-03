"use client";

import { listKitsAdmin, listProductsAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { KitManager } from "@/components/admin/kit-manager";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function KitsPage() {
  const { data, error, loading } = useAsync(async () => {
    const [kits, products] = await Promise.all([listKitsAdmin(), listProductsAdmin()]);
    return { kits, products };
  });

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Kits de tubulação</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cada kit define quantos metros de cada produto entram por metro de linha frigorígena.
        </p>
      </div>

      <AdminNav current="/admin/kits" />
      <KitManager
        kits={data.kits}
        products={data.products.filter((product) => product.active).map((p) => ({ id: p.id, name: p.name, unit: p.unit }))}
      />
    </div>
  );
}
