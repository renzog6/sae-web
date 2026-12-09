// filepath: sae-frontend/app/equipments/categories/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import type { EquipmentCategory } from "@/lib/types/domain/equipment";
import { getActionsColumn } from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getEquipmentCategoryColumns({
  onEdit,
}: {
  onEdit: (category: EquipmentCategory) => void;
}): ColumnDef<EquipmentCategory>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: "code",
      header: "Código",
      cell: ({ row }) => formatText(row.original.code),
    },
    {
      accessorKey: "description",
      header: "Descripción",
      cell: ({ row }) => formatText(row.original.description),
    },
    // Eliminar sólo desde el diálogo de edición.
    getActionsColumn<EquipmentCategory>(
      (item) => [{ label: "Editar", icon: Pencil, onSelect: () => onEdit(item) }],
      (item) => item.name,
    ),
  ];
}
