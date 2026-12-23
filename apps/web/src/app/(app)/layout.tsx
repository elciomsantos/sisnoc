import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/dashboard", label: "Visao geral" },
  { href: "/equipment", label: "Equipamentos" },
  { href: "/incidents", label: "Incidentes" },
  { href: "/maintenance", label: "Manutencao" },
  { href: "/admin/users", label: "Admin · Usuarios" },
  { href: "/tv", label: "Painel TV" },
] as const;

/**
 * Shell operacional (SPEC-07). RBAC de menu por papel entra na Fase 6
 * (lib/rbac.ts); a autorizacao real e sempre no backend.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="w-56 shrink-0 border-r border-slate-800 bg-slate-900 p-4">
        <p className="mb-4 text-lg font-bold">NOC</p>
        <nav className="flex flex-col gap-1">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <section className="min-w-0 flex-1 p-6">{children}</section>
    </div>
  );
}
