// filepath: sae-frontend/app/equipments/types/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { EquipmentType } from "@/lib/types/domain/equipment";
import { useEquipmentTypes } from "@/lib/hooks/useEquipments";
import { getEquipmentTypeColumns } from "./columns";
import { EquipmentTypeDialog } from "@/components/equipment/equipment-type-dialog";

export default function EquipmentTypesPage() {
  const { useGetAll } = useEquipmentTypes();
  const { data: typesData, isPending: isLoading, isFetching, error, refetch } = useGetAll();
  const types: EquipmentType[] = useMemo(() => typesData?.data ?? [], [typesData]);
  const categoryOptions = useMemo(
    () =>
      Array.from(new Set(types.map((t) => t.category?.name ?? "—")))
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ label: name, value: name })),
    [types],
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<EquipmentType | null>(null);

  const columns = useMemo(
    () =>
      getEquipmentTypeColumns({
        onEdit: (item) => {
          setSelected(item);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        categoryOptions,
      }),
    [categoryOptions]
  );

  const { table } = useDataTable({
    data: types,
    columns,
    storageKey: "equipment-types",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Tipos de equipos</CardTitle>
            <Button
              onClick={() => {
                setDialogMode("create");
                setSelected(null);
                setDialogOpen(true);
              }}
            >
              Nuevo tipo
            </Button>
          </div>
          <CardDescription>
            {filteredCount} tipo{filteredCount !== 1 ? "s" : ""} de equipo
            {filteredCount !== 1 ? "s" : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            table={table}
            isLoading={isLoading}
            isFetching={isFetching}
            onRetry={() => refetch()}
            error={error}
            emptyMessage="Todavía no hay tipos."
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar tipo..." />}
          />
        </CardContent>
      </Card>

      <EquipmentTypeDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelected(null);
        }}
        mode={dialogMode}
        type={selected}
      />
    </div>
  );
}
