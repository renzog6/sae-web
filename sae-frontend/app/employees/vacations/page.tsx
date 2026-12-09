"use client";

import { Suspense, useMemo } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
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
import { ReportType } from "@/lib/types";
import { EmployeeStatus, type Employee } from "@/lib/types/domain/employee";
import { getVacationColumns } from "./columns";

// Sólo empleados activos; `fullName` ordena por apellido.
const QUERY_MAPPING = {
  sort: { fullName: "lastName" },
  fixed: { status: EmployeeStatus.ACTIVE },
};

const detailUrl = (employee: Employee) =>
  `/employees/vacations/detail?id=${employee.id}`;

function VacationList() {
  const router = useRouter();

  const columns = useMemo(
    () =>
      getVacationColumns({
        onView: (employee) => router.push(detailUrl(employee)),
      }),
    [router],
  );

  const state = useUrlTableState({
    initialSorting: [{ id: "fullName", desc: false }],
  });
  const query = toServerQuery(state.serverParams, QUERY_MAPPING);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ["employees", "vacations", query],
    queryFn: () => EmployeesService.getAll(query),
    placeholderData: keepPreviousData,
  });

  const { table } = useDataTable<Employee>({
    mode: "server",
    data: data?.data ?? [],
    rowCount: data?.meta?.total ?? 0,
    columns,
    state,
    storageKey: "employee-vacations",
    getRowId: (row) => String(row.id),
  });

  return (
    <EntityListLayout
      title="Vacaciones"
      description="Gestión de vacaciones de empleados"
      actions={
        <ReportExportMenu
          reportType={ReportType.EMPLOYEE_VACATION_BALANCE}
          filter={{ status: "active" }}
          title="Empleados"
        />
      }
    >
      <DataTable
        table={table}
        isLoading={isPending}
        isFetching={isFetching}
        error={error}
        onRetry={() => refetch()}
        onRowClick={(employee) => router.push(detailUrl(employee))}
        emptyMessage="No hay empleados activos."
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

export default function EmployeeVacationsPage() {
  return (
    <Suspense>
      <VacationList />
    </Suspense>
  );
}
