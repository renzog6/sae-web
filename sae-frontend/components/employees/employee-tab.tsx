"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/treasury/treasury-ui";

/**
 * Piezas comunes de las pestañas del detalle de empleado. Cada pestaña arma
 * sus recuadros con `PanelCard`, y muestra error y vacío con `QueryErrorState`
 * y `EmptyState` (de `@/components/treasury/treasury-ui`).
 */

/** Recuadro de carga con la forma de un `PanelCard`. */
export function TabSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <Card aria-busy="true" aria-label="Cargando">
      <CardHeader className="space-y-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </CardHeader>
      <CardContent className="space-y-3">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

/** Aviso para usuarios sin permiso de administrador. */
export function AdminOnlyState({ what }: { what: string }) {
  return <EmptyState>{what} sólo está disponible para administradores.</EmptyState>;
}
