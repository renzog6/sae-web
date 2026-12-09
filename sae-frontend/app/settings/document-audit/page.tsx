"use client";

import { useSession } from "next-auth/react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DataTable,
  DataTableToolbar,
  useDataTable,
} from "@/components/data-table";
import { useServerFiles } from "@/lib/hooks/useServerFiles";
import type { DocumentAuditLog } from "@/lib/types/domain/server-file";
import { formatDate } from "@/lib/utils/date";

const ownerLabel = (entry: DocumentAuditLog) =>
  entry.employeeId != null
    ? `Empleado #${entry.employeeId}`
    : entry.companyId != null
      ? `Empresa #${entry.companyId}`
      : "Sin titular";

const columns: ColumnDef<DocumentAuditLog>[] = [
  {
    accessorKey: "eventDate",
    header: "Fecha",
    cell: ({ row }) => formatDate(row.original.eventDate),
  },
  {
    id: "operation",
    header: "Operación",
    enableSorting: false,
    cell: () => "Eliminación lógica",
  },
  {
    accessorKey: "filename",
    header: "Documento",
    cell: ({ row }) => {
      const entry = row.original;
      return (
        <>
          <div>{entry.filename}</div>
          <div className="text-xs text-muted-foreground">
            ID #{entry.serverFileId} · {entry.size} bytes
          </div>
          {entry.description && (
            <div className="text-xs text-muted-foreground">{entry.description}</div>
          )}
        </>
      );
    },
  },
  { accessorKey: "mimetype", header: "Tipo" },
  { id: "owner", header: "Titular", accessorFn: ownerLabel },
];

export default function DocumentAuditPage() {
  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const {
    data: auditLogs = [],
    isPending,
    isFetching,
    error,
    refetch,
  } = useServerFiles().useAuditLog(isAdmin);

  const { table } = useDataTable({
    data: auditLogs,
    columns,
    storageKey: "document-audit",
    initialState: { initialSorting: [{ id: "eventDate", desc: true }] },
  });

  if (status === "loading") {
    return <p className="text-muted-foreground">Cargando auditoría...</p>;
  }

  if (!isAdmin) {
    return <p role="alert">Solo los administradores pueden consultar esta sección.</p>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Auditoría de documentos</CardTitle>
        <CardDescription>
          Registro de eliminaciones lógicas. Los archivos físicos se conservan.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DataTable
          table={table}
          isLoading={isPending}
          isFetching={isFetching}
          error={error}
          onRetry={() => refetch()}
          emptyMessage="Todavía no hay operaciones registradas."
          toolbar={
            <DataTableToolbar
              table={table}
              searchPlaceholder="Buscar por documento, tipo o titular..."
            />
          }
        />
      </CardContent>
    </Card>
  );
}
