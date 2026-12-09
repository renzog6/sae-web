// filepath: sae-frontend/app/tires/models/page.tsx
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
import type { TireModel } from "@/lib/types/domain/tire";
import { useTireModels } from "@/lib/hooks/useTires";
import { getTireModelColumns } from "./columns";
import { optionsFrom } from "../_shared/tire-columns";
import { TireModelDialog } from "@/components/tire/tire-model-dialog";

export default function TireModelsPage() {
  const { useGetAllNoLimit } = useTireModels();
  const { data: modelsResponse, isPending: isLoading, isFetching, error, refetch } =
    useGetAllNoLimit();
  const models: TireModel[] = useMemo(
    () => modelsResponse?.data ?? [],
    [modelsResponse],
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<TireModel | null>(null);

  const columns = useMemo(
    () =>
      getTireModelColumns({
        onEdit: (item) => {
          setSelected(item);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        brandOptions: optionsFrom(models, (m) => m.brand?.name),
        sizeOptions: optionsFrom(models, (m) => m.size?.mainCode),
      }),
    [models]
  );

  const { table } = useDataTable({
    data: models,
    columns,
    storageKey: "tire-models",
    initialState: { initialSorting: [{ id: "name", desc: false }] },
  });
  const filteredCount = table.getFilteredRowModel().rows.length;

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Modelos de neumáticos</CardTitle>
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
            {filteredCount} modelo{filteredCount !== 1 ? "s" : ""} de neumático
            {filteredCount !== 1 ? "s" : ""}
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
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar modelo, marca o medida..." />}
          />
        </CardContent>
      </Card>

      <TireModelDialog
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
