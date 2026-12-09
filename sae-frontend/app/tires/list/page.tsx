"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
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
import { ReportExportMenu } from "@/components/reports/report-export-menu";
import { TiresService } from "@/lib/api/tires/tires.service";
import { useTireSizes } from "@/lib/hooks/useTires";
import { ReportType } from "@/lib/types";
import type { Tire } from "@/lib/types/domain/tire";
import { getTireColumns } from "./columns";

// Columna → parámetro del backend (GET /tires).
const QUERY_MAPPING = {
  filters: { brand: "brandName", model: "modelName", size: "sizeId" },
};

function TireList() {
  const router = useRouter();
  const { data: sizesResponse } = useTireSizes().useGetAllNoLimit();

  const sizeOptions = useMemo(
    () =>
      (sizesResponse?.data ?? [])
        .map((size) => ({ value: String(size.id), label: size.mainCode }))
        .sort((a, b) =>
          a.label.localeCompare(b.label, "es", { numeric: true }),
        ),
    [sizesResponse?.data],
  );

  const columns = useMemo(
    () =>
      getTireColumns({
        onView: (tire) => router.push(`/tires/${tire.id}`),
        sizeOptions,
      }),
    [router, sizeOptions],
  );

  const state = useUrlTableState({
    initialSorting: [{ id: "serialNumber", desc: false }],
  });
  const query = toServerQuery(state.serverParams, QUERY_MAPPING);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["tires", "list", query],
    queryFn: () => TiresService.getAll(query),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable<Tire>({
    mode: "server",
    data: data?.data ?? [],
    rowCount: data?.meta?.total ?? 0,
    columns,
    state,
    storageKey: "tires",
    getRowId: (row) => String(row.id),
  });

  const status = typeof query.status === "string" ? query.status : undefined;

  return (
    <EntityListLayout
      title="Neumáticos"
      description="Gestiona todos los neumáticos del sistema"
      actions={
        <div className="flex items-center gap-2">
          <ReportExportMenu
            reportType={ReportType.TIRE_LIST}
            filter={{ status }}
            title="Neumáticos"
          />
          <Button asChild>
            <Link href="/tires/new">
              <Plus className="mr-2 h-4 w-4" />
              Nuevo neumático
            </Link>
          </Button>
        </div>
      }
    >
      <DataTable
        table={table}
        isLoading={isPending}
        isFetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        onRowClick={(tire) => router.push(`/tires/${tire.id}`)}
        emptyMessage="Todavía no hay neumáticos."
        toolbar={
          <DataTableToolbar
            table={table}
            searchPlaceholder="Buscar por serie, marca o modelo..."
          />
        }
      />
    </EntityListLayout>
  );
}

export default function TiresPage() {
  return (
    <Suspense>
      <TireList />
    </Suspense>
  );
}
