"use client";

import { ShieldAlert } from "lucide-react";
import { platformOverview } from "@/lib/platform";
import { AdminNav } from "@/components/admin/admin-nav";
import { PlatformConsole } from "@/components/admin/platform-console";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageError, PageLoading } from "@/components/ui/page-state";
import { useAsync } from "@/lib/use-async";

export default function PlataformaPage() {
  const { data, error, loading } = useAsync(platformOverview);

  if (loading && !data) return <PageLoading />;
  if (error && !data) return <PageError message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-600">Super admin</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-900">Plataforma</h1>
        <p className="mt-1 text-sm text-slate-500">
          Empresas, assinaturas e pagamentos das mensalidades. Só quem tem a permissão de super
          administrador enxerga esta tela.
        </p>
      </div>

      <AdminNav current="/admin/plataforma" />

      {!data.superAdmin ? (
        <Card className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <ShieldAlert size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-900">Área restrita</p>
            <p className="mt-1 text-xs text-slate-500">
              Sua conta não tem a permissão de super administrador. Fale com o responsável pela
              plataforma se precisar de acesso.
            </p>
            <ButtonLink href="/admin" variant="secondary" size="sm" className="mt-3">
              Voltar para configurações
            </ButtonLink>
          </div>
        </Card>
      ) : (
        <PlatformConsole data={data} />
      )}
    </div>
  );
}
