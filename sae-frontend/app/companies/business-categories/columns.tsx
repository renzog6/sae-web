// filepath: sae-frontend/app/companies/business-categories/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { BusinessCategory } from "@/lib/types/domain/company";
import { getActionsColumn, getActiveStatusColumn } from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getBusinessCategoryColumns({
  onEdit,
  onDelete,
  onRestore,
}: {
  onEdit: (category: BusinessCategory) => void;
  onDelete: (category: BusinessCategory) => void;
  onRestore: (category: BusinessCategory) => void;
}): ColumnDef<BusinessCategory>[] {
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
      accessorKey: "information",
      header: "Información",
      cell: ({ row }) => formatText(row.original.information),
    },
    getActiveStatusColumn<BusinessCategory>(),
    getActionsColumn<BusinessCategory>(
      (category) =>
        category.deletedAt
          ? [{ label: "Restaurar", icon: RotateCcw, onSelect: () => onRestore(category) }]
          : [
              { label: "Editar", icon: Pencil, onSelect: () => onEdit(category) },
              { label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => onDelete(category) },
            ],
      (category) => category.name,
    ),
  ];
}
