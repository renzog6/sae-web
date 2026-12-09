// filepath: sae-frontend/app/tires/models/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import type { TireModel } from "@/lib/types/domain/tire";
import {
  getActionsColumn,
  inSelectionFilter,
  type DataTableOption,
} from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getTireModelColumns({
  onEdit,
  brandOptions = [],
  sizeOptions = [],
}: {
  onEdit: (model: TireModel) => void;
  brandOptions?: DataTableOption[];
  sizeOptions?: DataTableOption[];
}): ColumnDef<TireModel>[] {
  return [
    {
      accessorKey: "name",
      header: "Modelo",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      id: "brand",
      accessorFn: (model) => model.brand?.name ?? "—",
      header: "Marca",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: brandOptions } },
    },
    {
      id: "size",
      accessorFn: (model) => model.size?.mainCode ?? "—",
      header: "Medida",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: sizeOptions } },
    },
    {
      accessorKey: "loadIndex",
      header: "Índice de carga",
      meta: { align: "right" },
      cell: ({ row }) => formatText(row.original.loadIndex),
    },
    {
      accessorKey: "speedSymbol",
      header: "Velocidad",
      cell: ({ row }) => formatText(row.original.speedSymbol),
    },
    {
      accessorKey: "plyRating",
      header: "Capas",
      cell: ({ row }) => formatText(row.original.plyRating),
    },
    {
      accessorKey: "treadPattern",
      header: "Dibujo",
      cell: ({ row }) => formatText(row.original.treadPattern),
    },
    {
      accessorKey: "information",
      header: "Información",
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {formatText(row.original.information)}
        </span>
      ),
    },
    getActionsColumn<TireModel>(
      (item) => [{ label: "Editar", icon: Pencil, onSelect: () => onEdit(item) }],
      (item) => item.name,
    ),
  ];
}
