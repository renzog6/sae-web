// filepath: sae-frontend/app/employees/[id]/vacations/page.tsx
"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataTable,
  DataTableToolbar,
  getActionsColumn,
  inSelectionFilter,
  useDataTable,
} from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { FileDown, FilePenLine } from "lucide-react";
import type { EmployeeVacation } from "@/lib/types/domain/employee";
import { VacationType, AvailableYear } from "@/lib/types/domain/employee";
import { useEmployees } from "@/lib/hooks/useEmployees";
import { vacationTypeLabels } from "@/lib/constants";
import { useEmployeeVacations } from "@/lib/hooks/useEmployeeVacations";
import { EmployeeVacationDialog } from "@/components/employees/employee-vacation-dialog";
import { calcAge, formatDate, formatTenure } from "@/lib/utils/date";
import { sumVacationDays } from "@/lib/utils/employee";
import { ReportExportMenu } from "@/components/reports/report-export-menu";
import { ReportType } from "@/lib/types";

const EMPTY_VACATIONS: EmployeeVacation[] = [];

export default function EmployeeVacationsDetailPage() {
  const params = useParams();
  const id = useMemo(() => {
    const p = params?.id;
    const asStr = Array.isArray(p) ? p[0] : (p as string | undefined);
    const n = asStr ? Number(asStr) : NaN;
    return Number.isNaN(n) ? undefined : n;
  }, [params]);

  const { data: employee, error, refetch } = useEmployees().useGetById(id ?? 0);

  const downloadPdfMutation = useEmployeeVacations().useDownloadPdf();

  // Dialog state
  const [openAssignAnnual, setOpenAssignAnnual] = useState(false); // ASSIGNED
  const [openAssignDays, setOpenAssignDays] = useState(false); // TAKEN
  const [openEdit, setOpenEdit] = useState(false);
  const [editVacation, setEditVacation] = useState<EmployeeVacation | null>(
    null
  );

  const downloadPdf = downloadPdfMutation.mutate;
  const columns = useMemo<ColumnDef<EmployeeVacation>[]>(
    () => [
      {
        accessorKey: "settlementDate",
        header: "Fecha",
        cell: ({ row }) => formatDate(row.original.settlementDate),
      },
      {
        accessorKey: "type",
        header: "Tipo",
        filterFn: inSelectionFilter,
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${
              row.original.type === "ASSIGNED"
                ? "bg-emerald-100 text-emerald-800"
                : "bg-blue-100 text-blue-800"
            }`}
          >
            {vacationTypeLabels[row.original.type]}
          </span>
        ),
        meta: {
          filter: {
            variant: "select",
            options: Object.entries(vacationTypeLabels).map(([value, label]) => ({
              value,
              label,
            })),
          },
        },
      },
      {
        accessorKey: "days",
        header: "Días",
        cell: ({ row }) =>
          typeof row.original.days === "number" ? row.original.days : "-",
        meta: { align: "right" },
      },
      {
        accessorKey: "year",
        header: "Año",
        filterFn: inSelectionFilter,
        cell: ({ row }) =>
          typeof row.original.year === "number" ? row.original.year : "-",
        meta: { align: "right" },
      },
      {
        id: "period",
        header: "Periodo",
        enableSorting: false,
        cell: ({ row }) =>
          row.original.type !== "ASSIGNED"
            ? `${formatDate(row.original.startDate)} - ${formatDate(row.original.endDate)}`
            : "-",
      },
      {
        accessorKey: "detail",
        header: "Detalle",
        cell: ({ row }) => row.original.detail ?? "-",
      },
      getActionsColumn<EmployeeVacation>((v) => [
        {
          label: "Descargar constancia",
          icon: FileDown,
          hidden: v.type === "ASSIGNED",
          onSelect: () => downloadPdf(v.id),
        },
        {
          label: "Editar",
          icon: FilePenLine,
          onSelect: () => {
            setEditVacation(v);
            setOpenEdit(true);
          },
        },
      ]),
    ],
    [downloadPdf],
  );
  const { table } = useDataTable({
    data: employee?.vacations ?? EMPTY_VACATIONS,
    columns,
    storageKey: "employee-vacation-history",
    initialState: { initialSorting: [{ id: "settlementDate", desc: true }] },
  });

  // Years with available remaining days: sum(ASSIGNED) - sum(TAKEN) per year > 0
  const availableYears = useMemo<AvailableYear[]>(() => {
    const map = new Map<number, { assigned: number; taken: number }>();

    for (const v of employee?.vacations ?? []) {
      const y = typeof v.year === "number" ? v.year : 0;
      if (!map.has(y)) map.set(y, { assigned: 0, taken: 0 });
      const entry = map.get(y)!;
      const d = Number(v.days ?? 0) || 0;
      if (v.type === "ASSIGNED") entry.assigned += d;
      else if (v.type === "TAKEN") entry.taken += d;
    }

    const years: AvailableYear[] = [];
    for (const [y, { assigned, taken }] of map.entries()) {
      const available = assigned - taken;
      if (available > 0) {
        years.push({ year: y, available, assigned, taken });
      }
    }

    years.sort((a, b) => b.year - a.year);
    return years;
  }, [employee?.vacations]);

  return (
    <>
      <div className="space-y-8">
        <header className="pb-6 border-b border-slate-200">
          <h1 className="text-2xl text-slate-800">Vacaciones</h1>
          <p className="text-slate-500 whitespace-nowrap">
            Detalle de vacaciones del empleado
          </p>
        </header>
          {error && (
            <div className="flex items-center gap-2 p-4 text-sm text-destructive border border-destructive/20 rounded-lg bg-destructive/10">
              <span className="text-red-500">⚠️</span>
              {(error as any)?.message ?? "Error al cargar"}
            </div>
          )}

          {/* Información del empleado */}
          {employee && (
            <section className="pt-6 border-t border-slate-200">
              <h2 className="flex items-center gap-2 mb-4 text-xl font-semibold text-slate-700">
                <span>👤</span> Información
              </h2>
              <div className="grid grid-cols-1 gap-4 text-sm lg:grid-cols-6 md:grid-cols-3">
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="flex items-center gap-1 text-slate-500">
                    <span>🏷️</span> Legajo
                  </div>
                  <div className="font-medium text-slate-800">
                    {employee.employeeCode ?? "-"}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="flex items-center gap-1 text-slate-500">
                    <span>👤</span> Apellido y Nombre
                  </div>
                  <div className="font-medium text-slate-800">
                    {`${employee.person?.lastName ?? ""} ${employee.person?.firstName ?? ""}`.trim() || "-"}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="flex items-center gap-1 text-slate-500">
                    <span>🎂</span> Edad
                  </div>
                  <div className="font-medium text-slate-800">
                    {calcAge(employee.person?.birthDate)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="flex items-center gap-1 text-slate-500">
                    <span>📅</span> Fecha Ingreso
                  </div>
                  <div className="font-medium text-slate-800">
                    {formatDate(employee.hireDate)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50">
                  <div className="flex items-center gap-1 text-slate-500">
                    <span>⏳</span> Antigüedad
                  </div>
                  <div className="font-medium text-slate-800">
                    {formatTenure(employee.hireDate)}
                  </div>
                </div>
                <div className="p-3 border rounded-lg bg-emerald-50 border-emerald-200">
                  <div className="flex items-center gap-1 text-emerald-600">
                    <span>🏖️</span> Días Disponibles
                  </div>
                  <div className="text-lg font-bold text-emerald-800">
                    {sumVacationDays(employee.vacations)}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Acciones */}
          <section className="pt-6 border-t border-slate-200">
            <h2 className="flex items-center gap-2 mb-4 text-xl font-semibold text-slate-700">
              <span>⚡</span> Acciones
            </h2>
            <div className="flex flex-wrap gap-3">
              <Button
                className="text-white shadow-md bg-emerald-600 hover:bg-emerald-700"
                onClick={() => setOpenAssignAnnual(true)}
              >
                <span className="mr-2">📅</span> Agregar Vacaciones Anuales
              </Button>
              <Button
                className="text-white shadow-md bg-amber-500 hover:bg-amber-600"
                onClick={() => setOpenAssignDays(true)}
              >
                <span className="mr-2">🏖️</span> Asignar Días de Vacaciones
              </Button>
              <ReportExportMenu
                reportType={ReportType.EMPLOYEE_VACATION_HISTORY}
                filter={{ employeeId: id }}
                title="Historial de Vacaciones"
              />
            </div>
          </section>

          {/* Historial */}
          <section className="pt-6 border-t border-slate-200">
            <h2 className="flex items-center gap-2 mb-4 text-xl font-semibold text-slate-700">
              <span>📋</span> Historial
            </h2>
            <DataTable
              table={table}
              emptyMessage={
                <span className="flex flex-col items-center gap-2">
                  <span className="text-2xl">📭</span>
                  No hay registros de vacaciones aún
                </span>
              }
              toolbar={
                <DataTableToolbar table={table} searchPlaceholder="Buscar por detalle..." />
              }
            />
          </section>
      </div>

      {/* Dialog: Agregar Vacaciones Anuales (ASSIGNED) */}
      {employee && (
        <EmployeeVacationDialog
          open={openAssignAnnual}
          onOpenChange={(o) => setOpenAssignAnnual(o)}
          employeeId={employee.id}
          mode="create"
          fixedType={VacationType.ASSIGNED}
          availableYears={availableYears}
          onSuccess={() => {
            refetch();
          }}
        />
      )}

      {/* Dialog: Asignar Días de Vacaciones (TAKEN) */}
      {employee && (
        <EmployeeVacationDialog
          open={openAssignDays}
          onOpenChange={(o) => setOpenAssignDays(o)}
          employeeId={employee.id}
          mode="create"
          fixedType={VacationType.TAKEN}
          availableYears={availableYears}
          onSuccess={() => {
            refetch();
          }}
        />
      )}

      {/* Dialog: Editar (ASSIGNED o TAKEN según registro) */}
      {employee && editVacation && (
        <EmployeeVacationDialog
          open={openEdit}
          onOpenChange={(o) => setOpenEdit(o)}
          employeeId={employee.id}
          mode="edit"
          fixedType={editVacation.type as VacationType}
          vacation={editVacation}
          availableYears={availableYears}
          onSuccess={() => {
            setEditVacation(null);
            refetch();
          }}
        />
      )}
    </>
  );
}
