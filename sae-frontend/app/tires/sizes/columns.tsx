// filepath: sae-frontend/app/tires/sizes/columns.tsx
"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Plus } from "lucide-react";
import type { TireSize } from "@/lib/types/domain/tire";
import { Badge } from "@/components/ui/badge";
import { getActionsColumn } from "@/components/data-table";
import { formatNumber, formatText, toNumber } from "@/lib/utils/format";

export function getTireSizeColumns({
  onEdit,
  onAddAlias,
}: {
  onEdit: (size: TireSize) => void;
  onAddAlias: (size: TireSize) => void;
}): ColumnDef<TireSize>[] {
  return [
    {
      // La búsqueda incluye las medidas alternativas.
      id: "mainCode",
      accessorFn: (size) =>
        [size.mainCode, ...(size.aliases ?? []).map((a) => a.aliasCode)].join(" "),
      header: "Medida",
      sortingFn: (a, b) =>
        a.original.mainCode.localeCompare(b.original.mainCode, "es", { numeric: true }),
      cell: ({ row }) => {
        const size = row.original;
        const aliases = (size.aliases ?? []).map((a) => a.aliasCode);
        return (
          <div className="flex flex-wrap items-center gap-1">
            <Badge variant="secondary" className="font-medium">
              {size.mainCode}
            </Badge>
            {aliases.slice(0, 2).map((code) => (
              <Badge key={code} variant="outline" className="font-normal">
                {code}
              </Badge>
            ))}
            {aliases.length > 2 && (
              <span className="text-xs text-muted-foreground">
                +{aliases.length - 2} más
              </span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: "width",
      header: "Ancho",
      meta: { align: "right" },
      cell: ({ row }) => formatNumber(row.original.width),
    },
    {
      accessorKey: "aspectRatio",
      header: "Perfil",
      meta: { align: "right" },
      cell: ({ row }) => formatNumber(row.original.aspectRatio),
    },
    {
      id: "rimDiameter",
      accessorFn: (size) => toNumber(size.rimDiameter),
      header: "Llanta",
      meta: { align: "right" },
      cell: ({ getValue }) => {
        const value = getValue<number | null>();
        return value === null ? "—" : `${formatNumber(value)}"`;
      },
    },
    {
      accessorKey: "construction",
      header: "Tipo",
      cell: ({ row }) => formatText(row.original.construction),
    },
    {
      accessorKey: "information",
      header: "Información",
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {formatText(row.original.information)}
        </span>
      ),
    },
    getActionsColumn<TireSize>(
      (item) => [
        { label: "Editar", icon: Pencil, onSelect: () => onEdit(item) },
        { label: "Agregar medida alternativa", icon: Plus, onSelect: () => onAddAlias(item) },
      ],
      (item) => item.mainCode,
    ),
  ];
}
