// filepath: sae-frontend/app/tires/inspections/page.tsx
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
import { useTireInspections } from "@/lib/hooks/useTires";
import { getTireInspectionColumns } from "./columns";
import { optionsFrom } from "../_shared/tire-columns";
import type { TireInspection } from "@/lib/types/domain/tire";

export default function TireInspectionsPage() {
  const { useGetAllNoLimit } = useTireInspections();
  const { data: inspectionsData, isPending: isLoading, isFetching, error, refetch } =
    useGetAllNoLimit();
  const inspections: TireInspection[] = useMemo(() => inspectionsData?.data ?? [], [inspectionsData]);
  const columns = useMemo(
    () =>
      getTireInspectionColumns({
        brandOptions: optionsFrom(inspections, (r) => r.tire?.model?.brand?.name),
        sizeOptions: optionsFrom(inspections, (r) => r.tire?.model?.size?.mainCode),
      }),
    [inspections],
  );

  const { table } = useDataTable({
    data: inspections,
    columns,
    storageKey: "tire-inspections",
    initialState: { initialSorting: [{ id: "inspectionDate", desc: true }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">
              Inspecciones de Neumáticos
            </CardTitle>
          </div>
          <CardDescription>
            {filteredCount} inspeccion{filteredCount !== 1 ? "es" : ""} de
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
            emptyMessage="Todavía no hay inspecciones."
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar por serie, marca o medida..." />}
          />
        </CardContent>
      </Card>
    </div>
  );
}
