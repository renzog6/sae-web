// filepath: sae-frontend/app/tires/sizes/page.tsx
"use client";

import { DataTable, DataTableToolbar, useDataTable } from "@/components/data-table";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TireSize } from "@/lib/types/domain/tire";
import { useTireSizes } from "@/lib/hooks/useTires";
import { getTireSizeColumns } from "./columns";
import { TireSizeDialog } from "@/components/tire/tire-size-dialog";
import { TireSizeAliasDialog } from "@/components/tire/tire-size-alias-dialog";

export default function TireSizesPage() {
  // Catálogo completo: búsqueda y paginación en el navegador sobre todas las medidas.
  const { useGetAllNoLimit } = useTireSizes();
  const { data: sizesResponse, isPending: isLoading, isFetching, error, refetch } =
    useGetAllNoLimit();
  const queryClient = useQueryClient();
  const sizes: TireSize[] = useMemo(
    () => sizesResponse?.data ?? [],
    [sizesResponse],
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "edit">("create");
  const [selected, setSelected] = useState<TireSize | null>(null);

  const [aliasDialogOpen, setAliasDialogOpen] = useState(false);
  const [selectedForAlias, setSelectedForAlias] = useState<TireSize | null>(
    null
  );

  const columns = useMemo(
    () =>
      getTireSizeColumns({
        onEdit: (item) => {
          setSelected(item);
          setDialogMode("edit");
          setDialogOpen(true);
        },
        onAddAlias: (item) => {
          setSelectedForAlias(item);
          setAliasDialogOpen(true);
        },
      }),
    []
  );

  // TanStack Table
  const { table } = useDataTable({
    data: sizes,
    columns,
    storageKey: "tire-sizes",
    initialState: { initialSorting: [{ id: "mainCode", desc: false }] },
  });

  return (
    <div className="p-0 space-y-0 sm:space-y-2 md:space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl">Tamaños de neumáticos</CardTitle>
            <Button
              onClick={() => {
                setDialogMode("create");
                setSelected(null);
                setDialogOpen(true);
              }}
            >
              Nuevo tamaño
            </Button>
          </div>
          <CardDescription>Gestión de tamaños de neumáticos</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            table={table}
            isLoading={isLoading}
            isFetching={isFetching}
            error={error}
            onRetry={() => refetch()}
            emptyMessage="Todavía no hay medidas."
            toolbar={<DataTableToolbar table={table} searchPlaceholder="Buscar medida o alias..." />}
          />
          {/* Pagination controls */}
        </CardContent>
      </Card>

      <TireSizeDialog
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) setSelected(null);
        }}
        mode={dialogMode}
        size={selected}
      />

      {selectedForAlias && (
        <TireSizeAliasDialog
          open={aliasDialogOpen}
          onOpenChange={(o: boolean) => {
            setAliasDialogOpen(o);
            if (!o) {
              setSelectedForAlias(null);
              // Los alias vienen dentro de cada medida: refrescar la lista.
              queryClient.invalidateQueries({ queryKey: ["tireSizes"] });
            }
          }}
          mode="create"
          tireSize={selectedForAlias}
          alias={null}
        />
      )}
    </div>
  );
}
