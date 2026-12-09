// filepath: sae-frontend/app/tires/recaps/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useTireRecaps } from "@/lib/hooks/useTires";
import { getTireRecapColumns } from "./columns";
import { optionsFrom } from "../_shared/tire-columns";
import type { TireRecap } from "@/lib/types/domain/tire";

export default function TireRecapsPage() {
  const { useGetAllNoLimit } = useTireRecaps();
  const { data: recapsData, isPending: isLoading, isFetching, error, refetch } =
    useGetAllNoLimit();
  const recaps: TireRecap[] = useMemo(() => recapsData?.data ?? [], [recapsData]);
  const columns = useMemo(
    () =>
      getTireRecapColumns({
        brandOptions: optionsFrom(recaps, (r) => r.tire?.model?.brand?.name),
        sizeOptions: optionsFrom(recaps, (r) => r.tire?.model?.size?.mainCode),
      }),
    [recaps],
  );

  const { table } = useDataTable({
    data: recaps,
    columns,
    storageKey: "tire-recaps",
    initialState: { initialSorting: [{ id: "recapDate", desc: true }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Recapados de Neumáticos</CardTitle>
          </div>
          <CardDescription>
            {filteredCount} recapado{filteredCount !== 1 ? "s" : ""} de
            neumáticos
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            table={table}
            isLoading={isLoading}
            isFetching={isFetching}
            error={error}
            onRetry={() => refetch()}
            emptyMessage="Todavía no hay recapados."
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar por serie, marca o proveedor..." />}
          />
        </CardContent>
      </Card>
    </div>
  );
}
