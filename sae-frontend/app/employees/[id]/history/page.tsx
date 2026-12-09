// filepath: sae-frontend/app/employees/[id]/history/page.tsx

"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ColumnDef } from "@tanstack/react-table";
import {
  DataTable,
  DataTableToolbar,
  getActionsColumn,
  inSelectionFilter,
  useDataTable,
} from "@/components/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmployeeIncidentDialog } from "@/components/employees/employee-incident-dialog";
import { useEmployees } from "@/lib/hooks/useEmployees";
import { useEmployeeHistory } from "@/lib/hooks/useHistory";
import {
  EmployeeIncident,
  HistoryLog,
  SeverityLevel,
} from "@/lib/types/domain/history";
import {
  employeeIncidentTypeLabels,
  employeeTerminationReasonLabels,
  historyTypeLabels,
  severityLevelLabels,
} from "@/lib/constants";
import { formatDate } from "@/lib/utils/date";
import {
  AlertTriangle,
  FileText,
  Info,
  CheckCircle,
  XCircle,
  Plus,
  Edit,
} from "lucide-react";

type HistoryItem =
  | (EmployeeIncident & { itemType: "incident" })
  | (HistoryLog & { itemType: "log" });

/** Fecha con la que se ordena: inicio del incidente o fecha del evento. */
const sortDate = (item: HistoryItem) =>
  new Date(
    item.itemType === "log" ? item.eventDate : item.startDate || item.createdAt,
  ).getTime();

const kindLabel = (item: HistoryItem) =>
  item.itemType === "incident"
    ? "Incidente"
    : item.employeeTermination
      ? "Baja laboral"
      : "Evento";

const KIND_OPTIONS = ["Incidente", "Baja laboral", "Evento"].map((value) => ({
  value,
  label: value,
}));

function eventLabel(item: HistoryItem) {
  if (item.itemType === "incident") return employeeIncidentTypeLabels[item.type];
  return item.employeeTermination
    ? employeeTerminationReasonLabels[item.employeeTermination.reason]
    : historyTypeLabels[item.type];
}

function descriptionText(item: HistoryItem) {
  if (item.itemType === "incident") return item.description ?? "";
  return item.employeeTermination ? "Baja laboral registrada" : item.title;
}

function HistoryDetails({ item }: { item: HistoryItem }) {
  if (item.itemType === "incident") {
    return (
      <div className="space-y-1 text-sm text-muted-foreground">
        {item.startDate && <div>Inicio: {formatDate(item.startDate)}</div>}
        {item.endDate && <div>Fin: {formatDate(item.endDate)}</div>}
        {item.doctorNote && <div className="text-green-600">✓ Certificado médico</div>}
        {item.paidLeave && <div className="text-blue-600">✓ Licencia paga</div>}
      </div>
    );
  }
  const termination = item.employeeTermination;
  return (
    <div className="text-sm text-muted-foreground">
      {termination && (
        <div className="mb-1">
          Último día laboral: {formatDate(termination.effectiveDate)}
        </div>
      )}
      {(termination?.notes || item.description) && (
        <div className="mb-1">{termination?.notes ?? item.description}</div>
      )}
      {termination?.recordedBy?.name && (
        <div className="mb-1">Registrado por: {termination.recordedBy.name}</div>
      )}
      <Badge variant={getSeverityBadgeVariant(item.severity)} className="text-xs">
        {severityLevelLabels[item.severity]}
      </Badge>
    </div>
  );
}

function getSeverityIcon(severity: SeverityLevel) {
  switch (severity) {
    case SeverityLevel.INFO:
      return <Info className="w-4 h-4 text-blue-500" />;
    case SeverityLevel.WARNING:
      return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
    case SeverityLevel.CRITICAL:
      return <XCircle className="w-4 h-4 text-red-500" />;
    case SeverityLevel.SUCCESS:
      return <CheckCircle className="w-4 h-4 text-green-500" />;
    default:
      return <Info className="w-4 h-4 text-gray-500" />;
  }
}

function getSeverityBadgeVariant(severity: SeverityLevel) {
  switch (severity) {
    case SeverityLevel.INFO:
      return "default";
    case SeverityLevel.WARNING:
      return "secondary";
    case SeverityLevel.CRITICAL:
      return "destructive";
    case SeverityLevel.SUCCESS:
      return "default";
    default:
      return "outline";
  }
}

