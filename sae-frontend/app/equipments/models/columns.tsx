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
      id: "versions",
      accessorFn: (model) =>
        (model.versions ?? []).map((v) => v.name).join(", "),
      header: "Versiones",
      cell: ({ row }) => {
        const versions = row.original.versions ?? [];
        if (!versions.length)
          return <span className="text-muted-foreground">—</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {versions.map((v) => (
              <span
                key={v.id}
                className="rounded-md border px-1.5 py-0.5 text-xs"
              >
                {v.name}
              </span>
            ))}
          </div>
        );
      },
    },
    {
      id: "equipmentCount",
      accessorFn: (model) => model._count?.equipment ?? 0,
      header: "Equipos",
      meta: { align: "right" },
      cell: ({ row }) => (
        <span className="tabular-nums">
          {row.original._count?.equipment ?? 0}
        </span>
      ),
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
