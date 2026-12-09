// filepath: sae-frontend/app/settings/units/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import type { Unit } from "@/lib/types/shared/catalogs";
import { getActionsColumn, getActiveStatusColumn } from "@/components/data-table";

export function getUnitColumns({
  onEdit,
  onDelete,
  onRestore,
}: {
  onEdit: (unit: Unit) => void;
  onDelete: (unit: Unit) => void;
  onRestore: (unit: Unit) => void;
}): ColumnDef<Unit>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    { accessorKey: "abbreviation", header: "Abreviatura" },
    getActiveStatusColumn<Unit>(),
    getActionsColumn<Unit>(
      (unit) =>
        unit.deletedAt
          ? [{ label: "Restaurar", icon: RotateCcw, onSelect: () => onRestore(unit) }]
          : [
              { label: "Editar", icon: Pencil, onSelect: () => onEdit(unit) },
              { label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => onDelete(unit) },
            ],
      (unit) => unit.name,
    ),
  ];
}
