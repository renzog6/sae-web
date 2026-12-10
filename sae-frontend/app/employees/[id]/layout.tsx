// filepath: sae-frontend/app/employees/[id]/layout.tsx
"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  User,
  Edit,
  History,
  FileText,
  Calendar,
  Wallet,
} from "lucide-react";
import { useEmployees } from "@/lib/hooks/useEmployees";
import { useEmployeeId, useIsAdmin } from "@/lib/hooks/useEmployeeId";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorState } from "@/components/treasury/treasury-ui";
import { employeeStatusLabels } from "@/lib/constants";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "", label: "Detalle", icon: User },
  { href: "/edit", label: "Editar", icon: Edit, adminOnly: true },
  { href: "/history", label: "Historial", icon: History },
  { href: "/documents", label: "Documentos", icon: FileText },
  { href: "/vacations", label: "Vacaciones", icon: Calendar },
  { href: "/account", label: "Cuenta corriente", icon: Wallet, adminOnly: true },
];

export default function EmployeeLayout({ children }: { children: ReactNode }) {
  const id = useEmployeeId();
  const pathname = usePathname();
  const { data: employee, isLoading, error } = useEmployees().useGetById(id);
  const { isAdmin } = useIsAdmin();
  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin);
  const basePath = `/employees/${id}`;

  if (!id || error || (!isLoading && !employee)) {
    return (
      <div className="mx-auto max-w-xl space-y-4 p-6">
        {error ? (
          <QueryErrorState error={error} />
        ) : (
          <p className="text-sm text-muted-foreground">
            No se encontró el empleado.
          </p>
        )}
        <Button asChild variant="outline">
          <Link href="/employees/list">Volver al listado</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-6 md:flex-row md:items-start">
      <Card className="w-full md:sticky md:top-6 md:w-64 md:shrink-0">
        <CardHeader className="pb-4">
          {employee ? (
            <>
              <CardTitle className="text-xl">
                {employee.person?.lastName}, {employee.person?.firstName}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {employee.position?.name ?? "Sin puesto"}
              </p>
              <p className="text-xs text-muted-foreground">
                Legajo {employee.employeeCode ?? `#${employee.id}`} ·{" "}
                {employeeStatusLabels[employee.status] ?? employee.status}
              </p>
            </>
          ) : (
            <div className="space-y-2">
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          )}
        </CardHeader>
        <CardContent className="pt-0">
          <nav aria-label="Secciones del empleado" className="flex flex-col gap-1">
            {visibleNavItems.map((item) => {
              const href = `${basePath}${item.href}`;
              const active = pathname === href;
              return (
                <Button
                  key={item.href}
                  variant={active ? "secondary" : "ghost"}
                  className={cn("h-9 justify-start px-3", active && "font-semibold")}
                  asChild
                >
                  <Link href={href} aria-current={active ? "page" : undefined}>
                    <item.icon className="mr-2 h-4 w-4" />
                    {item.label}
                  </Link>
                </Button>
              );
            })}
          </nav>
        </CardContent>
      </Card>

      {/* Cada pestaña arma sus recuadros con PanelCard; el layout sólo aporta la separación. */}
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
