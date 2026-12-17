"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import type { Company } from "@/lib/types/domain/company";
import {
  getActionsColumn,
  headerTextFilter,
  type DataTableOption,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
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
        <span className="flex items-center gap-2">
          <span className="font-medium">{formatText(row.original.name)}</span>
          {row.original.isOwn && <Badge variant="secondary">Propia</Badge>}
        </span>
      ),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "isOwn",
      header: "Tipo",
      accessorFn: (row) => (row.isOwn ? "true" : "false"),
      enableSorting: false,
      cell: ({ row }) => (row.original.isOwn ? "Propia" : "Tercero"),
      meta: {
        filter: {
          variant: "select",
          options: [
            { value: "true", label: "Propias" },
            { value: "false", label: "Terceros" },
          ],
          multiple: false,
        },
      },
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
      accessorFn: (row) =>
        (row.businessCategories ?? []).map((c) => c.name).join(", "),
      enableSorting: false,
      cell: ({ row }) => {
        const categories = row.original.businessCategories ?? [];
        if (!categories.length) return formatText(null);
        const shown = categories.slice(0, 2);
        const rest = categories.length - shown.length;
        return (
          <span className="flex flex-wrap items-center gap-1">
            {shown.map((c) => (
              <Badge key={c.id} variant="secondary">
                {c.name}
              </Badge>
            ))}
            {rest > 0 && (
              <Badge
                variant="outline"
                title={categories.slice(2).map((c) => c.name).join(", ")}
              >
                +{rest}
              </Badge>
            )}
          </span>
        );
      },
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
