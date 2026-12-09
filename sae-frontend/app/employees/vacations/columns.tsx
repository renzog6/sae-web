"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import type { Employee } from "@/lib/types/domain/employee";
import { getActionsColumn, headerTextFilter } from "@/components/data-table";
import { formatTenure } from "@/lib/utils/date";
import { sumEmployeeVacationDays } from "@/lib/utils/employee";
import { formatDate, formatText } from "@/lib/utils/format";
import { employeeFullName } from "../list/columns";

/** Columnas de vacaciones (modo `server`, empleados activos). */
export function getVacationColumns({
  onView,
}: {
  onView: (employee: Employee) => void;
}): ColumnDef<Employee>[] {
  return [
    {
      accessorKey: "employeeCode",
      header: "Legajo",
      cell: ({ row }) => (
        <span className="font-medium">{formatText(row.original.employeeCode)}</span>
      ),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "fullName",
      header: "Apellido y nombre",
      accessorFn: employeeFullName,
      cell: ({ row }) => formatText(employeeFullName(row.original)),
      meta: { filter: headerTextFilter() },
    },
    {
      accessorKey: "hireDate",
      header: "Ingreso",
      cell: ({ row }) => formatDate(row.original.hireDate),
    },
    {
      id: "tenure",
      header: "Antigüedad",
      enableSorting: false,
      cell: ({ row }) => formatTenure(row.original.hireDate, row.original.endDate),
    },
    {
      id: "vacationDays",
      enableSorting: false,
      header: () => (
        <div className="flex flex-col items-end leading-tight">
          <span>Días</span>
          <span className="text-xs font-normal">(disponibles)</span>
        </div>
      ),
      cell: ({ row }) => sumEmployeeVacationDays(row.original),
      meta: { label: "Días disponibles", align: "right" },
    },
    {
      id: "categoryPosition",
      header: "Categoría y puesto",
      enableSorting: false,
      cell: ({ row }) =>
        `${row.original.category?.name ?? "-"} - ${row.original.position?.name ?? "-"}`,
    },
    getActionsColumn<Employee>(
      (employee) => [
        { label: "Ver vacaciones", icon: Eye, onSelect: () => onView(employee) },
      ],
      (employee) => employeeFullName(employee) || `legajo ${employee.employeeCode}`,
    ),
  ];
}
