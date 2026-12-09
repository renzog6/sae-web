// filepath: sae-frontend/app/settings/locations/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Trash2 } from "lucide-react";
import type { City } from "@/lib/types/shared/location";
import { getActionsColumn, inSelectionFilter, type DataTableOption } from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getCityColumns({
  onEdit,
  onDelete,
  provinceOptions = [],
}: {
  onEdit: (city: City) => void;
  onDelete: (city: City) => void;
  provinceOptions?: DataTableOption[];
}): ColumnDef<City>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: "postalCode",
      header: "Código postal",
      cell: ({ row }) => formatText(row.original.postalCode),
    },
    {
      id: "province",
      accessorFn: (city) => city.province?.name ?? String(city.provinceId),
      header: "Provincia",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: provinceOptions } },
    },
    getActionsColumn<City>(
      (city) => [
        { label: "Editar", icon: Pencil, onSelect: () => onEdit(city) },
        { label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => onDelete(city) },
      ],
      (city) => city.name,
    ),
  ];
}
