import { listCategories, listServicesAdmin } from "@/lib/admin";
import { AdminNav } from "@/components/admin/admin-nav";
import { ServiceManager } from "@/components/admin/service-manager";

export const dynamic = "force-dynamic";

export default async function ServicosPage() {
  const [services, categories] = await Promise.all([listServicesAdmin(), listCategories("SERVICE")]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Administração</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Serviços</h1>
        <p className="mt-1 text-sm text-slate-500">
          Mão de obra de instalação, manutenção e higienização. {services.length} cadastrado(s).
        </p>
      </div>

      <AdminNav current="/admin/servicos" />
      <ServiceManager services={services} categories={categories} />
    </div>
  );
}
