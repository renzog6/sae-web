"use client";

import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DataTableOption } from "@/components/data-table";
import { TransactionInvoices } from "@/components/equipment/transaction-invoices";
import { TransactionTypeBadge } from "@/components/equipment/transaction-type-badge";
import {
  Currency,
  EquipmentTransactionType,
  type EquipmentTransaction,
} from "@/lib/types/domain/equipment-transaction";
import { equipmentLabelLines } from "@/lib/utils/equipment-display";
import { equipmentTransactionUtils } from "@/lib/utils/equipment-transaction";
import { formatText } from "@/lib/utils/format";
import { routes } from "@/lib/routes";

const TYPE_OPTIONS: DataTableOption[] = Object.values(
  EquipmentTransactionType,
).map((type) => ({
  value: type,
  label: equipmentTransactionUtils.formatType(type),
}));

/** Columnas de transacciones de equipos (modo `server`). */
export function getEquipmentTransactionColumns({
  isAdmin = false,
}: { isAdmin?: boolean } = {}): ColumnDef<EquipmentTransaction>[] {
  const columns: ColumnDef<EquipmentTransaction>[] = [
    {
      accessorKey: "type",
      header: "Tipo",
      cell: ({ row }) => <TransactionTypeBadge type={row.original.type} />,
      meta: {
        filter: { variant: "select", options: TYPE_OPTIONS, multiple: false },
      },
    },
    {
      accessorKey: "transactionDate",
      header: "Fecha",
      cell: ({ row }) => (
        <span className="tabular-nums">
          {equipmentTransactionUtils.formatTransactionDate(
            row.original.transactionDate,
          )}
        </span>
      ),
    },
    {
      id: "equipment",
      header: "Equipo",
      accessorFn: (row) => row.equipment?.internalCode ?? "",
      cell: ({ row }) => {
        const equipment = row.original.equipment;
        if (!equipment) return <span className="text-muted-foreground">—</span>;
        const { title, detail } = equipmentLabelLines(equipment);
        return (
          <Link
            href={`/equipments/${equipment.id}/history?filter=transactions`}
            className="group flex flex-col"
          >
            <span className="font-medium group-hover:underline">{title}</span>
            {detail && (
              <span className="text-sm text-muted-foreground">{detail}</span>
            )}
          </Link>
        );
      },
    },
    {
      id: "company",
      header: "Empresa",
      accessorFn: (row) => row.company?.name ?? "",
      cell: ({ row }) => {
        const company = row.original.company;
        if (!company) return <span className="text-muted-foreground">—</span>;
        const showBusinessName =
          !!company.businessName && company.businessName !== company.name;
        return (
          <Link href={`/companies/${company.id}`} className="group flex flex-col">
            <span className="font-medium group-hover:underline">{company.name}</span>
            {showBusinessName && (
              <span className="text-sm text-muted-foreground">
                {company.businessName}
              </span>
            )}
          </Link>
        );
      },
    },
    {
      accessorKey: "amount",
      header: "Importe",
      cell: ({ row }) => {
        const { amount, currency, exchangeRate, amountARS } = row.original;
        const foreign = currency !== Currency.ARS;
        return (
          <div className="flex flex-col items-end tabular-nums">
            <span className="font-medium">
              {equipmentTransactionUtils.formatAmount(amount, currency)}
            </span>
            {foreign && amountARS != null && (
              <span
                className="text-xs text-muted-foreground"
                title={
                  exchangeRate
                    ? `Tipo de cambio ${equipmentTransactionUtils.formatExchangeRate(exchangeRate)}`
                    : undefined
                }
              >
                {equipmentTransactionUtils.formatAmount(amountARS, Currency.ARS)}
              </span>
            )}
          </div>
        );
      },
      meta: { align: "right" },
    },
    {
      accessorKey: "exchangeRate",
      header: "TC",
      enableSorting: false,
      cell: ({ row }) => {
        const { currency, exchangeRate } = row.original;
        const foreign = currency !== Currency.ARS && !!exchangeRate;
        return (
          <div className="text-right tabular-nums">
            {foreign ? (
              equipmentTransactionUtils.formatExchangeRate(exchangeRate)
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        );
      },
      meta: { align: "right" },
    },
    {
      id: "invoices",
      header: "Factura",
      enableSorting: false,
      cell: ({ row }) => (
        <TransactionInvoices invoices={row.original.invoices} emptyText="—" />
      ),
    },
    {
      accessorKey: "observation",
      header: "Observación",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="line-clamp-2 max-w-xs text-sm text-muted-foreground">
          {formatText(row.original.observation)}
        </span>
      ),
    },
  ];

  if (isAdmin) {
    columns.push({
      id: "actions",
      header: () => <span className="sr-only">Acciones</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="text-right">
          <Button asChild variant="ghost" size="icon" className="size-8">
            <Link
              href={routes.equipments.transactions.edit(row.original.id)}
              aria-label={`Editar ${row.original.type === "SALE" ? "venta" : "compra"}`}
              title="Editar"
            >
              <Pencil className="size-4" />
            </Link>
          </Button>
        </div>
      ),
    });
  }

  return columns;
}
