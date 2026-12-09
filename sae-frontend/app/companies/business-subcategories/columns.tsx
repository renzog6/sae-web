// filepath: sae-frontend/app/companies/business-subcategories/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { BusinessSubCategory } from "@/lib/types/domain/company";
import {
  getActionsColumn,
  getActiveStatusColumn,
  inSelectionFilter,
  type DataTableOption,
} from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getBusinessSubcategoryColumns({
  onEdit,
  onDelete,
  onRestore,
  categoryOptions = [],
}: {
  onEdit: (subcategory: BusinessSubCategory) => void;
  onDelete: (subcategory: BusinessSubCategory) => void;
  onRestore: (subcategory: BusinessSubCategory) => void;
  categoryOptions?: DataTableOption[];
}): ColumnDef<BusinessSubCategory>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      id: "category",
      accessorFn: (sub) => sub.businessCategory?.name ?? "—",
      header: "Categoría",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: categoryOptions } },
    },
    {
      accessorKey: "description",
      header: "Descripción",
      cell: ({ row }) => formatText(row.original.description),
    },
    getActiveStatusColumn<BusinessSubCategory>(),
    getActionsColumn<BusinessSubCategory>(
      (sub) =>
        sub.deletedAt
          ? [{ label: "Restaurar", icon: RotateCcw, onSelect: () => onRestore(sub) }]
          : [
              { label: "Editar", icon: Pencil, onSelect: () => onEdit(sub) },
              { label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => onDelete(sub) },
            ],
      (sub) => sub.name,
    ),
  ];
}
