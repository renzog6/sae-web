// filepath: sae-frontend/app/tires/rotations/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { TireRotation } from "@/lib/types/domain/tire";
import type { DataTableOption } from "@/components/data-table";
import { formatDate, formatKm, formatText, toNumber } from "@/lib/utils/format";
import { getTireIdentityColumns } from "../_shared/tire-columns";

const equipmentLabel = (id?: number | null) => (id ? `EQ-${id}` : "—");

export function getTireRotationColumns(
  options: { brandOptions?: DataTableOption[]; sizeOptions?: DataTableOption[] } = {},
): ColumnDef<TireRotation>[] {
  return [
    ...getTireIdentityColumns<TireRotation>(options),
    {
      accessorKey: "rotationDate",
      header: "Fecha",
      cell: ({ row }) => formatDate(row.original.rotationDate),
    },
    {
      accessorKey: "fromPosition",
      header: "Posición anterior",
      cell: ({ row }) => formatText(row.original.fromPosition),
    },
    {
      accessorKey: "toPosition",
      header: "Nueva posición",
      cell: ({ row }) => formatText(row.original.toPosition),
    },
    {
      id: "kmAtRotation",
      accessorFn: (row) => toNumber(row.kmAtRotation),
      header: "Km al rotar",
      meta: { align: "right" },
      cell: ({ getValue }) => formatKm(getValue<number | null>()),
    },
    {
      id: "fromEquipment",
      accessorFn: (row) => equipmentLabel(row.fromEquipmentId),
      header: "Equipo anterior",
    },
    {
      id: "toEquipment",
      accessorFn: (row) => equipmentLabel(row.toEquipmentId),
      header: "Nuevo equipo",
    },
  ];
}
