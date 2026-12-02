"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Snowflake, FilePlus2, FileText, Settings, Wrench, LayoutDashboard } from "lucide-react";
import { cn } from "@/lib/cn";
import { logoutAction } from "@/server/actions/auth";

const nav = [
  { href: "/", label: "Início", icon: LayoutDashboard },
  { href: "/orcamentos/novo", label: "Novo", icon: FilePlus2 },
  { href: "/orcamentos", label: "Orçamentos", icon: FileText },
  { href: "/admin", label: "Admin", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-7xl flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm">
              <Snowflake size={18} strokeWidth={2.2} />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-semibold tracking-tight text-ink-900">ClimaOrça</span>
              <span className="mt-0.5 text-[10px] font-medium uppercase tracking-widest text-brand-600">
                Orçamentos A/C
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href.split("/").slice(0, 2).join("/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active ? "bg-brand-50 text-brand-800" : "text-ink-600 hover:bg-slate-100",
                  )}
                >
                  <item.icon size={16} />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <button
            onClick={() => logoutAction()}
            className="hidden md:inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-[13px] font-medium text-slate-600 hover:bg-slate-100"
          >
            Sair
          </button>
          <Link
            href="/orcamentos/novo"
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-brand-700 px-3 text-[13px] font-semibold text-white shadow-sm hover:bg-brand-800 md:hidden"
          >
            <Wrench size={15} /> Novo
          </Link>
        </div>
      </header>

      <main className="flex-1 px-4 pb-24 pt-4 sm:px-6 sm:pb-10">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          {nav.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href.split("/").slice(0, 2).join("/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium",
                  active ? "text-brand-700" : "text-slate-500",
                )}
              >
                <item.icon size={19} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
