// filepath: sae-frontend/app/tires/inspections/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { TireInspection } from "@/lib/types/domain/tire";
import type { DataTableOption } from "@/components/data-table";
import { formatDate, formatNumber, formatText, toNumber } from "@/lib/utils/format";
import { getTireIdentityColumns } from "../_shared/tire-columns";

export function getTireInspectionColumns(
  options: { brandOptions?: DataTableOption[]; sizeOptions?: DataTableOption[] } = {},
): ColumnDef<TireInspection>[] {
  return [
    ...getTireIdentityColumns<TireInspection>(options),
    {
      accessorKey: "inspectionDate",
      header: "Fecha",
      cell: ({ row }) => formatDate(row.original.inspectionDate),
    },
    {
      id: "pressure",
      accessorFn: (row) => toNumber(row.pressure),
      header: "Presión (PSI)",
      meta: { align: "right" },
      cell: ({ getValue }) => formatNumber(getValue<number | null>()),
    },
    {
      id: "treadDepth",
      accessorFn: (row) => toNumber(row.treadDepth),
      header: "Profundidad (mm)",
      meta: { align: "right" },
      cell: ({ getValue }) => formatNumber(getValue<number | null>(), { decimals: 1 }),
    },
    {
      accessorKey: "observation",
      header: "Observaciones",
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {formatText(row.original.observation)}
        </span>
      ),
    },
  ];
}
