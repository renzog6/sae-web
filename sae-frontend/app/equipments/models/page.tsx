// filepath: /sae-frontend/app/equipments/models/page.tsx
"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useBrands } from "@/lib/hooks/useCatalogs";
import {
  useEquipmentModels,
  useEquipmentTypes,
} from "@/lib/hooks/useEquipments";
import type { EquipmentModel, EquipmentType } from "@/lib/types/domain/equipment";
import type { Brand } from "@/lib/types/shared/catalogs";
import { EquipmentModelDialog } from "@/components/equipment/equipment-model-dialog";
import { getEquipmentModelColumns } from "./columns";

function toOptions(names: string[]) {
  return Array.from(new Set(names))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ label: name, value: name }));
}

export default function EquipmentModelsPage() {
  // Catálogos completos: los filtros de marca y tipo se aplican sobre todos
  // los modelos, no sólo sobre la página visible.
  const { data: brandsResponse } = useBrands().useGetAllNoLimit();
  const { useGetAll: useGetTypes } = useEquipmentTypes();
  const { data: typesData } = useGetTypes();
  const { useGetAll: useGetModels } = useEquipmentModels();
  const {
    data: modelsResponse,
    isPending: isLoading,
    isFetching,
    error,
    refetch,
  } = useGetModels({ limit: 0 });

  const models: EquipmentModel[] = useMemo(
    () => modelsResponse?.data ?? [],
    [modelsResponse],
  );
  const brandOptions = useMemo(
    () => toOptions(((brandsResponse?.data ?? []) as Brand[]).map((b) => b.name)),
    [brandsResponse],
  );
  const typeOptions = useMemo(
    () =>
      toOptions(((typesData?.data ?? []) as EquipmentType[]).map((t) => t.name)),
    [typesData],
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<EquipmentModel | null>(null);

  const columns = useMemo(
    () =>
      getEquipmentModelColumns({
        onEdit: (item) => {
          setDialogMode("edit");
          setSelected(item);
          setDialogOpen(true);
        },
        brandOptions,
        typeOptions,
      }),
    [brandOptions, typeOptions],
  );

  const { table } = useDataTable({
    data: models,
    columns,
    storageKey: "equipment-models",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Modelos de equipos</CardTitle>
            <Button
              onClick={() => {
                setDialogMode("create");
                setSelected(null);
                setDialogOpen(true);
              }}
            >
              Nuevo modelo
            </Button>
          </div>
          <CardDescription>
            Marca, modelo y versiones. El año de fabricación se carga en cada
            equipo.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <DataTable
            table={table}
            isLoading={isLoading}
            isFetching={isFetching}
            error={error}
            onRetry={() => refetch()}
            emptyMessage="Todavía no hay modelos."
            toolbar={
              <DataTableToolbar
                table={table}
                searchPlaceholder="Buscar por marca, modelo o versión..."
              />
            }
          />
        </CardContent>
      </Card>

      <EquipmentModelDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelected(null);
        }}
        mode={dialogMode}
        model={selected}
      />
    </div>
  );
}
