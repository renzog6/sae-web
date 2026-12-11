// filepath: sae-frontend/app/equipments/[id]/equipment-shell.tsx
"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CircleDot,
  History,
  Info,
  Paperclip,
  Pencil,
  Settings2,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useEquipments } from "@/lib/hooks/useEquipments";
import {
  equipmentStatusLabels,
  equipmentStatusVariants,
} from "@/lib/constants";
import { equipmentDisplayName } from "@/lib/utils/equipment-display";
import { cn } from "@/lib/utils";
import { useBreadcrumbLabel } from "@/components/layouts/breadcrumb-labels";

const TABS = [
  { href: "", label: "Detalle", icon: Info },
  { href: "/axle-configurator", label: "Ejes", icon: Settings2 },
  { href: "/tires", label: "Neumáticos", icon: CircleDot },
  { href: "/documents", label: "Documentos", icon: Paperclip },
  { href: "/history", label: "Historial", icon: History },
] as const;

/** Encabezado y pestañas del equipo (parte cliente de `layout.tsx`). */
export function EquipmentShell({ children }: { children: ReactNode }) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";

  const equipmentId = Number(params?.id);
  const validId = Number.isInteger(equipmentId) && equipmentId > 0;
  const base = `/equipments/${params?.id}`;

  const { useGetById } = useEquipments();
  const {
    data: equipment,
    isLoading,
    isError,
  } = useGetById(validId ? equipmentId : 0);
  // Antes de los return tempranos: los hooks van siempre en el mismo orden.
  useBreadcrumbLabel(base, equipment ? equipmentDisplayName(equipment) : undefined);

  if (validId && isLoading) return <EquipmentLayoutSkeleton />;

  if (!validId || isError || !equipment) {
    return (
      <div className="p-6">
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <Truck className="size-10 text-muted-foreground" aria-hidden />
            <h1 className="text-lg font-semibold">Equipo no encontrado</h1>
            <p className="max-w-sm text-sm text-muted-foreground">
              El equipo no existe, fue dado de baja o no se pudo cargar.
            </p>
            <Button asChild variant="outline" className="mt-2">
              <Link href="/equipments/list">
                <ArrowLeft aria-hidden />
                Volver a equipos
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const title = equipmentDisplayName(equipment);
  const subtitle = [
    equipment.type?.name,
    equipment.model?.brand?.name,
    equipment.model?.name,
    equipment.version?.name,
    equipment.year,
  ]
    .filter(Boolean)
    .join(" · ");
  // Si no tiene nombre, el título ya es la patente: no repetirla.
  const plate = equipment.licensePlate?.trim();
  const showPlate = !!plate && plate !== title;
  const isEditing = pathname === `${base}/edit`;

  return (
    <div className="flex flex-col gap-6 p-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <Link
            href="/equipments/list"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Equipos
          </Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight">
              {title}
            </h1>
            <Badge variant={equipmentStatusVariants[equipment.status]}>
              {equipmentStatusLabels[equipment.status]}
            </Badge>
          </div>
          {(subtitle || showPlate) && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              {subtitle && <span>{subtitle}</span>}
              {showPlate && (
                <span className="inline-flex items-center rounded border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-xs font-medium tracking-wider text-foreground uppercase">
                  <span className="sr-only">Patente </span>
                  {plate}
                </span>
              )}
            </p>
          )}
        </div>
        {isAdmin && !isEditing && (
          <Button asChild variant="outline" className="shrink-0">
            <Link href={`${base}/edit`}>
              <Pencil aria-hidden />
              Editar
            </Link>
          </Button>
        )}
      </header>

      {!isEditing && (
        <nav aria-label="Secciones del equipo" className="-mt-2 border-b">
          <ul className="-mb-px flex gap-1 overflow-x-auto">
            {TABS.map(({ href, label, icon: Icon }) => {
              const to = `${base}${href}`;
              const active = href ? pathname.startsWith(to) : pathname === to;
              return (
                <li key={label}>
                  <Link
                    href={to}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
                      "focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <section>{children}</section>
    </div>
  );
}

function EquipmentLayoutSkeleton() {
  return (
    <div className="flex flex-col gap-6 p-6" aria-busy="true">
      <span className="sr-only">Cargando equipo…</span>
      <div className="space-y-2">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="flex gap-4 border-b pb-3">
        {TABS.map((t) => (
          <Skeleton key={t.label} className="h-5 w-20" />
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
    </div>
  );
}
