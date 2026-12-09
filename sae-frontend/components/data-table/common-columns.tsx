// filepath: sae-frontend/components/data-table/common-columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";
import { inSelectionFilter } from "./types";

interface ActiveRecord {
  isActive?: boolean | null;
  deletedAt?: string | null;
}

export const ACTIVE_STATUS_OPTIONS = [
  { label: "Activo", value: "Activo" },
  { label: "Inactivo", value: "Inactivo" },
];

/**
 * Columna "Estado" (Activo/Inactivo) con filtro de selección. Marca además los
 * registros eliminados.
 */
export function getActiveStatusColumn<TData extends ActiveRecord>(): ColumnDef<TData> {
  return {
    id: "status",
    accessorFn: (row) => (row.isActive ? "Activo" : "Inactivo"),
    header: "Estado",
    filterFn: inSelectionFilter,
    meta: { filter: { variant: "select", options: ACTIVE_STATUS_OPTIONS } },
    cell: ({ row }) => {
      const { isActive, deletedAt } = row.original;
      return (
        <span className="inline-flex items-center gap-1.5">
          <Badge
            variant="outline"
            className={
              isActive
                ? "border-green-600/30 bg-green-500/10 text-green-700 dark:text-green-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }
          >
            {isActive ? "Activo" : "Inactivo"}
          </Badge>
          {deletedAt && (
            <span className="text-xs text-muted-foreground">Eliminado</span>
          )}
        </span>
      );
    },
  };
}
