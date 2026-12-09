// filepath: sae-frontend/app/tires/_shared/tire-columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { Tire } from "@/lib/types/domain/tire";
import { inSelectionFilter, type DataTableOption } from "@/components/data-table";

/** Columnas del neumático (serie, marca, modelo, medida) para los historiales. */
export function getTireIdentityColumns<TData extends { tire?: Tire | null }>(
  options: { brandOptions?: DataTableOption[]; sizeOptions?: DataTableOption[] } = {},
): ColumnDef<TData>[] {
  return [
    {
      id: "serialNumber",
      accessorFn: (row) => row.tire?.serialNumber ?? "",
      header: "N° de serie",
      cell: ({ getValue }) => (
        <span className="font-medium">{getValue<string>() || "—"}</span>
      ),
    },
    {
      id: "brand",
      accessorFn: (row) => row.tire?.model?.brand?.name ?? "—",
      header: "Marca",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: options.brandOptions ?? [] } },
    },
    {
      id: "model",
      accessorFn: (row) => row.tire?.model?.name ?? "—",
      header: "Modelo",
    },
    {
      id: "size",
      accessorFn: (row) => row.tire?.model?.size?.mainCode ?? "—",
      header: "Medida",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: options.sizeOptions ?? [] } },
    },
  ];
}

/** Opciones únicas y ordenadas a partir de los datos cargados. */
export function optionsFrom<T>(rows: T[], pick: (row: T) => string | null | undefined) {
  return Array.from(new Set(rows.map((r) => pick(r) ?? "—")))
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }))
    .map((value) => ({ label: value, value }));
}
