// filepath: sae-frontend/app/equipments/types/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import type { EquipmentType } from "@/lib/types/domain/equipment";
import {
  getActionsColumn,
  inSelectionFilter,
  type DataTableOption,
} from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getEquipmentTypeColumns({
  onEdit,
  categoryOptions = [],
}: {
  onEdit: (type: EquipmentType) => void;
  categoryOptions?: DataTableOption[];
}): ColumnDef<EquipmentType>[] {
  return [
    {
      accessorKey: "code",
      header: "Código",
      cell: ({ row }) => formatText(row.original.code),
    },
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      id: "category",
      accessorFn: (type) => type.category?.name ?? "—",
      header: "Categoría",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: categoryOptions } },
    },
    {
      accessorKey: "description",
      header: "Descripción",
      cell: ({ row }) => formatText(row.original.description),
    },
    getActionsColumn<EquipmentType>(
      (item) => [{ label: "Editar", icon: Pencil, onSelect: () => onEdit(item) }],
      (item) => item.name,
    ),
  ];
}
