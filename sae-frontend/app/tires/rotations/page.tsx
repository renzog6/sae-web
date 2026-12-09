// filepath: sae-frontend/app/tires/rotations/page.tsx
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
import { useTireRotations } from "@/lib/hooks/useTires";
import { getTireRotationColumns } from "./columns";
import { optionsFrom } from "../_shared/tire-columns";
import type { TireRotation } from "@/lib/types/domain/tire";

export default function TireRotationsPage() {
  const { useGetAllNoLimit } = useTireRotations();
  const { data: rotationsData, isPending: isLoading, isFetching, error, refetch } =
    useGetAllNoLimit();
  const rotations: TireRotation[] = useMemo(() => rotationsData?.data ?? [], [rotationsData]);
  const columns = useMemo(
    () =>
      getTireRotationColumns({
        brandOptions: optionsFrom(rotations, (r) => r.tire?.model?.brand?.name),
        sizeOptions: optionsFrom(rotations, (r) => r.tire?.model?.size?.mainCode),
      }),
    [rotations],
  );

  const { table } = useDataTable({
    data: rotations,
    columns,
    storageKey: "tire-rotations",
    initialState: { initialSorting: [{ id: "rotationDate", desc: true }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Rotaciones de Neumáticos</CardTitle>
          </div>
          <CardDescription>
            {filteredCount} rotacion{filteredCount !== 1 ? "es" : ""} de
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
            emptyMessage="Todavía no hay rotaciones."
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar por serie, marca o medida..." />}
          />
        </CardContent>
      </Card>
    </div>
  );
}
