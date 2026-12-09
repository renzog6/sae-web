"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import type { Tire } from "@/lib/types/domain/tire";
import {
  getActionsColumn,
  headerTextFilter,
  optionsFromLabels,
  type DataTableOption,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { tireStatusLabels } from "@/lib/constants/tire.constants";
import { formatDate, formatKm, formatText } from "@/lib/utils/format";

const STATUS_OPTIONS = optionsFromLabels(tireStatusLabels);

/** Columnas de la lista de neumáticos (modo `server`). */
export function getTireColumns({
  onView,
  sizeOptions,
}: {
  onView: (tire: Tire) => void;
  sizeOptions: DataTableOption[];
}): ColumnDef<Tire>[] {
  return [
    {
      accessorKey: "serialNumber",
      header: "N° de serie",
      cell: ({ row }) => (
        <span className="font-medium">{formatText(row.original.serialNumber)}</span>
      ),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "brand",
      header: "Marca",
      accessorFn: (row) => row.model?.brand?.name ?? "",
      cell: ({ row }) => formatText(row.original.model?.brand?.name),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "model",
      header: "Modelo",
      accessorFn: (row) => row.model?.name ?? "",
      cell: ({ row }) => formatText(row.original.model?.name),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "size",
      header: "Medida",
      accessorFn: (row) => row.model?.size?.mainCode ?? "",
      cell: ({ row }) => formatText(row.original.model?.size?.mainCode),
      meta: {
        filter: { variant: "select", options: sizeOptions, multiple: false },
      },
    },
    {
      accessorKey: "position",
      header: "Posición",
      enableSorting: false,
      cell: ({ row }) => formatText(row.original.position),
    },
    {
      accessorKey: "status",
      header: "Estado",
      cell: ({ row }) => (
        <Badge variant={row.original.status === "IN_USE" ? "default" : "secondary"}>
          {tireStatusLabels[row.original.status] ?? row.original.status}
        </Badge>
      ),
      meta: {
        filter: { variant: "select", options: STATUS_OPTIONS, multiple: false },
      },
    },
    {
      accessorKey: "totalKm",
      header: "Km totales",
      cell: ({ row }) => formatKm(row.original.totalKm),
      meta: { align: "right" },
    },
    {
      accessorKey: "createdAt",
      header: "Alta",
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    getActionsColumn<Tire>(
      (tire) => [{ label: "Ver / editar", icon: Eye, onSelect: () => onView(tire) }],
      (tire) => `neumático ${tire.serialNumber}`,
    ),
  ];
}
