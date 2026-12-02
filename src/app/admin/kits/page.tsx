import { listKitsAdmin, listProductsAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { KitManager } from "@/components/admin/kit-manager";

export const dynamic = "force-dynamic";

export default async function KitsPage() {
  const [kits, products] = await Promise.all([listKitsAdmin(), listProductsAdmin()]);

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
        kits={kits}
        products={products.filter((product) => product.active).map((p) => ({ id: p.id, name: p.name, unit: p.unit }))}
      />
    </div>
  );
}
