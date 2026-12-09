// filepath: sae-frontend/app/tires/recaps/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { TireRecap } from "@/lib/types/domain/tire";
import type { DataTableOption } from "@/components/data-table";
import {
  formatDate,
  formatKm,
  formatMoney,
  formatText,
  toNumber,
} from "@/lib/utils/format";
import { getTireIdentityColumns } from "../_shared/tire-columns";

export function getTireRecapColumns(
  options: { brandOptions?: DataTableOption[]; sizeOptions?: DataTableOption[] } = {},
): ColumnDef<TireRecap>[] {
  return [
    ...getTireIdentityColumns<TireRecap>(options),
    {
      accessorKey: "recapDate",
      header: "Fecha",
      cell: ({ row }) => formatDate(row.original.recapDate),
    },
    {
      accessorKey: "recapNumber",
      header: "N° de recapado",
      meta: { align: "right" },
    },
    {
      accessorKey: "recapType",
      header: "Tipo",
      cell: ({ row }) => formatText(row.original.recapType),
    },
    {
      accessorKey: "provider",
      header: "Proveedor",
      cell: ({ row }) => formatText(row.original.provider),
    },
    {
      id: "kmAtRecap",
      accessorFn: (row) => toNumber(row.kmAtRecap),
      header: "Km al recapar",
      meta: { align: "right" },
      cell: ({ getValue }) => formatKm(getValue<number | null>()),
    },
    {
      id: "cost",
      accessorFn: (row) => toNumber(row.cost),
      header: "Costo",
      meta: { align: "right" },
      cell: ({ getValue }) => formatMoney(getValue<number | null>()),
    },
    {
      accessorKey: "notes",
      header: "Notas",
      cell: ({ row }) => (
        <span className="text-muted-foreground">{formatText(row.original.notes)}</span>
      ),
    },
  ];
}
