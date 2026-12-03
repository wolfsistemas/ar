"use client";

import { listCategories, listProductsAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { ProductManager } from "@/components/admin/product-manager";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function ProdutosPage() {
  const { data, error, loading } = useAsync(async () => {
    const [products, categories] = await Promise.all([listProductsAdmin(), listCategories("PRODUCT")]);
    return { products, categories };
  });

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Produtos</h1>
        <p className="mt-1 text-sm text-slate-500">
          Materiais que entram nos orçamentos. {data.products.length} cadastrado(s).
        </p>
      </div>

      <AdminNav current="/admin/produtos" />
      <ProductManager products={data.products} categories={data.categories} />
    </div>
  );
}
