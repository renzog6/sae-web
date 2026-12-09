// filepath: sae-frontend/app/settings/brands/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Trash2 } from "lucide-react";
import type { Brand } from "@/lib/types/shared/catalogs";
import { getActionsColumn } from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getBrandColumns({
  onEdit,
  onDelete,
}: {
  onEdit: (brand: Brand) => void;
  onDelete: (brand: Brand) => void;
}): ColumnDef<Brand>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    { accessorKey: "code", header: "Código" },
    {
      accessorKey: "information",
      header: "Información",
      cell: ({ row }) => formatText(row.original.information),
    },
    getActionsColumn<Brand>(
      (brand) => [
        { label: "Editar", icon: Pencil, onSelect: () => onEdit(brand) },
        { label: "Eliminar", icon: Trash2, destructive: true, onSelect: () => onDelete(brand) },
      ],
      (brand) => brand.name,
    ),
  ];
}
