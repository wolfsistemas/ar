"use client";

import { listCategories } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { CategoryManager } from "@/components/admin/category-manager";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function CategoriasPage() {
  const { data, error, loading } = useAsync(async () => {
    const [productCategories, serviceCategories] = await Promise.all([
      listCategories("PRODUCT"),
      listCategories("SERVICE"),
    ]);
    return { productCategories, serviceCategories };
  });

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Categorias</h1>
        <p className="mt-1 text-sm text-slate-500">Organize o catálogo por grupos para achar tudo rápido.</p>
      </div>

      <AdminNav current="/admin/categorias" />

      <div className="grid gap-3 lg:grid-cols-2">
        <CategoryManager
          kind="PRODUCT"
          title="Categorias de produtos"
          description="Ex.: Tubulação, Elétrica, Fixação, Refrigerantes."
          categories={data.productCategories}
        />
        <CategoryManager
          kind="SERVICE"
          title="Categorias de serviços"
          description="Ex.: Instalação, Higienização, Manutenção, Elétrica."
          categories={data.serviceCategories}
        />
      </div>
    </div>
  );
}
