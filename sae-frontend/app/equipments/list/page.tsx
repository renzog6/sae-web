"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useMyCompanies } from "@/lib/hooks/useActiveCompany";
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
import { EquipmentsService } from "@/lib/api/equipments";
import {
  useEquipmentCategories,
  useEquipmentTypes,
} from "@/lib/hooks/useEquipments";
import { ReportType } from "@/lib/types";
import type { Equipment } from "@/lib/types/domain/equipment";
import { EquipmentStatus } from "@/lib/types/shared/enums";
import { getEquipmentColumns } from "./columns";

// Columna → parámetro del backend (GET /equipments).
const QUERY_MAPPING = {
  filters: {
    type: "typeId",
    brand: "brandName",
    model: "modelName",
    version: "versionName",
    category: "categoryId",
  },
};

function EquipmentList() {
  const router = useRouter();
  const { useGetAll: useGetCategories } = useEquipmentCategories();
  const { data: categoriesResponse } = useGetCategories();
  const { useGetAll: useGetTypes } = useEquipmentTypes();
  const { data: typesResponse } = useGetTypes();

  const categoryOptions = useMemo(
    () =>
      (categoriesResponse?.data ?? [])
        .map((category) => ({ value: String(category.id), label: category.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [categoriesResponse?.data],
  );

  const typeOptions = useMemo(
    () =>
      (typesResponse?.data ?? [])
        .map((type) => ({ value: String(type.id), label: type.name }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [typesResponse?.data],
  );

  // Con "Todas las empresas" se muestra el titular de cada equipo.
  const { status: sessionStatus } = useSession();
  const myCompanies = useMyCompanies(sessionStatus === "authenticated");
  const showCompany = myCompanies.data ? myCompanies.data.activeCompanyId == null : false;

  const columns = useMemo(
    () =>
      getEquipmentColumns({
        onView: (item) => router.push(`/equipments/${item.id}`),
        categoryOptions,
        typeOptions,
        showCompany,
      }),
    [router, categoryOptions, typeOptions, showCompany],
  );

  const state = useUrlTableState({
    initialSorting: [{ id: "internalCode", desc: false }],
    initialColumnFilters: [{ id: "status", value: [EquipmentStatus.ACTIVE] }],
  });
  const query = toServerQuery(state.serverParams, QUERY_MAPPING);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["equipments", "list", query],
    queryFn: () => EquipmentsService.getAll(query),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable<Equipment>({
    mode: "server",
    data: data?.data ?? [],
    rowCount: data?.meta?.total ?? 0,
    columns,
    state,
    storageKey: "equipments",
    getRowId: (row) => String(row.id),
  });

  return (
    <EntityListLayout
      title="Equipos"
      description="Gestiona todos los equipos del sistema"
      actions={
        <div className="flex items-center gap-2">
          <ReportExportMenu
            reportType={ReportType.EQUIPMENT_LIST}
            filter={{
              categoryId: query.categoryId,
              typeId: query.typeId,
            }}
            scopes={[
              { value: "active", label: "Solo activos" },
              { value: "all", label: "Todos (incluye bajas)" },
            ]}
            title="Equipos"
          />
          <Button asChild>
            <Link href="/equipments/new">
              <Plus className="mr-2 h-4 w-4" />
              Nuevo equipo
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
        onRowClick={(item) => router.push(`/equipments/${item.id}`)}
        emptyMessage="Todavía no hay equipos."
        toolbar={
          <DataTableToolbar
            table={table}
            searchPlaceholder="Buscar por código, patente, nombre, tipo..."
          />
        }
      />
    </EntityListLayout>
  );
}

export default function EquipmentListPage() {
  return (
    <Suspense>
      <EquipmentList />
    </Suspense>
  );
}
