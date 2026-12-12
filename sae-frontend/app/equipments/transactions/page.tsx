"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  DataTableToolbar,
  toServerQuery,
  useDataTable,
  useUrlTableState,
} from "@/components/data-table";
import { EntityListLayout } from "@/components/entities/entity-list-layout";
import { EquipmentTransactionsService } from "@/lib/api/equipments/equipment-transactions.service";
import { routes } from "@/lib/routes";
import type {
  EquipmentTransaction,
  EquipmentTransactionQueryDto,
} from "@/lib/types/domain/equipment-transaction";
import { getEquipmentTransactionColumns } from "./columns";

const service = new EquipmentTransactionsService();

function TransactionList() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const columns = useMemo(() => getEquipmentTransactionColumns({ isAdmin }), [isAdmin]);

  const state = useUrlTableState({
    initialSorting: [{ id: "transactionDate", desc: true }],
  });
  const query = toServerQuery(state.serverParams);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    // Mismo prefijo que useEquipmentTransactions: crear o borrar invalida la lista.
    queryKey: ["equipment-transactions", "list", query],
    queryFn: () => service.findAll(query as EquipmentTransactionQueryDto),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable<EquipmentTransaction>({
    mode: "server",
    data: data?.data ?? [],
    rowCount: data?.meta?.total ?? 0,
    columns,
    state,
    storageKey: "equipment-transactions",
    getRowId: (row) => String(row.id),
  });

  return (
    <EntityListLayout
      title="Transacciones de equipos"
      description="Gestión de compras y ventas de equipos"
      actions={
        isAdmin && (
          <Button asChild>
            <Link href={routes.equipments.transactions.new}>
              <Plus className="mr-2 h-4 w-4" />
              Nueva transacción
            </Link>
          </Button>
        )
      }
    >
      <DataTable
        table={table}
        isLoading={isPending}
        isFetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        emptyMessage="Todavía no hay transacciones."
        toolbar={
          <DataTableToolbar table={table} searchPlaceholder="Buscar por observación..." />
        }
      />
    </EntityListLayout>
  );
}

export default function EquipmentTransactionsPage() {
  return (
    <Suspense>
      <TransactionList />
    </Suspense>
  );
}
