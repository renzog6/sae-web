// filepath: sae-frontend/app/employees/positions/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import type { EmployeePosition } from "@/lib/types/domain/employee";
import { getActionsColumn } from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getEmployeePositionColumns({
  onEdit,
}: {
  onEdit: (position: EmployeePosition) => void;
}): ColumnDef<EmployeePosition>[] {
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
    getActionsColumn<EmployeePosition>(
      (item) => [{ label: "Editar", icon: Pencil, onSelect: () => onEdit(item) }],
      (item) => item.name,
    ),
  ];
}
