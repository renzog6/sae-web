"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import type { Company } from "@/lib/types/domain/company";
import {
  getActionsColumn,
  headerTextFilter,
  type DataTableOption,
} from "@/components/data-table";
import { formatText } from "@/lib/utils/format";

/** Columnas de la lista de empresas (modo `server`). */
export function getCompanyColumns({
  onView,
  categoryOptions,
}: {
  onView: (company: Company) => void;
  categoryOptions: DataTableOption[];
}): ColumnDef<Company>[] {
  return [
    {
      accessorKey: "name",
      header: "Nombre",
      cell: ({ row }) => (
        <span className="font-medium">{formatText(row.original.name)}</span>
      ),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "cuit",
      header: "CUIT",
      cell: ({ row }) => formatText(row.original.cuit),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "businessName",
      header: "Razón social",
      cell: ({ row }) => formatText(row.original.businessName),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "businessCategory",
      header: "Rubro",
      accessorFn: (row) => row.businessCategory?.name ?? "",
      cell: ({ row }) => formatText(row.original.businessCategory?.name),
      meta: {
        filter: { variant: "select", options: categoryOptions, multiple: false },
      },
    },
    {
      accessorKey: "information",
      header: "Info",
      enableSorting: false,
      cell: ({ row }) => formatText(row.original.information),
    },
    getActionsColumn<Company>(
      (company) => [
        { label: "Ver detalle", icon: Eye, onSelect: () => onView(company) },
      ],
      (company) => company.name,
    ),
  ];
}
