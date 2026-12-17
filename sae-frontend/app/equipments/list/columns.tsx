"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import type { Equipment } from "@/lib/types/domain/equipment";
import {
  getActionsColumn,
  headerTextFilter,
  optionsFromLabels,
  type DataTableOption,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { equipmentStatusLabels } from "@/lib/constants/equipment.constants";
import { formatText } from "@/lib/utils/format";

const STATUS_OPTIONS = optionsFromLabels(equipmentStatusLabels);

/**
 * Columnas de la lista de equipos (modo `server`). Los `id` coinciden con la
 * lista blanca de `sortBy` del backend; los filtros se traducen en la página.
 */
export function getEquipmentColumns({
  onView,
  categoryOptions,
  typeOptions,
  showCompany = false,
}: {
  onView: (equipment: Equipment) => void;
  categoryOptions: DataTableOption[];
  typeOptions: DataTableOption[];
  /** Con "Todas las empresas" activa: muestra el titular de cada equipo. */
  showCompany?: boolean;
}): ColumnDef<Equipment>[] {
  return [
    {
      accessorKey: "internalCode",
      header: "Código",
      cell: ({ row }) => (
        <span className="font-medium">{formatText(row.original.internalCode)}</span>
      ),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => formatText(row.original.name),
      meta: { filter: headerTextFilter() },
    },
    ...(showCompany
      ? [
          {
            id: "company",
            header: "Titular",
            accessorFn: (row: Equipment) => row.company?.name ?? "",
            cell: ({ row }: { row: { original: Equipment } }) =>
              formatText(row.original.company?.name),
          } satisfies ColumnDef<Equipment>,
        ]
      : []),
    {
      id: "type",
      header: "Tipo",
      accessorFn: (row) => row.type?.name ?? "",
      cell: ({ row }) => formatText(row.original.type?.name),
      meta: {
        filter: { variant: "select", options: typeOptions, multiple: false },
      },
    },
    {
      id: "category",
      header: "Categoría",
      accessorFn: (row) => row.category?.name ?? "",
      cell: ({ row }) => formatText(row.original.category?.name),
      meta: {
        filter: { variant: "select", options: categoryOptions, multiple: false },
      },
    },
    {
      accessorKey: "year",
      header: "Año",
      cell: ({ row }) => formatText(row.original.year),
      meta: { align: "right" },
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
      id: "version",
      header: "Versión",
      accessorFn: (row) => row.version?.name ?? "",
      cell: ({ row }) => formatText(row.original.version?.name),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "chassis",
      header: "Chasis",
      cell: ({ row }) => formatText(row.original.chassis),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "engine",
      header: "Motor",
      cell: ({ row }) => formatText(row.original.engine),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "licensePlate",
      header: "Patente",
      cell: ({ row }) => formatText(row.original.licensePlate),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "status",
      header: "Estado",
      cell: ({ row }) => (
        <Badge variant={row.original.status === "ACTIVE" ? "default" : "secondary"}>
          {equipmentStatusLabels[row.original.status] ?? row.original.status}
        </Badge>
      ),
      meta: {
        filter: { variant: "select", options: STATUS_OPTIONS, multiple: false },
      },
    },
    {
      accessorKey: "description",
      header: "Descripción",
      enableSorting: false,
      cell: ({ row }) => formatText(row.original.description),
    },
    {
      accessorKey: "observation",
      header: "Observación",
      enableSorting: false,
      cell: ({ row }) => formatText(row.original.observation),
    },
    getActionsColumn<Equipment>(
      (item) => [{ label: "Ver detalle", icon: Eye, onSelect: () => onView(item) }],
      (item) => item.name || item.internalCode || `equipo ${item.id}`,
    ),
  ];
}
