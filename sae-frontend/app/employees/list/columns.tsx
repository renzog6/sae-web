"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Eye } from "lucide-react";
import type { Employee } from "@/lib/types/domain/employee";
import {
  getActionsColumn,
  headerTextFilter,
  optionsFromLabels,
  type DataTableOption,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { employeeStatusLabels } from "@/lib/constants";
import { formatTenure } from "@/lib/utils/date";
import { formatDate, formatText } from "@/lib/utils/format";

const STATUS_OPTIONS = optionsFromLabels(employeeStatusLabels);

export const employeeFullName = (employee: Employee) =>
  `${employee.person?.lastName ?? ""} ${employee.person?.firstName ?? ""}`.trim();

/**
 * Columnas de la lista de empleados (modo `server`). `fullName` ordena por
 * apellido; el resto de los `id` coincide con la lista blanca del backend.
 */
export function getEmployeeColumns({
  onView,
  categoryOptions,
  positionOptions,
  showCompany = false,
}: {
  onView: (employee: Employee) => void;
  categoryOptions: DataTableOption[];
  positionOptions: DataTableOption[];
  /** Con "Todas las empresas" activa: muestra la empresa de cada empleado. */
  showCompany?: boolean;
}): ColumnDef<Employee>[] {
  return [
    {
      accessorKey: "employeeCode",
      header: "Legajo",
      cell: ({ row }) => formatText(row.original.employeeCode),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "fullName",
      header: "Apellido y nombre",
      accessorFn: employeeFullName,
      cell: ({ row }) => (
        <span className="font-medium">{formatText(employeeFullName(row.original))}</span>
      ),
      meta: { filter: headerTextFilter() },
    },
    {
      id: "cuil",
      header: "CUIL",
      accessorFn: (row) => row.person?.cuil ?? "",
      cell: ({ row }) => formatText(row.original.person?.cuil),
      meta: { filter: headerTextFilter() },
    },
    ...(showCompany
      ? [
          {
            id: "company",
            header: "Empresa",
            accessorFn: (row: Employee) => row.company?.name ?? "",
            cell: ({ row }: { row: { original: Employee } }) =>
              formatText(row.original.company?.name),
          } satisfies ColumnDef<Employee>,
        ]
      : []),
    {
      accessorKey: "hireDate",
      header: "Ingreso",
      cell: ({ row }) => formatDate(row.original.hireDate),
    },
    {
      id: "tenure",
      header: "Antigüedad",
      enableSorting: false,
      cell: ({ row }) =>
        formatTenure(
          row.original.hireDate,
          row.original.status === "TERMINATED" ? row.original.endDate : undefined,
        ),
    },
    {
      id: "category",
      header: "Categoría",
      accessorFn: (row) => row.category?.name ?? "",
      cell: ({ row }) => formatText(row.original.category?.name),
      meta: {
        filter: { variant: "select", options: categoryOptions, multiple: false },
      },
    },
    {
      id: "position",
      header: "Puesto",
      accessorFn: (row) => row.position?.name ?? "",
      cell: ({ row }) => formatText(row.original.position?.name),
      meta: {
        filter: { variant: "select", options: positionOptions, multiple: false },
      },
    },
    {
      accessorKey: "status",
      header: "Estado",
      cell: ({ row }) => (
        <Badge variant={row.original.status === "ACTIVE" ? "default" : "secondary"}>
          {employeeStatusLabels[row.original.status] ?? row.original.status}
        </Badge>
      ),
      meta: {
        filter: { variant: "select", options: STATUS_OPTIONS, multiple: false },
      },
    },
    {
      accessorKey: "endDate",
      header: "Baja",
      cell: ({ row }) => formatDate(row.original.endDate),
    },
    {
      accessorKey: "information",
      header: "Info",
      enableSorting: false,
      cell: ({ row }) => formatText(row.original.information),
    },
    getActionsColumn<Employee>(
      (employee) => [
        { label: "Ver / editar", icon: Eye, onSelect: () => onView(employee) },
      ],
      (employee) => employeeFullName(employee) || `legajo ${employee.employeeCode}`,
    ),
  ];
}
