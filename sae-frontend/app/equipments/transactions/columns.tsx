"use client";

import type { ColumnDef } from "@tanstack/react-table";
import type { DataTableOption } from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import {
  EquipmentTransactionType,
  type EquipmentTransaction,
} from "@/lib/types/domain/equipment-transaction";
import { equipmentTransactionUtils } from "@/lib/utils/equipment-transaction";
import { formatText } from "@/lib/utils/format";

const TYPE_OPTIONS: DataTableOption[] = Object.values(
  EquipmentTransactionType,
).map((type) => ({
  value: type,
  label: equipmentTransactionUtils.formatType(type),
}));

/** Columnas de transacciones de equipos (modo `server`). */
export function getEquipmentTransactionColumns(): ColumnDef<EquipmentTransaction>[] {
  return [
    {
      accessorKey: "type",
      header: "Tipo",
      cell: ({ row }) => {
        const type = row.original.type;
        return (
          <div className="flex items-center gap-2">
            <span aria-hidden className="text-lg">
              {equipmentTransactionUtils.getTransactionIcon(type)}
            </span>
            <Badge variant={type === "PURCHASE" ? "default" : "secondary"}>
              {equipmentTransactionUtils.formatType(type)}
            </Badge>
          </div>
        );
      },
      meta: {
        filter: { variant: "select", options: TYPE_OPTIONS, multiple: false },
      },
    },
    {
      accessorKey: "transactionDate",
      header: "Fecha",
      cell: ({ row }) => (
        <span className="font-medium">
          {equipmentTransactionUtils.formatTransactionDate(
            row.original.transactionDate,
          )}
        </span>
      ),
    },
    {
      id: "equipment",
      header: "Equipo",
      accessorFn: (row) => row.equipment?.name ?? "",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium">{formatText(row.original.equipment?.name)}</span>
          <span className="text-sm text-muted-foreground">
            {formatText(row.original.equipment?.internalCode)}
          </span>
        </div>
      ),
    },
    {
      id: "company",
      header: "Empresa",
      accessorFn: (row) => row.company?.name ?? "",
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium">{formatText(row.original.company?.name)}</span>
          <span className="text-sm text-muted-foreground">
            {formatText(row.original.company?.businessName)}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "amount",
      header: "Monto",
      cell: ({ row }) =>
        equipmentTransactionUtils.formatAmount(
          row.original.amount,
          row.original.currency,
        ),
      meta: { align: "right" },
    },
    {
      accessorKey: "currency",
      header: "Moneda",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline">
          {equipmentTransactionUtils.formatCurrency(row.original.currency)}
        </Badge>
      ),
    },
    {
      accessorKey: "observation",
      header: "Observación",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {formatText(row.original.observation)}
        </span>
      ),
    },
  ];
}
