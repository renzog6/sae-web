// filepath: sae-frontend/app/employees/positions/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { EmployeePosition } from "@/lib/types/domain/employee";
import { useEmployeePositions } from "@/lib/hooks";
import { getEmployeePositionColumns } from "./columns";
import { EmployeePositionDialog } from "@/components/employees/employee-position-dialog";
import { EntityListLayout } from "@/components/entities/entity-list-layout";

export default function EmployeePositionsPage() {
  const { data: positionsData, isPending: isLoading, isFetching, error, refetch } =
    useEmployeePositions().useGetAllNoLimit();
  const positions = useMemo(() => positionsData?.data ?? [], [positionsData]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<EmployeePosition | null>(null);

  const columns = useMemo(
    () =>
      getEmployeePositionColumns({
        onEdit: (item) => {
          setSelected(item);
          setDialogMode("edit");
          setDialogOpen(true);
        },
      }),
    []
  );

  const { table } = useDataTable({
    data: positions,
    columns,
    storageKey: "employee-positions",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <>
      <EntityListLayout
        title="Puestos de empleados"
        description={`Gestión de puestos de empleados - ${filteredCount} puesto${filteredCount !== 1 ? "s" : ""
          }`}
        actions={
          <Button
            onClick={() => {
              setDialogMode("create");
              setSelected(null);
              setDialogOpen(true);
            }}
          >
            Nuevo puesto
          </Button>
        }
      >

        <DataTable
          table={table}
          isLoading={isLoading}
          isFetching={isFetching}
          onRetry={() => refetch()}
          error={error}
          emptyMessage="Todavía no hay puestos."
          toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar puesto..." />}
        />
      </EntityListLayout>


      <EmployeePositionDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelected(null);
        }}
        mode={dialogMode}
        position={selected}
      />
    </>
  );
}
