// filepath: sae-frontend/app/employees/categories/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import type { EmployeeCategory } from "@/lib/types/domain/employee";
import { getActionsColumn } from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getEmployeeCategoryColumns({
  onEdit,
}: {
  onEdit: (category: EmployeeCategory) => void;
}): ColumnDef<EmployeeCategory>[] {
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
    // Eliminar sólo desde el diálogo de edición.
    getActionsColumn<EmployeeCategory>(
      (item) => [{ label: "Editar", icon: Pencil, onSelect: () => onEdit(item) }],
      (item) => item.name,
    ),
  ];
}