export default function EmployeeHistoryPage() {
  const params = useParams();
  const id = Number(params.id);

  const { data: employee, isLoading: employeeLoading } = useEmployees().useGetById(id);
  const {
    data: historyData,
    isLoading: historyLoading,
    refetch,
  } = useEmployeeHistory(id);

  // Dialog states
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [editingIncident, setEditingIncident] =
    useState<EmployeeIncident | null>(null);
  const handleCreateIncident = () => {
    setEditingIncident(null);
    setIncidentDialogOpen(true);
  };

  const handleIncidentSuccess = () => {
    refetch();
  };

  const incidents: EmployeeIncident[] = historyData?.incidents ?? [];
  const logs: HistoryLog[] = historyData?.logs ?? [];

  // Combine and sort all history items by date
  const allHistoryItems = useMemo(() => {
    const items: HistoryItem[] = [
      ...incidents.map((incident) => ({
        ...incident,
        itemType: "incident" as const,
      })),
      ...logs.map((log) => ({ ...log, itemType: "log" as const })),
    ];

    return items;
  }, [incidents, logs]);

  const columns = useMemo<ColumnDef<HistoryItem>[]>(
    () => [
      {
        id: "date",
        header: "Fecha",
        accessorFn: sortDate,
        cell: ({ row }) =>
          formatDate(
            row.original.itemType === "log"
              ? row.original.eventDate
              : row.original.createdAt,
          ),
      },
      {
        id: "kind",
        header: "Tipo",
        accessorFn: kindLabel,
        filterFn: inSelectionFilter,
        cell: ({ row }) => {
          const item = row.original;
          if (item.itemType === "incident") {
            return <Badge variant="destructive">Incidente</Badge>;
          }
          return (
            <Badge variant={item.employeeTermination ? "secondary" : "outline"}>
              {kindLabel(item)}
            </Badge>
          );
        },
        meta: { filter: { variant: "select", options: KIND_OPTIONS } },
      },
      {
        id: "event",
        header: "Evento",
        accessorFn: eventLabel,
        cell: ({ row }) =>
          row.original.itemType === "log" ? (
            <div className="flex items-center gap-2">
              {getSeverityIcon(row.original.severity)}
              {eventLabel(row.original)}
            </div>
          ) : (
            eventLabel(row.original)
          ),
      },
      {
        id: "description",
        header: "Descripción",
        accessorFn: descriptionText,
      },
      {
        id: "details",
        header: "Detalles",
        enableSorting: false,
        cell: ({ row }) => <HistoryDetails item={row.original} />,
      },
      getActionsColumn<HistoryItem>((item) =>
        item.itemType === "incident"
          ? [
              {
                label: "Editar incidente",
                icon: Edit,
                onSelect: () => {
                  setEditingIncident(item);
                  setIncidentDialogOpen(true);
                },
              },
            ]
          : [],
      ),
    ],
    [],
  );

  const { table } = useDataTable({
    data: allHistoryItems,
    columns,
    storageKey: "employee-history",
    initialState: { initialSorting: [{ id: "date", desc: true }] },
  });

  if (employeeLoading || historyLoading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="w-1/4 h-6 rounded animate-pulse bg-muted"></div>
            <div className="w-1/2 h-4 rounded animate-pulse bg-muted"></div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4 animate-pulse">
              <div className="w-full h-4 rounded bg-muted"></div>
              <div className="w-3/4 h-4 rounded bg-muted"></div>
            </div>
          </CardContent>
        </Card>

        {/* Dialog para crear/editar incidentes */}
        <EmployeeIncidentDialog
          open={incidentDialogOpen}
          onOpenChange={setIncidentDialogOpen}
          employeeId={id}
          mode={editingIncident ? "edit" : "create"}
          incident={editingIncident}
          onSuccess={handleIncidentSuccess}
        />

      </div>
    );
  }

  if (!employee) {
    return <div>Empleado no encontrado</div>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Historial</CardTitle>
          <CardDescription>
            Historial completo del empleado: {employee.person?.firstName}{" "}
            {employee.person?.lastName}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            table={table}
            emptyMessage={
              <span className="flex flex-col items-center py-4">
                <FileText className="mb-4 h-12 w-12 text-muted-foreground" />
                <span className="mb-2 text-lg font-medium text-muted-foreground">
                  No hay registros históricos
                </span>
                <span className="text-sm text-muted-foreground">
                  El historial del empleado aparecerá aquí cuando haya incidentes
                  o eventos registrados.
                </span>
              </span>
            }
            toolbar={
              <DataTableToolbar
                table={table}
                searchPlaceholder="Buscar en el historial..."
                actions={
                  <Button
                    onClick={handleCreateIncident}
                    className="bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Agregar Incidente
                  </Button>
                }
              />
            }
          />
        </CardContent>
      </Card>

      {/* Dialog para crear/editar incidentes */}
      <EmployeeIncidentDialog
        open={incidentDialogOpen}
        onOpenChange={setIncidentDialogOpen}
        employeeId={id}
        mode={editingIncident ? "edit" : "create"}
        incident={editingIncident}
        onSuccess={handleIncidentSuccess}
      />

    </div>
  );
}
