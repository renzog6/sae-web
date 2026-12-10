// filepath: sae-frontend/app/employees/[id]/vacations/page.tsx
"use client";

import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import { CalendarPlus, FileDown, FilePenLine, Plane } from "lucide-react";
import {
  DataTable,
  DataTableToolbar,
  getActionsColumn,
  inSelectionFilter,
  useDataTable,
} from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { EmployeeVacationDialog } from "@/components/employees/employee-vacation-dialog";
import { TabSkeleton } from "@/components/employees/employee-tab";
import { PanelCard, StatusBadge } from "@/components/treasury/treasury-ui";
import { ReportExportMenu } from "@/components/reports/report-export-menu";
import {
  VacationType,
  type AvailableYear,
  type EmployeeVacation,
} from "@/lib/types/domain/employee";
import { ReportType } from "@/lib/types";
import { vacationTypeLabels } from "@/lib/constants";
import { useEmployees } from "@/lib/hooks/useEmployees";
import { useEmployeeVacations } from "@/lib/hooks/useEmployeeVacations";
import { useEmployeeId, useIsAdmin } from "@/lib/hooks/useEmployeeId";
import { formatDate } from "@/lib/utils/date";
import { cn } from "@/lib/utils";

const EMPTY_VACATIONS: EmployeeVacation[] = [];

const TYPE_OPTIONS = Object.entries(vacationTypeLabels).map(([value, label]) => ({
  value,
  label,
}));

/** Días asignados, tomados y disponibles por año; ordenado del más reciente al más viejo. */
function summarizeByYear(vacations: EmployeeVacation[]): AvailableYear[] {
  const map = new Map<number, AvailableYear>();
  for (const v of vacations) {
    const year = v.year ?? 0;
    const entry = map.get(year) ?? { year, assigned: 0, taken: 0, available: 0 };
    const days = Number(v.days) || 0;
    if (v.type === VacationType.ASSIGNED) entry.assigned += days;
    else if (v.type === VacationType.TAKEN) entry.taken += days;
    entry.available = entry.assigned - entry.taken;
    map.set(year, entry);
  }
  return [...map.values()].sort((a, b) => b.year - a.year);
}

/** Diálogo abierto: alta de anuales, alta de días tomados o edición de un registro. */
type DialogState =
  | { type: VacationType; vacation?: EmployeeVacation }
  | null;

export default function EmployeeVacationsPage() {
  const id = useEmployeeId();
  const { isAdmin } = useIsAdmin();
  const { data: employee } = useEmployees().useGetById(id);
  const { mutate: downloadPdf } = useEmployeeVacations().useDownloadPdf();
  const [dialog, setDialog] = useState<DialogState>(null);

  const vacations = employee?.vacations ?? EMPTY_VACATIONS;
  const byYear = useMemo(() => summarizeByYear(vacations), [vacations]);
  const availableYears = useMemo(
    () => byYear.filter((y) => y.available > 0),
    [byYear],
  );
  const totals = byYear.reduce(
    (acc, y) => ({
      assigned: acc.assigned + y.assigned,
      taken: acc.taken + y.taken,
    }),
    { assigned: 0, taken: 0 },
  );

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
          <StatusBadge
            tone={row.original.type === VacationType.ASSIGNED ? "success" : "info"}
          >
            {vacationTypeLabels[row.original.type]}
          </StatusBadge>
        ),
        meta: { filter: { variant: "select", options: TYPE_OPTIONS } },
      },
      {
        accessorKey: "days",
        header: "Días",
        meta: { align: "right" },
      },
      {
        accessorKey: "year",
        header: "Año",
        meta: { align: "right" },
      },
      {
        id: "period",
        header: "Período",
        enableSorting: false,
        cell: ({ row }) =>
          row.original.type === VacationType.TAKEN
            ? `${formatDate(row.original.startDate)} - ${formatDate(row.original.endDate)}`
            : "-",
      },
      {
        accessorKey: "detail",
        header: "Detalle",
        cell: ({ row }) => row.original.detail || "-",
      },
      getActionsColumn<EmployeeVacation>((v) => [
        {
          label: "Descargar constancia",
          icon: FileDown,
          hidden: v.type !== VacationType.TAKEN,
          onSelect: () =>
            downloadPdf(v.id, {
              onError: (e) =>
                toast.error("No se pudo descargar la constancia", {
                  description: e instanceof Error ? e.message : undefined,
                }),
            }),
        },
        {
          label: "Editar",
          icon: FilePenLine,
          hidden: !isAdmin,
          onSelect: () => setDialog({ type: v.type, vacation: v }),
        },
      ]),
    ],
    [downloadPdf, isAdmin],
  );

  const { table } = useDataTable({
    data: vacations,
    columns,
    storageKey: "employee-vacation-history",
    initialState: { initialSorting: [{ id: "settlementDate", desc: true }] },
  });

  if (!employee) return <TabSkeleton rows={4} />;

  const available = totals.assigned - totals.taken;
  const tiles = [
    { label: "Días disponibles", value: available, emphasis: true },
    { label: "Días asignados", value: totals.assigned },
    { label: "Días tomados", value: totals.taken },
  ];

  return (
    <div className="space-y-6">
      <PanelCard
        title="Vacaciones"
        description="Días asignados por año y días tomados por el empleado."
        actions={
          <>
            <ReportExportMenu
              reportType={ReportType.EMPLOYEE_VACATION_HISTORY}
              filter={{ employeeId: id }}
              title="Historial de vacaciones"
            />
            {isAdmin && (
              <>
                <Button
                  variant="outline"
                  onClick={() => setDialog({ type: VacationType.ASSIGNED })}
                >
                  <CalendarPlus className="mr-1.5 h-4 w-4" />
                  Vacaciones anuales
                </Button>
                <Button
                  onClick={() => setDialog({ type: VacationType.TAKEN })}
                  disabled={availableYears.length === 0}
                  title={
                    availableYears.length === 0
                      ? "No hay días disponibles para tomar"
                      : undefined
                  }
                >
                  <Plane className="mr-1.5 h-4 w-4" />
                  Registrar días tomados
                </Button>
              </>
            )}
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {tiles.map((tile) => (
            <div key={tile.label} className="rounded-lg border p-4">
              <p className="text-sm text-muted-foreground">{tile.label}</p>
              <p
                className={cn(
                  "mt-1 text-2xl font-semibold tabular-nums",
                  tile.emphasis && tile.value < 0 && "text-destructive",
                )}
              >
                {tile.value}
              </p>
            </div>
          ))}
        </div>
        {availableYears.length > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            Disponibles por año:{" "}
            {availableYears.map((y) => `${y.year}: ${y.available}`).join(" · ")}
          </p>
        )}
      </PanelCard>

      <PanelCard title="Movimientos">
        <DataTable
          table={table}
          emptyMessage="Todavía no hay vacaciones registradas."
          toolbar={
            <DataTableToolbar table={table} searchPlaceholder="Buscar por detalle..." />
          }
        />
      </PanelCard>

      {isAdmin && dialog && (
        <EmployeeVacationDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          employeeId={employee.id}
          type={dialog.type}
          vacation={dialog.vacation}
          availableYears={availableYears}
        />
      )}
    </div>
  );
}
