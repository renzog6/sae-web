// filepath: sae-frontend/app/equipments/models/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import type { EquipmentModel } from "@/lib/types/domain/equipment";
import {
  getActionsColumn,
  inSelectionFilter,
  type DataTableOption,
} from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

export function getEquipmentModelColumns({
  onEdit,
  typeOptions = [],
  brandOptions = [],
}: {
  onEdit: (model: EquipmentModel) => void;
  typeOptions?: DataTableOption[];
  brandOptions?: DataTableOption[];
}): ColumnDef<EquipmentModel>[] {
  return [
    {
      accessorKey: "code",
      header: "Código",
      cell: ({ row }) => formatText(row.original.code),
    },
    {
      id: "type",
      accessorFn: (model) => model.type?.name ?? "—",
      header: "Tipo",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: typeOptions } },
    },
    {
      id: "brand",
      accessorFn: (model) => model.brand?.name ?? "—",
      header: "Marca",
      filterFn: inSelectionFilter,
      meta: { filter: { variant: "select", options: brandOptions } },
    },
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => <span className="font-medium">{row.original.name}</span>,
    },
    {
      accessorKey: "year",
      header: "Año",
      meta: { align: "right" },
      cell: ({ row }) => formatText(row.original.year),
    },
    {
      accessorKey: "description",
      header: "Descripción",
      cell: ({ row }) => formatText(row.original.description),
    },
    getActionsColumn<EquipmentModel>(
      (item) => [{ label: "Editar", icon: Pencil, onSelect: () => onEdit(item) }],
      (item) => item.name,
    ),
  ];
}
