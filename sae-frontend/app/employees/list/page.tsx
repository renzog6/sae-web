"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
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
import { EmployeesService } from "@/lib/api/employees/employees.service";
import {
  useEmployeeCategories,
  useEmployeePositions,
} from "@/lib/hooks/useEmployees";
import { ReportType } from "@/lib/types/domain/report";
import { EmployeeStatus, type Employee } from "@/lib/types/domain/employee";
import { useMyCompanies } from "@/lib/hooks/useActiveCompany";
import { getEmployeeColumns } from "./columns";

// Columna → parámetro del backend (GET /employees).
const QUERY_MAPPING = {
  filters: { category: "categoryId", position: "positionId" },
  sort: { fullName: "lastName" },
};

// Texto del botón Exportar según el filtro Estado: deja claro qué se descarga.
const EXPORT_LABELS: Record<string, string> = {
  ACTIVE: "Exportar activos",
  SUSPENDED: "Exportar suspendidos",
  TERMINATED: "Exportar bajas",
};

const toOptions = (items: { id: number; name: string }[] = []) =>
  items
    .map((item) => ({ value: String(item.id), label: item.name }))
    .sort((a, b) => a.label.localeCompare(b.label));

function EmployeeList() {
  const router = useRouter();
  const { data: categoriesResponse } = useEmployeeCategories().useGetAllNoLimit();
  const { data: positionsResponse } = useEmployeePositions().useGetAllNoLimit();

  const categoryOptions = useMemo(
    () => toOptions(categoriesResponse?.data),
    [categoriesResponse?.data],
  );
  const positionOptions = useMemo(
    () => toOptions(positionsResponse?.data),
    [positionsResponse?.data],
  );

  // Con "Todas las empresas" se muestra la empresa de cada empleado.
  const { status: sessionStatus } = useSession();
  const myCompanies = useMyCompanies(sessionStatus === "authenticated");
  const showCompany = myCompanies.data ? myCompanies.data.activeCompanyId == null : false;

  const columns = useMemo(
    () =>
      getEmployeeColumns({
        onView: (employee) => router.push(`/employees/${employee.id}`),
        categoryOptions,
        positionOptions,
        showCompany,
      }),
    [router, categoryOptions, positionOptions, showCompany],
  );

  const state = useUrlTableState({
    initialSorting: [{ id: "fullName", desc: false }],
    initialColumnFilters: [{ id: "status", value: [EmployeeStatus.ACTIVE] }],
  });
  const query = toServerQuery(state.serverParams, QUERY_MAPPING);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["employees", "list", query],
    queryFn: () => EmployeesService.getAll(query),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable<Employee>({
    mode: "server",
    data: data?.data ?? [],
    rowCount: data?.meta?.total ?? 0,
    columns,
    state,
    storageKey: "employees",
    initialColumnVisibility: { endDate: false },
    getRowId: (row) => String(row.id),
  });

  const status = typeof query.status === "string" ? query.status : undefined;
  // El reporte exporta lo mismo que filtra la lista (estado, categoría y puesto).
  const exportFilter = {
    status: status?.toLowerCase(),
    categoryId: query.categoryId,
    positionId: query.positionId,
  };

  return (
    <EntityListLayout
      title="Empleados"
      description="Gestiona todos los empleados del sistema"
      actions={
        <div className="flex items-center gap-2">
          <ReportExportMenu
            reportType={ReportType.EMPLOYEE_LIST}
            filter={exportFilter}
            title="Empleados"
            label={status ? (EXPORT_LABELS[status] ?? "Exportar") : "Exportar todos"}
          />
          <Button asChild>
            <Link href="/employees/new">
              <Plus className="mr-2 h-4 w-4" />
              Nuevo empleado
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
        onRowClick={(employee) => router.push(`/employees/${employee.id}`)}
        emptyMessage="Todavía no hay empleados."
        toolbar={
          <DataTableToolbar
            table={table}
            searchPlaceholder="Buscar por nombre, legajo, CUIL..."
          />
        }
      />
    </EntityListLayout>
  );
}

export default function EmployeesPage() {
  return (
    <Suspense>
      <EmployeeList />
    </Suspense>
  );
}
