import Link from "next/link";
import { cn } from "@/lib/cn";

const sections = [
  { href: "/admin", label: "Visão geral" },
  { href: "/admin/empresa", label: "Empresa" },
  { href: "/admin/produtos", label: "Produtos" },
  { href: "/admin/servicos", label: "Serviços" },
  { href: "/admin/categorias", label: "Categorias" },
  { href: "/admin/perguntas", label: "Perguntas & regras" },
  { href: "/admin/kits", label: "Kits de tubulação" },
  { href: "/admin/pagamentos", label: "Pagamentos" },
  { href: "/admin/template", label: "Modelo do PDF" },
];

export function AdminNav({ current }: { current: string }) {
  return (
    <div className="flex gap-1.5 overflow-x-auto pb-1">
      {sections.map((section) => {
        const active = current === section.href;
        return (
          <Link
            key={section.href}
            href={section.href}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors",
              active
                ? "bg-brand-700 text-white"
                : "bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50",
            )}
          >
            {section.label}
          </Link>
        );
      })}
    </div>
  );
}
